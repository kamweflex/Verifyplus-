import type { D1Database, SessionUser, WorkerApiEnv } from './d1Api.ts';
import { decryptSecretValue, encryptSecretValue, generateReference, sha256Hex } from './d1Crypto.ts';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

interface DetailRouteDeps {
  json: (data: unknown, status?: number, extraHeaders?: Record<string, string>) => Response;
  getAuthenticatedUser: (request: Request, db: D1Database) => Promise<SessionUser | null>;
}

async function consumeProviderStatusLimit(db: D1Database, key: string, limit: number): Promise<boolean> {
  const now = Date.now();
  const windowStart = now - 5 * 60 * 1000;
  const row = await db.prepare(`
    INSERT INTO auth_rate_limits (rate_key, window_started_at, request_count, updated_at)
    VALUES (?, ?, 1, ?)
    ON CONFLICT(rate_key) DO UPDATE SET
      request_count = CASE WHEN auth_rate_limits.window_started_at <= ? THEN 1 ELSE auth_rate_limits.request_count + 1 END,
      window_started_at = CASE WHEN auth_rate_limits.window_started_at <= ? THEN excluded.window_started_at ELSE auth_rate_limits.window_started_at END,
      updated_at = excluded.updated_at
    RETURNING request_count
  `).bind(key, now, new Date(now).toISOString(), windowStart, windowStart)
    .first<{ request_count: number }>();
  return Boolean(row && Number(row.request_count) <= limit);
}

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw !== 'string') return raw as T;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function callMegadata4u(env: WorkerApiEnv, endpointPath: string): Promise<{ ok: boolean; status: number; data: Record<string, unknown> | null; error?: string }> {
  const token = (env.MEGADATA4U_API_TOKEN || '').trim();
  let base = (env.MEGADATA4U_API_BASE_URL || 'https://megadata4u.com').trim();
  while (base.endsWith('/')) base = base.slice(0, -1);
  const scheme = (env.MEGADATA4U_AUTH_SCHEME || 'Token').trim();
  if (!token) return { ok:false,status:503,data:null,error:'Megadata4u API token is not configured in Worker secrets.' };
  let baseUrl: URL;
  try { baseUrl = new URL(base); } catch { return {ok:false,status:503,data:null,error:'Megadata4u provider base URL is invalid.'}; }
  const host = baseUrl.hostname.toLowerCase();
  if (baseUrl.protocol !== 'https:' || (host !== 'megadata4u.com' && !host.endsWith('.megadata4u.com')) || baseUrl.username || baseUrl.password || baseUrl.pathname !== '/' || !['Token','Bearer'].includes(scheme)) {
    return { ok:false,status:503,data:null,error:'Megadata4u provider configuration is invalid.' };
  }
  if (!endpointPath.startsWith('/') || endpointPath.startsWith('//') || endpointPath.includes('..') || endpointPath.includes(String.fromCharCode(92)) || /[\r\n]/.test(endpointPath) || endpointPath.length > 200) return { ok:false,status:400,data:null,error:'Invalid provider endpoint path.' };
  const url = new URL(endpointPath, baseUrl.origin);
  if (url.origin !== baseUrl.origin) return { ok:false,status:400,data:null,error:'Provider endpoint origin mismatch.' };
  const controller = new AbortController(); const timer = setTimeout(()=>controller.abort(),18000);
  try {
    const response = await fetch(url,{method:'GET',redirect:'manual',headers:{Authorization:scheme+' '+token,Accept:'application/json'},signal:controller.signal});
    const raw = await response.text(); if(raw.length>1024*1024)return {ok:false,status:502,data:null,error:'Megadata4u response exceeded the allowed size.'}; let data:Record<string,unknown>|null=null;
    try { const parsed=raw?JSON.parse(raw):null; if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed)) data=parsed as Record<string,unknown>; } catch { data=null; }
    if (!response.ok) return {ok:false,status:response.status,data,error:response.status===401||response.status===403?'Megadata4u rejected the configured token or authorization scheme.':'Megadata4u returned HTTP '+response.status+'.'};
    if (!data) return {ok:false,status:502,data:null,error:'Megadata4u returned an unreadable response.'};
    return {ok:true,status:response.status,data};
  } catch(error) {
    return {ok:false,status:error instanceof Error&&error.name==='AbortError'?504:502,data:null,error:error instanceof Error&&error.name==='AbortError'?'Megadata4u request timed out.':'Unable to reach Megadata4u.'};
  } finally { clearTimeout(timer); }
}
function safeMegadataRows(raw: Record<string,unknown>|null): {count:number;results:Array<Record<string,unknown>>} {
  if(!raw) return {count:0,results:[]};
  const allowed=['id','ident','plan_network','network_name','network','plan_name','plan_amount','amount','paid_amount','mobile_number','phone_number','smart_card_number','meter_number','cablename','package','disco_name','exam_name','Status','status','create_date','created_at'];
  const results=(Array.isArray(raw.results)?raw.results:[]).slice(0,25).map(entry=>{
    if(!entry||typeof entry!=='object'||Array.isArray(entry)) return {};
    const source=entry as Record<string,unknown>;
    const clean:Record<string,unknown>={};
    for(const key of allowed) {
      const value=source[key];
      if(typeof value==='string') clean[key]=value.replace(/\b\d{7,}\b/g,'[redacted-number]').slice(0,180);
      else if(typeof value==='number'||typeof value==='boolean') clean[key]=value;
    }
    return clean;
  });
  return {count:typeof raw.count==='number'?raw.count:results.length,results};
}

export async function createVerificationReceiptPdf(input: {
  reference: string;
  serviceName: string;
  maskedIdentifier: string;
  status: string;
  environment: string;
  amountDueKobo: number;
  amountChargedKobo: number;
  createdAt: string;
  completedAt: string | null;
  isRefundable: boolean;
}): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle('Verify Plus transaction receipt');
  pdf.setSubject('Verification service transaction receipt');
  pdf.setCreator('Verify Plus');
  const page = pdf.addPage([595.28, 841.89]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const green = rgb(0.04, 0.34, 0.17);
  const dark = rgb(0.08, 0.12, 0.10);
  const muted = rgb(0.38, 0.42, 0.39);
  const line = rgb(0.86, 0.89, 0.87);
  const safe = (value: string, max = 110) => value.replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  const money = (kobo: number) => 'NGN ' + (Math.max(0, Number(kobo) || 0) / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const left = 52;
  const right = 543;
  let y = 780;
  page.drawText('VERIFY PLUS', { x: left, y, size: 22, font: bold, color: green });
  page.drawText('VERIFICATION TRANSACTION RECEIPT', { x: left, y: y - 32, size: 11, font: bold, color: dark });
  page.drawText('Platform-generated receipt - not an official identity slip', { x: left, y: y - 50, size: 9, font: regular, color: muted });
  y -= 82;
  page.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness: 1, color: line });
  y -= 36;
  const rows: Array<[string, string]> = [
    ['Reference', safe(input.reference)],
    ['Service', safe(input.serviceName)],
    ['Identifier', safe(input.maskedIdentifier)],
    ['Request status', safe(input.status.toUpperCase())],
    ['Environment', safe(input.environment.toUpperCase())],
    ['Amount due', money(input.amountDueKobo)],
    ['Amount charged', money(input.amountChargedKobo)],
    ['Refund policy', input.isRefundable ? 'Refundable under the applicable service policy' : 'Non-refundable'],
    ['Created', safe(input.createdAt, 60)],
    ['Completed', input.completedAt ? safe(input.completedAt, 60) : 'Not completed'],
  ];
  for (const [label, value] of rows) {
    page.drawText(label, { x: left, y, size: 9, font: regular, color: muted });
    page.drawText(value || '-', { x: 220, y, size: 9, font: bold, color: dark, maxWidth: 320 });
    y -= 30;
    page.drawLine({ start: { x: left, y: y + 14 }, end: { x: right, y: y + 14 }, thickness: 0.5, color: line });
  }
  y -= 18;
  page.drawText('This receipt confirms the platform record shown above. It is not proof of identity and does not replace an official NIN, BVN, CAC, or provider-issued document.', {
    x: left, y, size: 8, font: regular, color: muted, maxWidth: right - left, lineHeight: 12,
  });
  page.drawText('Verify Plus | Keep this reference for support enquiries.', {
    x: left, y: 42, size: 8, font: regular, color: muted,
  });
  return pdf.save();
}

async function createVerificationSummaryPdf(input: {
  reference: string;
  serviceName: string;
  maskedIdentifier: string;
  status: string;
  createdAt: string;
  completedAt: string | null;
  authorizedData: Record<string, unknown>;
}): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle('Verify Plus verification result summary');
  pdf.setSubject('Platform-generated summary of a provider verification result');
  pdf.setCreator('Verify Plus');
  const page = pdf.addPage([595.28, 841.89]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const green = rgb(0.04, 0.34, 0.17);
  const dark = rgb(0.08, 0.12, 0.10);
  const muted = rgb(0.38, 0.42, 0.39);
  const line = rgb(0.86, 0.89, 0.87);
  const safe = (value: unknown, max = 150) => String(value ?? '').replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  const normalize = (key: string) => key.toLowerCase().replace(/[^a-z0-9]/g, '');
  const entries: Array<[string, unknown]> = [];
  const flatten = (value: Record<string, unknown>, depth = 0) => {
    for (const [key, item] of Object.entries(value)) {
      if (item && typeof item === 'object' && !Array.isArray(item) && depth < 3) flatten(item as Record<string, unknown>, depth + 1);
      else entries.push([key, item]);
    }
  };
  flatten(input.authorizedData);
  const findValue = (keys: string[]) => {
    const accepted = new Set(keys.map(normalize));
    for (const [key, value] of entries) {
      if (accepted.has(normalize(key)) && (typeof value === 'string' || typeof value === 'number')) {
        const text = String(value).trim();
        if (text && !/^\[redacted/i.test(text)) return text;
      }
    }
    return '';
  };
  const isNinService = /\bnin\b|national identity|national identification/i.test(input.serviceName);
  const ninKeys = ['nin', 'ninNumber', 'nin_number', 'nationalIdentificationNumber', 'national_identity_number', 'ninNo', 'nin_no', 'idNumber'];
  let fullNin = isNinService ? findValue(ninKeys) : '';
  if (fullNin && !/^\d{11}$/.test(fullNin.replace(/\s/g, ''))) fullNin = '';
  if (fullNin) fullNin = fullNin.replace(/\s/g, '');
  const composedName = [findValue(['firstName', 'firstname', 'givenName']), findValue(['middleName', 'middlename']), findValue(['lastName', 'lastname', 'surname'])].filter(Boolean).join(' ');
  const fullName = findValue(['fullName', 'fullname', 'name', 'applicantName', 'customerFullName', 'surnameAndOtherNames']) || composedName;
  const dateOfBirth = findValue(['dateOfBirth', 'dob', 'birthDate', 'birth_date', 'birthdate']);
  const phone = findValue(['phoneNumber', 'phone', 'mobileNumber', 'mobile', 'telephone', 'phone_number', 'msisdn']);
  const photoKeys = new Set(['photo', 'photograph', 'picture', 'passportPhoto', 'passportPhotograph', 'image', 'photoBase64', 'imageBase64', 'photoDataUrl', 'photo_data', 'passport_photo'].map(normalize));
  let photoBytes: Uint8Array | null = null;
  let photoType: 'jpeg' | 'png' | null = null;
  for (const [key, value] of entries) {
    if (!photoKeys.has(normalize(key)) || typeof value !== 'string' || value.length > 5_500_000) continue;
    const encoded = value.replace(/^data:image\/(?:jpeg|jpg|png);base64,/i, '').trim();
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length < 16) continue;
    try {
      const binary = atob(encoded);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      if (bytes.length > 4_000_000) continue;
      if (bytes.length > 8 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
        photoBytes = bytes; photoType = 'jpeg'; break;
      }
      if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
        photoBytes = bytes; photoType = 'png'; break;
      }
    } catch { /* Ignore invalid/non-image provider values. */ }
  }
  let embeddedPhoto: Awaited<ReturnType<typeof pdf.embedJpg>> | Awaited<ReturnType<typeof pdf.embedPng>> | null = null;
  if (photoBytes && photoType) {
    try { embeddedPhoto = photoType === 'jpeg' ? await pdf.embedJpg(photoBytes) : await pdf.embedPng(photoBytes); }
    catch { embeddedPhoto = null; }
  }
  page.drawText('VERIFY PLUS', { x: 48, y: 785, size: 22, font: bold, color: green });
  page.drawText('VERIFICATION RESULT SUMMARY', { x: 48, y: 755, size: 12, font: bold, color: dark });
  page.drawText('Platform-generated summary — not an official NIN/NIMC or provider-issued slip', { x: 48, y: 737, size: 8.5, font: regular, color: muted });
  if (embeddedPhoto) {
    const dims = embeddedPhoto.scale(Math.min(92 / embeddedPhoto.width, 112 / embeddedPhoto.height));
    page.drawImage(embeddedPhoto, { x: 455, y: 610 + (112 - dims.height), width: dims.width, height: dims.height });
    page.drawText('Provider-supplied photo', { x: 455, y: 600, size: 7, font: regular, color: muted, maxWidth: 92 });
  }
  page.drawLine({ start: { x: 48, y: 715 }, end: { x: 547, y: 715 }, thickness: 1, color: line });
  const rows: Array<[string, string]> = [
    ['Reference', safe(input.reference)],
    ['Service', safe(input.serviceName)],
    ['Full name', safe(fullName) || 'Not present in stored provider result'],
    ['Date of birth', safe(dateOfBirth) || 'Not present in stored provider result'],
  ];
  if (isNinService) rows.push(['NIN (full number)', fullNin || 'Full NIN not present in stored provider result']);
  rows.push(
    ['Phone number', safe(phone) || 'Not present in stored provider result'],
    ['Request status', safe(input.status.toUpperCase())],
    ['Created', safe(input.createdAt, 60)],
    ['Completed', input.completedAt ? safe(input.completedAt, 60) : 'Not recorded'],
  );
  const preferredKeys = new Set([
    ...['fullName','fullname','name','applicantName','customerFullName','surnameAndOtherNames',
      'dateOfBirth','dob','birthDate','birth_date','birthdate','phoneNumber','phone','mobileNumber','mobile',
      'telephone','phone_number','msisdn','nin','ninNumber','nin_number','nationalIdentificationNumber',
      'national_identity_number','ninNo','nin_no','idNumber','photo','photograph','picture','passportPhoto',
      'passportPhotograph','image','photoBase64','imageBase64','photoDataUrl','photo_data','passport_photo'].map(normalize),
  ]);
  const excludedKeys = new Set(['pdfBase64','slipBase64','__providerSlipFileToken','__settlementAmountKobo'].map(normalize));
  for (const [key, value] of entries) {
    const normalized = normalize(key);
    if (preferredKeys.has(normalized) || excludedKeys.has(normalized) || normalized.startsWith('__')) continue;
    if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') continue;
    if (/(base64|dataurl|image|photo|picture|portrait|selfie|binary|document)/i.test(key)) continue;
    rows.push([key.replace(/([A-Z])/g, ' $1').replace(/[_-]+/g, ' ').trim(), typeof value === 'boolean' ? (value ? 'Yes' : 'No') : safe(value)]);
  }
  let y = 687;
  for (const [label, value] of rows.slice(0, 22)) {
    if (y < 105) break;
    page.drawText(safe(label, 42), { x: 48, y, size: 8.5, font: regular, color: muted });
    page.drawText(safe(value, 120) || '—', { x: 205, y, size: 9, font: bold, color: dark, maxWidth: embeddedPhoto && y > 590 ? 235 : 340 });
    y -= 25;
    page.drawLine({ start: { x: 48, y: y + 12 }, end: { x: 547, y: y + 12 }, thickness: 0.4, color: line });
  }
  page.drawText('This summary reflects data stored by Verify Plus. It is not issued by NIMC/Hubbu, is not an identity document, and does not replace the official provider slip. Details and photo appear only when present in the stored provider result.', {
    x: 48, y: 64, size: 8, font: regular, color: muted, maxWidth: 499, lineHeight: 11,
  });
  page.drawText('Verify Plus | Keep the reference for support enquiries.', { x: 48, y: 38, size: 8, font: regular, color: muted });
  return pdf.save();
}
export function joinHubbuEndpoint(baseUrl: string, endpointPath: string): string {
  const parsedBase = new URL(baseUrl);
  if (parsedBase.hostname.toLowerCase() === 'hubbu.com.ng' && (!parsedBase.pathname || parsedBase.pathname === '/')) parsedBase.pathname = '/api/v1';
  const normalizedBase = parsedBase.toString().replace(/\/+$/, '');
  const base = normalizedBase.replace(/\/+$/, '');
  let path = endpointPath.trim();
  if (!path.startsWith('/')) path = `/${path}`;
  const prefix = new URL(normalizedBase).pathname.replace(/\/+$/, '');
  if (prefix && (path === prefix || path.startsWith(prefix + '/'))) path = path.slice(prefix.length) || '/';
  return base + path;
}

function safeHubbuDiagnosticCode(raw: string): string {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return '';
    const record = parsed as Record<string, unknown>;
    for (const key of ['code', 'error_code', 'errorCode']) {
      const value = record[key];
      if ((typeof value === 'string' || typeof value === 'number') && /^[A-Za-z0-9_.-]{1,48}$/.test(String(value))) return String(value);
    }
  } catch { /* Provider may return plain text or HTML. */ }
  return '';
}

export async function fetchHubbuOfficialSlipPdf(
  db: D1Database,
  env: WorkerApiEnv,
  downloadReference: string,
): Promise<{ ok: true; bytes: Uint8Array } | { ok: false; status: number; error: string }> {
  const isFullUrl = /^https:\/\//i.test(downloadReference);
  let fileToken = downloadReference;
  if (isFullUrl) {
    try {
      const suppliedUrl = new URL(downloadReference);
      const suppliedHost = suppliedUrl.hostname.toLowerCase();
      const suppliedPath = suppliedUrl.pathname.replace(/\/+$/, '');
      if (suppliedUrl.protocol !== 'https:' ||
          (suppliedHost !== 'hubbu.com.ng' && !suppliedHost.endsWith('.hubbu.com.ng')) ||
          suppliedUrl.username || suppliedUrl.password || (suppliedUrl.port && suppliedUrl.port !== '443') ||
          suppliedUrl.hash ||
          !['/api/v1/slips/download', '/slips/download'].includes(suppliedPath)) {
        return { ok: false, status: 400, error: 'The saved provider download URL failed security validation.' };
      }
      fileToken = suppliedUrl.searchParams.get('file') || '';
    } catch {
      return { ok: false, status: 400, error: 'The saved provider download URL is invalid.' };
    }
  }
  // Hubbu specifies a Base64url file token, not a standard Base64 string.
  if (!/^[A-Za-z0-9_-]{8,2048}={0,2}$/.test(fileToken)) {
    return { ok: false, status: 400, error: 'The provider slip file token is invalid.' };
  }
  const config = await db.prepare(
    `SELECT provider_name,base_url,environment,api_key_encrypted,auth_header_type,auth_header_name,endpoint_mappings_json,is_enabled FROM api_configurations WHERE LOWER(provider_name) = 'hubbu' AND LOWER(environment) = 'live' AND is_enabled = 1 ORDER BY id DESC LIMIT 1`,
  ).first<Record<string, unknown>>();
  if (!config || Number(config.is_enabled) !== 1 || String(config.environment) !== 'live' ||
      String(config.provider_name || '').toLowerCase() !== 'hubbu') {
    return { ok: false, status: 503, error: 'Official slip retrieval is not connected to the live Hubbu provider.' };
  }
  let base: URL;
  try {
    base = new URL(String(config.base_url || ''));
  } catch {
    return { ok: false, status: 503, error: 'The Hubbu provider base URL is invalid.' };
  }
  const host = base.hostname.toLowerCase();
  if (base.protocol !== 'https:' || (host !== 'hubbu.com.ng' && !host.endsWith('.hubbu.com.ng')) ||
      base.username || base.password || base.search || base.hash || base.pathname.includes('\\') || base.pathname.includes('//')) {
    return { ok: false, status: 503, error: 'The Hubbu provider base URL is not an approved HTTPS origin.' };
  }
  const mappings = parseJsonSafe<Record<string, unknown>>(config.endpoint_mappings_json, {});
  const mapping = mappings['slips.download'] && typeof mappings['slips.download'] === 'object'
    ? mappings['slips.download'] as Record<string, unknown>
    : null;
  const endpointPath = String(mapping?.path || '').trim();
  if (endpointPath !== '/api/v1/slips/download' || String(mapping?.method || 'GET').toUpperCase() !== 'GET') {
    return { ok: false, status: 503, error: 'The documented Hubbu GET slips-download mapping is not configured.' };
  }
  const apiKey = decryptSecretValue(typeof config.api_key_encrypted === 'string' ? config.api_key_encrypted : null, env.ENCRYPTION_KEY);
  if (!apiKey) return { ok: false, status: 503, error: 'The saved Hubbu credential is unavailable to the current Worker.' };
  const authType = String(config.auth_header_type || 'bearer').trim().toLowerCase();
  const rawAuthName = String(config.auth_header_name || 'Authorization').trim();
  const authName = authType === 'x-api-key'
    ? (rawAuthName.toLowerCase() === 'authorization' ? 'X-API-KEY' : rawAuthName)
    : authType === 'api-key'
      ? (rawAuthName.toLowerCase() === 'authorization' ? 'api-key' : rawAuthName)
      : rawAuthName;
  if (!['bearer', 'x-api-key', 'api-key', 'raw', 'custom'].includes(authType) ||
      !/^[!#$%&'*+.^_`|~0-9A-Za-z-]{1,64}$/.test(authName) ||
      /^(host|content-length|cookie|set-cookie|connection|transfer-encoding)$/i.test(authName)) {
    return { ok: false, status: 503, error: 'The configured Hubbu authentication header is invalid.' };
  }
  // Always use the configured documented endpoint and send only its required file token.
  const target = new URL(joinHubbuEndpoint(base.href, endpointPath));
  target.searchParams.set('file', fileToken);
  const headers = new Headers({ Accept: 'application/pdf, application/json' });
  headers.set(authName, authType === 'bearer' ? 'Bearer ' + apiKey : apiKey);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 18000);
  try {
    let response = await fetch(target, { method: 'GET', headers, signal: controller.signal, redirect: 'manual' });
    let contentType = (response.headers.get('content-type') || '').toLowerCase();
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      let redirectHost = 'unknown';
      const location = response.headers.get('location');
      if (location) {
        try {
          const redirectUrl = new URL(location, target);
          redirectHost = redirectUrl.hostname.toLowerCase();
        } catch { /* Never log the raw Location header or its query string. */ }
      }
      console.warn('[hubbu-slip-download] provider redirect', JSON.stringify({
        status: response.status,
        contentType,
        redirectHost,
      }));
      return { ok: false, status: 502, error: 'Hubbu redirected the official slip request. The redirect target must be confirmed before it can be followed safely.' };
    }
    if (!response.ok) {
      let providerCode = '';
      try { providerCode = safeHubbuDiagnosticCode(await response.clone().text()); } catch { providerCode = ''; }
      // URLSearchParams percent-encodes Base64url '=' padding as '%3D'. If Hubbu
      // rejects the encoded token as INVALID_FILE, retry once with literal '='.
      if (response.status === 404 && providerCode === 'INVALID_FILE' && fileToken.includes('=')) {
        const unencodedTarget = new URL(joinHubbuEndpoint(base.href, endpointPath));
        unencodedTarget.search = `file=${fileToken}`;
        response = await fetch(unencodedTarget, { method: 'GET', headers, signal: controller.signal, redirect: 'manual' });
        contentType = (response.headers.get('content-type') || '').toLowerCase();
        if (!response.ok) {
          try { providerCode = safeHubbuDiagnosticCode(await response.clone().text()); } catch { providerCode = ''; }
        }
      }
      if (!response.ok) {
        console.warn('[hubbu-slip-download] provider rejected request', JSON.stringify({
          status: response.status,
          contentType,
          providerCode,
          tokenLength: fileToken.length,
          hasPadding: fileToken.includes('='),
          referenceKind: isFullUrl ? 'download-url' : 'direct-token',
          authType,
          authHeaderName: authName,
        }));
        return {
          ok: false,
          status: response.status === 404 ? 404 : 502,
          error: response.status === 404
            ? 'Hubbu returned HTTP 404' + (providerCode ? ' (' + providerCode + ')' : '') + ' for the saved PDF download link. This does not prove the PDF is unavailable in your Hubbu account; the saved file token or endpoint response may be stale or incorrect. Contact support to refresh the provider link.'
            : 'Hubbu could not retrieve the official PDF (HTTP ' + response.status + (providerCode ? ', ' + providerCode : '') + ').',
        };
      }
    }
    if (!contentType.includes('application/pdf') && !contentType.includes('application/octet-stream')) {
      let providerCode = '';
      try { providerCode = safeHubbuDiagnosticCode(await response.clone().text()); } catch { providerCode = ''; }
      console.warn('[hubbu-slip-download] unexpected success response', JSON.stringify({
        status: response.status,
        contentType,
        providerCode,
      }));
      return { ok: false, status: 502, error: 'Hubbu returned a non-PDF response for the official slip.' };
    }
    const length = Number(response.headers.get('content-length') || 0);
    if (Number.isFinite(length) && length > 14_000_000) {
      return { ok: false, status: 502, error: 'The official PDF exceeds the allowed file size.' };
    }
    const reader = response.body?.getReader();
    if (!reader) return { ok: false, status: 502, error: 'Hubbu returned an empty PDF response.' };
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      total += part.value.byteLength;
      if (total > 14_000_000) {
        await reader.cancel();
        return { ok: false, status: 502, error: 'The official PDF exceeds the allowed file size.' };
      }
      chunks.push(part.value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    if (bytes.length < 8 || bytes[0] !== 0x25 || bytes[1] !== 0x50 || bytes[2] !== 0x44 || bytes[3] !== 0x46 || bytes[4] !== 0x2d) {
      return { ok: false, status: 502, error: 'Hubbu returned an invalid PDF file.' };
    }
    return { ok: true, bytes };
  } catch (error) {
    console.warn('[hubbu-slip-download] request failed', JSON.stringify({
      errorName: error instanceof Error ? error.name : 'UnknownError',
    }));
    return {
      ok: false,
      status: 502,
      error: error instanceof Error && error.name === 'AbortError'
        ? 'Hubbu official PDF retrieval timed out.'
        : 'Unable to reach Hubbu official PDF retrieval.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function handleD1MegadataAndDetailRoutes(
  request: Request,
  env: WorkerApiEnv,
  db: D1Database,
  deps: DetailRouteDeps,
): Promise<Response | null> {
  const { json, getAuthenticatedUser } = deps;
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  // Single verification receipt detail (decrypts authorized_data_encrypted with ENCRYPTION_KEY)
  const verDetailMatch = method === 'GET' ? path.match(/^\/api\/customer\/verifications\/([A-Za-z0-9_-]{4,80})$/) : null;
  if (verDetailMatch) {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);

    const ref = verDetailMatch[1];
    const row = await db
      .prepare(
        `SELECT vr.id, vr.reference, vr.user_id, vs.name AS service_name, vs.code AS service_code,
                vs.category AS service_category, vr.masked_identifier, vr.consent_purpose,
                vr.slip_type, vr.verification_method, vr.is_refundable, vr.status,
                vr.environment, vr.amount_charged_kobo, vr.provider_status, vr.error_message,
                vr.created_at, vr.completed_at, res.authorized_data_encrypted, res.retention_expires_at
         FROM verification_requests vr
         JOIN verification_services vs ON vs.id = vr.service_id
         LEFT JOIN verification_results res ON res.request_id = vr.id
         WHERE vr.reference = ? AND vr.user_id = ?
         LIMIT 1`,
      )
      .bind(ref, user.id)
      .first<Record<string, unknown>>();

    if (!row) return json({ error: 'Verification record not found.' }, 404);

    let authorizedData: Record<string, unknown> | null = null;
    // Sensitive provider results must not be disclosed after their retention window.
    // A missing or invalid expiry is treated as expired (fail closed).
    const retentionExpiry = row.retention_expires_at ? Date.parse(String(row.retention_expires_at)) : Number.NaN;
    const resultWithinRetention = Number.isFinite(retentionExpiry) && retentionExpiry > Date.now();
    if (row.authorized_data_encrypted && resultWithinRetention) {
      const decrypted = decryptSecretValue(String(row.authorized_data_encrypted), env.ENCRYPTION_KEY);
      if (decrypted) {
        authorizedData = parseJsonSafe<Record<string, unknown> | null>(decrypted, null);
        if (authorizedData) {
          delete authorizedData.__settlementAmountKobo;
          delete authorizedData.__providerSlipFileToken;
          delete authorizedData.__providerSlipDownloadUrl;
          delete authorizedData.pdfBase64;
          delete authorizedData.slipBase64;
        }
      }
    }

    return json({
      verification: {
        id: Number(row.id),
        reference: String(row.reference),
        serviceName: String(row.service_name),
        serviceCode: String(row.service_code),
        serviceCategory: String(row.service_category),
        maskedIdentifier: String(row.masked_identifier),
        consentPurpose: String(row.consent_purpose),
        slipType: row.slip_type ? String(row.slip_type) : null,
        verificationMethod: row.verification_method ? String(row.verification_method) : null,
        isRefundable: Boolean(Number(row.is_refundable)),
        status: String(row.status),
        environment: String(row.environment),
        amountChargedKobo: Number(row.amount_charged_kobo),
        providerStatus: row.provider_status ? String(row.provider_status) : null,
        errorMessage: row.error_message ? String(row.error_message) : null,
        retentionExpiresAt: row.retention_expires_at ? String(row.retention_expires_at) : null,
        authorizedData,
        hasResult: authorizedData !== null,
        createdAt: String(row.created_at),
        completedAt: row.completed_at ? String(row.completed_at) : null,
      },
    });
  }

  // Read-only admin settings stored in the reserved api_configurations mapping keys.
  // These routes intentionally do not write defaults into D1.
  const requireAdminPermission = async (permission: string) => {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return { response: json({ error: 'Authentication required.' }, 401), user: null };
    const allowed = Boolean(
      user.admin &&
      (user.admin.roleName === 'Super Admin' || user.admin.permissions.includes(permission)),
    );
    if (!allowed) return { response: json({ error: 'Administrator permission required.' }, 403), user: null };
    return { response: null, user };
  };

  if (method === 'GET' && path === '/api/admin/megadata4u/pricing') {
    const auth = await requireAdminPermission('pricing:manage');
    if (auth.response) return auth.response;
    const row = await db
      .prepare('SELECT endpoint_mappings_json FROM api_configurations ORDER BY id DESC LIMIT 1')
      .first<{ endpoint_mappings_json: string | null }>();
    const mappings = parseJsonSafe<Record<string, unknown>>(row?.endpoint_mappings_json, {});
    const raw = mappings.__virtual_purchase_pricing__;
    const config = raw && typeof raw === 'object' && !Array.isArray(raw)
      ? raw as Record<string, unknown>
      : {};
    const bounded = (key: string, min: number, max: number, fallback = 0) => {
      const n = Number(config[key]);
      return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
    };
    const overrides = (key: string, pattern: RegExp): Record<string, number> => {
      const value = config[key];
      if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
      const result: Record<string, number> = {};
      for (const [name, rawValue] of Object.entries(value as Record<string, unknown>)) {
        const n = Number(rawValue);
        if (pattern.test(name) && Number.isInteger(n) && n >= 100 && n <= 50_000_000) result[name] = n;
      }
      return result;
    };
    return json({
      ok: true,
      pricing: {
        dataGlobalMarkupKobo: Math.round(bounded('dataGlobalMarkupKobo', 0, 500_000)),
        dataGlobalPercent: Math.round(bounded('dataGlobalPercent', -20, 100) * 100) / 100,
        airtimePercent: Math.round(bounded('airtimePercent', -15, 50) * 100) / 100,
        cableGlobalFeeKobo: Math.round(bounded('cableGlobalFeeKobo', 0, 1_000_000)),
        electricityFeeKobo: Math.round(bounded('electricityFeeKobo', 0, 1_000_000)),
        examGlobalMarkupKobo: Math.round(bounded('examGlobalMarkupKobo', 0, 1_000_000)),
        dataPlanOverrides: overrides('dataPlanOverrides', /^(MTN|AIRTEL|GLO|9MOBILE):\d{1,12}$/),
        cablePlanOverrides: overrides('cablePlanOverrides', /^(GOTV|DSTV|STARTIME|STARTIMES):\d{1,12}$/),
        examPriceOverrides: overrides('examPriceOverrides', /^(WAEC|NECO|NABTEB)$/),
        updatedAt: typeof config.updatedAt === 'string' ? config.updatedAt : null,
      },
    });
  }

  if (method === 'GET' && path === '/api/admin/megadata4u/low-balance-alert') {
    const auth = await requireAdminPermission('api_config:manage');
    if (auth.response) return auth.response;
    const row = await db.prepare('SELECT endpoint_mappings_json FROM api_configurations ORDER BY id DESC LIMIT 1').first<{ endpoint_mappings_json: string | null }>();
    const mappings = parseJsonSafe<Record<string, unknown>>(row?.endpoint_mappings_json, {});
    const raw = mappings.__low_balance_alert__;
    const config = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
    const threshold = Number(config.thresholdNaira);
    const cooldown = Number(config.cooldownMinutes);
    const lastBalance = config.lastAlertBalanceNaira;
    return json({ ok: true, config: {
      enabled: typeof config.enabled === 'boolean' ? config.enabled : true,
      thresholdNaira: Number.isFinite(threshold) && threshold >= 0 ? Math.round(threshold * 100) / 100 : 5000,
      cooldownMinutes: Number.isFinite(cooldown) ? Math.min(1440, Math.max(5, Math.round(cooldown))) : 60,
      lastAlertSentAt: typeof config.lastAlertSentAt === 'string' ? config.lastAlertSentAt : null,
      lastAlertBalanceNaira: typeof lastBalance === 'number' && Number.isFinite(lastBalance) ? Math.round(lastBalance * 100) / 100 : null,
    }});
  }

  // PUT /api/admin/megadata4u/pricing
  if (method === 'PUT' && path === '/api/admin/megadata4u/pricing') {
    const auth = await requireAdminPermission('pricing:manage');
    if (auth.response) return auth.response;
    const body = (await request.json().catch(()=>({}))) as Record<string,unknown>;
    const numeric:Record<string,{min:number;max:number}> = {
      dataGlobalMarkupKobo:{min:0,max:500000},dataGlobalPercent:{min:-20,max:100},airtimePercent:{min:-15,max:50},
      cableGlobalFeeKobo:{min:0,max:1000000},electricityFeeKobo:{min:0,max:1000000},examGlobalMarkupKobo:{min:0,max:1000000},
    };
    const pricing:Record<string,unknown> = {};
    for(const [key,bounds] of Object.entries(numeric)){
      const value=Number(body[key]??0);
      if(!Number.isFinite(value)||value<bounds.min||value>bounds.max) return json({ok:false,error:'Invalid value for '+key+'.'},400);
      pricing[key]=Math.round(value*100)/100;
    }
    const validateOverrides=(key:string,pattern:RegExp):Record<string,number>|null=>{
      const raw=body[key]??{}; if(!raw||typeof raw!=='object'||Array.isArray(raw)) return null;
      const result:Record<string,number>={};
      for(const [name,value] of Object.entries(raw as Record<string,unknown>)){
        const amount=Number(value);
        if(!pattern.test(name)||!Number.isInteger(amount)||amount<100||amount>50000000) return null;
        result[name]=amount;
      }
      return result;
    };
    const dataOverrides=validateOverrides('dataPlanOverrides',/^(MTN|AIRTEL|GLO|9MOBILE):\d{1,12}$/);
    const cableOverrides=validateOverrides('cablePlanOverrides',/^(GOTV|DSTV|STARTIME|STARTIMES):\d{1,12}$/);
    const examOverrides=validateOverrides('examPriceOverrides',/^(WAEC|NECO|NABTEB)$/);
    if(!dataOverrides||!cableOverrides||!examOverrides) return json({ok:false,error:'One or more plan price overrides are invalid.'},400);
    Object.assign(pricing,{dataPlanOverrides:dataOverrides,cablePlanOverrides:cableOverrides,examPriceOverrides:examOverrides,updatedAt:new Date().toISOString()});
    const row=await db.prepare('SELECT id,endpoint_mappings_json FROM api_configurations ORDER BY id DESC LIMIT 1').first<{id:number;endpoint_mappings_json:string|null}>();
    if(!row) return json({ok:false,error:'API configuration must be initialized before saving virtual pricing.'},409);
    const mappings=parseJsonSafe<Record<string,unknown>>(row.endpoint_mappings_json,{});
    mappings.__virtual_purchase_pricing__=pricing;
    await db.prepare('UPDATE api_configurations SET endpoint_mappings_json=?,updated_by_admin_id=?,updated_at=? WHERE id=?')
      .bind(JSON.stringify(mappings),auth.user!.admin!.adminId,pricing.updatedAt,row.id).run();
    await db.prepare("INSERT INTO audit_logs (actor_user_id,actor_role,action,resource_type,resource_id,details_redacted,ip_address,created_at) VALUES (?,?,'virtual_purchases_pricing_updated','virtual_pricing','global',?,?,?)")
      .bind(auth.user!.id,auth.user!.admin!.roleName,JSON.stringify({dataGlobalMarkupKobo:pricing.dataGlobalMarkupKobo,dataGlobalPercent:pricing.dataGlobalPercent,airtimePercent:pricing.airtimePercent,cableGlobalFeeKobo:pricing.cableGlobalFeeKobo,electricityFeeKobo:pricing.electricityFeeKobo,examGlobalMarkupKobo:pricing.examGlobalMarkupKobo,dataOverrideCount:dataOverrides?Object.keys(dataOverrides).length:0,cableOverrideCount:Object.keys(cableOverrides).length,examOverrideCount:Object.keys(examOverrides).length}),request.headers.get('cf-connecting-ip')||'',pricing.updatedAt).run();
    return json({ok:true,pricing,message:'Virtual Purchases pricing saved.'});
  }

  // PUT /api/admin/megadata4u/low-balance-alert
  if (method === 'PUT' && path === '/api/admin/megadata4u/low-balance-alert') {
    const auth = await requireAdminPermission('api_config:manage');
    if (auth.response) return auth.response;
    const body=(await request.json().catch(()=>({}))) as {enabled?:boolean;thresholdNaira?:number;cooldownMinutes?:number};
    const enabled=body.enabled; const threshold=Number(body.thresholdNaira); const cooldown=Number(body.cooldownMinutes);
    if(typeof enabled!=='boolean'||!Number.isFinite(threshold)||threshold<0||threshold>100000000||!Number.isInteger(cooldown)||cooldown<5||cooldown>1440) return json({ok:false,error:'Invalid low-balance alert settings.'},400);
    const row=await db.prepare('SELECT id,endpoint_mappings_json FROM api_configurations ORDER BY id DESC LIMIT 1').first<{id:number;endpoint_mappings_json:string|null}>();
    if(!row) return json({ok:false,error:'API configuration must be initialized before saving alert settings.'},409);
    const mappings=parseJsonSafe<Record<string,unknown>>(row.endpoint_mappings_json,{});
    const previous=mappings.__low_balance_alert__&&typeof mappings.__low_balance_alert__==='object'?mappings.__low_balance_alert__ as Record<string,unknown>:{};
    const config={enabled,thresholdNaira:Math.round(threshold*100)/100,cooldownMinutes:cooldown,lastAlertSentAt:typeof previous.lastAlertSentAt==='string'?previous.lastAlertSentAt:null,lastAlertBalanceNaira:typeof previous.lastAlertBalanceNaira==='number'?previous.lastAlertBalanceNaira:null,updatedAt:new Date().toISOString()};
    mappings.__low_balance_alert__=config;
    await db.prepare('UPDATE api_configurations SET endpoint_mappings_json=?,updated_by_admin_id=?,updated_at=? WHERE id=?')
      .bind(JSON.stringify(mappings),auth.user!.admin!.adminId,config.updatedAt,row.id).run();
    await db.prepare("INSERT INTO audit_logs (actor_user_id,actor_role,action,resource_type,resource_id,details_redacted,ip_address,created_at) VALUES (?,?,'provider_low_balance_alert_updated','low_balance_alert','virtual_purchases',?,?,?)")
      .bind(auth.user!.id,auth.user!.admin!.roleName,JSON.stringify({enabled,thresholdNaira:config.thresholdNaira,cooldownMinutes:cooldown}),request.headers.get('cf-connecting-ip')||'',config.updatedAt).run();
    return json({ok:true,config,message:'Low balance in-app warning settings saved.'});
  }

  // POST /api/admin/megadata4u/low-balance-alert/test
  if (method === 'POST' && path === '/api/admin/megadata4u/low-balance-alert/test') {
    const auth = await requireAdminPermission('api_config:manage');
    if (auth.response) return auth.response;
    const now=new Date().toISOString();
    const message='This is a test low-provider-balance alert. Your Verify Plus admin bell notifications are working. Check the Virtual Purchases page for the current provider balance.';
    await db.prepare("INSERT INTO notifications (user_id,title,message,type,is_read,created_at) VALUES (?,'Virtual Purchases Alert Test',?,'info',0,?)")
      .bind(auth.user!.id,message,now).run();
    await db.prepare("INSERT INTO audit_logs (actor_user_id,actor_role,action,resource_type,resource_id,details_redacted,ip_address,created_at) VALUES (?,?,'provider_low_balance_bell_tested','low_balance_alert','virtual_purchases',?,?,?)")
      .bind(auth.user!.id,auth.user!.admin!.roleName,JSON.stringify({created:true,channel:'admin_bell'}),request.headers.get('cf-connecting-ip')||'',now).run();
    return json({ok:true,created:true,message:'Test notification added to your admin bell.'});
  }

  // GET /api/admin/megadata4u/catalog — read-only live account and service catalog.
  if (method === 'GET' && path === '/api/admin/megadata4u/catalog') {
    const auth = await requireAdminPermission('api_config:manage');
    if (auth.response) return auth.response;
    const accountPath = (env.MEGADATA4U_ACCOUNT_ENDPOINT || '/api/user/').trim();
    const [accountRes, networkRes] = await Promise.all([callMegadata4u(env,accountPath),callMegadata4u(env,'/api/network/')]);
    if (!accountRes.ok && !networkRes.ok) return json({ok:false,message:accountRes.error||networkRes.error||'Unable to fetch provider catalog.'},502);
    const accountRaw=accountRes.data||{}; const network=networkRes.data||{};
    const cable=accountRaw.Cableplan&&typeof accountRaw.Cableplan==='object'?accountRaw.Cableplan as Record<string,unknown>:{};
    const exam=accountRaw.Exam&&typeof accountRaw.Exam==='object'?accountRaw.Exam as Record<string,unknown>:{};
    const plans=(raw:unknown)=>Array.isArray(raw)?raw.map(item=>{
      if(!item||typeof item!=='object') return null; const x=item as Record<string,unknown>;
      const id=Number(x.dataplan_id??x.id); const price=Number(x.plan_amount); if(!Number.isFinite(id)||id<=0||!Number.isFinite(price)||price<=0) return null;
      return {id,dataplan_id:String(x.dataplan_id??x.id),network:Number(x.network||0),plan_type:String(x.plan_type||''),plan_network:String(x.plan_network||''),month_validate:String(x.month_validate||''),plan:String(x.plan||''),plan_amount:String(x.plan_amount||price),priceNaira:price,priceKobo:Math.round(price*100)};
    }).filter(Boolean):[];
    const cablePlans=(raw:unknown)=>Array.isArray(raw)?raw.map(item=>{
      if(!item||typeof item!=='object') return null; const x=item as Record<string,unknown>;
      const id=Number(x.cableplan_id??x.id); const price=Number(x.plan_amount); if(!Number.isFinite(id)||id<=0||!Number.isFinite(price)||price<=0) return null;
      return {id,cableplan_id:String(x.cableplan_id??x.id),cable:String(x.cable||''),package:String(x.package||''),plan_amount:String(x.plan_amount||price),priceNaira:price,priceKobo:Math.round(price*100)};
    }).filter(Boolean):[];
    const balance=Number(accountRaw.wallet_balance??accountRaw.balance??accountRaw.account_balance??0);
    const userNode=accountRaw.user&&typeof accountRaw.user==='object'?accountRaw.user as Record<string,unknown>:accountRaw;
    const row=await db.prepare('SELECT endpoint_mappings_json FROM api_configurations ORDER BY id DESC LIMIT 1').first<{endpoint_mappings_json:string|null}>();
    const mappings=parseJsonSafe<Record<string,unknown>>(row?.endpoint_mappings_json,{});
    const pricing=parseJsonSafe<Record<string,unknown>>(mappings.__virtual_purchase_pricing__,{});
    return json({ok:true,account:{username:userNode.username||null,fullName:userNode.FullName||userNode.full_name||null,email:userNode.email||null,phone:userNode.Phone||userNode.phone||null,userType:userNode.user_type||null,walletBalance:Number.isFinite(balance)?balance:0,accountBalance:Number.isFinite(balance)?balance:0,bonusBalance:Number(userNode.bonus_balance||0),emailVerified:Boolean(userNode.email_verify),accountVerified:Boolean(userNode.verify)},
      dataPlans:{MTN:plans(network.MTN_PLAN),AIRTEL:plans(network.AIRTEL_PLAN),GLO:plans(network.GLO_PLAN),'9MOBILE':plans(network['9MOBILE_PLAN'])},
      cablePlans:{GOTV:cablePlans(cable.GOTVPLAN),DSTV:cablePlans(cable.DSTVPLAN),STARTIMES:cablePlans(cable.STARTIMEPLAN)},
      examPrices:Object.fromEntries(Object.entries(exam).flatMap(([key,value])=>{const amount=Number((value as Record<string,unknown>|null)?.amount);return Number.isFinite(amount)&&amount>0?[[key,{amount,priceKobo:Math.round(amount*100)}]]:[]})),
      airtimePercentages:accountRaw.topuppercentage&&typeof accountRaw.topuppercentage==='object'?accountRaw.topuppercentage:null,pricing});
  }

  // GET /api/admin/megadata4u/history
  if (method === 'GET' && path === '/api/admin/megadata4u/history') {
    const auth = await requireAdminPermission('api_config:manage');
    if (auth.response) return auth.response;
    const type=(url.searchParams.get('type')||'topup').toLowerCase();
    const paths:Record<string,string>={data:'/api/data/',topup:'/api/topup/',billpayment:'/api/billpayment/',cablesub:'/api/cablesub/',epin:'/api/epin/'};
    if(!paths[type]) return json({ok:false,message:'type must be data, topup, billpayment, cablesub or epin.'},400);
    const result=await callMegadata4u(env,paths[type]);
    if(!result.ok) return json({ok:false,message:result.error||'Unable to load provider transaction history.',providerHttpStatus:result.status},502);
    const sanitized=safeMegadataRows(result.data);
    return json({ok:true,type,count:sanitized.count,transactions:sanitized.results});
  }

  // Megadata4u Admin Status & Test Connection (strictly reads secret MEGADATA4U_API_TOKEN)
  if (method === 'GET' && path === '/api/admin/megadata4u/status') {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);
    if (!user.admin) return json({ error: 'Administrator permission required.' }, 403);

    const token = (env.MEGADATA4U_API_TOKEN || '').trim();
    const baseUrl = (env.MEGADATA4U_API_BASE_URL || 'https://megadata4u.com').trim().replace(/\/+$/, '');
    const authScheme = (env.MEGADATA4U_AUTH_SCHEME || 'Token').trim();
    const accountPath = (env.MEGADATA4U_ACCOUNT_ENDPOINT || '/api/user/').trim();
    const validBaseUrl = /^https:\/\/([a-z0-9-]+\.)*megadata4u\.com$/i.test(baseUrl);
    const configured = Boolean(token);

    return json({
      ok: true,
      provider: 'Megadata4u',
      configured,
      keyEnvName: 'MEGADATA4U_API_TOKEN',
      keyLast4: configured ? token.slice(-4) : null,
      baseUrl,
      baseUrlValid: validBaseUrl,
      baseUrlError: validBaseUrl ? null : 'MEGADATA4U_API_BASE_URL must be an HTTPS megadata4u.com origin.',
      authScheme,
      environment: env.MEGADATA4U_ENVIRONMENT || 'live',
      accountEndpointConfigured: accountPath.startsWith('/'),
      accountEndpointPath: accountPath,
      // Provider credentials alone do not make purchases safe: native VTU purchase, idempotency and reconciliation routes are not yet ported.
      purchasesEnabled: false,
      connectionStatus: configured && validBaseUrl ? 'configured_not_verified' : 'not_configured',
    });
  }

  if (method === 'POST' && path === '/api/admin/megadata4u/test-connection') {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);
    if (!user.admin) return json({ error: 'Administrator permission required.' }, 403);
    // This specific probe is limited to a read-only account GET. It does not place
    // purchases or change provider/customer balances. Other provider probes remain gated.
    const token = (env.MEGADATA4U_API_TOKEN || '').trim();
    const baseUrl = (env.MEGADATA4U_API_BASE_URL || 'https://megadata4u.com').trim().replace(/\/+$/, '');
    const authScheme = (env.MEGADATA4U_AUTH_SCHEME || 'Token').trim();
    const accountPath = (env.MEGADATA4U_ACCOUNT_ENDPOINT || '/api/user/').trim();
    if (!token || !/^https:\/\/([a-z0-9-]+\.)*megadata4u\.com$/i.test(baseUrl)) {
      return json({ ok: false, error: 'MEGADATA4U_API_TOKEN or valid MEGADATA4U_API_BASE_URL is not configured.' }, 503);
    }
    if (!['Token', 'Bearer'].includes(authScheme) ||
        !accountPath.startsWith('/') || accountPath.startsWith('//') ||
        accountPath.includes('..') || accountPath.includes('?') ||
        accountPath.includes('#') || accountPath.includes('\\')) {
      return json({ ok: false, error: 'MEGADATA4U auth scheme or account endpoint is invalid.' }, 503);
    }

    const res = await fetch(`${baseUrl}${accountPath}`, {
      method: 'GET',
      headers: { Authorization: `${authScheme} ${token}`, Accept: 'application/json' },
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return json({ ok: false, status: res.status, error: 'Megadata4u rejected the connection check.' }, 502);
    }
    // Persist the successful read-only probe so Production Release Check can verify
    // the same result the admin UI reports. Never record a test as passed if audit
    // persistence fails, otherwise release readiness could silently become stale.
    try {
      await db.prepare(
        'INSERT INTO audit_logs(actor_user_id,actor_role,action,resource_type,resource_id,details_redacted,created_at) VALUES(?,?,?,?,?,?,?)'
      ).bind(
        user.id,
        user.admin?.roleName || 'admin',
        'megadata4u_connection_tested',
        'provider',
        'megadata4u',
        JSON.stringify({ connected: true, providerHttpStatus: res.status }),
        new Date().toISOString(),
      ).run();
    } catch {
      return json({ ok: false, error: 'Megadata4u connected, but the verification result could not be recorded. Please retry or contact support.' }, 500);
    }
    return json({ ok: true, status: res.status, message: 'Connected to Megadata4u successfully.', account: { username: data.username || null, walletBalance: data.wallet_balance ?? data.balance ?? null } });
  }

  // Customer VTU order history directly from D1
  if (method === 'GET' && path === '/api/customer/vtu/history') {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);
    const rows = await db
      .prepare(
        `SELECT id, reference, type, category, amount_kobo, status, description, metadata_json, created_at
         FROM wallet_transactions
         WHERE user_id = ? AND category IN ('vtu_purchase', 'vtu_refund')
         ORDER BY created_at DESC LIMIT 100`,
      )
      .bind(user.id)
      .all<Record<string, unknown>>();
    return json({
      orders: rows.results.map((r) => ({
        id: Number(r.id),
        reference: String(r.reference),
        type: String(r.type),
        amountKobo: Number(r.amount_kobo),
        status: String(r.status),
        description: String(r.description),
        metadata: parseJsonSafe(r.metadata_json, {}),
        createdAt: String(r.created_at),
      })),
    });
  }

  // NIN Modification live pricing catalog directly from D1.
  // Match the Express requireAuth contract before reading any customer catalog data.
  if (method === 'GET' && path === '/api/customer/nin-modification/catalog') {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);

    const row = await db
      .prepare('SELECT endpoint_mappings_json FROM api_configurations ORDER BY id DESC LIMIT 1')
      .first<{ endpoint_mappings_json: string | null }>();
    const mappings = parseJsonSafe<Record<string, unknown>>(row?.endpoint_mappings_json, {});
    const defaults: Record<string, number> = {
      dob: 3330000, name: 550000, phone: 550000, address: 550000,
      name_dob: 3870000, dob_phone: 3870000, dob_address: 3870000,
      name_phone: 840000, name_address: 840000, address_phone: 840000, gender: 1500000,
      dob_gap_6_9: 7500000, dob_gap_10_15: 8500000, dob_gap_16_20: 10500000,
      dob_gap_21_25: 11500000, dob_gap_26_30: 12500000, dob_gap_31_35: 15500000,
      attestation_form: 1800000, delink_dob: 5300000, delink_name: 1800000,
      delink_phone: 1800000, delink_address: 1800000, delink_email: 700000, recover_email: 450000,
    };
    const pricing = parseJsonSafe<{ pricesKobo?: Record<string, number>; affidavitAssistanceFeeKobo?: number; updatedAt?: string }>(
      mappings.__nin_mod_pricing__,
      {},
    );
    const pricesKobo = { ...defaults };
    for (const [key, value] of Object.entries(pricing.pricesKobo || {})) {
      if (Object.prototype.hasOwnProperty.call(pricesKobo, key) && Number.isInteger(Number(value)) && Number(value) >= 100 && Number(value) <= 100000000) pricesKobo[key] = Number(value);
    }
    const fee = Number(pricing.affidavitAssistanceFeeKobo);
    return json({
      ok: true,
      pricesKobo,
      affidavitAssistanceFeeKobo: Number.isInteger(fee) && fee >= 0 && fee <= 50000000 ? fee : 200000,
      updatedAt: pricing.updatedAt || null,
    });
  }

  // Settle a provider-confirmed live verification without repeating the provider request.
  const reconcileMatch = method === 'POST' ? path.match(/^\/api\/customer\/verifications\/([A-Za-z0-9_-]{4,80})\/reconcile$/) : null;
  if (reconcileMatch) {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);
    if (!(await consumeProviderStatusLimit(db, `provider-status:user:${user.id}`, 10))) {
      return json({ error: 'Too many provider status checks. Please wait before trying again.' }, 429);
    }
    const reference = reconcileMatch[1];
    const row = await db.prepare(
      "SELECT vr.id, vr.reference, vr.status, vr.environment, vr.provider_status, vr.provider_reference, vr.amount_due_kobo, vr.idempotency_key, vr.wallet_transaction_id, vr.created_at, res.authorized_data_encrypted, res.retention_expires_at, w.id AS wallet_id, vs.name AS service_name, vs.authorized_fields_json, vs.provider_operation " +
      "FROM verification_requests vr JOIN verification_services vs ON vs.id = vr.service_id " +
      "LEFT JOIN verification_results res ON res.request_id = vr.id AND res.user_id = vr.user_id " +
      "JOIN wallets w ON w.user_id = vr.user_id WHERE vr.reference = ? AND vr.user_id = ? LIMIT 1"
    ).bind(reference, user.id).first<Record<string, unknown>>();
    if (!row) return json({ error: 'Verification record not found.' }, 404);
    if (String(row.status) === 'succeeded' && row.wallet_transaction_id) {
      return json({ ok: true, duplicate: true, reference, status: 'succeeded', charged: true });
    }
    if (String(row.status) === 'processing') {
      const createdAt = Date.parse(String(row.created_at || ''));
      if (Number.isFinite(createdAt) && Date.now() - createdAt < 90_000) {
        return json({ status: 'processing', error: 'This verification is still running. Wait a little, then check its status again.' }, 409);
      }
      await db.prepare(
        "UPDATE verification_requests SET status = 'needs_reconciliation', provider_status = COALESCE(provider_status, 'UNKNOWN_AFTER_WORKER_INTERRUPTION'), error_code = 'REQUEST_INTERRUPTED_STATUS_UNKNOWN', error_message = 'The request stopped before its final result was saved. Check the provider status; do not submit it again.' WHERE id = ? AND user_id = ? AND status = 'processing'",
      ).bind(Number(row.id), user.id).run();
      row.status = 'needs_reconciliation';
      row.provider_status = row.provider_status || 'UNKNOWN_AFTER_WORKER_INTERRUPTION';
    }
    if (String(row.status) === 'needs_reconciliation' &&
        String(row.provider_status) !== 'VERIFIED_AWAITING_SETTLEMENT' &&
        String(row.environment) === 'live') {
      if (!row.idempotency_key) return json({ error: 'This request has no safe settlement key. Administrator review is required before checking or charging it.' }, 409);
      const config = await db.prepare(
        'SELECT provider_name, base_url, api_key_encrypted, auth_header_type, auth_header_name, endpoint_mappings_json, timeout_ms, is_enabled FROM api_configurations ORDER BY id DESC LIMIT 1',
      ).first<Record<string, unknown>>();
      const providerKey = config?.api_key_encrypted
        ? decryptSecretValue(String(config.api_key_encrypted), env.ENCRYPTION_KEY)
        : null;
      let providerBase: URL | null = null;
      try {
        const candidate = new URL(String(config?.base_url || ''));
        const host = candidate.hostname.toLowerCase().replace(/^\[|\]$/g, '');
        const privateHost = host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0' ||
          host === '::1' || host.includes(':') || host.endsWith('.local') || host.endsWith('.internal') ||
          /^(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|198\.(18|19)\.|224\.|240\.)/.test(host);
        if (candidate.protocol === 'https:' && !candidate.username && !candidate.password && !candidate.search && !candidate.hash && !candidate.pathname.includes('\\') && !candidate.pathname.includes('//') && !decodeURIComponent(candidate.pathname).split('/').some((part) => part === '.' || part === '..') && !privateHost) providerBase = candidate;
      } catch { providerBase = null; }
      if (!config || Number(config.is_enabled) !== 1 || !providerKey || !providerBase) {
        return json({ error: 'The live provider is not configured for status checks. No new verification request or wallet charge was made.' }, 503);
      }
      const mappings = parseJsonSafe<Record<string, { path?: string; method?: string }>>(config.endpoint_mappings_json, {});
      const operationStatusKey = String(row.provider_operation || '').trim() + '.status';
      const statusMapping = mappings[operationStatusKey] || mappings['verification.status'] || mappings['nin.status'] ||
        mappings['nin.check_status'] || mappings['transaction.status'];
      const statusPath = statusMapping?.path?.trim() || '';
      if (!statusPath.startsWith('/') || statusPath.startsWith('//') || statusPath.includes('://') || statusPath.includes('\\') || statusPath.includes('..') || /[\r\n]/.test(statusPath) || statusPath.length > 200) {
        return json({ error: 'The administrator has not configured the provider status-check endpoint. The original request was not resubmitted and no charge was made.' }, 503);
      }
      const statusMethod = statusMapping?.method === 'GET' ? 'GET' : 'POST';
      const statusReference = String(row.provider_reference || reference);
      const statusPayload = { reference: statusReference, transaction_id: statusReference, operation: String(row.provider_operation || '') };
      const statusUrl = joinHubbuEndpoint(providerBase.toString(), statusPath);
      const headers: Record<string, string> = { Accept: 'application/json', 'Content-Type': 'application/json' };
      const authType = String(config.auth_header_type || 'bearer').trim().toLowerCase();
      const authName = String(config.auth_header_name || 'Authorization').trim();
      if(!['bearer','x-api-key','api-key','raw'].includes(authType)||! /^[!#$%&'*+.^_`|~0-9A-Za-z-]{1,64}$/.test(authName)||/^(host|content-length|cookie|set-cookie|connection|transfer-encoding)$/i.test(authName)){
        return json({error:'The configured provider authentication header is invalid. No status request was sent and no charge was made.'},503);
      }
      headers[authType === 'x-api-key' ? (authName === 'Authorization' ? 'X-API-KEY' : authName) :
        authType === 'api-key' ? (authName === 'Authorization' ? 'api-key' : authName) : authName] =
        authType === 'bearer' ? 'Bearer ' + providerKey : providerKey;
      const controller = new AbortController();
      const timeoutMs = Math.max(3000, Math.min(30000, Number(config.timeout_ms) || 15000));
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      let statusResponse: Response;
      let statusBody: Record<string, unknown>;
      try {
        const target = statusMethod === 'GET'
          ? statusUrl + (statusUrl.includes('?') ? '&' : '?') + new URLSearchParams(statusPayload).toString()
          : statusUrl;
        statusResponse = await fetch(target, {
          method: statusMethod, headers,
          body: statusMethod === 'POST' ? JSON.stringify(statusPayload) : undefined,
          signal: controller.signal, redirect: 'error',
        });
        const raw = await statusResponse.text();
        if(raw.length>1024*1024)throw new Error('Provider status response exceeded the allowed size.');
        const parsed: unknown = raw ? JSON.parse(raw) : {};
        statusBody = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
      } catch {
        await db.prepare(
          "UPDATE verification_requests SET provider_status = 'STATUS_CHECK_UNAVAILABLE', error_message = 'Provider status could not be confirmed. Retry the status check later; the original request was not resubmitted and no wallet charge was made.' WHERE id = ? AND user_id = ?",
        ).bind(Number(row.id), user.id).run();
        return json({ status: 'needs_reconciliation', charged: false, error: 'Provider status could not be confirmed. Retry the status check later; no new request was submitted.' }, 202);
      } finally { clearTimeout(timer); }

      const data = statusBody.data && typeof statusBody.data === 'object' ? statusBody.data as Record<string, unknown> : {};
      const nested = data.result && typeof data.result === 'object' ? data.result as Record<string, unknown> : {};
      const statusValues = [statusBody.status, data.status, nested.status, statusBody.verification_status, data.verification_status, nested.verification_status]
        .map(value => String(value ?? '').trim().toLowerCase());
      const hasFailureStatus = statusValues.some(value => ['failed', 'failure', 'rejected', 'declined', 'not_verified', 'false', 'error'].includes(value));
      const hasPendingStatus = statusValues.some(value => ['pending', 'processing', 'queued', 'submitted', 'accepted', 'in_progress'].includes(value));
      const explicitFalse = statusBody.success === false || data.success === false || nested.success === false;
      const explicitTrue = statusBody.success === true || data.success === true || nested.success === true;
      const failed = hasFailureStatus || (explicitFalse && !hasPendingStatus);
      const successful = statusResponse.ok && !hasFailureStatus && !hasPendingStatus &&
        (statusValues.some(value => ['success', 'successful', 'succeeded', 'verified', 'complete', 'completed', 'true', 'ok'].includes(value)) || explicitTrue);
      if (failed) {
        if (row.wallet_transaction_id) {
          return json({ error: 'Provider failure was reported for a previously charged request. Automatic refund is disabled until the original ledger is reviewed.', status: 'needs_reconciliation', charged: true }, 409);
        }
        await db.prepare(
          "UPDATE verification_requests SET status = 'failed', provider_status = 'PROVIDER_FAILED', error_code = 'PROVIDER_CONFIRMED_FAILURE', error_message = 'The provider confirmed that this verification failed. Your wallet was not charged.', completed_at = ? WHERE id = ? AND user_id = ?",
        ).bind(new Date().toISOString(), Number(row.id), user.id).run();
        return json({ status: 'failed', charged: false, message: 'The provider confirmed that this verification failed. Your wallet was not charged.' }, 200);
      }
      if (!successful) {
        await db.prepare(
          "UPDATE verification_requests SET provider_status = ?, error_message = ? WHERE id = ? AND user_id = ?",
        ).bind(statusResponse.ok ? 'PROVIDER_STATUS_PENDING' : 'PROVIDER_STATUS_UNAVAILABLE',
          'The provider has not confirmed a final result. Check again later; no duplicate verification was submitted.',
          Number(row.id), user.id).run();
        return json({ status: 'needs_reconciliation', charged: false, providerStatus: statusResponse.ok ? 'PROVIDER_STATUS_PENDING' : 'PROVIDER_STATUS_UNAVAILABLE', message: 'The provider has not confirmed a final result. Check again later.' }, 202);
      }
      const amountDue = Number(row.amount_due_kobo);
      if (!Number.isSafeInteger(amountDue) || amountDue <= 0) {
        return json({ error: 'Provider success is confirmed, but the original service price snapshot is unavailable. No wallet charge was made; administrator review is required.' }, 409);
      }
      const allowed = parseJsonSafe<unknown[]>(row.authorized_fields_json, []);
      const authorized: Record<string, string | boolean> = { verificationStatus: 'VERIFIED' };
      const aliases: Record<string, string[]> = {
        fullName: ['fullName', 'full_name', 'name'], dateOfBirth: ['dateOfBirth', 'date_of_birth', 'dob'],
        gender: ['gender'], phoneMasked: ['phoneMasked', 'phone_masked'], enrollmentBank: ['enrollmentBank', 'enrollment_bank', 'bank'],
        fullNameMatch: ['fullNameMatch', 'full_name_match'], dobMatch: ['dobMatch', 'dob_match'],
        companyName: ['companyName', 'company_name'], rcNumber: ['rcNumber', 'rc_number'],
        registrationStatus: ['registrationStatus', 'registration_status'], companyType: ['companyType', 'company_type'],
        requestStatus: ['requestStatus', 'request_status'], trackingNote: ['trackingNote', 'tracking_note', 'message'],
        modificationField: ['modificationField', 'modification_field'], validationType: ['validationType', 'validation_type'],
        maskedId: ['maskedId', 'masked_id'],
      };
      const roots = [statusBody, data, nested];
      for (const key of allowed.filter((value): value is string => typeof value === 'string')) {
        const candidates = aliases[key] || [key];
        for (const root of roots) {
          const found = candidates.find(candidate => root[candidate] !== undefined && root[candidate] !== null);
          if (found) {
            const value = root[found];
            if (typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number') authorized[key] = typeof value === 'number' ? String(value) : value;
            break;
          }
        }
      }
      const encryptedResult = encryptSecretValue(JSON.stringify({ ...authorized, __settlementAmountKobo: amountDue }), env.ENCRYPTION_KEY);
      if (!encryptedResult) return json({ error: 'Provider success is confirmed, but the result could not be encrypted. No wallet charge was made.' }, 503);
      const retentionExpiry = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      await db.batch([
        db.prepare("INSERT INTO verification_results (request_id, user_id, summary_status, authorized_data_encrypted, retention_expires_at) VALUES (?, ?, 'VERIFIED', ?, ?) ON CONFLICT(request_id) DO UPDATE SET summary_status = 'VERIFIED', authorized_data_encrypted = excluded.authorized_data_encrypted, retention_expires_at = excluded.retention_expires_at")
          .bind(Number(row.id), user.id, encryptedResult, retentionExpiry),
        db.prepare("UPDATE verification_requests SET status = 'needs_reconciliation', provider_status = 'VERIFIED_AWAITING_SETTLEMENT', error_code = 'WALLET_SETTLEMENT_PENDING', error_message = 'Provider success was confirmed by status check. Wallet settlement is pending.' WHERE id = ? AND user_id = ? AND status = 'needs_reconciliation'")
          .bind(Number(row.id), user.id),
      ]);
      row.provider_status = 'VERIFIED_AWAITING_SETTLEMENT';
      row.authorized_data_encrypted = encryptedResult;
      row.retention_expires_at = retentionExpiry;
    }

    if (String(row.status) !== 'needs_reconciliation' ||
        String(row.provider_status) !== 'VERIFIED_AWAITING_SETTLEMENT' ||
        String(row.environment) !== 'live' ||
        !row.idempotency_key) {
      return json({ error: 'This request is not eligible for live verification settlement. No provider request was made.' }, 409);
    }
    const expiry = row.retention_expires_at ? Date.parse(String(row.retention_expires_at)) : Number.NaN;
    if (!Number.isFinite(expiry) || expiry <= Date.now()) {
      return json({ error: 'The stored verification result is outside the permitted retention period.' }, 410);
    }
    const encrypted = typeof row.authorized_data_encrypted === 'string' ? row.authorized_data_encrypted : '';
    const decrypted = encrypted ? decryptSecretValue(encrypted, env.ENCRYPTION_KEY) : null;
    if (!decrypted) return json({ error: 'The confirmed result cannot be decrypted safely. No wallet charge was made.' }, 503);
    let resultData: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(decrypted);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('invalid result');
      resultData = parsed as Record<string, unknown>;
    } catch {
      return json({ error: 'The stored verification result is invalid. No wallet charge was made.' }, 503);
    }
    const amountKobo = Number(resultData.__settlementAmountKobo);
    if (!Number.isSafeInteger(amountKobo) || amountKobo <= 0 || amountKobo > 100_000_000) {
      return json({ error: 'The confirmed settlement amount is invalid. No wallet charge was made.' }, 503);
    }
    const idempotencyKey = 'debit:' + String(row.idempotency_key);
    const existingLedger = await db.prepare(
      'SELECT id FROM wallet_transactions WHERE idempotency_key = ? LIMIT 1'
    ).bind(idempotencyKey).first<{ id: number }>();
    if (existingLedger) {
      return json({ error: 'A wallet ledger entry already exists but the verification status needs reconciliation. Contact support; no second debit was made.' }, 409);
    }
    const now = new Date().toISOString();
    const walletId = Number(row.wallet_id);
    const settlement = await db.batch([
      db.prepare(
        "UPDATE wallets SET balance_kobo = balance_kobo - ?, total_spent_kobo = total_spent_kobo + ?, version = version + 1, updated_at = ? " +
        "WHERE id = ? AND balance_kobo >= ? " +
        "AND EXISTS (SELECT 1 FROM verification_requests WHERE id = ? AND user_id = ? AND status = 'needs_reconciliation' AND provider_status = 'VERIFIED_AWAITING_SETTLEMENT' AND environment = 'live' AND wallet_transaction_id IS NULL) " +
        "AND NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)"
      ).bind(amountKobo, amountKobo, now, walletId, amountKobo, Number(row.id), user.id, idempotencyKey),
      db.prepare(
        "INSERT INTO wallet_transactions (wallet_id, user_id, reference, idempotency_key, type, category, amount_kobo, balance_before_kobo, balance_after_kobo, status, description, metadata_json, created_at) " +
        "SELECT id, ?, ?, ?, 'debit', 'verification', ?, balance_kobo + ?, balance_kobo, 'completed', ?, ?, ? " +
        "FROM wallets WHERE id = ? AND changes() > 0"
      ).bind(user.id, generateReference('WAL'), idempotencyKey, amountKobo, amountKobo,
        String(row.service_name) + ' (' + reference + ')',
        JSON.stringify({ verificationReference: reference, settlement: 'confirmed-live-provider-result' }), now, walletId),
      db.prepare(
        "UPDATE verification_requests SET status = 'succeeded', provider_status = 'VERIFIED', wallet_transaction_id = (SELECT id FROM wallet_transactions WHERE idempotency_key = ?), " +
        "amount_charged_kobo = ?, error_code = NULL, error_message = NULL, completed_at = ? " +
        "WHERE id = ? AND user_id = ? AND status = 'needs_reconciliation' AND changes() > 0 " +
        "AND EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)"
      ).bind(idempotencyKey, amountKobo, now, Number(row.id), user.id, idempotencyKey),
      db.prepare(
        "INSERT INTO notifications (user_id, title, message, type, is_read, created_at) " +
        "SELECT ?, 'Verification Completed', ?, 'success', 0, ? WHERE changes() > 0"
      ).bind(user.id, 'Your confirmed verification ' + reference + ' has been settled successfully.', now),
    ]);
    if ((settlement[0]?.meta.changes || 0) > 0 && (settlement[1]?.meta.changes || 0) > 0 && (settlement[2]?.meta.changes || 0) > 0) {
      return json({ ok: true, reference, status: 'succeeded', charged: true, amountChargedKobo: amountKobo });
    }
    const current = await db.prepare(
      'SELECT status, wallet_transaction_id FROM verification_requests WHERE id = ? AND user_id = ? LIMIT 1'
    ).bind(Number(row.id), user.id).first<{ status: string; wallet_transaction_id: number | null }>();
    if (current?.status === 'succeeded' && current.wallet_transaction_id) {
      return json({ ok: true, duplicate: true, reference, status: 'succeeded', charged: true });
    }
    const wallet = await db.prepare('SELECT balance_kobo FROM wallets WHERE id = ? LIMIT 1')
      .bind(walletId).first<{ balance_kobo: number }>();
    if (Number(wallet?.balance_kobo || 0) < amountKobo) {
      return json({ error: 'Insufficient wallet balance to settle the already-confirmed verification. Add funds and retry; the provider will not be called again.', code: 'INSUFFICIENT_BALANCE', charged: false }, 402);
    }
    return json({ error: 'Settlement was not completed safely. No provider request was repeated; contact support before retrying.', code: 'SETTLEMENT_RECONCILIATION_REQUIRED' }, 409);
  }

  // Administrator verification details: owner-scoped for customers, permission-scoped for administrators.
  const adminVerificationDetailMatch = method === 'GET' ? path.match(/^\/api\/admin\/verifications\/([A-Za-z0-9_-]{4,80})$/) : null;
  if (adminVerificationDetailMatch) {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);
    if (!user.admin || !user.admin.permissions.includes('verifications:read')) return json({ error: 'Administrator verification permission required.' }, 403);
    const reference = adminVerificationDetailMatch[1];
    const row = await db.prepare(`
      SELECT vr.reference, vr.status, vr.environment, vr.masked_identifier, vr.consent_purpose,
             vr.slip_type, vr.verification_method, vr.is_refundable, vr.amount_due_kobo,
             vr.amount_charged_kobo, vr.provider_status, vr.provider_reference, vr.error_code,
             vr.error_message, vr.created_at, vr.completed_at, vs.name AS service_name,
             vs.code AS service_code, vs.category AS service_category, u.email AS customer_email,
             u.full_name AS customer_name, res.authorized_data_encrypted, res.retention_expires_at
      FROM verification_requests vr
      JOIN verification_services vs ON vs.id = vr.service_id
      JOIN users u ON u.id = vr.user_id
      LEFT JOIN verification_results res ON res.request_id = vr.id AND res.user_id = vr.user_id
      WHERE vr.reference = ? LIMIT 1
    `).bind(reference).first<Record<string, unknown>>();
    if (!row) return json({ error: 'Verification record not found.' }, 404);
    let result: Record<string, unknown> | null = null;
    // Expose only boolean slip metadata to administrators; never return the provider token or URL.
    let hasProviderSlipReference = false;
    let hasStoredProviderPdf = false;
    let providerSlipTokenLength = 0;
    let providerSlipTokenFormat: 'base64url' | 'standard-base64' | 'other' | 'unknown' = 'unknown';
    let providerSlipReferenceKind: 'direct-token' | 'download-url' | 'unknown' = 'unknown';
    const expiry = row.retention_expires_at ? Date.parse(String(row.retention_expires_at)) : Number.NaN;
    const withinRetention = Number.isFinite(expiry) && expiry > Date.now();
    const encrypted = typeof row.authorized_data_encrypted === 'string' ? row.authorized_data_encrypted : '';
    const decrypted = encrypted && withinRetention ? decryptSecretValue(encrypted, env.ENCRYPTION_KEY) : null;
    if (decrypted) {
      try {
        const parsed: unknown = JSON.parse(decrypted);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const stored = parsed as Record<string, unknown>;
          const storedToken = typeof stored.__providerSlipFileToken === 'string' ? stored.__providerSlipFileToken : '';
          const storedUrl = typeof stored.__providerSlipDownloadUrl === 'string' ? stored.__providerSlipDownloadUrl : '';
          hasProviderSlipReference = storedToken.length > 0 || storedUrl.length > 0;
          hasStoredProviderPdf = (typeof stored.pdfBase64 === 'string' && stored.pdfBase64.length > 0) ||
            (typeof stored.slipBase64 === 'string' && stored.slipBase64.length > 0);
          if (storedUrl) {
            try {
              const parsedUrl = new URL(storedUrl);
              const rawToken = storedToken || parsedUrl.searchParams.get('file') || '';
              providerSlipTokenLength = rawToken.length;
              providerSlipTokenFormat = /^[A-Za-z0-9_-]+={0,2}$/.test(rawToken) ? 'base64url'
                : /^[A-Za-z0-9+/]+={0,2}$/.test(rawToken) ? 'standard-base64' : 'other';
              providerSlipReferenceKind = 'download-url';
            } catch { providerSlipTokenFormat = 'other'; }
          } else if (storedToken) {
            providerSlipTokenLength = storedToken.length;
            providerSlipTokenFormat = /^[A-Za-z0-9_-]+={0,2}$/.test(storedToken) ? 'base64url'
              : /^[A-Za-z0-9+/]+={0,2}$/.test(storedToken) ? 'standard-base64' : 'other';
            providerSlipReferenceKind = 'direct-token';
          }
          result = { ...stored };
          delete result.pdfBase64;
          delete result.slipBase64;
          delete result.__providerSlipFileToken;
          delete result.__providerSlipDownloadUrl;
          delete result.__settlementAmountKobo;
        }
      } catch { result = null; }
    }
    return json({
      verification: {
        reference: String(row.reference), status: String(row.status), environment: String(row.environment),
        serviceName: String(row.service_name), serviceCode: String(row.service_code), serviceCategory: String(row.service_category),
        customerEmail: String(row.customer_email), customerName: String(row.customer_name || ''),
        maskedIdentifier: String(row.masked_identifier), consentPurpose: String(row.consent_purpose),
        slipType: row.slip_type ? String(row.slip_type) : null,
        verificationMethod: row.verification_method ? String(row.verification_method) : null,
        isRefundable: Boolean(Number(row.is_refundable)), amountDueKobo: Number(row.amount_due_kobo || 0),
        amountChargedKobo: Number(row.amount_charged_kobo || 0),
        providerStatus: row.provider_status ? String(row.provider_status) : null,
        providerReference: row.provider_reference ? String(row.provider_reference) : null,
        errorCode: row.error_code ? String(row.error_code) : null,
        errorMessage: row.error_message ? String(row.error_message) : null,
        createdAt: String(row.created_at), completedAt: row.completed_at ? String(row.completed_at) : null,
        retentionExpiresAt: row.retention_expires_at ? String(row.retention_expires_at) : null,
        hasProviderSlipReference,
        hasStoredProviderPdf,
        providerSlipTokenLength,
        providerSlipTokenFormat,
        providerSlipReferenceKind,
      },
      result,
    }, 200, { 'Cache-Control': 'no-store, private' });
  }

  // Owner-scoped official PDF slip download from encrypted D1 result data. Administrator access is permission-scoped.
  // This route never fabricates an official slip or fetches arbitrary provider URLs.
  const slipMatch = method === 'GET' ? path.match(/^\/api\/(customer|admin)\/verifications\/([A-Za-z0-9_-]{4,80})\/slip$/) : null;
  if (slipMatch) {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);
    const adminRequest = slipMatch[1] === 'admin';
    if (adminRequest && (!user.admin || !user.admin.permissions.includes('verifications:read'))) {
      return json({ error: 'Administrator verification permission required.' }, 403);
    }
    const reference = slipMatch[2];
    const customerQuery = `SELECT vr.id, vr.reference, vr.user_id, vr.status, vr.environment, vr.masked_identifier,
              vr.amount_due_kobo, vr.amount_charged_kobo, vr.created_at, vr.completed_at, vr.is_refundable,
              vs.name AS service_name, res.authorized_data_encrypted, res.retention_expires_at
       FROM verification_requests vr
       JOIN verification_services vs ON vs.id = vr.service_id
       LEFT JOIN verification_results res ON res.request_id = vr.id AND res.user_id = vr.user_id
       WHERE vr.reference = ? AND vr.user_id = ? LIMIT 1`;
    const adminQuery = `SELECT vr.id, vr.reference, vr.user_id, vr.status, vr.environment, vr.masked_identifier,
              vr.amount_due_kobo, vr.amount_charged_kobo, vr.created_at, vr.completed_at, vr.is_refundable,
              vs.name AS service_name, res.authorized_data_encrypted, res.retention_expires_at
       FROM verification_requests vr
       JOIN verification_services vs ON vs.id = vr.service_id
       LEFT JOIN verification_results res ON res.request_id = vr.id AND res.user_id = vr.user_id
       WHERE vr.reference = ? LIMIT 1`;
    const row = adminRequest
      ? await db.prepare(adminQuery).bind(reference).first<Record<string, unknown>>()
      : await db.prepare(customerQuery).bind(reference, user.id).first<Record<string, unknown>>();
    if (!row) return json({ error: 'Verification record not found.' }, 404);
    if (url.searchParams.get('format') === 'receipt') {
      const receiptPdf = await createVerificationReceiptPdf({
        reference: String(row.reference),
        serviceName: String(row.service_name),
        maskedIdentifier: String(row.masked_identifier),
        status: String(row.status),
        environment: String(row.environment),
        amountDueKobo: Number(row.amount_due_kobo || 0),
        amountChargedKobo: Number(row.amount_charged_kobo || 0),
        createdAt: String(row.created_at),
        completedAt: row.completed_at ? String(row.completed_at) : null,
        isRefundable: Boolean(Number(row.is_refundable)),
      });
      const inlineReceipt = url.searchParams.get('inline') === '1' || url.searchParams.get('inline') === 'true';
      const receiptBody = receiptPdf.buffer.slice(receiptPdf.byteOffset, receiptPdf.byteOffset + receiptPdf.byteLength) as ArrayBuffer;
      return new Response(receiptBody, {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': (inlineReceipt ? 'inline' : 'attachment') + '; filename="verify-plus-receipt-' + String(row.reference).replace(/[^A-Za-z0-9_-]/g, '') + '.pdf"',
          'Cache-Control': 'no-store, private',
          'X-Content-Type-Options': 'nosniff',
          'X-Receipt-Source': 'verify-plus-platform',
        },
      });
    }
    if (String(row.status) !== 'succeeded') {
      return json({ error: 'An official slip is available only after verification succeeds.' }, 409);
    }
    const expiry = row.retention_expires_at ? Date.parse(String(row.retention_expires_at)) : Number.NaN;
    if (!Number.isFinite(expiry) || expiry <= Date.now()) {
      return json({ error: 'This slip is outside the permitted retention period.' }, 410);
    }
    const encrypted = typeof row.authorized_data_encrypted === 'string' ? row.authorized_data_encrypted : '';
    const decrypted = encrypted ? decryptSecretValue(encrypted, env.ENCRYPTION_KEY) : null;
    if (!decrypted) return json({ error: 'The stored result cannot be decrypted. Contact support; no provider request was made.' }, 503);
    let data: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(decrypted);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('invalid result');
      data = parsed as Record<string, unknown>;
    } catch {
      return json({ error: 'The stored verification result is invalid. Contact support.' }, 503);
    }
    if (url.searchParams.get('source') === 'generated') {
      const summaryPdf = await createVerificationSummaryPdf({
        reference: String(row.reference),
        serviceName: String(row.service_name),
        maskedIdentifier: String(row.masked_identifier),
        status: String(row.status),
        createdAt: String(row.created_at),
        completedAt: row.completed_at ? String(row.completed_at) : null,
        authorizedData: data,
      });
      const inlineSummary = url.searchParams.get('inline') === '1' || url.searchParams.get('inline') === 'true';
      const summaryBody = summaryPdf.buffer.slice(summaryPdf.byteOffset, summaryPdf.byteOffset + summaryPdf.byteLength) as ArrayBuffer;
      return new Response(summaryBody, {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': (inlineSummary ? 'inline' : 'attachment') + '; filename="verify-plus-summary-' + String(row.reference).replace(/[^A-Za-z0-9_-]/g, '') + '.pdf"',
          'Cache-Control': 'no-store, private',
          'X-Content-Type-Options': 'nosniff',
          'X-Slip-Source': 'verify-plus-generated-summary',
        },
      });
    }
    const encoded = typeof data.pdfBase64 === 'string' ? data.pdfBase64 : typeof data.slipBase64 === 'string' ? data.slipBase64 : '';
    let binary: Uint8Array | null = null;
    let slipSource = 'provider_pdf_stored';
    if (encoded && encoded.length <= 19000000 && /^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
      try {
        const raw = atob(encoded);
        if (raw.length >= 8 && raw.length <= 14000000) {
          binary = new Uint8Array(raw.length);
          for (let i = 0; i < raw.length; i += 1) binary[i] = raw.charCodeAt(i);
        }
      } catch {
        binary = null;
      }
    }
    if (!binary) {
      const downloadUrl = typeof data.__providerSlipDownloadUrl === 'string' ? data.__providerSlipDownloadUrl : '';
      const fileToken = typeof data.__providerSlipFileToken === 'string' ? data.__providerSlipFileToken : '';
      const downloadReference = downloadUrl || fileToken;
      if (!downloadReference) {
        return json({ error: 'The provider did not store a PDF or a documented Hubbu download reference for this verification.' }, 503);
      }
      const providerPdf = await fetchHubbuOfficialSlipPdf(db, env, downloadReference);
      if (!providerPdf.ok) return json({ error: providerPdf.error }, providerPdf.status);
      binary = providerPdf.bytes;
      slipSource = 'provider_pdf_hubbu';
      // Persist retrieved official PDFs that fit safely below D1's 1 MB row limit so
      // repeat downloads continue working if Hubbu later expires the file token.
      if (binary.length >= 8 && binary.length <= 500_000 &&
          binary[0] === 0x25 && binary[1] === 0x50 && binary[2] === 0x44 && binary[3] === 0x46 && binary[4] === 0x2d) {
        try {
          let binStr = '';
          for (let i = 0; i < binary.length; i += 0x8000) {
            binStr += String.fromCharCode(...binary.subarray(i, i + 0x8000));
          }
          const pdfBase64 = btoa(binStr);
          const reEncrypted = encryptSecretValue(JSON.stringify({ ...data, pdfBase64 }), env.ENCRYPTION_KEY);
          if (reEncrypted && reEncrypted.length <= 900_000) {
            await db.prepare('UPDATE verification_results SET authorized_data_encrypted = ? WHERE request_id = ? AND user_id = ?')
              .bind(reEncrypted, Number(row.id), Number(row.user_id)).run();
          }
        } catch {
          // Never fail a valid PDF download if optional caching fails.
        }
      }
    }
    if (binary.length < 8 || binary.length > 14000000 ||
        binary[0] !== 0x25 || binary[1] !== 0x50 || binary[2] !== 0x44 || binary[3] !== 0x46 || binary[4] !== 0x2d) {
      return json({ error: 'The stored or retrieved document is not a valid PDF.' }, 503);
    }
    const inline = url.searchParams.get('inline') === '1' || url.searchParams.get('inline') === 'true';
    const filename = `verify-plus-${reference.replace(/[^A-Za-z0-9_-]/g, '')}.pdf`;
    const pdfBody = binary.buffer.slice(binary.byteOffset, binary.byteOffset + binary.byteLength) as ArrayBuffer;
    return new Response(pdfBody, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': (inline ? 'inline' : 'attachment') + '; filename="' + filename + '"',
        'Cache-Control': 'no-store, private',
        'X-Content-Type-Options': 'nosniff',
        'X-Slip-Source': slipSource,
      },
    });
  }

  return null;
}
