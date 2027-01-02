import type { D1Database, D1Result, SessionUser, WorkerApiEnv } from './d1Api.ts';
import { decryptSecretValue, encryptSecretValue, generateReference, hmacIdentifier, sha256Hex, verifyScryptPassword } from './d1Crypto.ts';
import { buildVerifyPlatformRequest, buildVerifyPlatformStatusPayload, verifyPlatformStatusMapping, VERIFYPLATFORM_MANUAL_SERVICES, resolveVerifyPlatformManualCode } from './verifyplatformAdapter.ts';

interface VerificationRouteDeps {
  json: (data: unknown, status?: number, extraHeaders?: Record<string, string>) => Response;
  getAuthenticatedUser: (request: Request, db: D1Database) => Promise<SessionUser | null>;
  allowApiKey?: boolean;
}

async function consumeVerificationLimit(db: D1Database, key: string, limit: number): Promise<boolean> {
  const now = Date.now();
  const windowStart = now - 15 * 60 * 1000;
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

function parseJson<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw !== 'string') return raw as T;
  try { return JSON.parse(raw) as T; } catch { return fallback; }
}

/** Keep provider diagnostics useful while excluding identity values, credentials and large payloads. */
function safeProviderDiagnostic(responseBody: Record<string, unknown>, rawText: string): string | null {
  const data = responseBody.data && typeof responseBody.data === 'object' && !Array.isArray(responseBody.data)
    ? responseBody.data as Record<string, unknown> : {};
  const candidates = [responseBody.message, responseBody.error, responseBody.error_description,
    data.message, data.error, data.error_description, responseBody.response_message, responseBody.description];
  let value = candidates.find((item) => typeof item === 'string' && item.trim()) as string | undefined;
  if (!value && rawText && rawText.length <= 2000 && !(/^\s*(?:<|\{|\[)/.test(rawText))) value = rawText;
  if (!value) return null;
  const clean = value.replace(/<[^>]*>/g, ' ').replace(/\b\d{8,}\b/g, '[redacted-number]')
    .replace(/(?:api[_ -]?key|token|password|secret)\s*[:=]\s*[^\s,;]+/ig, '[redacted-credential]')
    .replace(/https?:\/\/\S+/ig, '[redacted-url]').replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ').trim().slice(0, 240);
  return clean || null;
}

function maskIdentifier(value: string): string {
  const clean = value.replace(/\s+/g, '');
  if (clean.length <= 4) return '*'.repeat(clean.length);
  return '*'.repeat(Math.max(0, clean.length - 4)) + clean.slice(-4);
}

function safeProviderBase(raw: string): string | null {
  try {
    const url = new URL(raw);
    const decodedPath = decodeURIComponent(url.pathname);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
        (url.port && url.port !== '443') || url.pathname.includes('\\') || url.pathname.includes('//') ||
        decodedPath.split('/').some((part) => part === '.' || part === '..') || decodedPath.includes('\\')) return null;
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal') ||
        host === '0.0.0.0' || host === '127.0.0.1' || host === '::1' || host.includes(':') ||
        /^(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|198\.(18|19)\.|224\.|240\.)/.test(host)) return null;
    return url.toString().replace(/\/+$/, '');
  } catch { return null; }
}

function joinProviderEndpoint(baseUrl: string, endpointPath: string): string {
  const parsedBase = new URL(baseUrl);
  const normalizedBase = parsedBase.toString().replace(/\/+$/, '');
  const base = normalizedBase.replace(/\/+$/, '');
  let path = endpointPath.trim();
  if (!path.startsWith('/')) path = `/${path}`;
  const prefix = new URL(normalizedBase).pathname.replace(/\/+$/, '');
  if (prefix && (path === prefix || path.startsWith(prefix + '/'))) path = path.slice(prefix.length) || '/';
  return base + path;
}


export function extractAuthorizedData(payload: Record<string, unknown>, fields: unknown, rawIdentifier: string): Record<string, string | boolean> {
  const allowed = new Set(Array.isArray(fields) ? fields.filter((v): v is string => typeof v === 'string') : []);
  const object = (value: unknown): Record<string, unknown> | null =>
    value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
  const data = object(payload.data);
  const result = object(data?.result) || object(payload.result);
  const userData = object(result?.user_data) || object(data?.user_data) || object(payload.user_data);
  const roots = [userData, result, data, object(result?.data), payload]
    .filter((v): v is Record<string, unknown> => Boolean(v));
  const output: Record<string, string | boolean> = {};
  const aliases: Record<string, string[]> = {
    fullName: ['fullName', 'full_name', 'name'],
    dateOfBirth: ['dateOfBirth', 'date_of_birth', 'dob', 'birthdate'],
    gender: ['gender'],
    phoneMasked: ['phoneMasked', 'phone_masked', 'phone', 'phone_number', 'telephoneno'],
    enrollmentBank: ['enrollmentBank', 'enrollment_bank', 'bank'],
    verificationStatus: ['verificationStatus', 'verification_status', 'status'],
    fullNameMatch: ['fullNameMatch', 'full_name_match'],
    dobMatch: ['dobMatch', 'dob_match'],
    companyName: ['companyName', 'company_name'],
    rcNumber: ['rcNumber', 'rc_number'],
    registrationStatus: ['registrationStatus', 'registration_status'],
    companyType: ['companyType', 'company_type'],
    requestStatus: ['requestStatus', 'request_status'],
    trackingNote: ['trackingNote', 'tracking_note', 'message'],
    modificationField: ['modificationField', 'modification_field'],
    validationType: ['validationType', 'validation_type'],
    maskedId: ['maskedId', 'masked_id'],
    nin: ['nin', 'nin_number', 'newNIN', 'new_nin'],
    newNin: ['newNIN', 'new_nin', 'nin'],
    newTrackingId: ['newTrackingID', 'new_tracking_id', 'trackingID', 'tracking_id'],
  };
  for (const key of allowed) {
    const candidates = aliases[key] || [key];
    for (const root of roots) {
      const found = candidates.find((candidate) => root[candidate] !== undefined && root[candidate] !== null);
      if (!found) continue;
      const value = root[found];
      if (typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number') {
        const normalized = typeof value === 'number' ? String(value) : value;
        output[key] = key === 'phoneMasked' && typeof normalized === 'string' ? maskIdentifier(normalized) : normalized;
        break;
      }
    }
  }
  if (allowed.has('fullName') && !output.fullName) {
    const surname = roots.map(root => root.surname ?? root.lastName ?? root.last_name).find(value => typeof value === 'string' && value.trim());
    const firstName = roots.map(root => root.firstname ?? root.firstName ?? root.first_name).find(value => typeof value === 'string' && value.trim());
    const middleName = roots.map(root => root.middlename ?? root.middleName ?? root.middle_name).find(value => typeof value === 'string' && value.trim());
    const name = [surname, firstName, middleName].filter((value): value is string => typeof value === 'string').map(value => value.trim()).filter(Boolean).join(' ');
    if (name) output.fullName = name.slice(0, 300);
  }
  if (allowed.has('maskedId') && !output.maskedId && rawIdentifier) output.maskedId = maskIdentifier(rawIdentifier);

  // Also capture a bounded inline PDF if the provider embeds it directly in the response.
  const pdfKeySet = new Set([
    'pdf_base64', 'slip_base64', 'pdf_data', 'slip_data', 'pdfbase64', 'slipbase64',
    'base64_pdf', 'pdf_file_base64', 'slip_pdf_base64', 'official_slip_base64',
  ]);
  const pdfVisited = new Set<object>();
  const pdfQueue: Array<{ value: unknown; depth: number }> = [{ value: payload, depth: 0 }];
  let pdfNodes = 0;
  while (pdfQueue.length && pdfNodes < 500 && !output.pdfBase64) {
    const current = pdfQueue.shift()!;
    if (!current.value || typeof current.value !== 'object' || pdfVisited.has(current.value as object) || current.depth > 8) continue;
    pdfVisited.add(current.value as object);
    pdfNodes += 1;
    if (Array.isArray(current.value)) {
      for (const item of current.value) pdfQueue.push({ value: item, depth: current.depth + 1 });
      continue;
    }
    for (const [key, value] of Object.entries(current.value as Record<string, unknown>)) {
      if (pdfKeySet.has(key.toLowerCase()) && typeof value === 'string') {
        const clean = value.trim().replace(/^data:application\/pdf;base64,/i, '').replace(/\s+/g, '');
        if (clean.length >= 16 && clean.length <= 14_000_000 && /^[A-Za-z0-9+/]+={0,2}$/.test(clean)) {
          try {
            if (atob(clean.slice(0, 12)).startsWith('%PDF-')) {
              output.pdfBase64 = clean;
              break;
            }
          } catch { /* Ignore invalid base64 PDF candidates. */ }
        }
      }
      if (value && typeof value === 'object' && current.depth < 8) {
        pdfQueue.push({ value, depth: current.depth + 1 });
      }
    }
  }
  if (!output.verificationStatus) output.verificationStatus = 'VERIFIED';
  return output;
}

export async function handleD1VerificationSubmit(
  request: Request,
  env: WorkerApiEnv,
  db: D1Database,
  deps: VerificationRouteDeps,
): Promise<Response | null> {
  const url = new URL(request.url);
  const manualCustomerMatch = request.method.toUpperCase() === 'GET' && url.pathname.startsWith('/api/customer/nin-validation/') ? url.pathname.slice('/api/customer/nin-validation/'.length) : null;
  if (manualCustomerMatch) {
    const user = await deps.getAuthenticatedUser(request, db);
    if (!user) return deps.json({ error: 'Authentication required.' }, 401);
    if (!env.ENCRYPTION_KEY) return deps.json({ error: 'Secure result access is unavailable.' }, 503);
    const reference = decodeURIComponent(manualCustomerMatch).trim();
    const row = await db.prepare(`
      SELECT vr.status, vr.masked_identifier, vr.amount_charged_kobo, vr.created_at, vr.completed_at,
             res.authorized_data_encrypted
      FROM verification_requests vr
      JOIN verification_services vs ON vs.id = vr.service_id
      LEFT JOIN verification_results res ON res.request_id = vr.id
      WHERE vr.reference = ? AND vr.user_id = ? AND vs.code = 'nin_validation' LIMIT 1`)
      .bind(reference, user.id).first<Record<string, unknown>>();
    if (!row) return deps.json({ error: 'NIN Validation request not found.' }, 404);
    const plaintext = row.authorized_data_encrypted ? decryptSecretValue(String(row.authorized_data_encrypted), env.ENCRYPTION_KEY) : null;
    let data: Record<string, unknown> = {};
    try { data = plaintext ? JSON.parse(plaintext) as Record<string, unknown> : {}; } catch { return deps.json({ error: 'The saved result could not be opened.' }, 409); }
    return deps.json({
      reference, status: String(row.status), maskedNin: String(row.masked_identifier),
      validationType: String(data.validationType || ''), resultStatus: String(data.resultStatus || ''),
      customerResult: String(data.customerResult || ''),
      amountChargedKobo: Number(row.amount_charged_kobo), createdAt: String(row.created_at),
      completedAt: row.completed_at ? String(row.completed_at) : null,
    }, 200, { 'Cache-Control': 'no-store, private' });
  }
  const manualFileMatch = request.method.toUpperCase() === 'GET'
    ? url.pathname.match(new RegExp('^/api/customer/verifications/([A-Za-z0-9_-]{8,120})/files/(\\d+)
  if (statusMatch) {
    const user = await deps.getAuthenticatedUser(request, db);
    if (!user) return deps.json({ error: 'Authentication required.' }, 401);
    if (!env.ENCRYPTION_KEY) return deps.json({ error: 'Secure provider configuration is unavailable.' }, 503);
    const reference = decodeURIComponent(statusMatch[1]);
    const row = await db.prepare(`
      SELECT vr.id, vr.status, vr.provider_reference, vr.provider_status, vr.idempotency_key, vr.wallet_transaction_id,
             vr.amount_due_kobo, vr.amount_charged_kobo, vr.is_refundable, vr.created_at,
             vs.code AS service_code, vs.name AS service_name, vs.authorized_fields_json,
             res.authorized_data_encrypted
      FROM verification_requests vr
      JOIN verification_services vs ON vs.id = vr.service_id
      LEFT JOIN verification_results res ON res.request_id = vr.id
      WHERE vr.reference = ? AND vr.user_id = ? LIMIT 1
    `).bind(reference, user.id).first<Record<string, unknown>>();
    if (!row) return deps.json({ error: 'Verification request not found.' }, 404);
    if (String(row.status) === 'succeeded' || String(row.status) === 'failed') {
      let resultFiles: Array<{ url: string; fileName: string; mimeType: string }> = [];
      if (String(row.status) === 'succeeded' && row.authorized_data_encrypted && resolveVerifyPlatformManualCode(String(row.service_code || ''))) {
        const plaintext = decryptSecretValue(String(row.authorized_data_encrypted), env.ENCRYPTION_KEY);
        let saved: Record<string, unknown> = {};
        try { saved = plaintext ? JSON.parse(plaintext) as Record<string, unknown> : {}; } catch { saved = {}; }
        const files = parseJson<Array<{ fileName?: string; mimeType?: string }>>(saved.providerManualFilesJson, []);
        resultFiles = files.slice(0, 5).map((file, index) => ({
          fileName: String(file.fileName || 'VerifyPlatform-result'),
          mimeType: String(file.mimeType || 'application/pdf'),
          url: '/api/customer/verifications/' + encodeURIComponent(reference) + '/files/' + index,
        }));
      }
      return deps.json({ reference, status: String(row.status), providerStatus: String(row.provider_status || ''), charged: Number(row.amount_charged_kobo) > 0, resultFiles, message: 'This request already has a final status.' });
    }
    if (!(await consumeVerificationLimit(db, `verification-status:${user.id}:${reference}`, 10))) {
      return deps.json({ error: 'Too many status checks. Please wait before checking this request again.' }, 429);
    }
    const serviceCode = String(row.service_code || '');
    const statusMapping = verifyPlatformStatusMapping(serviceCode);
    if (!statusMapping || !row.provider_reference) {
      return deps.json({ reference, status: String(row.status), providerStatus: String(row.provider_status || ''), message: 'This service does not have an automatic provider status endpoint yet.' }, 409);
    }
    const cfg = await db.prepare(
      "SELECT provider_name, base_url, environment, api_key_encrypted, timeout_ms, is_enabled FROM provider_api_configurations WHERE provider_name = 'VerifyPlatform' LIMIT 1",
    ).first<Record<string, unknown>>();
    if (!cfg || String(cfg.provider_name || '').toLowerCase() !== 'verifyplatform' || String(cfg.environment) !== 'live' || Number(cfg.is_enabled) !== 1) {
      return deps.json({ error: 'VerifyPlatform is not configured as the active live provider.' }, 503);
    }
    const baseUrl = 'https://verifyplatform.com';
    const apiKey = decryptSecretValue(typeof cfg.api_key_encrypted === 'string' ? cfg.api_key_encrypted : null, env.ENCRYPTION_KEY);
    if (!apiKey) return deps.json({ error: 'The saved VerifyPlatform configuration cannot be opened securely.' }, 503);
    const controller = new AbortController();
    const timeoutMs = Math.max(3000, Math.min(30000, Number(cfg.timeout_ms) || 15000));
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let providerResponse: Response;
    let providerBody: Record<string, unknown>;
    try {
      const manualStatusCheck = Boolean(resolveVerifyPlatformManualCode(serviceCode));
      providerResponse = await fetch(joinProviderEndpoint(baseUrl, statusMapping.path), {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(manualStatusCheck ? { Authorization: 'Bearer ' + apiKey } : {}),
        },
        body: JSON.stringify(buildVerifyPlatformStatusPayload(serviceCode, apiKey, String(row.provider_reference))),
        signal: controller.signal,
        redirect: 'error',
      });
      const raw = await providerResponse.text();
      if (raw.length > 1024 * 1024) throw new Error('Status response too large');
      const parsed: unknown = raw ? JSON.parse(raw) : {};
      providerBody = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
    } catch {
      return deps.json({ reference, status: String(row.status), providerStatus: 'STATUS_CHECK_UNAVAILABLE', message: 'The provider status could not be refreshed. Your request remains safely pending.' }, 202);
    } finally { clearTimeout(timer); }
    const data = providerBody.data && typeof providerBody.data === 'object' ? providerBody.data as Record<string, unknown> : {};
    const result = data.result && typeof data.result === 'object' ? data.result as Record<string, unknown> : {};
    const statusValue = String(data.status ?? result.status ?? providerBody.status ?? '').toLowerCase();
    const failure = ['02', '03', '04', '05', '06', '07', '08', '09'].includes(String(providerBody.response_code || '')) || ['failed', 'failure', 'rejected', 'error', 'cancelled', 'blocked', 'suspended', 'invalid nin'].includes(statusValue) ||
      (!statusValue && (providerBody.success === false || data.success === false || result.success === false));
    const success = !failure && (['success', 'succeeded', 'completed', 'verified', 'complete'].includes(statusValue) ||
      (!statusValue && (String(providerBody.response_code || '') === '00' || providerBody.success === true || data.success === true || result.success === true)));
    const pending = !success && !failure;
    const providerRef = resolveVerifyPlatformManualCode(serviceCode)
      ? String(row.provider_reference)
      : ['ipe_clearance', 'ipe_modification_clearance', 'ipe_modification'].includes(serviceCode)
        ? String(row.provider_reference)
        : String(result.ticket_id || data.ticket_id || result.transaction_id || data.transaction_id || row.provider_reference).slice(0, 120);
    if (!providerResponse.ok || pending) {
      await db.prepare(
        "UPDATE verification_requests SET provider_status = ?, provider_reference = ? WHERE id = ? AND user_id = ? AND status IN ('pending','processing','needs_reconciliation')",
      ).bind(!providerResponse.ok ? `STATUS_HTTP_${providerResponse.status}` : (statusValue || 'SUBMITTED_PENDING'), providerRef, Number(row.id), user.id).run();
      return deps.json({ reference, status: String(row.status), providerStatus: statusValue || 'pending', charged: Number(row.amount_charged_kobo) > 0, message: 'Your request is still being processed. Check again later.' }, 202);
    }
    if (failure) {
      const failureWasCharged = Number(row.amount_charged_kobo) > 0;
      const providerRefunded = providerBody.refunded === true || data.refunded === true || result.refunded === true;
      const shouldRefund = failureWasCharged && (providerRefunded || Number(row.is_refundable) === 1);
      const completedAt = new Date().toISOString();
      if (shouldRefund) {
        const amount = Number(row.amount_charged_kobo);
        const wallet = await db.prepare('SELECT id, balance_kobo FROM wallets WHERE user_id = ? LIMIT 1')
          .bind(user.id).first<{ id: number; balance_kobo: number }>();
        if (!wallet || !Number.isSafeInteger(amount) || amount <= 0) {
          return deps.json({ reference, status: 'needs_reconciliation', charged: true, error: 'The provider confirmed a refundable failure, but the customer refund could not be safely prepared. Administrator review is required.' }, 409);
        }
        const before = Number(wallet.balance_kobo);
        const after = before + amount;
        const refundKey = 'provider-refund:' + reference;
        const refundBatch = await db.batch([
          db.prepare('UPDATE wallets SET balance_kobo = ?, total_spent_kobo = MAX(0, total_spent_kobo - ?), version = version + 1, updated_at = ? WHERE id = ? AND balance_kobo = ? AND NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)')
            .bind(after, amount, completedAt, Number(wallet.id), before, refundKey),
          db.prepare("INSERT INTO wallet_transactions (wallet_id, user_id, reference, idempotency_key, type, category, amount_kobo, balance_before_kobo, balance_after_kobo, status, description, metadata_json, created_at) SELECT ?, ?, ?, ?, 'refund', 'refund', ?, ?, ?, 'completed', ?, ?, ? FROM wallets WHERE id = ? AND changes() > 0")
            .bind(Number(wallet.id), user.id, generateReference('REF'), refundKey, amount, before, after,
              'Provider-confirmed refund for verification ' + reference,
              JSON.stringify({ verificationReference: reference, provider: 'VerifyPlatform', providerRefunded }), completedAt, Number(wallet.id)),
          db.prepare("UPDATE verification_requests SET status = 'failed', provider_reference = ?, provider_status = 'PROVIDER_FAILED_REFUNDED', error_code = 'PROVIDER_FAILED_REFUNDED', error_message = 'VerifyPlatform confirmed the request failed and the customer wallet refund was recorded.', completed_at = ? WHERE id = ? AND user_id = ? AND status <> 'succeeded' AND EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)")
            .bind(providerRef, completedAt, Number(row.id), user.id, refundKey),
        ]);
        if (Number(refundBatch[2]?.meta.changes || 0) !== 1) {
          const priorRefund = await db.prepare('SELECT id FROM wallet_transactions WHERE idempotency_key = ? LIMIT 1')
            .bind(refundKey).first<{ id: number }>();
          if (!priorRefund) return deps.json({ reference, status: 'needs_reconciliation', charged: true, error: 'The customer refund could not be safely applied. Administrator review is required.' }, 409);
        }
        await db.prepare("INSERT INTO notifications (user_id, title, message, type, is_read, created_at) VALUES (?, 'Verification refunded', ?, 'success', 0, ?)")
          .bind(user.id, `Your ${String(row.service_name)} request (${reference}) failed and your wallet was refunded.`, completedAt).run();
        return deps.json({ reference, status: 'failed', providerStatus: 'PROVIDER_FAILED_REFUNDED', charged: false, refunded: true, message: 'VerifyPlatform confirmed the request failed and your wallet was refunded.' }, 200);
      }
      const failureMessage = failureWasCharged
        ? 'VerifyPlatform confirmed the request failed. This service does not qualify for a provider refund, so its accepted service charge remains applied.'
        : 'VerifyPlatform confirmed the request failed. No VerifyPlus wallet charge was made.';
      await db.prepare(
        "UPDATE verification_requests SET status = 'failed', provider_reference = ?, provider_status = ?, error_code = 'PROVIDER_FAILED', error_message = ?, completed_at = ? WHERE id = ? AND user_id = ? AND status <> 'succeeded'",
      ).bind(providerRef, statusValue || 'PROVIDER_FAILED', failureMessage, completedAt, Number(row.id), user.id).run();
      return deps.json({ reference, status: 'failed', providerStatus: statusValue || 'failed', charged: failureWasCharged, refunded: false, message: failureMessage }, 200);
    }
    const allowedResultFields = parseJson<string[]>(row.authorized_fields_json, []);
    if ((VERIFYPLATFORM_MANUAL_SERVICES as readonly string[]).includes(serviceCode)) {
      allowedResultFields.push('requestStatus', 'trackingNote', 'newTrackingId', 'transactionId', 'service', 'type');
    }
    if (serviceCode === 'nin_personalisation') allowedResultFields.push('fullName', 'dateOfBirth', 'gender', 'phoneMasked', 'nin');
    if (serviceCode === 'ipe_clearance' || serviceCode === 'ipe_modification_clearance' || serviceCode === 'ipe_modification') allowedResultFields.push('newNin', 'newTrackingId');
    const authorizedData = extractAuthorizedData(providerBody, allowedResultFields, String(row.provider_reference));
    let resultFiles: Array<{ fileName: string; mimeType: string; dataBase64: string }> = [];
    if (resolveVerifyPlatformManualCode(serviceCode) && Array.isArray(data.files)) {
      for (const item of data.files.slice(0, 5)) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
        const fileInfo = item as Record<string, unknown>;
        const field = String(fileInfo.field || '').trim();
        const downloadUrl = String(fileInfo.download_url || '').trim();
        if (!/^[A-Za-z][A-Za-z0-9_]{0,79}$/.test(field) || !downloadUrl) continue;
        try {
          const candidate = new URL(downloadUrl);
          const transactionId = String(data.transaction_id || '');
          if (candidate.protocol !== 'https:' || candidate.hostname.toLowerCase() !== 'verifyplatform.com' ||
              candidate.pathname !== '/api/verification/request_file.php' ||
              candidate.searchParams.get('transaction_id') !== transactionId ||
              candidate.searchParams.get('field') !== field || !transactionId) continue;
          const fileResponse = await fetch(candidate.toString(), {
            method: 'GET', headers: { Accept: 'application/pdf,image/jpeg,image/png', Authorization: 'Bearer ' + apiKey },
            redirect: 'error', signal: AbortSignal.timeout(20000),
          });
          if (!fileResponse.ok) continue;
          const mimeType = String(fileResponse.headers.get('content-type') || '').split(';')[0].toLowerCase();
          if (!['application/pdf','image/jpeg','image/png'].includes(mimeType)) continue;
          const bytes = new Uint8Array(await fileResponse.arrayBuffer());
          if (bytes.byteLength <= 0 || bytes.byteLength > 5 * 1024 * 1024) continue;
          let binary = '';
          for (let offset = 0; offset < bytes.length; offset += 0x8000) {
            binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)));
          }
          const extension = mimeType === 'application/pdf' ? 'pdf' : mimeType === 'image/png' ? 'png' : 'jpg';
          resultFiles.push({ fileName: field + '.' + extension, mimeType, dataBase64: btoa(binary) });
        } catch { /* A missing result file does not erase a confirmed provider status. */ }
      }
      if (resultFiles.length) authorizedData.providerManualFilesJson = JSON.stringify(resultFiles);
    }
    const resultFileMetadata = resultFiles.map((file, index) => ({
      fileName: file.fileName, mimeType: file.mimeType,
      url: '/api/customer/verifications/' + encodeURIComponent(reference) + '/files/' + index,
    }));
    const encrypted = encryptSecretValue(JSON.stringify({ ...authorizedData, __settlementAmountKobo: Number(row.amount_due_kobo) }), env.ENCRYPTION_KEY);
    if (!encrypted) return deps.json({ reference, status: 'needs_reconciliation', error: 'Secure result storage failed. No wallet charge was made.' }, 202);
    const expiry = new Date(Date.now() + 30 * 86400000).toISOString();
    await db.prepare(`
      INSERT INTO verification_results (request_id, user_id, summary_status, authorized_data_encrypted, retention_expires_at)
      VALUES (?, ?, 'VERIFIED', ?, ?)
      ON CONFLICT(request_id) DO UPDATE SET summary_status = 'VERIFIED', authorized_data_encrypted = excluded.authorized_data_encrypted, retention_expires_at = excluded.retention_expires_at
    `).bind(Number(row.id), user.id, encrypted, expiry).run();
    if (row.wallet_transaction_id) {
      const completedAt = new Date().toISOString();
      await db.prepare("UPDATE verification_requests SET status = 'succeeded', provider_reference = ?, provider_status = 'VERIFIED', error_code = NULL, error_message = NULL, completed_at = ? WHERE id = ? AND user_id = ? AND wallet_transaction_id IS NOT NULL")
        .bind(providerRef, completedAt, Number(row.id), user.id).run();
      await db.prepare("INSERT INTO notifications (user_id, title, message, type, is_read, created_at) VALUES (?, 'Verification completed', ?, 'success', 0, ?)")
        .bind(user.id, `Your ${String(row.service_name)} request (${reference}) was completed successfully.`, completedAt).run();
      const safeData = { ...authorizedData };
      delete safeData.pdfBase64;
      delete safeData.slipBase64;
      delete safeData.providerManualFilesJson;
      return deps.json({ reference, status: 'succeeded', providerStatus: 'VERIFIED', charged: true, amountChargedKobo: Number(row.amount_charged_kobo), authorizedData: safeData, resultFiles: resultFileMetadata, completedAt });
    }
    const ledgerKey = `debit:${String(row.idempotency_key || `verification:${user.id}:${reference}`)}`;
    const amount = Number(row.amount_due_kobo);
    const wallet = await db.prepare('SELECT id, balance_kobo FROM wallets WHERE user_id = ? LIMIT 1').bind(user.id).first<{ id: number; balance_kobo: number }>();
    if (!wallet || !Number.isSafeInteger(amount) || amount <= 0 || Number(wallet.balance_kobo) < amount) {
      await db.prepare("UPDATE verification_requests SET provider_reference = ?, provider_status = 'VERIFIED_AWAITING_SETTLEMENT', status = 'needs_reconciliation', error_code = 'WALLET_SETTLEMENT_PENDING', error_message = 'Provider completed successfully. Wallet settlement is pending.' WHERE id = ? AND user_id = ?")
        .bind(providerRef, Number(row.id), user.id).run();
      return deps.json({ reference, status: 'needs_reconciliation', providerStatus: 'VERIFIED_AWAITING_SETTLEMENT', charged: false, message: 'Provider success is confirmed, but your wallet balance is insufficient to complete settlement. Contact support.' }, 202);
    }
    const now = new Date().toISOString();
    const settled = await db.batch([
      db.prepare("UPDATE wallets SET balance_kobo = balance_kobo - ?, total_spent_kobo = total_spent_kobo + ?, version = version + 1, updated_at = ? WHERE id = ? AND balance_kobo >= ? AND NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?) AND EXISTS (SELECT 1 FROM verification_requests WHERE id = ? AND user_id = ? AND status IN ('pending','processing','needs_reconciliation') AND wallet_transaction_id IS NULL)")
        .bind(amount, amount, now, wallet.id, amount, ledgerKey, Number(row.id), user.id),
      db.prepare("INSERT INTO wallet_transactions (wallet_id, user_id, reference, idempotency_key, type, category, amount_kobo, balance_before_kobo, balance_after_kobo, status, description, metadata_json, created_at) SELECT ?, ?, ?, ?, 'debit', 'verification', ?, balance_kobo + ?, balance_kobo, 'completed', ?, ?, ? FROM wallets WHERE id = ? AND changes() > 0")
        .bind(wallet.id, user.id, generateReference('WAL'), ledgerKey, amount, amount, `${String(row.service_name)} (${String(row.reference)})`, JSON.stringify({ verificationReference: reference, serviceCode }), now, wallet.id),
      db.prepare("UPDATE verification_requests SET wallet_transaction_id = (SELECT id FROM wallet_transactions WHERE idempotency_key = ?), amount_charged_kobo = ?, status = 'succeeded', provider_reference = ?, provider_status = 'VERIFIED', error_code = NULL, error_message = NULL, completed_at = ? WHERE id = ? AND user_id = ? AND wallet_transaction_id IS NULL AND EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)")
        .bind(ledgerKey, amount, providerRef, now, Number(row.id), user.id, ledgerKey),
    ]);
    const done = Number(settled[2]?.meta.changes || 0) === 1;
    if (!done) {
      const latest = await db.prepare('SELECT status, amount_charged_kobo FROM verification_requests WHERE id = ? AND user_id = ?').bind(Number(row.id), user.id).first<{ status: string; amount_charged_kobo: number }>();
      return deps.json({ reference, status: String(latest?.status || 'needs_reconciliation'), charged: Number(latest?.amount_charged_kobo || 0) > 0, message: 'Settlement is being reconciled safely. No duplicate wallet debit was made.' }, 202);
    }
    await db.prepare("INSERT INTO notifications (user_id, title, message, type, is_read, created_at) VALUES (?, 'Verification completed', ?, 'success', 0, ?)")
      .bind(user.id, `Your ${String(row.service_name)} request (${reference}) was completed successfully.`, now).run();
    const safeData = { ...authorizedData };
    delete safeData.pdfBase64;
    delete safeData.slipBase64;
    delete safeData.providerManualFilesJson;
    return deps.json({ reference, status: 'succeeded', providerStatus: 'VERIFIED', charged: true, amountChargedKobo: amount, authorizedData: safeData, resultFiles: resultFileMetadata, completedAt: now });
  }

  if ((url.pathname !== '/api/customer/verifications' && url.pathname !== '/api/customer/nin-validation' && !(deps.allowApiKey && url.pathname === '/api/v1/verify')) || request.method.toUpperCase() !== 'POST') return null;
  const { json, getAuthenticatedUser } = deps;
  // Controlled production soft launch: keep paid identity-verification submissions disabled until
  // provider authorization, wallet reservation/settlement concurrency, and end-to-end checks pass.
  if (url.pathname !== '/api/customer/nin-validation' && env.VERIFICATION_SUBMISSIONS_ENABLED !== 'true') {
    return json({ error: 'Identity verification submissions are temporarily paused while production setup is completed. No provider request was sent and no wallet charge was made.', code: 'VERIFICATION_SUBMISSIONS_PAUSED' }, 503);
  }
  const user = await getAuthenticatedUser(request, db);
  if (!user) return json({ error: 'Authentication required.' }, 401);
  const clientIp = request.headers.get('cf-connecting-ip') || 'unknown';
  const ipAllowed = await consumeVerificationLimit(db, `verification:ip:${sha256Hex(clientIp)}`, 20);
  const userAllowed = await consumeVerificationLimit(db, `verification:user:${user.id}`, 12);
  if (!ipAllowed || !userAllowed) return json({ error: 'Too many verification requests. Please wait before trying again.' }, 429);

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return json({ error: 'Invalid verification request.' }, 400);
    body = parsed as Record<string, unknown>;
  } catch { return json({ error: 'Invalid JSON request.' }, 400); }

  const serviceCode = typeof body.serviceCode === 'string' ? body.serviceCode.trim() : '';
  const fieldsInput = body.fields;
  const consentPurpose = typeof body.consentPurpose === 'string' ? body.consentPurpose.trim().slice(0, 200) : 'Data owner authorization confirmed';
  const idempotencyInput = typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
  const transactionPin = typeof body.transactionPin === 'string' ? body.transactionPin.trim() : '';
  const slipType = typeof body.slipType === 'string' ? body.slipType.trim().toLowerCase() : '';
  const verificationMethod = typeof body.verificationMethod === 'string' ? body.verificationMethod.trim().toLowerCase() : '';
  if (!/^[a-z0-9_.-]{2,80}$/i.test(serviceCode) || !fieldsInput || typeof fieldsInput !== 'object' ||
      Array.isArray(fieldsInput) || body.consentAccepted !== true || consentPurpose.length < 2 ||
      !/^[A-Za-z0-9_-]{8,120}$/.test(idempotencyInput)) {
    return json({ error: 'Complete the required verification details and confirm data-owner authorization.' }, 400);
  }
  const fields: Record<string, string> = {};
  for (const [key, value] of Object.entries(fieldsInput as Record<string, unknown>)) {
    const isManualUpload = serviceCode.startsWith('vp_manual_') && typeof value === 'string' && value.startsWith('data:');
    if (!/^[A-Za-z][A-Za-z0-9_]{0,49}$/.test(key) || typeof value !== 'string' || value.length > (isManualUpload ? 7_000_000 : 500)) {
      return json({ error: 'One or more submitted fields are invalid or too large.' }, 400);
    }
    fields[key] = value.trim();
  }

  // NIN Validation is a VerifyPlus-admin-managed service. This branch deliberately
  // exits before external-provider configuration, endpoint mapping, or network calls.
  if (url.pathname === '/api/customer/nin-validation') {
    if (serviceCode !== 'nin_validation') return json({ error: 'Invalid manual validation service.' }, 400);
    if (env.NIN_VALIDATION_MANUAL_ENABLED !== 'true') return json({ error: 'NIN Validation submissions are temporarily unavailable. No charge was made.', code: 'NIN_VALIDATION_PAUSED' }, 503);
    if (!env.ENCRYPTION_KEY) return json({ error: 'Secure identity-data storage is unavailable. No charge was made.' }, 503);
    const nin = (fields.nin || '').replace(/\s/g, '');
    const validationType = fields.validationType || '';
    const validationTypes = ['No Record Found', 'SIM Validation', 'vNIN Validation', 'Update Records Validation', 'Bank Validation', 'Modification Validation', 'Photographic Error'];
    if (!/^\d{11}$/.test(nin) || !validationTypes.includes(validationType)) return json({ error: 'Enter an 11-digit NIN and select a valid validation type.' }, 400);
    if (body.consentAccepted !== true) return json({ error: 'Data-owner consent is required.' }, 400);
    const service = await db.prepare('SELECT id, name, is_enabled FROM verification_services WHERE code = ? AND is_enabled = 1 LIMIT 1')
      .bind('nin_validation').first<{ id: number; name: string; is_enabled: number }>();
    if (!service) return json({ error: 'NIN Validation is currently disabled by the administrator. No charge was made.' }, 403);
    const pinRow = await db.prepare('SELECT transaction_pin_hash FROM users WHERE id = ? LIMIT 1').bind(user.id).first<{ transaction_pin_hash: string | null }>();
    if (!pinRow?.transaction_pin_hash) return json({ code: 'PIN_NOT_SET', error: 'Set up your 4-digit Transaction PIN in Account & Profile before submitting.' }, 403);
    if (!/^\d{4}$/.test(transactionPin) || !(await verifyScryptPassword(transactionPin, pinRow.transaction_pin_hash))) return json({ code: 'INVALID_PIN', error: 'Incorrect 4-digit Transaction PIN.' }, 403);
    const cfg = await db.prepare('SELECT endpoint_mappings_json FROM api_configurations ORDER BY id DESC LIMIT 1').first<{ endpoint_mappings_json: string | null }>();
    const mappings = parseJson<Record<string, unknown>>(cfg?.endpoint_mappings_json, {});
    const prices = parseJson<Record<string, number>>(mappings.__nin_validation_prices__, {});
    const defaults: Record<string, number> = { 'No Record Found': 95000, 'SIM Validation': 95000, 'vNIN Validation': 120000, 'Update Records Validation': 95000, 'Bank Validation': 95000, 'Modification Validation': 95000, 'Photographic Error': 95000 };
    const priceKobo = Number(prices[validationType] ?? defaults[validationType]);
    if (!Number.isSafeInteger(priceKobo) || priceKobo < 100 || priceKobo > 100000000) return json({ error: 'The selected validation price is invalid. Contact support; no charge was made.' }, 503);
    const idempotencyKey = 'verification:' + user.id + ':' + idempotencyInput;
    const duplicate = await db.prepare('SELECT reference, status FROM verification_requests WHERE user_id = ? AND idempotency_key = ? LIMIT 1')
      .bind(user.id, idempotencyKey).first<{ reference: string; status: string }>();
    if (duplicate) return json({ duplicate: true, reference: duplicate.reference, status: duplicate.status, message: 'Existing request returned safely; no second charge was made.' });
    const wallet = await db.prepare('SELECT id, balance_kobo FROM wallets WHERE user_id = ? LIMIT 1').bind(user.id).first<{ id: number; balance_kobo: number }>();
    if (!wallet) return json({ error: 'Wallet not found. No charge was made.' }, 404);
    if (Number(wallet.balance_kobo) < priceKobo) return json({ error: 'Insufficient wallet balance.', requiredKobo: priceKobo, balanceKobo: Number(wallet.balance_kobo) }, 402);
    const encrypted = encryptSecretValue(JSON.stringify({ nin, validationType, adminNote: '', resultStatus: '', customerResult: '' }), env.ENCRYPTION_KEY);
    if (!encrypted) return json({ error: 'Secure identity-data storage failed. No charge was made.' }, 503);
    const reference = generateReference('VER');
    const now = new Date().toISOString();
    const ledgerKey = 'debit:' + idempotencyKey;
    const expiry = new Date(Date.now() + 30 * 86400000).toISOString();
    let batch: D1Result[] = [];
    try {
      // One D1 batch reserves the idempotency key, stores the encrypted NIN, conditionally
      // debits the wallet, writes the ledger, and activates the admin queue item. If the
      // balance changed, the final statement removes the uncharged reservation.
      batch = await db.batch([
        db.prepare(`INSERT INTO verification_requests
          (user_id, service_id, reference, idempotency_key, wallet_transaction_id, masked_identifier, identifier_hash,
           consent_accepted, consent_purpose, consent_timestamp, slip_type, verification_method, is_refundable, status,
           environment, amount_due_kobo, amount_charged_kobo)
          VALUES (?, ?, ?, ?, NULL, ?, ?, 1, ?, ?, ?, 'manual_admin', 1, 'reserved', 'manual', ?, 0)`)
          .bind(user.id, service.id, reference, idempotencyKey, maskIdentifier(nin),
            hmacIdentifier('nin_validation:' + nin, env.ENCRYPTION_KEY), consentPurpose || 'NIN Validation data-owner consent',
            now, validationType, priceKobo),
        db.prepare(`INSERT INTO verification_results (request_id, user_id, summary_status, authorized_data_encrypted, retention_expires_at)
          SELECT id, ?, 'PENDING', ?, ? FROM verification_requests WHERE reference = ? AND status = 'reserved'`)
          .bind(user.id, encrypted, expiry, reference),
        db.prepare(`UPDATE wallets SET balance_kobo = balance_kobo - ?, total_spent_kobo = total_spent_kobo + ?, version = version + 1, updated_at = ?
          WHERE id = ? AND balance_kobo >= ?
            AND EXISTS (SELECT 1 FROM verification_requests vr JOIN verification_results res ON res.request_id = vr.id WHERE vr.reference = ? AND vr.status = 'reserved' AND vr.wallet_transaction_id IS NULL)
            AND NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)`)
          .bind(priceKobo, priceKobo, now, wallet.id, priceKobo, reference, ledgerKey),
        db.prepare(`INSERT INTO wallet_transactions (wallet_id, user_id, reference, idempotency_key, type, category, amount_kobo, balance_before_kobo, balance_after_kobo, status, description, metadata_json, created_at)
          SELECT ?, ?, ?, ?, 'debit', 'nin_validation', ?, balance_kobo + ?, balance_kobo, 'completed', ?, ?, ?
          FROM wallets WHERE id = ? AND changes() > 0`)
          .bind(wallet.id, user.id, generateReference('WAL'), ledgerKey, priceKobo, priceKobo,
            'NIN Validation (' + validationType + ') ' + maskIdentifier(nin),
            JSON.stringify({ verificationReference: reference, serviceCode: 'nin_validation', validationType, priceSnapshotKobo: priceKobo }), now, wallet.id),
        db.prepare(`UPDATE verification_requests SET wallet_transaction_id = (SELECT id FROM wallet_transactions WHERE idempotency_key = ?),
          status = 'pending', amount_charged_kobo = ? WHERE reference = ? AND status = 'reserved'
          AND EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)`)
          .bind(ledgerKey, priceKobo, reference, ledgerKey),
        db.prepare(`INSERT INTO notifications (user_id, title, message, type, is_read, created_at)
          SELECT ?, 'NIN Validation request received', ?, 'info', 0, ?
          WHERE EXISTS (SELECT 1 FROM verification_requests WHERE reference = ? AND status = 'pending' AND wallet_transaction_id IS NOT NULL)`)
          .bind(user.id, 'Your NIN Validation request (' + reference + ') has been paid and sent to the VerifyPlus admin queue.', now, reference),
        db.prepare(`INSERT INTO audit_logs (actor_user_id, actor_role, action, resource_type, resource_id, details_redacted, ip_address, created_at)
          SELECT ?, 'customer', 'nin_validation.submitted', 'verification_request', ?, ?, ?, ?
          WHERE EXISTS (SELECT 1 FROM verification_requests WHERE reference = ? AND status = 'pending' AND wallet_transaction_id IS NOT NULL)`)
          .bind(user.id, reference, JSON.stringify({ validationType, amountKobo: priceKobo, ninMasked: maskIdentifier(nin) }), clientIp, now, reference),
        db.prepare(`DELETE FROM verification_requests WHERE reference = ? AND status = 'reserved' AND wallet_transaction_id IS NULL`)
          .bind(reference),
      ]);
    } catch {
      const prior = await db.prepare('SELECT reference, status FROM verification_requests WHERE user_id = ? AND idempotency_key = ? LIMIT 1')
        .bind(user.id, idempotencyKey).first<{ reference: string; status: string }>();
      if (prior) return json({ duplicate: true, reference: prior.reference, status: prior.status, message: 'Existing request returned safely; no second wallet charge was made.' });
      return json({ error: 'The request could not be committed safely. No charge was made; check your history before retrying.' }, 503);
    }
    const reserved = Number(batch[0]?.meta.changes || 0) === 1;
    const walletChanged = Number(batch[2]?.meta.changes || 0) === 1;
    const ledgerAdded = Number(batch[3]?.meta.changes || 0) === 1;
    const activated = Number(batch[4]?.meta.changes || 0) === 1;
    if (!reserved) {
      const prior = await db.prepare('SELECT reference, status FROM verification_requests WHERE user_id = ? AND idempotency_key = ? LIMIT 1')
        .bind(user.id, idempotencyKey).first<{ reference: string; status: string }>();
      if (prior) return json({ duplicate: true, reference: prior.reference, status: prior.status, message: 'Existing request returned safely; no second wallet charge was made.' });
      return json({ error: 'The request could not be reserved safely. No charge was made.' }, 409);
    }
    if (!walletChanged || !ledgerAdded || !activated) {
      return json({ error: 'Your wallet balance changed before payment could complete. No charge was made; refresh and try again.' }, 409);
    }
    const balance = await db.prepare('SELECT balance_kobo FROM wallets WHERE id = ?').bind(wallet.id).first<{ balance_kobo: number }>();
    return json({ reference, status: 'pending', charged: true, amountChargedKobo: priceKobo, balanceAfterKobo: Number(balance?.balance_kobo || 0), message: 'Payment successful. Your request is now in the VerifyPlus admin queue.' }, 201);
  }

  const idempotencyKey = `verification:${user.id}:${idempotencyInput}`;
  const existing = await db.prepare(
    'SELECT reference, status FROM verification_requests WHERE user_id = ? AND idempotency_key = ? LIMIT 1',
  ).bind(user.id, idempotencyKey).first<{ reference: string; status: string }>();
  if (existing) return json({ duplicate: true, reference: existing.reference, status: existing.status, message: 'Existing request returned safely; no second charge was made.' });

  // Enforce service availability before checking Transaction PIN, touching wallets, or calling providers.
  const service = await db.prepare(
    'SELECT id, code, name, category, provider_operation, price_kobo, is_enabled, is_refundable, input_fields_json, authorized_fields_json FROM verification_services WHERE code = ? AND is_enabled = 1 LIMIT 1',
  ).bind(serviceCode).first<Record<string, unknown>>();
  if (!service) {
    const disabledService = await db.prepare(
      'SELECT code, name FROM verification_services WHERE code = ? LIMIT 1',
    ).bind(serviceCode).first<{ code: string; name: string }>();
    if (disabledService) {
      return json({ error: `${disabledService.name} is currently disabled by the administrator. No provider request was sent and no wallet charge was made.`, code: 'SERVICE_DISABLED' }, 403);
    }
    return json({ error: 'Selected verification service is currently unavailable.', code: 'SERVICE_DISABLED' }, 404);
  }
  // BVN requests use the configured VerifyPlatform endpoint and the same live-provider,
  // service-enabled, input-validation, payment, and official-slip checks as other services.
  if (Number(service.is_refundable) === 0 && body.nonRefundableAccepted !== true) {
    return json({ error: `Please confirm that ${String(service.name)} fees are non-refundable before submitting.` }, 400);
  }

  if (!deps.allowApiKey) {
    const pinRow = await db.prepare('SELECT transaction_pin_hash FROM users WHERE id = ? LIMIT 1')
      .bind(user.id).first<{ transaction_pin_hash: string | null }>();
    if (!pinRow?.transaction_pin_hash) {
      return json({ code: 'PIN_NOT_SET', error: 'Set up your 4-digit Transaction PIN in Account & Profile before submitting requests.' }, 403);
    }
    if (!/^\d{4}$/.test(transactionPin) || !(await verifyScryptPassword(transactionPin, pinRow.transaction_pin_hash))) {
      return json({ code: 'INVALID_PIN', error: 'Incorrect 4-digit Transaction PIN.' }, 403);
    }
  }

  const inputSchema = parseJson<Array<{ name: string; label?: string; required?: boolean; pattern?: string }>>(service.input_fields_json, []);
  for (const def of ['nin_verify', 'nin_personalisation', 'ipe_clearance'].includes(serviceCode) ? [] : inputSchema) {
    const value = fields[def.name] || '';
    if (def.required && !value) return json({ error: `${def.label || def.name} is required.` }, 400);
    if (value && def.pattern) {
      try { if (!new RegExp(def.pattern).test(value)) return json({ error: `${def.label || def.name} format is invalid.` }, 400); }
      catch { return json({ error: 'This service has an invalid input rule. Please contact support.' }, 503); }
    }
  }
  if (serviceCode === 'nin_personalisation' && !/^[A-Za-z0-9]{15}$/.test(fields.trackingId || fields.tracking_id || '')) {
    return json({ error: 'Enter the required 15-character alphanumeric Personalisation Tracking ID.' }, 400);
  }
  if (serviceCode === 'ipe_clearance' && !/^[A-Za-z0-9]{1,20}$/.test(fields.trackingId || fields.trackingID || '')) {
    return json({ error: 'Enter the IPE Clearance Tracking ID (1–20 letters or numbers).' }, 400);
  }
  if (serviceCode === 'nin_verify') {
    if (!['nin', 'phone', 'tracking_id', 'demographic'].includes(verificationMethod)) return json({ error: 'Select a NIN verification method.' }, 400);
    if (!['basic', 'regular', 'standard', 'premium', 'vnin'].includes(slipType)) return json({ error: 'Select a valid NIN slip type.' }, 400);
    if (verificationMethod === 'nin' && !/^\d{11}$/.test(fields.nin || '')) return json({ error: 'Enter a valid 11-digit NIN.' }, 400);
    if (verificationMethod === 'phone' && !/^\d{10,14}$/.test(fields.phone || '')) return json({ error: 'Enter a valid phone number.' }, 400);
    if (verificationMethod === 'tracking_id' && (fields.trackingId || '').length < 6) return json({ error: 'Enter a valid Tracking ID.' }, 400);
    if (verificationMethod === 'demographic' && (!(fields.firstName || '') || !(fields.lastName || '') || !(fields.dateOfBirth || '') || !['MALE', 'FEMALE'].includes((fields.gender || '').toUpperCase()))) return json({ error: 'Enter first name, last name, date of birth, and gender.' }, 400);
    if (verificationMethod === 'demographic' && slipType !== 'premium') return json({ error: 'Demographic NIN verification requires Premium slip.' }, 400);
  }
  if (serviceCode === 'bvn_verify') {
    if (!/^\d{11}$/.test(fields.bvn || '')) return json({ error: 'Enter a valid 11-digit BVN.' }, 400);
    if (!['standard', 'premium'].includes(slipType)) return json({ error: 'Select a BVN Standard or Premium slip.' }, 400);
  }

  const rawIdentifier = fields.nin || fields.bvn || fields.trackingId || fields.phone || fields.rcNumber || fields.number || fields.tcc_number || fields.tax_number || fields.vehicle_number || fields.vin || fields.meter_number || fields.account_number ||
    (fields.firstName || fields.lastName ? `${fields.firstName || ''} ${fields.lastName || ''}`.trim() : '') || fields.identifier || Object.values(fields).find((value) => Boolean(value)) || '';
  if (!rawIdentifier) return json({ error: 'Required identity details are missing.' }, 400);
  const identifierHash = env.ENCRYPTION_KEY
    ? hmacIdentifier(`${serviceCode}:${rawIdentifier}`, env.ENCRYPTION_KEY)
    : null;
  if (!identifierHash) {
    return json({ error: 'Secure identity-data processing is temporarily unavailable.' }, 503);
  }

  // A provider timeout or missing slip can happen after VerifyPlatform has already charged.
  // Block a fresh submission for the same customer, service and identity until the
  // original request is reconciled; this prevents a second provider debit.
  const unresolved = await db.prepare(
    `SELECT reference, status, provider_status
     FROM verification_requests
     WHERE user_id = ? AND service_id = ? AND identifier_hash = ?
       AND status IN ('processing', 'needs_reconciliation')
     ORDER BY created_at DESC LIMIT 1`,
  ).bind(user.id, Number(service.id), identifierHash)
    .first<{ reference: string; status: string; provider_status: string | null }>();
  if (unresolved) {
    return json({
      code: 'VERIFICATION_RECONCILIATION_REQUIRED',
      reference: unresolved.reference,
      status: unresolved.status,
      providerStatus: unresolved.provider_status || null,
      error: 'An earlier verification for these details is still being reconciled. Do not submit again; this request must be resolved first to avoid another provider charge.',
      providerRequestSent: false,
      walletCharged: false,
    }, 409);
  }

  if (env.VERIFICATION_SUBMISSIONS_ENABLED !== 'true') {
    return json({ error: 'Paid external verification submissions are temporarily disabled while the VerifyPlatform integration is being certified. No provider request was sent and no wallet charge was made.', code: 'VERIFICATION_SUBMISSIONS_PAUSED' }, 503);
  }

  const config = await db.prepare(
    "SELECT provider_name, base_url, environment, api_key_encrypted, endpoint_mappings_json, timeout_ms, is_enabled FROM provider_api_configurations WHERE provider_name = 'VerifyPlatform' LIMIT 1",
  ).first<Record<string, unknown>>();
  if (!config || Number(config.is_enabled) !== 1 || String(config.environment) !== 'live') {
    return json({ error: 'This verification service is not connected to an active live provider. No request was sent and your wallet was not charged.', code: 'PROVIDER_NOT_READY' }, 503);
  }
  const baseUrl = safeProviderBase(String(config.base_url || ''));
  const apiKey = decryptSecretValue(typeof config.api_key_encrypted === 'string' ? config.api_key_encrypted : null, env.ENCRYPTION_KEY);
  let approvedVerifyPlatformOrigin = false;
  try { approvedVerifyPlatformOrigin = Boolean(baseUrl && new URL(baseUrl).hostname.toLowerCase() === 'verifyplatform.com'); } catch { approvedVerifyPlatformOrigin = false; }
  if (!baseUrl || !approvedVerifyPlatformOrigin || !apiKey) return json({ error: 'The live VerifyPlatform configuration is incomplete or does not use the official provider origin. No request was sent and no charge was made.', code: 'PROVIDER_NOT_READY' }, 503);

  const mappings = parseJson<Record<string, unknown>>(config.endpoint_mappings_json, {});
  const providerName = String(config.provider_name || '').trim();
  if (providerName.toLowerCase() !== 'verifyplatform') {
    return json({ error: 'VerifyPlatform is not the configured identity provider. No provider request was sent and no wallet charge was made.', code: 'PROVIDER_NOT_READY' }, 503);
  }
  const supportedVerifyPlatformServices = new Set(['nin_verify','bvn_verify','ipe_clearance','ipe_modification_clearance','nin_personalisation', ...VERIFYPLATFORM_MANUAL_SERVICES]);
  const isVerifyPlatformLookup = serviceCode.startsWith('vp_lookup_') || serviceCode === 'cac_verify';
  const manualCodeInfo = resolveVerifyPlatformManualCode(serviceCode);
  const providerManualServiceCode = manualCodeInfo?.serviceCode || serviceCode;
  const isVerifyPlatformManual = Boolean(manualCodeInfo);
  const manualCatalogue = parseJson<{ services?: Array<{ service?: string; type?: string; price?: number; available?: boolean; fields?: Array<{ name?: string; required?: boolean }>; files?: Array<{ name?: string; required?: boolean; accept?: string }> }> }>(mappings.__verifyplatform_manual_catalog, {});
  const manualTypes = Array.isArray(manualCatalogue.services) ? manualCatalogue.services : [];
  const requestedManualType = String(manualCodeInfo?.type || fields.type || fields.modificationType || '').trim().toLowerCase();
  const manualMatches = isVerifyPlatformManual ? manualTypes.filter(item => item.service === providerManualServiceCode) : [];
  const selectedManual = isVerifyPlatformManual
    ? manualMatches.find(item => item.type === requestedManualType) || (manualMatches.length === 1 ? manualMatches[0] : undefined)
    : undefined;
  if (isVerifyPlatformManual && (!selectedManual || selectedManual.available !== true)) {
    return json({ error: 'This VerifyPlatform manual service/type is not currently available in your account catalogue. No provider request was sent and no wallet charge was made.', code: 'PROVIDER_SERVICE_UNAVAILABLE' }, 503);
  }
  const instantCatalogue = parseJson<{ services?: Array<{ service?: string; available?: boolean }> }>(mappings.__verifyplatform_catalog, {});
  const availableLookupCodes = new Set((Array.isArray(instantCatalogue.services) ? instantCatalogue.services : [])
    .filter((item) => item && item.available === true && typeof item.service === 'string').map((item) => item.service as string));
  const lookupCode = serviceCode === 'cac_verify' ? 'cac_basic' : serviceCode.startsWith('vp_lookup_') ? serviceCode.slice('vp_lookup_'.length) : '';
  if (isVerifyPlatformLookup && !availableLookupCodes.has(lookupCode)) {
    return json({ error: 'This lookup is not currently available in your VerifyPlatform account. No provider request was sent and no wallet charge was made.', code: 'PROVIDER_SERVICE_UNAVAILABLE' }, 503);
  }
  if (!supportedVerifyPlatformServices.has(providerManualServiceCode) && !isVerifyPlatformLookup) {
    return json({ error: 'This service is not yet connected to VerifyPlatform. No provider request was sent and no wallet charge was made.', code: 'PROVIDER_MAPPING_NOT_DOCUMENTED' }, 503);
  }
  const operation = String(service.provider_operation || '');
  const verifyplatform = true;
  const providerOrderReference = generateReference('VER');
  const providerFields = isVerifyPlatformManual
    ? { ...fields, ...(selectedManual?.type ? { type: selectedManual.type } : {}) }
    : fields;
  const verifyPlatformRequest = buildVerifyPlatformRequest({ serviceCode: providerManualServiceCode, fields: providerFields, apiKey, slipType: slipType || 'regular', verificationMethod: verificationMethod || 'nin', reference: providerOrderReference });
  if (!verifyPlatformRequest || (verifyPlatformRequest.contentType !== 'json' && verifyPlatformRequest.contentType !== 'form')) {
    return json({ error: 'This service does not yet have a safe VerifyPlatform request mapping. No provider request was sent and no wallet charge was made.', code: 'PROVIDER_MAPPING_NOT_DOCUMENTED' }, 503);
  }
  const endpointPath = verifyPlatformRequest.path;
  if (!endpointPath.startsWith('/') || endpointPath.startsWith('//') || endpointPath.includes('://') || endpointPath.includes('..') || endpointPath.includes('\\') || /[\\r\\n]/.test(endpointPath) || endpointPath.length > 200) {
    return json({ error: 'This service has no approved VerifyPlatform endpoint configured. No request was sent and no charge was made.', code: 'PROVIDER_ENDPOINT_NOT_CONFIGURED' }, 503);
  }
  const method = verifyPlatformRequest.method;
  const payload = verifyPlatformRequest.body;
  let providerRequestBody: BodyInit | undefined;
  if (method === 'POST' && verifyPlatformRequest.contentType === 'form') {
    const formData = new FormData();
    for (const [key, value] of Object.entries(payload)) {
      if (typeof value !== 'string') return json({ error: 'The manual service form contains an invalid field. No provider request was sent and no wallet charge was made.' }, 400);
      const match = /^data:(application\/pdf|image\/jpeg|image\/png);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
      if (match) {
        let binary: string;
        try { binary = atob(match[2]); } catch { return json({ error: 'A provider-required upload is not valid base64 data. No provider request was sent and no wallet charge was made.' }, 400); }
        if (binary.length <= 0 || binary.length > 5 * 1024 * 1024) return json({ error: 'Each provider-required upload must be 5 MB or smaller. No provider request was sent and no wallet charge was made.' }, 400);
        const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
        const fileBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
        const mime = match[1];
        const extension = mime === 'application/pdf' ? 'pdf' : mime === 'image/png' ? 'png' : 'jpg';
        const fileSpec = selectedManual?.files?.find(file => file.name === key);
        if (!fileSpec) return json({ error: 'This upload is not listed as a required file for the selected VerifyPlatform service. No provider request was sent and no wallet charge was made.' }, 400);
        const providerAccept = String(fileSpec.accept || '').toLowerCase();
        if (providerAccept && !providerAccept.includes(extension) && !providerAccept.includes(mime)) {
          return json({ error: 'The uploaded file type does not match VerifyPlatform’s requirements for ' + key + '. No provider request was sent and no wallet charge was made.' }, 400);
        }
        formData.append(key, new Blob([fileBuffer], { type: mime }), key + '.' + extension);
      } else {
        formData.append(key, value);
      }
    }
    providerRequestBody = formData;
  } else if (method === 'POST') {
    providerRequestBody = JSON.stringify(payload);
  }

  const validationPrices = parseJson<Record<string, number>>(mappings.__nin_validation_prices__, {});
  const configuredValidationPrice = serviceCode === 'nin_validation' ? Number(validationPrices[fields.validationType || '']) : NaN;
  const manualProviderPriceKobo = isVerifyPlatformManual && selectedManual
    ? Math.round(Number(selectedManual.price) * 100) : NaN;
  let priceKobo = isVerifyPlatformManual
    ? manualProviderPriceKobo
    : Number.isSafeInteger(configuredValidationPrice) && configuredValidationPrice > 0 && configuredValidationPrice <= 100_000_000
      ? configuredValidationPrice : (serviceCode === 'nin_validation' ? 95000 : Number(service.price_kobo));
  if (!Number.isSafeInteger(priceKobo) || priceKobo <= 0) return json({ error: 'The service price is invalid. Please contact support.' }, 503);
  const wallet = await db.prepare('SELECT id, balance_kobo FROM wallets WHERE user_id = ? LIMIT 1')
    .bind(user.id).first<{ id: number; balance_kobo: number }>();
  if (!wallet) return json({ error: 'Wallet not found.' }, 404);
  if (Number(wallet.balance_kobo) < priceKobo) return json({ error: 'Insufficient wallet balance. Please fund your wallet and try again.', requiredKobo: priceKobo, balanceKobo: Number(wallet.balance_kobo) }, 402);

  const reference = generateReference('VER');
  const now = new Date().toISOString();
  let inserted: { id: number } | null = null;
  try {
    inserted = await db.prepare(
      `INSERT INTO verification_requests
       (user_id, service_id, reference, idempotency_key, wallet_transaction_id, masked_identifier, identifier_hash,
        consent_accepted, consent_purpose, consent_timestamp, slip_type, verification_method, is_refundable, status,
        environment, amount_due_kobo, amount_charged_kobo)
       VALUES (?, ?, ?, ?, NULL, ?, ?, 1, ?, ?, ?, ?, ?, 'processing', 'live', ?, 0)
       RETURNING id`,
    ).bind(user.id, Number(service.id), reference, idempotencyKey,
      String(service.category) === 'CAC' ? rawIdentifier.toUpperCase().slice(0, 80) : maskIdentifier(rawIdentifier),
      identifierHash,
      consentPurpose, now, slipType || null, verificationMethod || null, Number(service.is_refundable), priceKobo)
      .first<{ id: number }>();
  } catch {
    // A concurrent retry can win the unique idempotency constraint after our initial lookup.
    // Re-read the owner-scoped request rather than turning a safe duplicate into an HTTP 500.
    const duplicate = await db.prepare('SELECT reference, status FROM verification_requests WHERE user_id = ? AND idempotency_key = ? LIMIT 1')
      .bind(user.id, idempotencyKey).first<{ reference: string; status: string }>();
    if (duplicate) return json({ duplicate: true, reference: duplicate.reference, status: duplicate.status, message: 'Existing request returned safely; no second provider request or wallet charge was made.' });
    return json({ error: 'Unable to reserve this request safely. Check your history before retrying.' }, 503);
  }
  if (!inserted?.id) {
    const duplicate = await db.prepare('SELECT reference, status FROM verification_requests WHERE user_id = ? AND idempotency_key = ? LIMIT 1')
      .bind(user.id, idempotencyKey).first<{ reference: string; status: string }>();
    if (duplicate) return json({ duplicate: true, reference: duplicate.reference, status: duplicate.status });
    return json({ error: 'Unable to reserve this request safely. Check your history before retrying.' }, 409);
  }

  const controller = new AbortController();
  const timeoutMs = Math.max(3000, Math.min(90000, Number(config.timeout_ms) || 90000));
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  let responseBody: Record<string, unknown>;
  let rawProviderText = '';
  let networkFailureCode = 'PROVIDER_NETWORK_UNKNOWN';
  const startedAt = Date.now();
  try {
    const target = joinProviderEndpoint(baseUrl, endpointPath);
    const fetchUrl = target;
    response = await fetch(fetchUrl, {
      method,
      headers: verifyPlatformRequest.headers,
      body: providerRequestBody,
      signal: controller.signal,
      redirect: 'error',
    });
    const rawText = await response.text();
    rawProviderText = rawText;
    if (rawText.length > 15 * 1024 * 1024) throw new Error('Provider response exceeded the 15 MB safety limit.');
    try {
      const parsed: unknown = rawText ? JSON.parse(rawText) : {};
      responseBody = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
    } catch { responseBody = {}; }
  } catch (error) {
    networkFailureCode = error instanceof Error && error.name === 'AbortError' ? 'PROVIDER_TIMEOUT' : 'PROVIDER_NETWORK_UNKNOWN';
    clearTimeout(timer);
    const networkDurationMs = Date.now() - startedAt;
    const networkDiagnostic = networkFailureCode === 'PROVIDER_TIMEOUT'
      ? 'The provider request timed out before VerifyPlus received a complete response.'
      : 'The provider connection ended before VerifyPlus could confirm the response.';
    await db.prepare(
      `INSERT INTO api_request_logs
       (request_id, service_code, endpoint_path, http_method, http_status, duration_ms, environment, request_redacted, response_redacted, error_code, created_at)
       VALUES (?, ?, ?, ?, NULL, ?, 'live', ?, ?, ?, ?)`,
    ).bind(Number(inserted.id), serviceCode, endpointPath, method, networkDurationMs,
      JSON.stringify({ reference, maskedIdentifier: maskIdentifier(rawIdentifier), operation }),
      JSON.stringify({ status: 'PROVIDER_OUTCOME_UNKNOWN', providerMessage: networkDiagnostic }),
      networkFailureCode, new Date().toISOString()).run();
    await db.prepare(
      "UPDATE verification_requests SET status = 'needs_reconciliation', provider_status = 'PROVIDER_OUTCOME_UNKNOWN', error_code = ?, error_message = 'The provider outcome could not be confirmed. Check status before retrying; no wallet charge was made.' WHERE id = ?",
    ).bind(networkFailureCode, Number(inserted.id)).run();
    return json({ reference, status: 'needs_reconciliation', charged: false, error: 'The provider outcome could not be confirmed. Check status before retrying; no wallet charge was made.' }, 202);
  } finally { clearTimeout(timer); }

  const durationMs = Date.now() - startedAt;
  const dataNode = responseBody.data && typeof responseBody.data === 'object' ? responseBody.data as Record<string, unknown> : {};
  const resultNode = dataNode.result && typeof dataNode.result === 'object' ? dataNode.result as Record<string, unknown> : {};
  const statusText = String(responseBody.status ?? dataNode.status ?? resultNode.status ?? '').toLowerCase();
  const responseCode = String(responseBody.response_code ?? dataNode.response_code ?? resultNode.response_code ?? '');
  const lookupNotFound = false; // VerifyPlatform not-found results are not billable successes.
  const explicitSuccess = responseCode === '00' || responseBody.success === true || dataNode.success === true || resultNode.success === true ||
    responseBody.status === true || ['success', 'succeeded', 'verified', 'ok', 'true', 'completed', 'complete'].includes(statusText);
  const explicitFailure = !lookupNotFound && ((verifyplatform && ['01', '02', '03', '04', '05', '06', '07', '08', '09'].includes(responseCode)) || responseBody.success === false || dataNode.success === false || resultNode.success === false ||
    ['failed', 'failure', 'error', 'false', 'not_found', 'rejected', 'invalid nin'].includes(statusText));
  if (isVerifyPlatformManual && response.ok && (responseBody.success === true || dataNode.success === true)) {
    const providerAmountNaira = Number(dataNode.amount_charged ?? responseBody.amount_charged);
    const providerAmountKobo = Math.round(providerAmountNaira * 100);
    if (!Number.isFinite(providerAmountNaira) || !Number.isSafeInteger(providerAmountKobo) || providerAmountKobo <= 0 || providerAmountKobo > 100_000_000) {
      const uncertainTransaction = String(dataNode.transaction_id || responseBody.transaction_id || '').slice(0, 120);
      await db.prepare("UPDATE verification_requests SET status = 'needs_reconciliation', provider_reference = ?, provider_status = 'ACCEPTED_PRICE_UNCONFIRMED', error_code = 'PROVIDER_AMOUNT_UNCONFIRMED', error_message = 'VerifyPlatform accepted the manual order but did not return a valid amount_charged. Customer settlement is paused for reconciliation.' WHERE id = ?")
        .bind(uncertainTransaction || reference, Number(inserted.id)).run();
      return json({ reference, status: 'needs_reconciliation', providerStatus: 'ACCEPTED_PRICE_UNCONFIRMED', charged: false, error: 'VerifyPlatform accepted the order but its charged amount could not be verified. The request is saved for safe reconciliation; do not submit it again.' }, 202);
    }
    priceKobo = providerAmountKobo;
    await db.prepare("UPDATE verification_requests SET amount_due_kobo = ? WHERE id = ? AND status = 'processing' AND wallet_transaction_id IS NULL")
      .bind(priceKobo, Number(inserted.id)).run();
  }
  const pending = response.status === 202 || ['pending', 'processing', 'queued', 'submitted', 'accepted', 'in_progress'].includes(statusText) || ['pending','processing','accepted','queued'].includes(String(dataNode.status || '').toLowerCase());
  const providerReference = isVerifyPlatformManual
    ? providerOrderReference
    : ['ipe_clearance', 'ipe_modification_clearance', 'ipe_modification'].includes(serviceCode)
      ? String(fields.trackingId || fields.trackingID || resultNode.trackingID || dataNode.trackingID || '').slice(0, 120)
      : String(responseBody.ticket_id || resultNode.ticket_id || dataNode.ticket_id || responseBody.transaction_id || resultNode.transaction_id || dataNode.transaction_id || dataNode.reference || responseBody.reference || reference).slice(0, 120);
  const safeStatus = response.ok ? (pending ? 'SUBMITTED_PENDING' : lookupNotFound ? 'NOT_FOUND' : explicitSuccess ? 'VERIFIED' : explicitFailure ? 'PROVIDER_FAILED' : 'SUCCESS_UNCONFIRMED') : `HTTP_${response.status}`;

  await db.prepare(
    `INSERT INTO api_request_logs
     (request_id, service_code, endpoint_path, http_method, http_status, duration_ms, environment, request_redacted, response_redacted, error_code, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'live', ?, ?, ?, ?)`,
  ).bind(Number(inserted.id), serviceCode, endpointPath, method, response.status, durationMs,
    JSON.stringify({ reference, maskedIdentifier: maskIdentifier(rawIdentifier), operation }),
    JSON.stringify({ status: safeStatus, providerReference, responseCode: responseCode || null,
      providerMessage: safeProviderDiagnostic(responseBody, rawProviderText),
      responseKeys: Object.keys(responseBody).slice(0, 30) }),
    explicitFailure || !response.ok ? 'PROVIDER_FAILED' : null, new Date().toISOString()).run();

  if (!response.ok && response.status < 500 && response.status !== 429 || explicitFailure) {
    await db.prepare(
      "UPDATE verification_requests SET status = 'failed', provider_reference = ?, provider_status = ?, error_code = 'PROVIDER_FAILED', error_message = ?, completed_at = ? WHERE id = ?",
    ).bind(providerReference, safeStatus,
      safeProviderDiagnostic(responseBody, rawProviderText) || 'The provider could not complete this verification. Your wallet was not charged.',
      new Date().toISOString(), Number(inserted.id)).run();
    return json({ reference, status: 'failed', charged: false, error: 'The provider could not complete this verification. Your wallet was not charged.' }, 422);
  }
  const chargeOnProviderAcceptance = response.ok && pending &&
    (isVerifyPlatformManual || (['nin_personalisation', 'ipe_clearance', 'ipe_modification_clearance'].includes(serviceCode) && Number(service.is_refundable) === 0));
  if (chargeOnProviderAcceptance) {
    const pendingData = extractAuthorizedData(responseBody, parseJson(service.authorized_fields_json, []), rawIdentifier);
    const pendingEncrypted = encryptSecretValue(JSON.stringify({ ...pendingData, requestStatus: 'pending', trackingNote: String(responseBody.message || dataNode.message || 'Provider accepted the request and is processing it.'), __settlementAmountKobo: priceKobo }), env.ENCRYPTION_KEY);
    if (!pendingEncrypted) {
      await db.prepare("UPDATE verification_requests SET status = 'needs_reconciliation', provider_reference = ?, provider_status = 'ACCEPTED_AWAITING_SECURE_STORAGE', error_code = 'RESULT_ENCRYPTION_FAILED', error_message = 'The provider accepted this non-refundable request, but secure result storage needs support review.' WHERE id = ?")
        .bind(providerReference, Number(inserted.id)).run();
      return json({ reference, status: 'needs_reconciliation', charged: false, error: 'Provider accepted the request, but secure result storage needs support review.' }, 202);
    }
    const expiry = new Date(Date.now() + 30 * 86400000).toISOString();
    await db.prepare("INSERT OR IGNORE INTO verification_results (request_id, user_id, summary_status, authorized_data_encrypted, retention_expires_at) VALUES (?, ?, 'PENDING', ?, ?)")
      .bind(Number(inserted.id), user.id, pendingEncrypted, expiry).run();
    const ledgerKey = `debit:${idempotencyKey}`;
    const acceptedAt = new Date().toISOString();
    const acceptedBatch = await db.batch([
      db.prepare("UPDATE wallets SET balance_kobo = balance_kobo - ?, total_spent_kobo = total_spent_kobo + ?, version = version + 1, updated_at = ? WHERE id = ? AND balance_kobo >= ? AND NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?) AND EXISTS (SELECT 1 FROM verification_requests WHERE id = ? AND user_id = ? AND status = 'processing' AND wallet_transaction_id IS NULL)")
        .bind(priceKobo, priceKobo, acceptedAt, Number(wallet.id), priceKobo, ledgerKey, Number(inserted.id), user.id),
      db.prepare("INSERT INTO wallet_transactions (wallet_id, user_id, reference, idempotency_key, type, category, amount_kobo, balance_before_kobo, balance_after_kobo, status, description, metadata_json, created_at) SELECT ?, ?, ?, ?, 'debit', 'verification', ?, balance_kobo + ?, balance_kobo, 'completed', ?, ?, ? FROM wallets WHERE id = ? AND changes() > 0")
        .bind(Number(wallet.id), user.id, generateReference('WAL'), ledgerKey, priceKobo, priceKobo, `${String(service.name)} (${maskIdentifier(rawIdentifier)})`, JSON.stringify({ verificationReference: reference, serviceCode, chargedOnProviderAcceptance: true }), acceptedAt, Number(wallet.id)),
      db.prepare("UPDATE verification_requests SET wallet_transaction_id = (SELECT id FROM wallet_transactions WHERE idempotency_key = ?), status = 'pending', provider_reference = ?, provider_status = ?, amount_charged_kobo = ?, error_code = NULL, error_message = NULL WHERE id = ? AND status = 'processing' AND EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)")
        .bind(ledgerKey, providerReference, safeStatus, priceKobo, Number(inserted.id), ledgerKey),
    ]);
    if (Number(acceptedBatch[2]?.meta.changes || 0) !== 1) {
      await db.prepare("UPDATE verification_requests SET status = 'needs_reconciliation', provider_reference = ?, provider_status = 'ACCEPTED_AWAITING_SETTLEMENT', error_code = 'WALLET_SETTLEMENT_PENDING', error_message = 'The provider accepted the request. VerifyPlus wallet settlement needs reconciliation.' WHERE id = ? AND status = 'processing'")
        .bind(providerReference, Number(inserted.id)).run();
      return json({ reference, status: 'needs_reconciliation', charged: false, error: 'The provider accepted the request, but wallet settlement needs reconciliation. Do not submit it again.' }, 202);
    }
    const acceptedWallet = await db.prepare('SELECT balance_kobo FROM wallets WHERE id = ?').bind(Number(wallet.id)).first<{ balance_kobo: number }>();
    return json({ reference, status: 'pending', providerStatus: safeStatus, charged: true, amountChargedKobo: priceKobo, balanceAfterKobo: Number(acceptedWallet?.balance_kobo || 0), message: 'Provider accepted your request. Payment is complete and processing is underway.' }, 202);
  }
  if (!response.ok || pending || !explicitSuccess) {
    const message = pending
      ? 'Your request is being processed. Check your verification history for updates.'
      : 'The provider outcome is not confirmed. Check status before retrying; no wallet charge was made.';
    await db.prepare(
      "UPDATE verification_requests SET status = 'needs_reconciliation', provider_reference = ?, provider_status = ?, error_code = 'PROVIDER_OUTCOME_UNKNOWN', error_message = ? WHERE id = ?",
    ).bind(providerReference, safeStatus, message, Number(inserted.id)).run();
    return json({ reference, status: 'needs_reconciliation', providerStatus: safeStatus, charged: false, error: message }, 202);
  }

  const lookupAllowedFields = parseJson<string[]>(service.authorized_fields_json, []);
  if (isVerifyPlatformLookup || serviceCode === 'cac_verify') {
    const lookupData = responseBody.data && typeof responseBody.data === 'object' && !Array.isArray(responseBody.data) ? responseBody.data as Record<string, unknown> : {};
    for (const key of Object.keys(lookupData).filter((key) => /^[A-Za-z][A-Za-z0-9_]{0,49}$/.test(key) && !/(photo|image|base64|token|password|secret|raw_document)/i.test(key)).slice(0, 50)) lookupAllowedFields.push(key);
  }
  const authorizedData = extractAuthorizedData(responseBody, lookupAllowedFields, rawIdentifier);
  if (lookupNotFound) authorizedData.verificationStatus = 'NOT_FOUND';

  // NIN and BVN slip services are not complete for the customer until the provider PDF
  // is securely captured and validated. Never debit the wallet when the slip is absent.
  if (verifyplatform && ['nin_verify', 'bvn_verify'].includes(serviceCode) && typeof authorizedData.pdfBase64 !== 'string') {
    const identityLabel = serviceCode === 'bvn_verify' ? 'BVN' : 'NIN';
    const partialEncrypted = encryptSecretValue(JSON.stringify({
      ...authorizedData,
      verificationStatus: 'VERIFIED',
      __settlementAmountKobo: priceKobo,
    }), env.ENCRYPTION_KEY);
    const missingSlipMessage = `VerifyPlatform confirmed the ${identityLabel} result, but VerifyPlus did not receive a valid PDF slip. Your wallet has not been charged. Support must recover and verify the original slip before completion.`;
    if (partialEncrypted) {
      const partialExpiry = new Date(Date.now() + 30 * 86400000).toISOString();
      await db.batch([
        db.prepare("INSERT INTO verification_results (request_id, user_id, summary_status, authorized_data_encrypted, retention_expires_at) VALUES (?, ?, 'VERIFIED', ?, ?) ON CONFLICT(request_id) DO UPDATE SET summary_status = 'VERIFIED', authorized_data_encrypted = excluded.authorized_data_encrypted, retention_expires_at = excluded.retention_expires_at")
          .bind(Number(inserted.id), user.id, partialEncrypted, partialExpiry),
        db.prepare("UPDATE verification_requests SET status = 'needs_reconciliation', provider_reference = ?, provider_status = 'VERIFIED_SLIP_MISSING', error_code = 'PROVIDER_SLIP_MISSING', error_message = ? WHERE id = ? AND status = 'processing'")
          .bind(providerReference, missingSlipMessage, Number(inserted.id)),
      ]);
    } else {
      await db.prepare("UPDATE verification_requests SET status = 'needs_reconciliation', provider_reference = ?, provider_status = 'VERIFIED_SLIP_MISSING', error_code = 'PROVIDER_SLIP_MISSING', error_message = ? WHERE id = ? AND status = 'processing'")
        .bind(providerReference, `VerifyPlatform confirmed the ${identityLabel} result, but the slip could not be securely stored. Your wallet has not been charged; administrator recovery is required.`, Number(inserted.id)).run();
    }
    return json({ reference, status: 'needs_reconciliation', providerStatus: 'VERIFIED_SLIP_MISSING', charged: false, error: `VerifyPlatform confirmed the ${identityLabel} result, but the PDF slip could not be securely captured. Your wallet has not been charged.` }, 202);
  }

  const encrypted = encryptSecretValue(JSON.stringify({ ...authorizedData, __settlementAmountKobo: priceKobo }), env.ENCRYPTION_KEY);
  if (!encrypted) {
    await db.prepare(
      "UPDATE verification_requests SET status = 'needs_reconciliation', provider_reference = ?, provider_status = 'VERIFIED_AWAITING_SECURE_STORAGE', error_code = 'RESULT_ENCRYPTION_FAILED', error_message = 'Provider success was confirmed, but secure result storage needs support review. No wallet charge was made.' WHERE id = ?",
    ).bind(providerReference, Number(inserted.id)).run();
    return json({ reference, status: 'needs_reconciliation', charged: false, error: 'Provider success was confirmed but secure result storage needs review. No wallet charge was made.' }, 202);
  }

  const expiry = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO verification_results (request_id, user_id, summary_status, authorized_data_encrypted, retention_expires_at) VALUES (?, ?, 'VERIFIED', ?, ?)")
      .bind(Number(inserted.id), user.id, encrypted, expiry),
    db.prepare("UPDATE verification_requests SET status = 'needs_reconciliation', provider_reference = ?, provider_status = 'VERIFIED_AWAITING_SETTLEMENT', error_code = 'WALLET_SETTLEMENT_PENDING', error_message = 'Provider success was confirmed. Wallet settlement is pending.' WHERE id = ? AND status = 'processing'")
      .bind(providerReference, Number(inserted.id)),
  ]);

  const ledgerKey = `debit:${idempotencyKey}`;
  const settlement = await db.batch([
    db.prepare(
      "UPDATE wallets SET balance_kobo = balance_kobo - ?, total_spent_kobo = total_spent_kobo + ?, version = version + 1, updated_at = ? WHERE id = ? AND balance_kobo >= ? AND EXISTS (SELECT 1 FROM verification_requests WHERE id = ? AND user_id = ? AND status = 'needs_reconciliation' AND provider_status = 'VERIFIED_AWAITING_SETTLEMENT' AND wallet_transaction_id IS NULL) AND NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)",
    ).bind(priceKobo, priceKobo, new Date().toISOString(), Number(wallet.id), priceKobo, Number(inserted.id), user.id, ledgerKey),
    db.prepare(
      "INSERT INTO wallet_transactions (wallet_id, user_id, reference, idempotency_key, type, category, amount_kobo, balance_before_kobo, balance_after_kobo, status, description, metadata_json, created_at) SELECT ?, ?, ?, ?, 'debit', 'verification', ?, balance_kobo + ?, balance_kobo, 'completed', ?, ?, ? FROM wallets WHERE id = ? AND changes() > 0",
    ).bind(Number(wallet.id), user.id, generateReference('WAL'), ledgerKey, priceKobo, priceKobo,
      `${String(service.name)} (${maskIdentifier(rawIdentifier)})`,
      JSON.stringify({ verificationReference: reference, serviceCode }), new Date().toISOString(), Number(wallet.id)),
    db.prepare(
      "UPDATE verification_requests SET wallet_transaction_id = (SELECT id FROM wallet_transactions WHERE idempotency_key = ?), status = 'succeeded', provider_status = 'VERIFIED', amount_charged_kobo = ?, error_code = NULL, error_message = NULL, completed_at = ? WHERE id = ? AND status = 'needs_reconciliation' AND EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)",
    ).bind(ledgerKey, priceKobo, new Date().toISOString(), Number(inserted.id), ledgerKey),
    db.prepare(
      "INSERT INTO notifications (user_id, title, message, type, is_read, created_at) SELECT ?, 'Verification completed', ?, 'success', 0, ? WHERE EXISTS (SELECT 1 FROM verification_requests WHERE id = ? AND status = 'succeeded')",
    ).bind(user.id, `Your ${String(service.name)} request (${reference}) was completed successfully.`, new Date().toISOString(), Number(inserted.id)),
  ]);
  const walletChanged = Number(settlement[0]?.meta.changes || 0) > 0;
  const ledgerAdded = Number(settlement[1]?.meta.changes || 0) > 0;
  const requestSettled = Number(settlement[2]?.meta.changes || 0) > 0;
  if (!walletChanged || !ledgerAdded || !requestSettled) {
    return json({ reference, status: 'needs_reconciliation', charged: false, error: 'Provider success was confirmed, but wallet settlement is pending. Add funds if needed, then contact support or use Check Status. The provider will not be called again.' }, 202);
  }
  const walletAfter = await db.prepare('SELECT balance_kobo FROM wallets WHERE id = ?').bind(Number(wallet.id))
    .first<{ balance_kobo: number }>();
  // Provider slip tokens and signed URLs stay encrypted at rest and are never returned to browsers.
  const customerAuthorizedData: Record<string, string | boolean> = { ...authorizedData };
  delete customerAuthorizedData.__providerSlipFileToken;
  delete customerAuthorizedData.__providerSlipDownloadUrl;
  delete customerAuthorizedData.pdfBase64;
  delete customerAuthorizedData.slipBase64;
  return json({
    reference, serviceName: String(service.name), serviceCategory: String(service.category),
    maskedIdentifier: String(service.category) === 'CAC' ? rawIdentifier.toUpperCase().slice(0, 80) : maskIdentifier(rawIdentifier),
    status: 'succeeded', environment: 'live', isMockResult: false, providerStatus: 'VERIFIED',
    amountChargedKobo: priceKobo, charged: true, balanceAfterKobo: Number(walletAfter?.balance_kobo || 0),
    authorizedData: customerAuthorizedData, createdAt: now, completedAt: new Date().toISOString(),
  });
}
))
    : null;
  if (manualFileMatch) {
    const user = await deps.getAuthenticatedUser(request, db);
    if (!user) return deps.json({ error: 'Authentication required.' }, 401);
    if (!env.ENCRYPTION_KEY) return deps.json({ error: 'Secure result access is unavailable.' }, 503);
    const reference = decodeURIComponent(manualFileMatch[1]);
    const index = Number(manualFileMatch[2]);
    if (!Number.isSafeInteger(index) || index < 0 || index > 4) return deps.json({ error: 'Result file not found.' }, 404);
    const row = await db.prepare(`
      SELECT res.authorized_data_encrypted
      FROM verification_requests vr
      JOIN verification_services vs ON vs.id = vr.service_id
      JOIN verification_results res ON res.request_id = vr.id
      WHERE vr.reference = ? AND vr.user_id = ? AND vs.code LIKE 'vp_manual_%' AND vr.status = 'succeeded'
      LIMIT 1
    `).bind(reference, user.id).first<{ authorized_data_encrypted: string }>();
    if (!row?.authorized_data_encrypted) return deps.json({ error: 'Result file not found.' }, 404);
    const plaintext = decryptSecretValue(row.authorized_data_encrypted, env.ENCRYPTION_KEY);
    let saved: Record<string, unknown> = {};
    try { saved = plaintext ? JSON.parse(plaintext) as Record<string, unknown> : {}; } catch { return deps.json({ error: 'The saved result could not be opened.' }, 409); }
    const files = parseJson<Array<{ fileName?: string; mimeType?: string; dataBase64?: string }>>(saved.providerManualFilesJson, []);
    const file = files[index];
    if (!file?.dataBase64 || !['application/pdf','image/jpeg','image/png'].includes(String(file.mimeType))) return deps.json({ error: 'Result file not found.' }, 404);
    let binary: string;
    try { binary = atob(file.dataBase64); } catch { return deps.json({ error: 'The saved result file is invalid.' }, 409); }
    const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
    const safeName = String(file.fileName || 'VerifyPlatform-result').replace(/[^A-Za-z0-9_.-]/g, '_').slice(0, 100);
    return new Response(bytes, { status: 200, headers: {
      'Content-Type': String(file.mimeType),
      'Content-Disposition': 'attachment; filename="' + safeName + '"',
      'Cache-Control': 'no-store, private',
      'X-Content-Type-Options': 'nosniff',
    } });
  }

  const statusMatch = request.method.toUpperCase() === 'POST'
    ? url.pathname.match(new RegExp('^/api/customer/verifications/([A-Za-z0-9_-]{8,120})/check-status
  if (statusMatch) {
    const user = await deps.getAuthenticatedUser(request, db);
    if (!user) return deps.json({ error: 'Authentication required.' }, 401);
    if (!env.ENCRYPTION_KEY) return deps.json({ error: 'Secure provider configuration is unavailable.' }, 503);
    const reference = decodeURIComponent(statusMatch[1]);
    const row = await db.prepare(`
      SELECT vr.id, vr.status, vr.provider_reference, vr.provider_status, vr.idempotency_key, vr.wallet_transaction_id,
             vr.amount_due_kobo, vr.amount_charged_kobo, vr.is_refundable, vr.created_at,
             vs.code AS service_code, vs.name AS service_name, vs.authorized_fields_json
      FROM verification_requests vr
      JOIN verification_services vs ON vs.id = vr.service_id
      WHERE vr.reference = ? AND vr.user_id = ? LIMIT 1
    `).bind(reference, user.id).first<Record<string, unknown>>();
    if (!row) return deps.json({ error: 'Verification request not found.' }, 404);
    if (String(row.status) === 'succeeded' || String(row.status) === 'failed') {
      return deps.json({ reference, status: String(row.status), providerStatus: String(row.provider_status || ''), charged: Number(row.amount_charged_kobo) > 0, message: 'This request already has a final status.' });
    }
    if (!(await consumeVerificationLimit(db, `verification-status:${user.id}:${reference}`, 10))) {
      return deps.json({ error: 'Too many status checks. Please wait before checking this request again.' }, 429);
    }
    const serviceCode = String(row.service_code || '');
    const statusMapping = verifyPlatformStatusMapping(serviceCode);
    if (!statusMapping || !row.provider_reference) {
      return deps.json({ reference, status: String(row.status), providerStatus: String(row.provider_status || ''), message: 'This service does not have an automatic provider status endpoint yet.' }, 409);
    }
    const cfg = await db.prepare(
      "SELECT provider_name, base_url, environment, api_key_encrypted, timeout_ms, is_enabled FROM provider_api_configurations WHERE provider_name = 'VerifyPlatform' LIMIT 1",
    ).first<Record<string, unknown>>();
    if (!cfg || String(cfg.provider_name || '').toLowerCase() !== 'verifyplatform' || String(cfg.environment) !== 'live' || Number(cfg.is_enabled) !== 1) {
      return deps.json({ error: 'VerifyPlatform is not configured as the active live provider.' }, 503);
    }
    const baseUrl = 'https://verifyplatform.com';
    const apiKey = decryptSecretValue(typeof cfg.api_key_encrypted === 'string' ? cfg.api_key_encrypted : null, env.ENCRYPTION_KEY);
    if (!apiKey) return deps.json({ error: 'The saved VerifyPlatform configuration cannot be opened securely.' }, 503);
    const controller = new AbortController();
    const timeoutMs = Math.max(3000, Math.min(30000, Number(cfg.timeout_ms) || 15000));
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let providerResponse: Response;
    let providerBody: Record<string, unknown>;
    try {
      const manualStatusCheck = Boolean(resolveVerifyPlatformManualCode(serviceCode));
      providerResponse = await fetch(joinProviderEndpoint(baseUrl, statusMapping.path), {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(manualStatusCheck ? { Authorization: 'Bearer ' + apiKey } : {}),
        },
        body: JSON.stringify(buildVerifyPlatformStatusPayload(serviceCode, apiKey, String(row.provider_reference))),
        signal: controller.signal,
        redirect: 'error',
      });
      const raw = await providerResponse.text();
      if (raw.length > 1024 * 1024) throw new Error('Status response too large');
      const parsed: unknown = raw ? JSON.parse(raw) : {};
      providerBody = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
    } catch {
      return deps.json({ reference, status: String(row.status), providerStatus: 'STATUS_CHECK_UNAVAILABLE', message: 'The provider status could not be refreshed. Your request remains safely pending.' }, 202);
    } finally { clearTimeout(timer); }
    const data = providerBody.data && typeof providerBody.data === 'object' ? providerBody.data as Record<string, unknown> : {};
    const result = data.result && typeof data.result === 'object' ? data.result as Record<string, unknown> : {};
    const statusValue = String(data.status ?? result.status ?? providerBody.status ?? '').toLowerCase();
    const failure = ['02', '03', '04', '05', '06', '07', '08', '09'].includes(String(providerBody.response_code || '')) || ['failed', 'failure', 'rejected', 'error', 'cancelled', 'blocked', 'suspended', 'invalid nin'].includes(statusValue) ||
      (!statusValue && (providerBody.success === false || data.success === false || result.success === false));
    const success = !failure && (['success', 'succeeded', 'completed', 'verified', 'complete'].includes(statusValue) ||
      (!statusValue && (String(providerBody.response_code || '') === '00' || providerBody.success === true || data.success === true || result.success === true)));
    const pending = !success && !failure;
    const providerRef = resolveVerifyPlatformManualCode(serviceCode)
      ? String(row.provider_reference)
      : ['ipe_clearance', 'ipe_modification_clearance', 'ipe_modification'].includes(serviceCode)
        ? String(row.provider_reference)
        : String(result.ticket_id || data.ticket_id || result.transaction_id || data.transaction_id || row.provider_reference).slice(0, 120);
    if (!providerResponse.ok || pending) {
      await db.prepare(
        "UPDATE verification_requests SET provider_status = ?, provider_reference = ? WHERE id = ? AND user_id = ? AND status IN ('pending','processing','needs_reconciliation')",
      ).bind(!providerResponse.ok ? `STATUS_HTTP_${providerResponse.status}` : (statusValue || 'SUBMITTED_PENDING'), providerRef, Number(row.id), user.id).run();
      return deps.json({ reference, status: String(row.status), providerStatus: statusValue || 'pending', charged: Number(row.amount_charged_kobo) > 0, message: 'Your request is still being processed. Check again later.' }, 202);
    }
    if (failure) {
      const failureWasCharged = Number(row.amount_charged_kobo) > 0;
      const providerRefunded = providerBody.refunded === true || data.refunded === true || result.refunded === true;
      const shouldRefund = failureWasCharged && (providerRefunded || Number(row.is_refundable) === 1);
      const completedAt = new Date().toISOString();
      if (shouldRefund) {
        const amount = Number(row.amount_charged_kobo);
        const wallet = await db.prepare('SELECT id, balance_kobo FROM wallets WHERE user_id = ? LIMIT 1')
          .bind(user.id).first<{ id: number; balance_kobo: number }>();
        if (!wallet || !Number.isSafeInteger(amount) || amount <= 0) {
          return deps.json({ reference, status: 'needs_reconciliation', charged: true, error: 'The provider confirmed a refundable failure, but the customer refund could not be safely prepared. Administrator review is required.' }, 409);
        }
        const before = Number(wallet.balance_kobo);
        const after = before + amount;
        const refundKey = 'provider-refund:' + reference;
        const refundBatch = await db.batch([
          db.prepare('UPDATE wallets SET balance_kobo = ?, total_spent_kobo = MAX(0, total_spent_kobo - ?), version = version + 1, updated_at = ? WHERE id = ? AND balance_kobo = ? AND NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)')
            .bind(after, amount, completedAt, Number(wallet.id), before, refundKey),
          db.prepare("INSERT INTO wallet_transactions (wallet_id, user_id, reference, idempotency_key, type, category, amount_kobo, balance_before_kobo, balance_after_kobo, status, description, metadata_json, created_at) SELECT ?, ?, ?, ?, 'refund', 'refund', ?, ?, ?, 'completed', ?, ?, ? FROM wallets WHERE id = ? AND changes() > 0")
            .bind(Number(wallet.id), user.id, generateReference('REF'), refundKey, amount, before, after,
              'Provider-confirmed refund for verification ' + reference,
              JSON.stringify({ verificationReference: reference, provider: 'VerifyPlatform', providerRefunded }), completedAt, Number(wallet.id)),
          db.prepare("UPDATE verification_requests SET status = 'failed', provider_reference = ?, provider_status = 'PROVIDER_FAILED_REFUNDED', error_code = 'PROVIDER_FAILED_REFUNDED', error_message = 'VerifyPlatform confirmed the request failed and the customer wallet refund was recorded.', completed_at = ? WHERE id = ? AND user_id = ? AND status <> 'succeeded' AND EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)")
            .bind(providerRef, completedAt, Number(row.id), user.id, refundKey),
        ]);
        if (Number(refundBatch[2]?.meta.changes || 0) !== 1) {
          const priorRefund = await db.prepare('SELECT id FROM wallet_transactions WHERE idempotency_key = ? LIMIT 1')
            .bind(refundKey).first<{ id: number }>();
          if (!priorRefund) return deps.json({ reference, status: 'needs_reconciliation', charged: true, error: 'The customer refund could not be safely applied. Administrator review is required.' }, 409);
        }
        await db.prepare("INSERT INTO notifications (user_id, title, message, type, is_read, created_at) VALUES (?, 'Verification refunded', ?, 'success', 0, ?)")
          .bind(user.id, `Your ${String(row.service_name)} request (${reference}) failed and your wallet was refunded.`, completedAt).run();
        return deps.json({ reference, status: 'failed', providerStatus: 'PROVIDER_FAILED_REFUNDED', charged: false, refunded: true, message: 'VerifyPlatform confirmed the request failed and your wallet was refunded.' }, 200);
      }
      const failureMessage = failureWasCharged
        ? 'VerifyPlatform confirmed the request failed. This service does not qualify for a provider refund, so its accepted service charge remains applied.'
        : 'VerifyPlatform confirmed the request failed. No VerifyPlus wallet charge was made.';
      await db.prepare(
        "UPDATE verification_requests SET status = 'failed', provider_reference = ?, provider_status = ?, error_code = 'PROVIDER_FAILED', error_message = ?, completed_at = ? WHERE id = ? AND user_id = ? AND status <> 'succeeded'",
      ).bind(providerRef, statusValue || 'PROVIDER_FAILED', failureMessage, completedAt, Number(row.id), user.id).run();
      return deps.json({ reference, status: 'failed', providerStatus: statusValue || 'failed', charged: failureWasCharged, refunded: false, message: failureMessage }, 200);
    }
    const allowedResultFields = parseJson<string[]>(row.authorized_fields_json, []);
    if ((VERIFYPLATFORM_MANUAL_SERVICES as readonly string[]).includes(serviceCode)) {
      allowedResultFields.push('requestStatus', 'trackingNote', 'newTrackingId', 'transactionId', 'service', 'type');
    }
    if (serviceCode === 'nin_personalisation') allowedResultFields.push('fullName', 'dateOfBirth', 'gender', 'phoneMasked', 'nin');
    if (serviceCode === 'ipe_clearance' || serviceCode === 'ipe_modification_clearance' || serviceCode === 'ipe_modification') allowedResultFields.push('newNin', 'newTrackingId');
    const authorizedData = extractAuthorizedData(providerBody, allowedResultFields, String(row.provider_reference));
    const encrypted = encryptSecretValue(JSON.stringify({ ...authorizedData, __settlementAmountKobo: Number(row.amount_due_kobo) }), env.ENCRYPTION_KEY);
    if (!encrypted) return deps.json({ reference, status: 'needs_reconciliation', error: 'Secure result storage failed. No wallet charge was made.' }, 202);
    const expiry = new Date(Date.now() + 30 * 86400000).toISOString();
    await db.prepare(`
      INSERT INTO verification_results (request_id, user_id, summary_status, authorized_data_encrypted, retention_expires_at)
      VALUES (?, ?, 'VERIFIED', ?, ?)
      ON CONFLICT(request_id) DO UPDATE SET summary_status = 'VERIFIED', authorized_data_encrypted = excluded.authorized_data_encrypted, retention_expires_at = excluded.retention_expires_at
    `).bind(Number(row.id), user.id, encrypted, expiry).run();
    if (row.wallet_transaction_id) {
      const completedAt = new Date().toISOString();
      await db.prepare("UPDATE verification_requests SET status = 'succeeded', provider_reference = ?, provider_status = 'VERIFIED', error_code = NULL, error_message = NULL, completed_at = ? WHERE id = ? AND user_id = ? AND wallet_transaction_id IS NOT NULL")
        .bind(providerRef, completedAt, Number(row.id), user.id).run();
      await db.prepare("INSERT INTO notifications (user_id, title, message, type, is_read, created_at) VALUES (?, 'Verification completed', ?, 'success', 0, ?)")
        .bind(user.id, `Your ${String(row.service_name)} request (${reference}) was completed successfully.`, completedAt).run();
      const safeData = { ...authorizedData };
      delete safeData.pdfBase64;
      delete safeData.slipBase64;
      return deps.json({ reference, status: 'succeeded', providerStatus: 'VERIFIED', charged: true, amountChargedKobo: Number(row.amount_charged_kobo), authorizedData: safeData, completedAt });
    }
    const ledgerKey = `debit:${String(row.idempotency_key || `verification:${user.id}:${reference}`)}`;
    const amount = Number(row.amount_due_kobo);
    const wallet = await db.prepare('SELECT id, balance_kobo FROM wallets WHERE user_id = ? LIMIT 1').bind(user.id).first<{ id: number; balance_kobo: number }>();
    if (!wallet || !Number.isSafeInteger(amount) || amount <= 0 || Number(wallet.balance_kobo) < amount) {
      await db.prepare("UPDATE verification_requests SET provider_reference = ?, provider_status = 'VERIFIED_AWAITING_SETTLEMENT', status = 'needs_reconciliation', error_code = 'WALLET_SETTLEMENT_PENDING', error_message = 'Provider completed successfully. Wallet settlement is pending.' WHERE id = ? AND user_id = ?")
        .bind(providerRef, Number(row.id), user.id).run();
      return deps.json({ reference, status: 'needs_reconciliation', providerStatus: 'VERIFIED_AWAITING_SETTLEMENT', charged: false, message: 'Provider success is confirmed, but your wallet balance is insufficient to complete settlement. Contact support.' }, 202);
    }
    const now = new Date().toISOString();
    const settled = await db.batch([
      db.prepare("UPDATE wallets SET balance_kobo = balance_kobo - ?, total_spent_kobo = total_spent_kobo + ?, version = version + 1, updated_at = ? WHERE id = ? AND balance_kobo >= ? AND NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?) AND EXISTS (SELECT 1 FROM verification_requests WHERE id = ? AND user_id = ? AND status IN ('pending','processing','needs_reconciliation') AND wallet_transaction_id IS NULL)")
        .bind(amount, amount, now, wallet.id, amount, ledgerKey, Number(row.id), user.id),
      db.prepare("INSERT INTO wallet_transactions (wallet_id, user_id, reference, idempotency_key, type, category, amount_kobo, balance_before_kobo, balance_after_kobo, status, description, metadata_json, created_at) SELECT ?, ?, ?, ?, 'debit', 'verification', ?, balance_kobo + ?, balance_kobo, 'completed', ?, ?, ? FROM wallets WHERE id = ? AND changes() > 0")
        .bind(wallet.id, user.id, generateReference('WAL'), ledgerKey, amount, amount, `${String(row.service_name)} (${String(row.reference)})`, JSON.stringify({ verificationReference: reference, serviceCode }), now, wallet.id),
      db.prepare("UPDATE verification_requests SET wallet_transaction_id = (SELECT id FROM wallet_transactions WHERE idempotency_key = ?), amount_charged_kobo = ?, status = 'succeeded', provider_reference = ?, provider_status = 'VERIFIED', error_code = NULL, error_message = NULL, completed_at = ? WHERE id = ? AND user_id = ? AND wallet_transaction_id IS NULL AND EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)")
        .bind(ledgerKey, amount, providerRef, now, Number(row.id), user.id, ledgerKey),
    ]);
    const done = Number(settled[2]?.meta.changes || 0) === 1;
    if (!done) {
      const latest = await db.prepare('SELECT status, amount_charged_kobo FROM verification_requests WHERE id = ? AND user_id = ?').bind(Number(row.id), user.id).first<{ status: string; amount_charged_kobo: number }>();
      return deps.json({ reference, status: String(latest?.status || 'needs_reconciliation'), charged: Number(latest?.amount_charged_kobo || 0) > 0, message: 'Settlement is being reconciled safely. No duplicate wallet debit was made.' }, 202);
    }
    await db.prepare("INSERT INTO notifications (user_id, title, message, type, is_read, created_at) VALUES (?, 'Verification completed', ?, 'success', 0, ?)")
      .bind(user.id, `Your ${String(row.service_name)} request (${reference}) was completed successfully.`, now).run();
    const safeData = { ...authorizedData };
    delete safeData.pdfBase64;
    delete safeData.slipBase64;
    return deps.json({ reference, status: 'succeeded', providerStatus: 'VERIFIED', charged: true, amountChargedKobo: amount, authorizedData: safeData, completedAt: now });
  }

  if ((url.pathname !== '/api/customer/verifications' && url.pathname !== '/api/customer/nin-validation' && !(deps.allowApiKey && url.pathname === '/api/v1/verify')) || request.method.toUpperCase() !== 'POST') return null;
  const { json, getAuthenticatedUser } = deps;
  // Controlled production soft launch: keep paid identity-verification submissions disabled until
  // provider authorization, wallet reservation/settlement concurrency, and end-to-end checks pass.
  if (url.pathname !== '/api/customer/nin-validation' && env.VERIFICATION_SUBMISSIONS_ENABLED !== 'true') {
    return json({ error: 'Identity verification submissions are temporarily paused while production setup is completed. No provider request was sent and no wallet charge was made.', code: 'VERIFICATION_SUBMISSIONS_PAUSED' }, 503);
  }
  const user = await getAuthenticatedUser(request, db);
  if (!user) return json({ error: 'Authentication required.' }, 401);
  const clientIp = request.headers.get('cf-connecting-ip') || 'unknown';
  const ipAllowed = await consumeVerificationLimit(db, `verification:ip:${sha256Hex(clientIp)}`, 20);
  const userAllowed = await consumeVerificationLimit(db, `verification:user:${user.id}`, 12);
  if (!ipAllowed || !userAllowed) return json({ error: 'Too many verification requests. Please wait before trying again.' }, 429);

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return json({ error: 'Invalid verification request.' }, 400);
    body = parsed as Record<string, unknown>;
  } catch { return json({ error: 'Invalid JSON request.' }, 400); }

  const serviceCode = typeof body.serviceCode === 'string' ? body.serviceCode.trim() : '';
  const fieldsInput = body.fields;
  const consentPurpose = typeof body.consentPurpose === 'string' ? body.consentPurpose.trim().slice(0, 200) : 'Data owner authorization confirmed';
  const idempotencyInput = typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
  const transactionPin = typeof body.transactionPin === 'string' ? body.transactionPin.trim() : '';
  const slipType = typeof body.slipType === 'string' ? body.slipType.trim().toLowerCase() : '';
  const verificationMethod = typeof body.verificationMethod === 'string' ? body.verificationMethod.trim().toLowerCase() : '';
  if (!/^[a-z0-9_.-]{2,80}$/i.test(serviceCode) || !fieldsInput || typeof fieldsInput !== 'object' ||
      Array.isArray(fieldsInput) || body.consentAccepted !== true || consentPurpose.length < 2 ||
      !/^[A-Za-z0-9_-]{8,120}$/.test(idempotencyInput)) {
    return json({ error: 'Complete the required verification details and confirm data-owner authorization.' }, 400);
  }
  const fields: Record<string, string> = {};
  for (const [key, value] of Object.entries(fieldsInput as Record<string, unknown>)) {
    const isManualUpload = serviceCode.startsWith('vp_manual_') && typeof value === 'string' && value.startsWith('data:');
    if (!/^[A-Za-z][A-Za-z0-9_]{0,49}$/.test(key) || typeof value !== 'string' || value.length > (isManualUpload ? 7_000_000 : 500)) {
      return json({ error: 'One or more submitted fields are invalid or too large.' }, 400);
    }
    fields[key] = value.trim();
  }

  // NIN Validation is a VerifyPlus-admin-managed service. This branch deliberately
  // exits before external-provider configuration, endpoint mapping, or network calls.
  if (url.pathname === '/api/customer/nin-validation') {
    if (serviceCode !== 'nin_validation') return json({ error: 'Invalid manual validation service.' }, 400);
    if (env.NIN_VALIDATION_MANUAL_ENABLED !== 'true') return json({ error: 'NIN Validation submissions are temporarily unavailable. No charge was made.', code: 'NIN_VALIDATION_PAUSED' }, 503);
    if (!env.ENCRYPTION_KEY) return json({ error: 'Secure identity-data storage is unavailable. No charge was made.' }, 503);
    const nin = (fields.nin || '').replace(/\s/g, '');
    const validationType = fields.validationType || '';
    const validationTypes = ['No Record Found', 'SIM Validation', 'vNIN Validation', 'Update Records Validation', 'Bank Validation', 'Modification Validation', 'Photographic Error'];
    if (!/^\d{11}$/.test(nin) || !validationTypes.includes(validationType)) return json({ error: 'Enter an 11-digit NIN and select a valid validation type.' }, 400);
    if (body.consentAccepted !== true) return json({ error: 'Data-owner consent is required.' }, 400);
    const service = await db.prepare('SELECT id, name, is_enabled FROM verification_services WHERE code = ? AND is_enabled = 1 LIMIT 1')
      .bind('nin_validation').first<{ id: number; name: string; is_enabled: number }>();
    if (!service) return json({ error: 'NIN Validation is currently disabled by the administrator. No charge was made.' }, 403);
    const pinRow = await db.prepare('SELECT transaction_pin_hash FROM users WHERE id = ? LIMIT 1').bind(user.id).first<{ transaction_pin_hash: string | null }>();
    if (!pinRow?.transaction_pin_hash) return json({ code: 'PIN_NOT_SET', error: 'Set up your 4-digit Transaction PIN in Account & Profile before submitting.' }, 403);
    if (!/^\d{4}$/.test(transactionPin) || !(await verifyScryptPassword(transactionPin, pinRow.transaction_pin_hash))) return json({ code: 'INVALID_PIN', error: 'Incorrect 4-digit Transaction PIN.' }, 403);
    const cfg = await db.prepare('SELECT endpoint_mappings_json FROM api_configurations ORDER BY id DESC LIMIT 1').first<{ endpoint_mappings_json: string | null }>();
    const mappings = parseJson<Record<string, unknown>>(cfg?.endpoint_mappings_json, {});
    const prices = parseJson<Record<string, number>>(mappings.__nin_validation_prices__, {});
    const defaults: Record<string, number> = { 'No Record Found': 95000, 'SIM Validation': 95000, 'vNIN Validation': 120000, 'Update Records Validation': 95000, 'Bank Validation': 95000, 'Modification Validation': 95000, 'Photographic Error': 95000 };
    const priceKobo = Number(prices[validationType] ?? defaults[validationType]);
    if (!Number.isSafeInteger(priceKobo) || priceKobo < 100 || priceKobo > 100000000) return json({ error: 'The selected validation price is invalid. Contact support; no charge was made.' }, 503);
    const idempotencyKey = 'verification:' + user.id + ':' + idempotencyInput;
    const duplicate = await db.prepare('SELECT reference, status FROM verification_requests WHERE user_id = ? AND idempotency_key = ? LIMIT 1')
      .bind(user.id, idempotencyKey).first<{ reference: string; status: string }>();
    if (duplicate) return json({ duplicate: true, reference: duplicate.reference, status: duplicate.status, message: 'Existing request returned safely; no second charge was made.' });
    const wallet = await db.prepare('SELECT id, balance_kobo FROM wallets WHERE user_id = ? LIMIT 1').bind(user.id).first<{ id: number; balance_kobo: number }>();
    if (!wallet) return json({ error: 'Wallet not found. No charge was made.' }, 404);
    if (Number(wallet.balance_kobo) < priceKobo) return json({ error: 'Insufficient wallet balance.', requiredKobo: priceKobo, balanceKobo: Number(wallet.balance_kobo) }, 402);
    const encrypted = encryptSecretValue(JSON.stringify({ nin, validationType, adminNote: '', resultStatus: '', customerResult: '' }), env.ENCRYPTION_KEY);
    if (!encrypted) return json({ error: 'Secure identity-data storage failed. No charge was made.' }, 503);
    const reference = generateReference('VER');
    const now = new Date().toISOString();
    const ledgerKey = 'debit:' + idempotencyKey;
    const expiry = new Date(Date.now() + 30 * 86400000).toISOString();
    let batch: D1Result[] = [];
    try {
      // One D1 batch reserves the idempotency key, stores the encrypted NIN, conditionally
      // debits the wallet, writes the ledger, and activates the admin queue item. If the
      // balance changed, the final statement removes the uncharged reservation.
      batch = await db.batch([
        db.prepare(`INSERT INTO verification_requests
          (user_id, service_id, reference, idempotency_key, wallet_transaction_id, masked_identifier, identifier_hash,
           consent_accepted, consent_purpose, consent_timestamp, slip_type, verification_method, is_refundable, status,
           environment, amount_due_kobo, amount_charged_kobo)
          VALUES (?, ?, ?, ?, NULL, ?, ?, 1, ?, ?, ?, 'manual_admin', 1, 'reserved', 'manual', ?, 0)`)
          .bind(user.id, service.id, reference, idempotencyKey, maskIdentifier(nin),
            hmacIdentifier('nin_validation:' + nin, env.ENCRYPTION_KEY), consentPurpose || 'NIN Validation data-owner consent',
            now, validationType, priceKobo),
        db.prepare(`INSERT INTO verification_results (request_id, user_id, summary_status, authorized_data_encrypted, retention_expires_at)
          SELECT id, ?, 'PENDING', ?, ? FROM verification_requests WHERE reference = ? AND status = 'reserved'`)
          .bind(user.id, encrypted, expiry, reference),
        db.prepare(`UPDATE wallets SET balance_kobo = balance_kobo - ?, total_spent_kobo = total_spent_kobo + ?, version = version + 1, updated_at = ?
          WHERE id = ? AND balance_kobo >= ?
            AND EXISTS (SELECT 1 FROM verification_requests vr JOIN verification_results res ON res.request_id = vr.id WHERE vr.reference = ? AND vr.status = 'reserved' AND vr.wallet_transaction_id IS NULL)
            AND NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)`)
          .bind(priceKobo, priceKobo, now, wallet.id, priceKobo, reference, ledgerKey),
        db.prepare(`INSERT INTO wallet_transactions (wallet_id, user_id, reference, idempotency_key, type, category, amount_kobo, balance_before_kobo, balance_after_kobo, status, description, metadata_json, created_at)
          SELECT ?, ?, ?, ?, 'debit', 'nin_validation', ?, balance_kobo + ?, balance_kobo, 'completed', ?, ?, ?
          FROM wallets WHERE id = ? AND changes() > 0`)
          .bind(wallet.id, user.id, generateReference('WAL'), ledgerKey, priceKobo, priceKobo,
            'NIN Validation (' + validationType + ') ' + maskIdentifier(nin),
            JSON.stringify({ verificationReference: reference, serviceCode: 'nin_validation', validationType, priceSnapshotKobo: priceKobo }), now, wallet.id),
        db.prepare(`UPDATE verification_requests SET wallet_transaction_id = (SELECT id FROM wallet_transactions WHERE idempotency_key = ?),
          status = 'pending', amount_charged_kobo = ? WHERE reference = ? AND status = 'reserved'
          AND EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)`)
          .bind(ledgerKey, priceKobo, reference, ledgerKey),
        db.prepare(`INSERT INTO notifications (user_id, title, message, type, is_read, created_at)
          SELECT ?, 'NIN Validation request received', ?, 'info', 0, ?
          WHERE EXISTS (SELECT 1 FROM verification_requests WHERE reference = ? AND status = 'pending' AND wallet_transaction_id IS NOT NULL)`)
          .bind(user.id, 'Your NIN Validation request (' + reference + ') has been paid and sent to the VerifyPlus admin queue.', now, reference),
        db.prepare(`INSERT INTO audit_logs (actor_user_id, actor_role, action, resource_type, resource_id, details_redacted, ip_address, created_at)
          SELECT ?, 'customer', 'nin_validation.submitted', 'verification_request', ?, ?, ?, ?
          WHERE EXISTS (SELECT 1 FROM verification_requests WHERE reference = ? AND status = 'pending' AND wallet_transaction_id IS NOT NULL)`)
          .bind(user.id, reference, JSON.stringify({ validationType, amountKobo: priceKobo, ninMasked: maskIdentifier(nin) }), clientIp, now, reference),
        db.prepare(`DELETE FROM verification_requests WHERE reference = ? AND status = 'reserved' AND wallet_transaction_id IS NULL`)
          .bind(reference),
      ]);
    } catch {
      const prior = await db.prepare('SELECT reference, status FROM verification_requests WHERE user_id = ? AND idempotency_key = ? LIMIT 1')
        .bind(user.id, idempotencyKey).first<{ reference: string; status: string }>();
      if (prior) return json({ duplicate: true, reference: prior.reference, status: prior.status, message: 'Existing request returned safely; no second wallet charge was made.' });
      return json({ error: 'The request could not be committed safely. No charge was made; check your history before retrying.' }, 503);
    }
    const reserved = Number(batch[0]?.meta.changes || 0) === 1;
    const walletChanged = Number(batch[2]?.meta.changes || 0) === 1;
    const ledgerAdded = Number(batch[3]?.meta.changes || 0) === 1;
    const activated = Number(batch[4]?.meta.changes || 0) === 1;
    if (!reserved) {
      const prior = await db.prepare('SELECT reference, status FROM verification_requests WHERE user_id = ? AND idempotency_key = ? LIMIT 1')
        .bind(user.id, idempotencyKey).first<{ reference: string; status: string }>();
      if (prior) return json({ duplicate: true, reference: prior.reference, status: prior.status, message: 'Existing request returned safely; no second wallet charge was made.' });
      return json({ error: 'The request could not be reserved safely. No charge was made.' }, 409);
    }
    if (!walletChanged || !ledgerAdded || !activated) {
      return json({ error: 'Your wallet balance changed before payment could complete. No charge was made; refresh and try again.' }, 409);
    }
    const balance = await db.prepare('SELECT balance_kobo FROM wallets WHERE id = ?').bind(wallet.id).first<{ balance_kobo: number }>();
    return json({ reference, status: 'pending', charged: true, amountChargedKobo: priceKobo, balanceAfterKobo: Number(balance?.balance_kobo || 0), message: 'Payment successful. Your request is now in the VerifyPlus admin queue.' }, 201);
  }

  const idempotencyKey = `verification:${user.id}:${idempotencyInput}`;
  const existing = await db.prepare(
    'SELECT reference, status FROM verification_requests WHERE user_id = ? AND idempotency_key = ? LIMIT 1',
  ).bind(user.id, idempotencyKey).first<{ reference: string; status: string }>();
  if (existing) return json({ duplicate: true, reference: existing.reference, status: existing.status, message: 'Existing request returned safely; no second charge was made.' });

  // Enforce service availability before checking Transaction PIN, touching wallets, or calling providers.
  const service = await db.prepare(
    'SELECT id, code, name, category, provider_operation, price_kobo, is_enabled, is_refundable, input_fields_json, authorized_fields_json FROM verification_services WHERE code = ? AND is_enabled = 1 LIMIT 1',
  ).bind(serviceCode).first<Record<string, unknown>>();
  if (!service) {
    const disabledService = await db.prepare(
      'SELECT code, name FROM verification_services WHERE code = ? LIMIT 1',
    ).bind(serviceCode).first<{ code: string; name: string }>();
    if (disabledService) {
      return json({ error: `${disabledService.name} is currently disabled by the administrator. No provider request was sent and no wallet charge was made.`, code: 'SERVICE_DISABLED' }, 403);
    }
    return json({ error: 'Selected verification service is currently unavailable.', code: 'SERVICE_DISABLED' }, 404);
  }
  // BVN requests use the configured VerifyPlatform endpoint and the same live-provider,
  // service-enabled, input-validation, payment, and official-slip checks as other services.
  if (Number(service.is_refundable) === 0 && body.nonRefundableAccepted !== true) {
    return json({ error: `Please confirm that ${String(service.name)} fees are non-refundable before submitting.` }, 400);
  }

  if (!deps.allowApiKey) {
    const pinRow = await db.prepare('SELECT transaction_pin_hash FROM users WHERE id = ? LIMIT 1')
      .bind(user.id).first<{ transaction_pin_hash: string | null }>();
    if (!pinRow?.transaction_pin_hash) {
      return json({ code: 'PIN_NOT_SET', error: 'Set up your 4-digit Transaction PIN in Account & Profile before submitting requests.' }, 403);
    }
    if (!/^\d{4}$/.test(transactionPin) || !(await verifyScryptPassword(transactionPin, pinRow.transaction_pin_hash))) {
      return json({ code: 'INVALID_PIN', error: 'Incorrect 4-digit Transaction PIN.' }, 403);
    }
  }

  const inputSchema = parseJson<Array<{ name: string; label?: string; required?: boolean; pattern?: string }>>(service.input_fields_json, []);
  for (const def of ['nin_verify', 'nin_personalisation', 'ipe_clearance'].includes(serviceCode) ? [] : inputSchema) {
    const value = fields[def.name] || '';
    if (def.required && !value) return json({ error: `${def.label || def.name} is required.` }, 400);
    if (value && def.pattern) {
      try { if (!new RegExp(def.pattern).test(value)) return json({ error: `${def.label || def.name} format is invalid.` }, 400); }
      catch { return json({ error: 'This service has an invalid input rule. Please contact support.' }, 503); }
    }
  }
  if (serviceCode === 'nin_personalisation' && !/^[A-Za-z0-9]{15}$/.test(fields.trackingId || fields.tracking_id || '')) {
    return json({ error: 'Enter the required 15-character alphanumeric Personalisation Tracking ID.' }, 400);
  }
  if (serviceCode === 'ipe_clearance' && !/^[A-Za-z0-9]{1,20}$/.test(fields.trackingId || fields.trackingID || '')) {
    return json({ error: 'Enter the IPE Clearance Tracking ID (1–20 letters or numbers).' }, 400);
  }
  if (serviceCode === 'nin_verify') {
    if (!['nin', 'phone', 'tracking_id', 'demographic'].includes(verificationMethod)) return json({ error: 'Select a NIN verification method.' }, 400);
    if (!['basic', 'regular', 'standard', 'premium', 'vnin'].includes(slipType)) return json({ error: 'Select a valid NIN slip type.' }, 400);
    if (verificationMethod === 'nin' && !/^\d{11}$/.test(fields.nin || '')) return json({ error: 'Enter a valid 11-digit NIN.' }, 400);
    if (verificationMethod === 'phone' && !/^\d{10,14}$/.test(fields.phone || '')) return json({ error: 'Enter a valid phone number.' }, 400);
    if (verificationMethod === 'tracking_id' && (fields.trackingId || '').length < 6) return json({ error: 'Enter a valid Tracking ID.' }, 400);
    if (verificationMethod === 'demographic' && (!(fields.firstName || '') || !(fields.lastName || '') || !(fields.dateOfBirth || '') || !['MALE', 'FEMALE'].includes((fields.gender || '').toUpperCase()))) return json({ error: 'Enter first name, last name, date of birth, and gender.' }, 400);
    if (verificationMethod === 'demographic' && slipType !== 'premium') return json({ error: 'Demographic NIN verification requires Premium slip.' }, 400);
  }
  if (serviceCode === 'bvn_verify') {
    if (!/^\d{11}$/.test(fields.bvn || '')) return json({ error: 'Enter a valid 11-digit BVN.' }, 400);
    if (!['standard', 'premium'].includes(slipType)) return json({ error: 'Select a BVN Standard or Premium slip.' }, 400);
  }

  const rawIdentifier = fields.nin || fields.bvn || fields.trackingId || fields.phone || fields.rcNumber || fields.number || fields.tcc_number || fields.tax_number || fields.vehicle_number || fields.vin || fields.meter_number || fields.account_number ||
    (fields.firstName || fields.lastName ? `${fields.firstName || ''} ${fields.lastName || ''}`.trim() : '') || fields.identifier || Object.values(fields).find((value) => Boolean(value)) || '';
  if (!rawIdentifier) return json({ error: 'Required identity details are missing.' }, 400);
  const identifierHash = env.ENCRYPTION_KEY
    ? hmacIdentifier(`${serviceCode}:${rawIdentifier}`, env.ENCRYPTION_KEY)
    : null;
  if (!identifierHash) {
    return json({ error: 'Secure identity-data processing is temporarily unavailable.' }, 503);
  }

  // A provider timeout or missing slip can happen after VerifyPlatform has already charged.
  // Block a fresh submission for the same customer, service and identity until the
  // original request is reconciled; this prevents a second provider debit.
  const unresolved = await db.prepare(
    `SELECT reference, status, provider_status
     FROM verification_requests
     WHERE user_id = ? AND service_id = ? AND identifier_hash = ?
       AND status IN ('processing', 'needs_reconciliation')
     ORDER BY created_at DESC LIMIT 1`,
  ).bind(user.id, Number(service.id), identifierHash)
    .first<{ reference: string; status: string; provider_status: string | null }>();
  if (unresolved) {
    return json({
      code: 'VERIFICATION_RECONCILIATION_REQUIRED',
      reference: unresolved.reference,
      status: unresolved.status,
      providerStatus: unresolved.provider_status || null,
      error: 'An earlier verification for these details is still being reconciled. Do not submit again; this request must be resolved first to avoid another provider charge.',
      providerRequestSent: false,
      walletCharged: false,
    }, 409);
  }

  if (env.VERIFICATION_SUBMISSIONS_ENABLED !== 'true') {
    return json({ error: 'Paid external verification submissions are temporarily disabled while the VerifyPlatform integration is being certified. No provider request was sent and no wallet charge was made.', code: 'VERIFICATION_SUBMISSIONS_PAUSED' }, 503);
  }

  const config = await db.prepare(
    "SELECT provider_name, base_url, environment, api_key_encrypted, endpoint_mappings_json, timeout_ms, is_enabled FROM provider_api_configurations WHERE provider_name = 'VerifyPlatform' LIMIT 1",
  ).first<Record<string, unknown>>();
  if (!config || Number(config.is_enabled) !== 1 || String(config.environment) !== 'live') {
    return json({ error: 'This verification service is not connected to an active live provider. No request was sent and your wallet was not charged.', code: 'PROVIDER_NOT_READY' }, 503);
  }
  const baseUrl = safeProviderBase(String(config.base_url || ''));
  const apiKey = decryptSecretValue(typeof config.api_key_encrypted === 'string' ? config.api_key_encrypted : null, env.ENCRYPTION_KEY);
  let approvedVerifyPlatformOrigin = false;
  try { approvedVerifyPlatformOrigin = Boolean(baseUrl && new URL(baseUrl).hostname.toLowerCase() === 'verifyplatform.com'); } catch { approvedVerifyPlatformOrigin = false; }
  if (!baseUrl || !approvedVerifyPlatformOrigin || !apiKey) return json({ error: 'The live VerifyPlatform configuration is incomplete or does not use the official provider origin. No request was sent and no charge was made.', code: 'PROVIDER_NOT_READY' }, 503);

  const mappings = parseJson<Record<string, unknown>>(config.endpoint_mappings_json, {});
  const providerName = String(config.provider_name || '').trim();
  if (providerName.toLowerCase() !== 'verifyplatform') {
    return json({ error: 'VerifyPlatform is not the configured identity provider. No provider request was sent and no wallet charge was made.', code: 'PROVIDER_NOT_READY' }, 503);
  }
  const supportedVerifyPlatformServices = new Set(['nin_verify','bvn_verify','ipe_clearance','ipe_modification_clearance','nin_personalisation', ...VERIFYPLATFORM_MANUAL_SERVICES]);
  const isVerifyPlatformLookup = serviceCode.startsWith('vp_lookup_') || serviceCode === 'cac_verify';
  const manualCodeInfo = resolveVerifyPlatformManualCode(serviceCode);
  const providerManualServiceCode = manualCodeInfo?.serviceCode || serviceCode;
  const isVerifyPlatformManual = Boolean(manualCodeInfo);
  const manualCatalogue = parseJson<{ services?: Array<{ service?: string; type?: string; price?: number; available?: boolean; fields?: Array<{ name?: string; required?: boolean }>; files?: Array<{ name?: string; required?: boolean; accept?: string }> }> }>(mappings.__verifyplatform_manual_catalog, {});
  const manualTypes = Array.isArray(manualCatalogue.services) ? manualCatalogue.services : [];
  const requestedManualType = String(manualCodeInfo?.type || fields.type || fields.modificationType || '').trim().toLowerCase();
  const manualMatches = isVerifyPlatformManual ? manualTypes.filter(item => item.service === providerManualServiceCode) : [];
  const selectedManual = isVerifyPlatformManual
    ? manualMatches.find(item => item.type === requestedManualType) || (manualMatches.length === 1 ? manualMatches[0] : undefined)
    : undefined;
  if (isVerifyPlatformManual && (!selectedManual || selectedManual.available !== true)) {
    return json({ error: 'This VerifyPlatform manual service/type is not currently available in your account catalogue. No provider request was sent and no wallet charge was made.', code: 'PROVIDER_SERVICE_UNAVAILABLE' }, 503);
  }
  const instantCatalogue = parseJson<{ services?: Array<{ service?: string; available?: boolean }> }>(mappings.__verifyplatform_catalog, {});
  const availableLookupCodes = new Set((Array.isArray(instantCatalogue.services) ? instantCatalogue.services : [])
    .filter((item) => item && item.available === true && typeof item.service === 'string').map((item) => item.service as string));
  const lookupCode = serviceCode === 'cac_verify' ? 'cac_basic' : serviceCode.startsWith('vp_lookup_') ? serviceCode.slice('vp_lookup_'.length) : '';
  if (isVerifyPlatformLookup && !availableLookupCodes.has(lookupCode)) {
    return json({ error: 'This lookup is not currently available in your VerifyPlatform account. No provider request was sent and no wallet charge was made.', code: 'PROVIDER_SERVICE_UNAVAILABLE' }, 503);
  }
  if (!supportedVerifyPlatformServices.has(providerManualServiceCode) && !isVerifyPlatformLookup) {
    return json({ error: 'This service is not yet connected to VerifyPlatform. No provider request was sent and no wallet charge was made.', code: 'PROVIDER_MAPPING_NOT_DOCUMENTED' }, 503);
  }
  const operation = String(service.provider_operation || '');
  const verifyplatform = true;
  const providerOrderReference = generateReference('VER');
  const providerFields = isVerifyPlatformManual
    ? { ...fields, ...(selectedManual?.type ? { type: selectedManual.type } : {}) }
    : fields;
  const verifyPlatformRequest = buildVerifyPlatformRequest({ serviceCode: providerManualServiceCode, fields: providerFields, apiKey, slipType: slipType || 'regular', verificationMethod: verificationMethod || 'nin', reference: providerOrderReference });
  if (!verifyPlatformRequest || (verifyPlatformRequest.contentType !== 'json' && verifyPlatformRequest.contentType !== 'form')) {
    return json({ error: 'This service does not yet have a safe VerifyPlatform request mapping. No provider request was sent and no wallet charge was made.', code: 'PROVIDER_MAPPING_NOT_DOCUMENTED' }, 503);
  }
  const endpointPath = verifyPlatformRequest.path;
  if (!endpointPath.startsWith('/') || endpointPath.startsWith('//') || endpointPath.includes('://') || endpointPath.includes('..') || endpointPath.includes('\\') || /[\\r\\n]/.test(endpointPath) || endpointPath.length > 200) {
    return json({ error: 'This service has no approved VerifyPlatform endpoint configured. No request was sent and no charge was made.', code: 'PROVIDER_ENDPOINT_NOT_CONFIGURED' }, 503);
  }
  const method = verifyPlatformRequest.method;
  const payload = verifyPlatformRequest.body;
  let providerRequestBody: BodyInit | undefined;
  if (method === 'POST' && verifyPlatformRequest.contentType === 'form') {
    const formData = new FormData();
    for (const [key, value] of Object.entries(payload)) {
      if (typeof value !== 'string') return json({ error: 'The manual service form contains an invalid field. No provider request was sent and no wallet charge was made.' }, 400);
      const match = /^data:(application\/pdf|image\/jpeg|image\/png);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
      if (match) {
        let binary: string;
        try { binary = atob(match[2]); } catch { return json({ error: 'A provider-required upload is not valid base64 data. No provider request was sent and no wallet charge was made.' }, 400); }
        if (binary.length <= 0 || binary.length > 5 * 1024 * 1024) return json({ error: 'Each provider-required upload must be 5 MB or smaller. No provider request was sent and no wallet charge was made.' }, 400);
        const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
        const fileBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
        const mime = match[1];
        const extension = mime === 'application/pdf' ? 'pdf' : mime === 'image/png' ? 'png' : 'jpg';
        const fileSpec = selectedManual?.files?.find(file => file.name === key);
        if (!fileSpec) return json({ error: 'This upload is not listed as a required file for the selected VerifyPlatform service. No provider request was sent and no wallet charge was made.' }, 400);
        const providerAccept = String(fileSpec.accept || '').toLowerCase();
        if (providerAccept && !providerAccept.includes(extension) && !providerAccept.includes(mime)) {
          return json({ error: 'The uploaded file type does not match VerifyPlatform’s requirements for ' + key + '. No provider request was sent and no wallet charge was made.' }, 400);
        }
        formData.append(key, new Blob([fileBuffer], { type: mime }), key + '.' + extension);
      } else {
        formData.append(key, value);
      }
    }
    providerRequestBody = formData;
  } else if (method === 'POST') {
    providerRequestBody = JSON.stringify(payload);
  }

  const validationPrices = parseJson<Record<string, number>>(mappings.__nin_validation_prices__, {});
  const configuredValidationPrice = serviceCode === 'nin_validation' ? Number(validationPrices[fields.validationType || '']) : NaN;
  const manualProviderPriceKobo = isVerifyPlatformManual && selectedManual
    ? Math.round(Number(selectedManual.price) * 100) : NaN;
  let priceKobo = isVerifyPlatformManual
    ? manualProviderPriceKobo
    : Number.isSafeInteger(configuredValidationPrice) && configuredValidationPrice > 0 && configuredValidationPrice <= 100_000_000
      ? configuredValidationPrice : (serviceCode === 'nin_validation' ? 95000 : Number(service.price_kobo));
  if (!Number.isSafeInteger(priceKobo) || priceKobo <= 0) return json({ error: 'The service price is invalid. Please contact support.' }, 503);
  const wallet = await db.prepare('SELECT id, balance_kobo FROM wallets WHERE user_id = ? LIMIT 1')
    .bind(user.id).first<{ id: number; balance_kobo: number }>();
  if (!wallet) return json({ error: 'Wallet not found.' }, 404);
  if (Number(wallet.balance_kobo) < priceKobo) return json({ error: 'Insufficient wallet balance. Please fund your wallet and try again.', requiredKobo: priceKobo, balanceKobo: Number(wallet.balance_kobo) }, 402);

  const reference = generateReference('VER');
  const now = new Date().toISOString();
  let inserted: { id: number } | null = null;
  try {
    inserted = await db.prepare(
      `INSERT INTO verification_requests
       (user_id, service_id, reference, idempotency_key, wallet_transaction_id, masked_identifier, identifier_hash,
        consent_accepted, consent_purpose, consent_timestamp, slip_type, verification_method, is_refundable, status,
        environment, amount_due_kobo, amount_charged_kobo)
       VALUES (?, ?, ?, ?, NULL, ?, ?, 1, ?, ?, ?, ?, ?, 'processing', 'live', ?, 0)
       RETURNING id`,
    ).bind(user.id, Number(service.id), reference, idempotencyKey,
      String(service.category) === 'CAC' ? rawIdentifier.toUpperCase().slice(0, 80) : maskIdentifier(rawIdentifier),
      identifierHash,
      consentPurpose, now, slipType || null, verificationMethod || null, Number(service.is_refundable), priceKobo)
      .first<{ id: number }>();
  } catch {
    // A concurrent retry can win the unique idempotency constraint after our initial lookup.
    // Re-read the owner-scoped request rather than turning a safe duplicate into an HTTP 500.
    const duplicate = await db.prepare('SELECT reference, status FROM verification_requests WHERE user_id = ? AND idempotency_key = ? LIMIT 1')
      .bind(user.id, idempotencyKey).first<{ reference: string; status: string }>();
    if (duplicate) return json({ duplicate: true, reference: duplicate.reference, status: duplicate.status, message: 'Existing request returned safely; no second provider request or wallet charge was made.' });
    return json({ error: 'Unable to reserve this request safely. Check your history before retrying.' }, 503);
  }
  if (!inserted?.id) {
    const duplicate = await db.prepare('SELECT reference, status FROM verification_requests WHERE user_id = ? AND idempotency_key = ? LIMIT 1')
      .bind(user.id, idempotencyKey).first<{ reference: string; status: string }>();
    if (duplicate) return json({ duplicate: true, reference: duplicate.reference, status: duplicate.status });
    return json({ error: 'Unable to reserve this request safely. Check your history before retrying.' }, 409);
  }

  const controller = new AbortController();
  const timeoutMs = Math.max(3000, Math.min(90000, Number(config.timeout_ms) || 90000));
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  let responseBody: Record<string, unknown>;
  let rawProviderText = '';
  let networkFailureCode = 'PROVIDER_NETWORK_UNKNOWN';
  const startedAt = Date.now();
  try {
    const target = joinProviderEndpoint(baseUrl, endpointPath);
    const fetchUrl = target;
    response = await fetch(fetchUrl, {
      method,
      headers: verifyPlatformRequest.headers,
      body: providerRequestBody,
      signal: controller.signal,
      redirect: 'error',
    });
    const rawText = await response.text();
    rawProviderText = rawText;
    if (rawText.length > 15 * 1024 * 1024) throw new Error('Provider response exceeded the 15 MB safety limit.');
    try {
      const parsed: unknown = rawText ? JSON.parse(rawText) : {};
      responseBody = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
    } catch { responseBody = {}; }
  } catch (error) {
    networkFailureCode = error instanceof Error && error.name === 'AbortError' ? 'PROVIDER_TIMEOUT' : 'PROVIDER_NETWORK_UNKNOWN';
    clearTimeout(timer);
    const networkDurationMs = Date.now() - startedAt;
    const networkDiagnostic = networkFailureCode === 'PROVIDER_TIMEOUT'
      ? 'The provider request timed out before VerifyPlus received a complete response.'
      : 'The provider connection ended before VerifyPlus could confirm the response.';
    await db.prepare(
      `INSERT INTO api_request_logs
       (request_id, service_code, endpoint_path, http_method, http_status, duration_ms, environment, request_redacted, response_redacted, error_code, created_at)
       VALUES (?, ?, ?, ?, NULL, ?, 'live', ?, ?, ?, ?)`,
    ).bind(Number(inserted.id), serviceCode, endpointPath, method, networkDurationMs,
      JSON.stringify({ reference, maskedIdentifier: maskIdentifier(rawIdentifier), operation }),
      JSON.stringify({ status: 'PROVIDER_OUTCOME_UNKNOWN', providerMessage: networkDiagnostic }),
      networkFailureCode, new Date().toISOString()).run();
    await db.prepare(
      "UPDATE verification_requests SET status = 'needs_reconciliation', provider_status = 'PROVIDER_OUTCOME_UNKNOWN', error_code = ?, error_message = 'The provider outcome could not be confirmed. Check status before retrying; no wallet charge was made.' WHERE id = ?",
    ).bind(networkFailureCode, Number(inserted.id)).run();
    return json({ reference, status: 'needs_reconciliation', charged: false, error: 'The provider outcome could not be confirmed. Check status before retrying; no wallet charge was made.' }, 202);
  } finally { clearTimeout(timer); }

  const durationMs = Date.now() - startedAt;
  const dataNode = responseBody.data && typeof responseBody.data === 'object' ? responseBody.data as Record<string, unknown> : {};
  const resultNode = dataNode.result && typeof dataNode.result === 'object' ? dataNode.result as Record<string, unknown> : {};
  const statusText = String(responseBody.status ?? dataNode.status ?? resultNode.status ?? '').toLowerCase();
  const responseCode = String(responseBody.response_code ?? dataNode.response_code ?? resultNode.response_code ?? '');
  const lookupNotFound = false; // VerifyPlatform not-found results are not billable successes.
  const explicitSuccess = responseCode === '00' || responseBody.success === true || dataNode.success === true || resultNode.success === true ||
    responseBody.status === true || ['success', 'succeeded', 'verified', 'ok', 'true', 'completed', 'complete'].includes(statusText);
  const explicitFailure = !lookupNotFound && ((verifyplatform && ['01', '02', '03', '04', '05', '06', '07', '08', '09'].includes(responseCode)) || responseBody.success === false || dataNode.success === false || resultNode.success === false ||
    ['failed', 'failure', 'error', 'false', 'not_found', 'rejected', 'invalid nin'].includes(statusText));
  if (isVerifyPlatformManual && response.ok && (responseBody.success === true || dataNode.success === true)) {
    const providerAmountNaira = Number(dataNode.amount_charged ?? responseBody.amount_charged);
    const providerAmountKobo = Math.round(providerAmountNaira * 100);
    if (!Number.isFinite(providerAmountNaira) || !Number.isSafeInteger(providerAmountKobo) || providerAmountKobo <= 0 || providerAmountKobo > 100_000_000) {
      const uncertainTransaction = String(dataNode.transaction_id || responseBody.transaction_id || '').slice(0, 120);
      await db.prepare("UPDATE verification_requests SET status = 'needs_reconciliation', provider_reference = ?, provider_status = 'ACCEPTED_PRICE_UNCONFIRMED', error_code = 'PROVIDER_AMOUNT_UNCONFIRMED', error_message = 'VerifyPlatform accepted the manual order but did not return a valid amount_charged. Customer settlement is paused for reconciliation.' WHERE id = ?")
        .bind(uncertainTransaction || reference, Number(inserted.id)).run();
      return json({ reference, status: 'needs_reconciliation', providerStatus: 'ACCEPTED_PRICE_UNCONFIRMED', charged: false, error: 'VerifyPlatform accepted the order but its charged amount could not be verified. The request is saved for safe reconciliation; do not submit it again.' }, 202);
    }
    priceKobo = providerAmountKobo;
    await db.prepare("UPDATE verification_requests SET amount_due_kobo = ? WHERE id = ? AND status = 'processing' AND wallet_transaction_id IS NULL")
      .bind(priceKobo, Number(inserted.id)).run();
  }
  const pending = response.status === 202 || ['pending', 'processing', 'queued', 'submitted', 'accepted', 'in_progress'].includes(statusText) || ['pending','processing','accepted','queued'].includes(String(dataNode.status || '').toLowerCase());
  const providerReference = isVerifyPlatformManual
    ? providerOrderReference
    : ['ipe_clearance', 'ipe_modification_clearance', 'ipe_modification'].includes(serviceCode)
      ? String(fields.trackingId || fields.trackingID || resultNode.trackingID || dataNode.trackingID || '').slice(0, 120)
      : String(responseBody.ticket_id || resultNode.ticket_id || dataNode.ticket_id || responseBody.transaction_id || resultNode.transaction_id || dataNode.transaction_id || dataNode.reference || responseBody.reference || reference).slice(0, 120);
  const safeStatus = response.ok ? (pending ? 'SUBMITTED_PENDING' : lookupNotFound ? 'NOT_FOUND' : explicitSuccess ? 'VERIFIED' : explicitFailure ? 'PROVIDER_FAILED' : 'SUCCESS_UNCONFIRMED') : `HTTP_${response.status}`;

  await db.prepare(
    `INSERT INTO api_request_logs
     (request_id, service_code, endpoint_path, http_method, http_status, duration_ms, environment, request_redacted, response_redacted, error_code, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'live', ?, ?, ?, ?)`,
  ).bind(Number(inserted.id), serviceCode, endpointPath, method, response.status, durationMs,
    JSON.stringify({ reference, maskedIdentifier: maskIdentifier(rawIdentifier), operation }),
    JSON.stringify({ status: safeStatus, providerReference, responseCode: responseCode || null,
      providerMessage: safeProviderDiagnostic(responseBody, rawProviderText),
      responseKeys: Object.keys(responseBody).slice(0, 30) }),
    explicitFailure || !response.ok ? 'PROVIDER_FAILED' : null, new Date().toISOString()).run();

  if (!response.ok && response.status < 500 && response.status !== 429 || explicitFailure) {
    await db.prepare(
      "UPDATE verification_requests SET status = 'failed', provider_reference = ?, provider_status = ?, error_code = 'PROVIDER_FAILED', error_message = ?, completed_at = ? WHERE id = ?",
    ).bind(providerReference, safeStatus,
      safeProviderDiagnostic(responseBody, rawProviderText) || 'The provider could not complete this verification. Your wallet was not charged.',
      new Date().toISOString(), Number(inserted.id)).run();
    return json({ reference, status: 'failed', charged: false, error: 'The provider could not complete this verification. Your wallet was not charged.' }, 422);
  }
  const chargeOnProviderAcceptance = response.ok && pending &&
    (isVerifyPlatformManual || (['nin_personalisation', 'ipe_clearance', 'ipe_modification_clearance'].includes(serviceCode) && Number(service.is_refundable) === 0));
  if (chargeOnProviderAcceptance) {
    const pendingData = extractAuthorizedData(responseBody, parseJson(service.authorized_fields_json, []), rawIdentifier);
    const pendingEncrypted = encryptSecretValue(JSON.stringify({ ...pendingData, requestStatus: 'pending', trackingNote: String(responseBody.message || dataNode.message || 'Provider accepted the request and is processing it.'), __settlementAmountKobo: priceKobo }), env.ENCRYPTION_KEY);
    if (!pendingEncrypted) {
      await db.prepare("UPDATE verification_requests SET status = 'needs_reconciliation', provider_reference = ?, provider_status = 'ACCEPTED_AWAITING_SECURE_STORAGE', error_code = 'RESULT_ENCRYPTION_FAILED', error_message = 'The provider accepted this non-refundable request, but secure result storage needs support review.' WHERE id = ?")
        .bind(providerReference, Number(inserted.id)).run();
      return json({ reference, status: 'needs_reconciliation', charged: false, error: 'Provider accepted the request, but secure result storage needs support review.' }, 202);
    }
    const expiry = new Date(Date.now() + 30 * 86400000).toISOString();
    await db.prepare("INSERT OR IGNORE INTO verification_results (request_id, user_id, summary_status, authorized_data_encrypted, retention_expires_at) VALUES (?, ?, 'PENDING', ?, ?)")
      .bind(Number(inserted.id), user.id, pendingEncrypted, expiry).run();
    const ledgerKey = `debit:${idempotencyKey}`;
    const acceptedAt = new Date().toISOString();
    const acceptedBatch = await db.batch([
      db.prepare("UPDATE wallets SET balance_kobo = balance_kobo - ?, total_spent_kobo = total_spent_kobo + ?, version = version + 1, updated_at = ? WHERE id = ? AND balance_kobo >= ? AND NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?) AND EXISTS (SELECT 1 FROM verification_requests WHERE id = ? AND user_id = ? AND status = 'processing' AND wallet_transaction_id IS NULL)")
        .bind(priceKobo, priceKobo, acceptedAt, Number(wallet.id), priceKobo, ledgerKey, Number(inserted.id), user.id),
      db.prepare("INSERT INTO wallet_transactions (wallet_id, user_id, reference, idempotency_key, type, category, amount_kobo, balance_before_kobo, balance_after_kobo, status, description, metadata_json, created_at) SELECT ?, ?, ?, ?, 'debit', 'verification', ?, balance_kobo + ?, balance_kobo, 'completed', ?, ?, ? FROM wallets WHERE id = ? AND changes() > 0")
        .bind(Number(wallet.id), user.id, generateReference('WAL'), ledgerKey, priceKobo, priceKobo, `${String(service.name)} (${maskIdentifier(rawIdentifier)})`, JSON.stringify({ verificationReference: reference, serviceCode, chargedOnProviderAcceptance: true }), acceptedAt, Number(wallet.id)),
      db.prepare("UPDATE verification_requests SET wallet_transaction_id = (SELECT id FROM wallet_transactions WHERE idempotency_key = ?), status = 'pending', provider_reference = ?, provider_status = ?, amount_charged_kobo = ?, error_code = NULL, error_message = NULL WHERE id = ? AND status = 'processing' AND EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)")
        .bind(ledgerKey, providerReference, safeStatus, priceKobo, Number(inserted.id), ledgerKey),
    ]);
    if (Number(acceptedBatch[2]?.meta.changes || 0) !== 1) {
      await db.prepare("UPDATE verification_requests SET status = 'needs_reconciliation', provider_reference = ?, provider_status = 'ACCEPTED_AWAITING_SETTLEMENT', error_code = 'WALLET_SETTLEMENT_PENDING', error_message = 'The provider accepted the request. VerifyPlus wallet settlement needs reconciliation.' WHERE id = ? AND status = 'processing'")
        .bind(providerReference, Number(inserted.id)).run();
      return json({ reference, status: 'needs_reconciliation', charged: false, error: 'The provider accepted the request, but wallet settlement needs reconciliation. Do not submit it again.' }, 202);
    }
    const acceptedWallet = await db.prepare('SELECT balance_kobo FROM wallets WHERE id = ?').bind(Number(wallet.id)).first<{ balance_kobo: number }>();
    return json({ reference, status: 'pending', providerStatus: safeStatus, charged: true, amountChargedKobo: priceKobo, balanceAfterKobo: Number(acceptedWallet?.balance_kobo || 0), message: 'Provider accepted your request. Payment is complete and processing is underway.' }, 202);
  }
  if (!response.ok || pending || !explicitSuccess) {
    const message = pending
      ? 'Your request is being processed. Check your verification history for updates.'
      : 'The provider outcome is not confirmed. Check status before retrying; no wallet charge was made.';
    await db.prepare(
      "UPDATE verification_requests SET status = 'needs_reconciliation', provider_reference = ?, provider_status = ?, error_code = 'PROVIDER_OUTCOME_UNKNOWN', error_message = ? WHERE id = ?",
    ).bind(providerReference, safeStatus, message, Number(inserted.id)).run();
    return json({ reference, status: 'needs_reconciliation', providerStatus: safeStatus, charged: false, error: message }, 202);
  }

  const lookupAllowedFields = parseJson<string[]>(service.authorized_fields_json, []);
  if (isVerifyPlatformLookup || serviceCode === 'cac_verify') {
    const lookupData = responseBody.data && typeof responseBody.data === 'object' && !Array.isArray(responseBody.data) ? responseBody.data as Record<string, unknown> : {};
    for (const key of Object.keys(lookupData).filter((key) => /^[A-Za-z][A-Za-z0-9_]{0,49}$/.test(key) && !/(photo|image|base64|token|password|secret|raw_document)/i.test(key)).slice(0, 50)) lookupAllowedFields.push(key);
  }
  const authorizedData = extractAuthorizedData(responseBody, lookupAllowedFields, rawIdentifier);
  if (lookupNotFound) authorizedData.verificationStatus = 'NOT_FOUND';

  // NIN and BVN slip services are not complete for the customer until the provider PDF
  // is securely captured and validated. Never debit the wallet when the slip is absent.
  if (verifyplatform && ['nin_verify', 'bvn_verify'].includes(serviceCode) && typeof authorizedData.pdfBase64 !== 'string') {
    const identityLabel = serviceCode === 'bvn_verify' ? 'BVN' : 'NIN';
    const partialEncrypted = encryptSecretValue(JSON.stringify({
      ...authorizedData,
      verificationStatus: 'VERIFIED',
      __settlementAmountKobo: priceKobo,
    }), env.ENCRYPTION_KEY);
    const missingSlipMessage = `VerifyPlatform confirmed the ${identityLabel} result, but VerifyPlus did not receive a valid PDF slip. Your wallet has not been charged. Support must recover and verify the original slip before completion.`;
    if (partialEncrypted) {
      const partialExpiry = new Date(Date.now() + 30 * 86400000).toISOString();
      await db.batch([
        db.prepare("INSERT INTO verification_results (request_id, user_id, summary_status, authorized_data_encrypted, retention_expires_at) VALUES (?, ?, 'VERIFIED', ?, ?) ON CONFLICT(request_id) DO UPDATE SET summary_status = 'VERIFIED', authorized_data_encrypted = excluded.authorized_data_encrypted, retention_expires_at = excluded.retention_expires_at")
          .bind(Number(inserted.id), user.id, partialEncrypted, partialExpiry),
        db.prepare("UPDATE verification_requests SET status = 'needs_reconciliation', provider_reference = ?, provider_status = 'VERIFIED_SLIP_MISSING', error_code = 'PROVIDER_SLIP_MISSING', error_message = ? WHERE id = ? AND status = 'processing'")
          .bind(providerReference, missingSlipMessage, Number(inserted.id)),
      ]);
    } else {
      await db.prepare("UPDATE verification_requests SET status = 'needs_reconciliation', provider_reference = ?, provider_status = 'VERIFIED_SLIP_MISSING', error_code = 'PROVIDER_SLIP_MISSING', error_message = ? WHERE id = ? AND status = 'processing'")
        .bind(providerReference, `VerifyPlatform confirmed the ${identityLabel} result, but the slip could not be securely stored. Your wallet has not been charged; administrator recovery is required.`, Number(inserted.id)).run();
    }
    return json({ reference, status: 'needs_reconciliation', providerStatus: 'VERIFIED_SLIP_MISSING', charged: false, error: `VerifyPlatform confirmed the ${identityLabel} result, but the PDF slip could not be securely captured. Your wallet has not been charged.` }, 202);
  }

  const encrypted = encryptSecretValue(JSON.stringify({ ...authorizedData, __settlementAmountKobo: priceKobo }), env.ENCRYPTION_KEY);
  if (!encrypted) {
    await db.prepare(
      "UPDATE verification_requests SET status = 'needs_reconciliation', provider_reference = ?, provider_status = 'VERIFIED_AWAITING_SECURE_STORAGE', error_code = 'RESULT_ENCRYPTION_FAILED', error_message = 'Provider success was confirmed, but secure result storage needs support review. No wallet charge was made.' WHERE id = ?",
    ).bind(providerReference, Number(inserted.id)).run();
    return json({ reference, status: 'needs_reconciliation', charged: false, error: 'Provider success was confirmed but secure result storage needs review. No wallet charge was made.' }, 202);
  }

  const expiry = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO verification_results (request_id, user_id, summary_status, authorized_data_encrypted, retention_expires_at) VALUES (?, ?, 'VERIFIED', ?, ?)")
      .bind(Number(inserted.id), user.id, encrypted, expiry),
    db.prepare("UPDATE verification_requests SET status = 'needs_reconciliation', provider_reference = ?, provider_status = 'VERIFIED_AWAITING_SETTLEMENT', error_code = 'WALLET_SETTLEMENT_PENDING', error_message = 'Provider success was confirmed. Wallet settlement is pending.' WHERE id = ? AND status = 'processing'")
      .bind(providerReference, Number(inserted.id)),
  ]);

  const ledgerKey = `debit:${idempotencyKey}`;
  const settlement = await db.batch([
    db.prepare(
      "UPDATE wallets SET balance_kobo = balance_kobo - ?, total_spent_kobo = total_spent_kobo + ?, version = version + 1, updated_at = ? WHERE id = ? AND balance_kobo >= ? AND EXISTS (SELECT 1 FROM verification_requests WHERE id = ? AND user_id = ? AND status = 'needs_reconciliation' AND provider_status = 'VERIFIED_AWAITING_SETTLEMENT' AND wallet_transaction_id IS NULL) AND NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)",
    ).bind(priceKobo, priceKobo, new Date().toISOString(), Number(wallet.id), priceKobo, Number(inserted.id), user.id, ledgerKey),
    db.prepare(
      "INSERT INTO wallet_transactions (wallet_id, user_id, reference, idempotency_key, type, category, amount_kobo, balance_before_kobo, balance_after_kobo, status, description, metadata_json, created_at) SELECT ?, ?, ?, ?, 'debit', 'verification', ?, balance_kobo + ?, balance_kobo, 'completed', ?, ?, ? FROM wallets WHERE id = ? AND changes() > 0",
    ).bind(Number(wallet.id), user.id, generateReference('WAL'), ledgerKey, priceKobo, priceKobo,
      `${String(service.name)} (${maskIdentifier(rawIdentifier)})`,
      JSON.stringify({ verificationReference: reference, serviceCode }), new Date().toISOString(), Number(wallet.id)),
    db.prepare(
      "UPDATE verification_requests SET wallet_transaction_id = (SELECT id FROM wallet_transactions WHERE idempotency_key = ?), status = 'succeeded', provider_status = 'VERIFIED', amount_charged_kobo = ?, error_code = NULL, error_message = NULL, completed_at = ? WHERE id = ? AND status = 'needs_reconciliation' AND EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)",
    ).bind(ledgerKey, priceKobo, new Date().toISOString(), Number(inserted.id), ledgerKey),
    db.prepare(
      "INSERT INTO notifications (user_id, title, message, type, is_read, created_at) SELECT ?, 'Verification completed', ?, 'success', 0, ? WHERE EXISTS (SELECT 1 FROM verification_requests WHERE id = ? AND status = 'succeeded')",
    ).bind(user.id, `Your ${String(service.name)} request (${reference}) was completed successfully.`, new Date().toISOString(), Number(inserted.id)),
  ]);
  const walletChanged = Number(settlement[0]?.meta.changes || 0) > 0;
  const ledgerAdded = Number(settlement[1]?.meta.changes || 0) > 0;
  const requestSettled = Number(settlement[2]?.meta.changes || 0) > 0;
  if (!walletChanged || !ledgerAdded || !requestSettled) {
    return json({ reference, status: 'needs_reconciliation', charged: false, error: 'Provider success was confirmed, but wallet settlement is pending. Add funds if needed, then contact support or use Check Status. The provider will not be called again.' }, 202);
  }
  const walletAfter = await db.prepare('SELECT balance_kobo FROM wallets WHERE id = ?').bind(Number(wallet.id))
    .first<{ balance_kobo: number }>();
  // Provider slip tokens and signed URLs stay encrypted at rest and are never returned to browsers.
  const customerAuthorizedData: Record<string, string | boolean> = { ...authorizedData };
  delete customerAuthorizedData.__providerSlipFileToken;
  delete customerAuthorizedData.__providerSlipDownloadUrl;
  delete customerAuthorizedData.pdfBase64;
  delete customerAuthorizedData.slipBase64;
  return json({
    reference, serviceName: String(service.name), serviceCategory: String(service.category),
    maskedIdentifier: String(service.category) === 'CAC' ? rawIdentifier.toUpperCase().slice(0, 80) : maskIdentifier(rawIdentifier),
    status: 'succeeded', environment: 'live', isMockResult: false, providerStatus: 'VERIFIED',
    amountChargedKobo: priceKobo, charged: true, balanceAfterKobo: Number(walletAfter?.balance_kobo || 0),
    authorizedData: customerAuthorizedData, createdAt: now, completedAt: new Date().toISOString(),
  });
}
))
    : null;
  if (statusMatch) {
    const user = await deps.getAuthenticatedUser(request, db);
    if (!user) return deps.json({ error: 'Authentication required.' }, 401);
    if (!env.ENCRYPTION_KEY) return deps.json({ error: 'Secure provider configuration is unavailable.' }, 503);
    const reference = decodeURIComponent(statusMatch[1]);
    const row = await db.prepare(`
      SELECT vr.id, vr.status, vr.provider_reference, vr.provider_status, vr.idempotency_key, vr.wallet_transaction_id,
             vr.amount_due_kobo, vr.amount_charged_kobo, vr.is_refundable, vr.created_at,
             vs.code AS service_code, vs.name AS service_name, vs.authorized_fields_json
      FROM verification_requests vr
      JOIN verification_services vs ON vs.id = vr.service_id
      WHERE vr.reference = ? AND vr.user_id = ? LIMIT 1
    `).bind(reference, user.id).first<Record<string, unknown>>();
    if (!row) return deps.json({ error: 'Verification request not found.' }, 404);
    if (String(row.status) === 'succeeded' || String(row.status) === 'failed') {
      return deps.json({ reference, status: String(row.status), providerStatus: String(row.provider_status || ''), charged: Number(row.amount_charged_kobo) > 0, message: 'This request already has a final status.' });
    }
    if (!(await consumeVerificationLimit(db, `verification-status:${user.id}:${reference}`, 10))) {
      return deps.json({ error: 'Too many status checks. Please wait before checking this request again.' }, 429);
    }
    const serviceCode = String(row.service_code || '');
    const statusMapping = verifyPlatformStatusMapping(serviceCode);
    if (!statusMapping || !row.provider_reference) {
      return deps.json({ reference, status: String(row.status), providerStatus: String(row.provider_status || ''), message: 'This service does not have an automatic provider status endpoint yet.' }, 409);
    }
    const cfg = await db.prepare(
      "SELECT provider_name, base_url, environment, api_key_encrypted, timeout_ms, is_enabled FROM provider_api_configurations WHERE provider_name = 'VerifyPlatform' LIMIT 1",
    ).first<Record<string, unknown>>();
    if (!cfg || String(cfg.provider_name || '').toLowerCase() !== 'verifyplatform' || String(cfg.environment) !== 'live' || Number(cfg.is_enabled) !== 1) {
      return deps.json({ error: 'VerifyPlatform is not configured as the active live provider.' }, 503);
    }
    const baseUrl = 'https://verifyplatform.com';
    const apiKey = decryptSecretValue(typeof cfg.api_key_encrypted === 'string' ? cfg.api_key_encrypted : null, env.ENCRYPTION_KEY);
    if (!apiKey) return deps.json({ error: 'The saved VerifyPlatform configuration cannot be opened securely.' }, 503);
    const controller = new AbortController();
    const timeoutMs = Math.max(3000, Math.min(30000, Number(cfg.timeout_ms) || 15000));
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let providerResponse: Response;
    let providerBody: Record<string, unknown>;
    try {
      const manualStatusCheck = Boolean(resolveVerifyPlatformManualCode(serviceCode));
      providerResponse = await fetch(joinProviderEndpoint(baseUrl, statusMapping.path), {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(manualStatusCheck ? { Authorization: 'Bearer ' + apiKey } : {}),
        },
        body: JSON.stringify(buildVerifyPlatformStatusPayload(serviceCode, apiKey, String(row.provider_reference))),
        signal: controller.signal,
        redirect: 'error',
      });
      const raw = await providerResponse.text();
      if (raw.length > 1024 * 1024) throw new Error('Status response too large');
      const parsed: unknown = raw ? JSON.parse(raw) : {};
      providerBody = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
    } catch {
      return deps.json({ reference, status: String(row.status), providerStatus: 'STATUS_CHECK_UNAVAILABLE', message: 'The provider status could not be refreshed. Your request remains safely pending.' }, 202);
    } finally { clearTimeout(timer); }
    const data = providerBody.data && typeof providerBody.data === 'object' ? providerBody.data as Record<string, unknown> : {};
    const result = data.result && typeof data.result === 'object' ? data.result as Record<string, unknown> : {};
    const statusValue = String(data.status ?? result.status ?? providerBody.status ?? '').toLowerCase();
    const failure = ['02', '03', '04', '05', '06', '07', '08', '09'].includes(String(providerBody.response_code || '')) || ['failed', 'failure', 'rejected', 'error', 'cancelled', 'blocked', 'suspended', 'invalid nin'].includes(statusValue) ||
      (!statusValue && (providerBody.success === false || data.success === false || result.success === false));
    const success = !failure && (['success', 'succeeded', 'completed', 'verified', 'complete'].includes(statusValue) ||
      (!statusValue && (String(providerBody.response_code || '') === '00' || providerBody.success === true || data.success === true || result.success === true)));
    const pending = !success && !failure;
    const providerRef = resolveVerifyPlatformManualCode(serviceCode)
      ? String(row.provider_reference)
      : ['ipe_clearance', 'ipe_modification_clearance', 'ipe_modification'].includes(serviceCode)
        ? String(row.provider_reference)
        : String(result.ticket_id || data.ticket_id || result.transaction_id || data.transaction_id || row.provider_reference).slice(0, 120);
    if (!providerResponse.ok || pending) {
      await db.prepare(
        "UPDATE verification_requests SET provider_status = ?, provider_reference = ? WHERE id = ? AND user_id = ? AND status IN ('pending','processing','needs_reconciliation')",
      ).bind(!providerResponse.ok ? `STATUS_HTTP_${providerResponse.status}` : (statusValue || 'SUBMITTED_PENDING'), providerRef, Number(row.id), user.id).run();
      return deps.json({ reference, status: String(row.status), providerStatus: statusValue || 'pending', charged: Number(row.amount_charged_kobo) > 0, message: 'Your request is still being processed. Check again later.' }, 202);
    }
    if (failure) {
      const failureWasCharged = Number(row.amount_charged_kobo) > 0;
      const providerRefunded = providerBody.refunded === true || data.refunded === true || result.refunded === true;
      const shouldRefund = failureWasCharged && (providerRefunded || Number(row.is_refundable) === 1);
      const completedAt = new Date().toISOString();
      if (shouldRefund) {
        const amount = Number(row.amount_charged_kobo);
        const wallet = await db.prepare('SELECT id, balance_kobo FROM wallets WHERE user_id = ? LIMIT 1')
          .bind(user.id).first<{ id: number; balance_kobo: number }>();
        if (!wallet || !Number.isSafeInteger(amount) || amount <= 0) {
          return deps.json({ reference, status: 'needs_reconciliation', charged: true, error: 'The provider confirmed a refundable failure, but the customer refund could not be safely prepared. Administrator review is required.' }, 409);
        }
        const before = Number(wallet.balance_kobo);
        const after = before + amount;
        const refundKey = 'provider-refund:' + reference;
        const refundBatch = await db.batch([
          db.prepare('UPDATE wallets SET balance_kobo = ?, total_spent_kobo = MAX(0, total_spent_kobo - ?), version = version + 1, updated_at = ? WHERE id = ? AND balance_kobo = ? AND NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)')
            .bind(after, amount, completedAt, Number(wallet.id), before, refundKey),
          db.prepare("INSERT INTO wallet_transactions (wallet_id, user_id, reference, idempotency_key, type, category, amount_kobo, balance_before_kobo, balance_after_kobo, status, description, metadata_json, created_at) SELECT ?, ?, ?, ?, 'refund', 'refund', ?, ?, ?, 'completed', ?, ?, ? FROM wallets WHERE id = ? AND changes() > 0")
            .bind(Number(wallet.id), user.id, generateReference('REF'), refundKey, amount, before, after,
              'Provider-confirmed refund for verification ' + reference,
              JSON.stringify({ verificationReference: reference, provider: 'VerifyPlatform', providerRefunded }), completedAt, Number(wallet.id)),
          db.prepare("UPDATE verification_requests SET status = 'failed', provider_reference = ?, provider_status = 'PROVIDER_FAILED_REFUNDED', error_code = 'PROVIDER_FAILED_REFUNDED', error_message = 'VerifyPlatform confirmed the request failed and the customer wallet refund was recorded.', completed_at = ? WHERE id = ? AND user_id = ? AND status <> 'succeeded' AND EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)")
            .bind(providerRef, completedAt, Number(row.id), user.id, refundKey),
        ]);
        if (Number(refundBatch[2]?.meta.changes || 0) !== 1) {
          const priorRefund = await db.prepare('SELECT id FROM wallet_transactions WHERE idempotency_key = ? LIMIT 1')
            .bind(refundKey).first<{ id: number }>();
          if (!priorRefund) return deps.json({ reference, status: 'needs_reconciliation', charged: true, error: 'The customer refund could not be safely applied. Administrator review is required.' }, 409);
        }
        await db.prepare("INSERT INTO notifications (user_id, title, message, type, is_read, created_at) VALUES (?, 'Verification refunded', ?, 'success', 0, ?)")
          .bind(user.id, `Your ${String(row.service_name)} request (${reference}) failed and your wallet was refunded.`, completedAt).run();
        return deps.json({ reference, status: 'failed', providerStatus: 'PROVIDER_FAILED_REFUNDED', charged: false, refunded: true, message: 'VerifyPlatform confirmed the request failed and your wallet was refunded.' }, 200);
      }
      const failureMessage = failureWasCharged
        ? 'VerifyPlatform confirmed the request failed. This service does not qualify for a provider refund, so its accepted service charge remains applied.'
        : 'VerifyPlatform confirmed the request failed. No VerifyPlus wallet charge was made.';
      await db.prepare(
        "UPDATE verification_requests SET status = 'failed', provider_reference = ?, provider_status = ?, error_code = 'PROVIDER_FAILED', error_message = ?, completed_at = ? WHERE id = ? AND user_id = ? AND status <> 'succeeded'",
      ).bind(providerRef, statusValue || 'PROVIDER_FAILED', failureMessage, completedAt, Number(row.id), user.id).run();
      return deps.json({ reference, status: 'failed', providerStatus: statusValue || 'failed', charged: failureWasCharged, refunded: false, message: failureMessage }, 200);
    }
    const allowedResultFields = parseJson<string[]>(row.authorized_fields_json, []);
    if ((VERIFYPLATFORM_MANUAL_SERVICES as readonly string[]).includes(serviceCode)) {
      allowedResultFields.push('requestStatus', 'trackingNote', 'newTrackingId', 'transactionId', 'service', 'type');
    }
    if (serviceCode === 'nin_personalisation') allowedResultFields.push('fullName', 'dateOfBirth', 'gender', 'phoneMasked', 'nin');
    if (serviceCode === 'ipe_clearance' || serviceCode === 'ipe_modification_clearance' || serviceCode === 'ipe_modification') allowedResultFields.push('newNin', 'newTrackingId');
    const authorizedData = extractAuthorizedData(providerBody, allowedResultFields, String(row.provider_reference));
    const encrypted = encryptSecretValue(JSON.stringify({ ...authorizedData, __settlementAmountKobo: Number(row.amount_due_kobo) }), env.ENCRYPTION_KEY);
    if (!encrypted) return deps.json({ reference, status: 'needs_reconciliation', error: 'Secure result storage failed. No wallet charge was made.' }, 202);
    const expiry = new Date(Date.now() + 30 * 86400000).toISOString();
    await db.prepare(`
      INSERT INTO verification_results (request_id, user_id, summary_status, authorized_data_encrypted, retention_expires_at)
      VALUES (?, ?, 'VERIFIED', ?, ?)
      ON CONFLICT(request_id) DO UPDATE SET summary_status = 'VERIFIED', authorized_data_encrypted = excluded.authorized_data_encrypted, retention_expires_at = excluded.retention_expires_at
    `).bind(Number(row.id), user.id, encrypted, expiry).run();
    if (row.wallet_transaction_id) {
      const completedAt = new Date().toISOString();
      await db.prepare("UPDATE verification_requests SET status = 'succeeded', provider_reference = ?, provider_status = 'VERIFIED', error_code = NULL, error_message = NULL, completed_at = ? WHERE id = ? AND user_id = ? AND wallet_transaction_id IS NOT NULL")
        .bind(providerRef, completedAt, Number(row.id), user.id).run();
      await db.prepare("INSERT INTO notifications (user_id, title, message, type, is_read, created_at) VALUES (?, 'Verification completed', ?, 'success', 0, ?)")
        .bind(user.id, `Your ${String(row.service_name)} request (${reference}) was completed successfully.`, completedAt).run();
      const safeData = { ...authorizedData };
      delete safeData.pdfBase64;
      delete safeData.slipBase64;
      return deps.json({ reference, status: 'succeeded', providerStatus: 'VERIFIED', charged: true, amountChargedKobo: Number(row.amount_charged_kobo), authorizedData: safeData, completedAt });
    }
    const ledgerKey = `debit:${String(row.idempotency_key || `verification:${user.id}:${reference}`)}`;
    const amount = Number(row.amount_due_kobo);
    const wallet = await db.prepare('SELECT id, balance_kobo FROM wallets WHERE user_id = ? LIMIT 1').bind(user.id).first<{ id: number; balance_kobo: number }>();
    if (!wallet || !Number.isSafeInteger(amount) || amount <= 0 || Number(wallet.balance_kobo) < amount) {
      await db.prepare("UPDATE verification_requests SET provider_reference = ?, provider_status = 'VERIFIED_AWAITING_SETTLEMENT', status = 'needs_reconciliation', error_code = 'WALLET_SETTLEMENT_PENDING', error_message = 'Provider completed successfully. Wallet settlement is pending.' WHERE id = ? AND user_id = ?")
        .bind(providerRef, Number(row.id), user.id).run();
      return deps.json({ reference, status: 'needs_reconciliation', providerStatus: 'VERIFIED_AWAITING_SETTLEMENT', charged: false, message: 'Provider success is confirmed, but your wallet balance is insufficient to complete settlement. Contact support.' }, 202);
    }
    const now = new Date().toISOString();
    const settled = await db.batch([
      db.prepare("UPDATE wallets SET balance_kobo = balance_kobo - ?, total_spent_kobo = total_spent_kobo + ?, version = version + 1, updated_at = ? WHERE id = ? AND balance_kobo >= ? AND NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?) AND EXISTS (SELECT 1 FROM verification_requests WHERE id = ? AND user_id = ? AND status IN ('pending','processing','needs_reconciliation') AND wallet_transaction_id IS NULL)")
        .bind(amount, amount, now, wallet.id, amount, ledgerKey, Number(row.id), user.id),
      db.prepare("INSERT INTO wallet_transactions (wallet_id, user_id, reference, idempotency_key, type, category, amount_kobo, balance_before_kobo, balance_after_kobo, status, description, metadata_json, created_at) SELECT ?, ?, ?, ?, 'debit', 'verification', ?, balance_kobo + ?, balance_kobo, 'completed', ?, ?, ? FROM wallets WHERE id = ? AND changes() > 0")
        .bind(wallet.id, user.id, generateReference('WAL'), ledgerKey, amount, amount, `${String(row.service_name)} (${String(row.reference)})`, JSON.stringify({ verificationReference: reference, serviceCode }), now, wallet.id),
      db.prepare("UPDATE verification_requests SET wallet_transaction_id = (SELECT id FROM wallet_transactions WHERE idempotency_key = ?), amount_charged_kobo = ?, status = 'succeeded', provider_reference = ?, provider_status = 'VERIFIED', error_code = NULL, error_message = NULL, completed_at = ? WHERE id = ? AND user_id = ? AND wallet_transaction_id IS NULL AND EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)")
        .bind(ledgerKey, amount, providerRef, now, Number(row.id), user.id, ledgerKey),
    ]);
    const done = Number(settled[2]?.meta.changes || 0) === 1;
    if (!done) {
      const latest = await db.prepare('SELECT status, amount_charged_kobo FROM verification_requests WHERE id = ? AND user_id = ?').bind(Number(row.id), user.id).first<{ status: string; amount_charged_kobo: number }>();
      return deps.json({ reference, status: String(latest?.status || 'needs_reconciliation'), charged: Number(latest?.amount_charged_kobo || 0) > 0, message: 'Settlement is being reconciled safely. No duplicate wallet debit was made.' }, 202);
    }
    await db.prepare("INSERT INTO notifications (user_id, title, message, type, is_read, created_at) VALUES (?, 'Verification completed', ?, 'success', 0, ?)")
      .bind(user.id, `Your ${String(row.service_name)} request (${reference}) was completed successfully.`, now).run();
    const safeData = { ...authorizedData };
    delete safeData.pdfBase64;
    delete safeData.slipBase64;
    return deps.json({ reference, status: 'succeeded', providerStatus: 'VERIFIED', charged: true, amountChargedKobo: amount, authorizedData: safeData, completedAt: now });
  }

  if ((url.pathname !== '/api/customer/verifications' && url.pathname !== '/api/customer/nin-validation' && !(deps.allowApiKey && url.pathname === '/api/v1/verify')) || request.method.toUpperCase() !== 'POST') return null;
  const { json, getAuthenticatedUser } = deps;
  // Controlled production soft launch: keep paid identity-verification submissions disabled until
  // provider authorization, wallet reservation/settlement concurrency, and end-to-end checks pass.
  if (url.pathname !== '/api/customer/nin-validation' && env.VERIFICATION_SUBMISSIONS_ENABLED !== 'true') {
    return json({ error: 'Identity verification submissions are temporarily paused while production setup is completed. No provider request was sent and no wallet charge was made.', code: 'VERIFICATION_SUBMISSIONS_PAUSED' }, 503);
  }
  const user = await getAuthenticatedUser(request, db);
  if (!user) return json({ error: 'Authentication required.' }, 401);
  const clientIp = request.headers.get('cf-connecting-ip') || 'unknown';
  const ipAllowed = await consumeVerificationLimit(db, `verification:ip:${sha256Hex(clientIp)}`, 20);
  const userAllowed = await consumeVerificationLimit(db, `verification:user:${user.id}`, 12);
  if (!ipAllowed || !userAllowed) return json({ error: 'Too many verification requests. Please wait before trying again.' }, 429);

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return json({ error: 'Invalid verification request.' }, 400);
    body = parsed as Record<string, unknown>;
  } catch { return json({ error: 'Invalid JSON request.' }, 400); }

  const serviceCode = typeof body.serviceCode === 'string' ? body.serviceCode.trim() : '';
  const fieldsInput = body.fields;
  const consentPurpose = typeof body.consentPurpose === 'string' ? body.consentPurpose.trim().slice(0, 200) : 'Data owner authorization confirmed';
  const idempotencyInput = typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
  const transactionPin = typeof body.transactionPin === 'string' ? body.transactionPin.trim() : '';
  const slipType = typeof body.slipType === 'string' ? body.slipType.trim().toLowerCase() : '';
  const verificationMethod = typeof body.verificationMethod === 'string' ? body.verificationMethod.trim().toLowerCase() : '';
  if (!/^[a-z0-9_.-]{2,80}$/i.test(serviceCode) || !fieldsInput || typeof fieldsInput !== 'object' ||
      Array.isArray(fieldsInput) || body.consentAccepted !== true || consentPurpose.length < 2 ||
      !/^[A-Za-z0-9_-]{8,120}$/.test(idempotencyInput)) {
    return json({ error: 'Complete the required verification details and confirm data-owner authorization.' }, 400);
  }
  const fields: Record<string, string> = {};
  for (const [key, value] of Object.entries(fieldsInput as Record<string, unknown>)) {
    const isManualUpload = serviceCode.startsWith('vp_manual_') && typeof value === 'string' && value.startsWith('data:');
    if (!/^[A-Za-z][A-Za-z0-9_]{0,49}$/.test(key) || typeof value !== 'string' || value.length > (isManualUpload ? 7_000_000 : 500)) {
      return json({ error: 'One or more submitted fields are invalid or too large.' }, 400);
    }
    fields[key] = value.trim();
  }

  // NIN Validation is a VerifyPlus-admin-managed service. This branch deliberately
  // exits before external-provider configuration, endpoint mapping, or network calls.
  if (url.pathname === '/api/customer/nin-validation') {
    if (serviceCode !== 'nin_validation') return json({ error: 'Invalid manual validation service.' }, 400);
    if (env.NIN_VALIDATION_MANUAL_ENABLED !== 'true') return json({ error: 'NIN Validation submissions are temporarily unavailable. No charge was made.', code: 'NIN_VALIDATION_PAUSED' }, 503);
    if (!env.ENCRYPTION_KEY) return json({ error: 'Secure identity-data storage is unavailable. No charge was made.' }, 503);
    const nin = (fields.nin || '').replace(/\s/g, '');
    const validationType = fields.validationType || '';
    const validationTypes = ['No Record Found', 'SIM Validation', 'vNIN Validation', 'Update Records Validation', 'Bank Validation', 'Modification Validation', 'Photographic Error'];
    if (!/^\d{11}$/.test(nin) || !validationTypes.includes(validationType)) return json({ error: 'Enter an 11-digit NIN and select a valid validation type.' }, 400);
    if (body.consentAccepted !== true) return json({ error: 'Data-owner consent is required.' }, 400);
    const service = await db.prepare('SELECT id, name, is_enabled FROM verification_services WHERE code = ? AND is_enabled = 1 LIMIT 1')
      .bind('nin_validation').first<{ id: number; name: string; is_enabled: number }>();
    if (!service) return json({ error: 'NIN Validation is currently disabled by the administrator. No charge was made.' }, 403);
    const pinRow = await db.prepare('SELECT transaction_pin_hash FROM users WHERE id = ? LIMIT 1').bind(user.id).first<{ transaction_pin_hash: string | null }>();
    if (!pinRow?.transaction_pin_hash) return json({ code: 'PIN_NOT_SET', error: 'Set up your 4-digit Transaction PIN in Account & Profile before submitting.' }, 403);
    if (!/^\d{4}$/.test(transactionPin) || !(await verifyScryptPassword(transactionPin, pinRow.transaction_pin_hash))) return json({ code: 'INVALID_PIN', error: 'Incorrect 4-digit Transaction PIN.' }, 403);
    const cfg = await db.prepare('SELECT endpoint_mappings_json FROM api_configurations ORDER BY id DESC LIMIT 1').first<{ endpoint_mappings_json: string | null }>();
    const mappings = parseJson<Record<string, unknown>>(cfg?.endpoint_mappings_json, {});
    const prices = parseJson<Record<string, number>>(mappings.__nin_validation_prices__, {});
    const defaults: Record<string, number> = { 'No Record Found': 95000, 'SIM Validation': 95000, 'vNIN Validation': 120000, 'Update Records Validation': 95000, 'Bank Validation': 95000, 'Modification Validation': 95000, 'Photographic Error': 95000 };
    const priceKobo = Number(prices[validationType] ?? defaults[validationType]);
    if (!Number.isSafeInteger(priceKobo) || priceKobo < 100 || priceKobo > 100000000) return json({ error: 'The selected validation price is invalid. Contact support; no charge was made.' }, 503);
    const idempotencyKey = 'verification:' + user.id + ':' + idempotencyInput;
    const duplicate = await db.prepare('SELECT reference, status FROM verification_requests WHERE user_id = ? AND idempotency_key = ? LIMIT 1')
      .bind(user.id, idempotencyKey).first<{ reference: string; status: string }>();
    if (duplicate) return json({ duplicate: true, reference: duplicate.reference, status: duplicate.status, message: 'Existing request returned safely; no second charge was made.' });
    const wallet = await db.prepare('SELECT id, balance_kobo FROM wallets WHERE user_id = ? LIMIT 1').bind(user.id).first<{ id: number; balance_kobo: number }>();
    if (!wallet) return json({ error: 'Wallet not found. No charge was made.' }, 404);
    if (Number(wallet.balance_kobo) < priceKobo) return json({ error: 'Insufficient wallet balance.', requiredKobo: priceKobo, balanceKobo: Number(wallet.balance_kobo) }, 402);
    const encrypted = encryptSecretValue(JSON.stringify({ nin, validationType, adminNote: '', resultStatus: '', customerResult: '' }), env.ENCRYPTION_KEY);
    if (!encrypted) return json({ error: 'Secure identity-data storage failed. No charge was made.' }, 503);
    const reference = generateReference('VER');
    const now = new Date().toISOString();
    const ledgerKey = 'debit:' + idempotencyKey;
    const expiry = new Date(Date.now() + 30 * 86400000).toISOString();
    let batch: D1Result[] = [];
    try {
      // One D1 batch reserves the idempotency key, stores the encrypted NIN, conditionally
      // debits the wallet, writes the ledger, and activates the admin queue item. If the
      // balance changed, the final statement removes the uncharged reservation.
      batch = await db.batch([
        db.prepare(`INSERT INTO verification_requests
          (user_id, service_id, reference, idempotency_key, wallet_transaction_id, masked_identifier, identifier_hash,
           consent_accepted, consent_purpose, consent_timestamp, slip_type, verification_method, is_refundable, status,
           environment, amount_due_kobo, amount_charged_kobo)
          VALUES (?, ?, ?, ?, NULL, ?, ?, 1, ?, ?, ?, 'manual_admin', 1, 'reserved', 'manual', ?, 0)`)
          .bind(user.id, service.id, reference, idempotencyKey, maskIdentifier(nin),
            hmacIdentifier('nin_validation:' + nin, env.ENCRYPTION_KEY), consentPurpose || 'NIN Validation data-owner consent',
            now, validationType, priceKobo),
        db.prepare(`INSERT INTO verification_results (request_id, user_id, summary_status, authorized_data_encrypted, retention_expires_at)
          SELECT id, ?, 'PENDING', ?, ? FROM verification_requests WHERE reference = ? AND status = 'reserved'`)
          .bind(user.id, encrypted, expiry, reference),
        db.prepare(`UPDATE wallets SET balance_kobo = balance_kobo - ?, total_spent_kobo = total_spent_kobo + ?, version = version + 1, updated_at = ?
          WHERE id = ? AND balance_kobo >= ?
            AND EXISTS (SELECT 1 FROM verification_requests vr JOIN verification_results res ON res.request_id = vr.id WHERE vr.reference = ? AND vr.status = 'reserved' AND vr.wallet_transaction_id IS NULL)
            AND NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)`)
          .bind(priceKobo, priceKobo, now, wallet.id, priceKobo, reference, ledgerKey),
        db.prepare(`INSERT INTO wallet_transactions (wallet_id, user_id, reference, idempotency_key, type, category, amount_kobo, balance_before_kobo, balance_after_kobo, status, description, metadata_json, created_at)
          SELECT ?, ?, ?, ?, 'debit', 'nin_validation', ?, balance_kobo + ?, balance_kobo, 'completed', ?, ?, ?
          FROM wallets WHERE id = ? AND changes() > 0`)
          .bind(wallet.id, user.id, generateReference('WAL'), ledgerKey, priceKobo, priceKobo,
            'NIN Validation (' + validationType + ') ' + maskIdentifier(nin),
            JSON.stringify({ verificationReference: reference, serviceCode: 'nin_validation', validationType, priceSnapshotKobo: priceKobo }), now, wallet.id),
        db.prepare(`UPDATE verification_requests SET wallet_transaction_id = (SELECT id FROM wallet_transactions WHERE idempotency_key = ?),
          status = 'pending', amount_charged_kobo = ? WHERE reference = ? AND status = 'reserved'
          AND EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)`)
          .bind(ledgerKey, priceKobo, reference, ledgerKey),
        db.prepare(`INSERT INTO notifications (user_id, title, message, type, is_read, created_at)
          SELECT ?, 'NIN Validation request received', ?, 'info', 0, ?
          WHERE EXISTS (SELECT 1 FROM verification_requests WHERE reference = ? AND status = 'pending' AND wallet_transaction_id IS NOT NULL)`)
          .bind(user.id, 'Your NIN Validation request (' + reference + ') has been paid and sent to the VerifyPlus admin queue.', now, reference),
        db.prepare(`INSERT INTO audit_logs (actor_user_id, actor_role, action, resource_type, resource_id, details_redacted, ip_address, created_at)
          SELECT ?, 'customer', 'nin_validation.submitted', 'verification_request', ?, ?, ?, ?
          WHERE EXISTS (SELECT 1 FROM verification_requests WHERE reference = ? AND status = 'pending' AND wallet_transaction_id IS NOT NULL)`)
          .bind(user.id, reference, JSON.stringify({ validationType, amountKobo: priceKobo, ninMasked: maskIdentifier(nin) }), clientIp, now, reference),
        db.prepare(`DELETE FROM verification_requests WHERE reference = ? AND status = 'reserved' AND wallet_transaction_id IS NULL`)
          .bind(reference),
      ]);
    } catch {
      const prior = await db.prepare('SELECT reference, status FROM verification_requests WHERE user_id = ? AND idempotency_key = ? LIMIT 1')
        .bind(user.id, idempotencyKey).first<{ reference: string; status: string }>();
      if (prior) return json({ duplicate: true, reference: prior.reference, status: prior.status, message: 'Existing request returned safely; no second wallet charge was made.' });
      return json({ error: 'The request could not be committed safely. No charge was made; check your history before retrying.' }, 503);
    }
    const reserved = Number(batch[0]?.meta.changes || 0) === 1;
    const walletChanged = Number(batch[2]?.meta.changes || 0) === 1;
    const ledgerAdded = Number(batch[3]?.meta.changes || 0) === 1;
    const activated = Number(batch[4]?.meta.changes || 0) === 1;
    if (!reserved) {
      const prior = await db.prepare('SELECT reference, status FROM verification_requests WHERE user_id = ? AND idempotency_key = ? LIMIT 1')
        .bind(user.id, idempotencyKey).first<{ reference: string; status: string }>();
      if (prior) return json({ duplicate: true, reference: prior.reference, status: prior.status, message: 'Existing request returned safely; no second wallet charge was made.' });
      return json({ error: 'The request could not be reserved safely. No charge was made.' }, 409);
    }
    if (!walletChanged || !ledgerAdded || !activated) {
      return json({ error: 'Your wallet balance changed before payment could complete. No charge was made; refresh and try again.' }, 409);
    }
    const balance = await db.prepare('SELECT balance_kobo FROM wallets WHERE id = ?').bind(wallet.id).first<{ balance_kobo: number }>();
    return json({ reference, status: 'pending', charged: true, amountChargedKobo: priceKobo, balanceAfterKobo: Number(balance?.balance_kobo || 0), message: 'Payment successful. Your request is now in the VerifyPlus admin queue.' }, 201);
  }

  const idempotencyKey = `verification:${user.id}:${idempotencyInput}`;
  const existing = await db.prepare(
    'SELECT reference, status FROM verification_requests WHERE user_id = ? AND idempotency_key = ? LIMIT 1',
  ).bind(user.id, idempotencyKey).first<{ reference: string; status: string }>();
  if (existing) return json({ duplicate: true, reference: existing.reference, status: existing.status, message: 'Existing request returned safely; no second charge was made.' });

  // Enforce service availability before checking Transaction PIN, touching wallets, or calling providers.
  const service = await db.prepare(
    'SELECT id, code, name, category, provider_operation, price_kobo, is_enabled, is_refundable, input_fields_json, authorized_fields_json FROM verification_services WHERE code = ? AND is_enabled = 1 LIMIT 1',
  ).bind(serviceCode).first<Record<string, unknown>>();
  if (!service) {
    const disabledService = await db.prepare(
      'SELECT code, name FROM verification_services WHERE code = ? LIMIT 1',
    ).bind(serviceCode).first<{ code: string; name: string }>();
    if (disabledService) {
      return json({ error: `${disabledService.name} is currently disabled by the administrator. No provider request was sent and no wallet charge was made.`, code: 'SERVICE_DISABLED' }, 403);
    }
    return json({ error: 'Selected verification service is currently unavailable.', code: 'SERVICE_DISABLED' }, 404);
  }
  // BVN requests use the configured VerifyPlatform endpoint and the same live-provider,
  // service-enabled, input-validation, payment, and official-slip checks as other services.
  if (Number(service.is_refundable) === 0 && body.nonRefundableAccepted !== true) {
    return json({ error: `Please confirm that ${String(service.name)} fees are non-refundable before submitting.` }, 400);
  }

  if (!deps.allowApiKey) {
    const pinRow = await db.prepare('SELECT transaction_pin_hash FROM users WHERE id = ? LIMIT 1')
      .bind(user.id).first<{ transaction_pin_hash: string | null }>();
    if (!pinRow?.transaction_pin_hash) {
      return json({ code: 'PIN_NOT_SET', error: 'Set up your 4-digit Transaction PIN in Account & Profile before submitting requests.' }, 403);
    }
    if (!/^\d{4}$/.test(transactionPin) || !(await verifyScryptPassword(transactionPin, pinRow.transaction_pin_hash))) {
      return json({ code: 'INVALID_PIN', error: 'Incorrect 4-digit Transaction PIN.' }, 403);
    }
  }

  const inputSchema = parseJson<Array<{ name: string; label?: string; required?: boolean; pattern?: string }>>(service.input_fields_json, []);
  for (const def of ['nin_verify', 'nin_personalisation', 'ipe_clearance'].includes(serviceCode) ? [] : inputSchema) {
    const value = fields[def.name] || '';
    if (def.required && !value) return json({ error: `${def.label || def.name} is required.` }, 400);
    if (value && def.pattern) {
      try { if (!new RegExp(def.pattern).test(value)) return json({ error: `${def.label || def.name} format is invalid.` }, 400); }
      catch { return json({ error: 'This service has an invalid input rule. Please contact support.' }, 503); }
    }
  }
  if (serviceCode === 'nin_personalisation' && !/^[A-Za-z0-9]{15}$/.test(fields.trackingId || fields.tracking_id || '')) {
    return json({ error: 'Enter the required 15-character alphanumeric Personalisation Tracking ID.' }, 400);
  }
  if (serviceCode === 'ipe_clearance' && !/^[A-Za-z0-9]{1,20}$/.test(fields.trackingId || fields.trackingID || '')) {
    return json({ error: 'Enter the IPE Clearance Tracking ID (1–20 letters or numbers).' }, 400);
  }
  if (serviceCode === 'nin_verify') {
    if (!['nin', 'phone', 'tracking_id', 'demographic'].includes(verificationMethod)) return json({ error: 'Select a NIN verification method.' }, 400);
    if (!['basic', 'regular', 'standard', 'premium', 'vnin'].includes(slipType)) return json({ error: 'Select a valid NIN slip type.' }, 400);
    if (verificationMethod === 'nin' && !/^\d{11}$/.test(fields.nin || '')) return json({ error: 'Enter a valid 11-digit NIN.' }, 400);
    if (verificationMethod === 'phone' && !/^\d{10,14}$/.test(fields.phone || '')) return json({ error: 'Enter a valid phone number.' }, 400);
    if (verificationMethod === 'tracking_id' && (fields.trackingId || '').length < 6) return json({ error: 'Enter a valid Tracking ID.' }, 400);
    if (verificationMethod === 'demographic' && (!(fields.firstName || '') || !(fields.lastName || '') || !(fields.dateOfBirth || '') || !['MALE', 'FEMALE'].includes((fields.gender || '').toUpperCase()))) return json({ error: 'Enter first name, last name, date of birth, and gender.' }, 400);
    if (verificationMethod === 'demographic' && slipType !== 'premium') return json({ error: 'Demographic NIN verification requires Premium slip.' }, 400);
  }
  if (serviceCode === 'bvn_verify') {
    if (!/^\d{11}$/.test(fields.bvn || '')) return json({ error: 'Enter a valid 11-digit BVN.' }, 400);
    if (!['standard', 'premium'].includes(slipType)) return json({ error: 'Select a BVN Standard or Premium slip.' }, 400);
  }

  const rawIdentifier = fields.nin || fields.bvn || fields.trackingId || fields.phone || fields.rcNumber || fields.number || fields.tcc_number || fields.tax_number || fields.vehicle_number || fields.vin || fields.meter_number || fields.account_number ||
    (fields.firstName || fields.lastName ? `${fields.firstName || ''} ${fields.lastName || ''}`.trim() : '') || fields.identifier || Object.values(fields).find((value) => Boolean(value)) || '';
  if (!rawIdentifier) return json({ error: 'Required identity details are missing.' }, 400);
  const identifierHash = env.ENCRYPTION_KEY
    ? hmacIdentifier(`${serviceCode}:${rawIdentifier}`, env.ENCRYPTION_KEY)
    : null;
  if (!identifierHash) {
    return json({ error: 'Secure identity-data processing is temporarily unavailable.' }, 503);
  }

  // A provider timeout or missing slip can happen after VerifyPlatform has already charged.
  // Block a fresh submission for the same customer, service and identity until the
  // original request is reconciled; this prevents a second provider debit.
  const unresolved = await db.prepare(
    `SELECT reference, status, provider_status
     FROM verification_requests
     WHERE user_id = ? AND service_id = ? AND identifier_hash = ?
       AND status IN ('processing', 'needs_reconciliation')
     ORDER BY created_at DESC LIMIT 1`,
  ).bind(user.id, Number(service.id), identifierHash)
    .first<{ reference: string; status: string; provider_status: string | null }>();
  if (unresolved) {
    return json({
      code: 'VERIFICATION_RECONCILIATION_REQUIRED',
      reference: unresolved.reference,
      status: unresolved.status,
      providerStatus: unresolved.provider_status || null,
      error: 'An earlier verification for these details is still being reconciled. Do not submit again; this request must be resolved first to avoid another provider charge.',
      providerRequestSent: false,
      walletCharged: false,
    }, 409);
  }

  if (env.VERIFICATION_SUBMISSIONS_ENABLED !== 'true') {
    return json({ error: 'Paid external verification submissions are temporarily disabled while the VerifyPlatform integration is being certified. No provider request was sent and no wallet charge was made.', code: 'VERIFICATION_SUBMISSIONS_PAUSED' }, 503);
  }

  const config = await db.prepare(
    "SELECT provider_name, base_url, environment, api_key_encrypted, endpoint_mappings_json, timeout_ms, is_enabled FROM provider_api_configurations WHERE provider_name = 'VerifyPlatform' LIMIT 1",
  ).first<Record<string, unknown>>();
  if (!config || Number(config.is_enabled) !== 1 || String(config.environment) !== 'live') {
    return json({ error: 'This verification service is not connected to an active live provider. No request was sent and your wallet was not charged.', code: 'PROVIDER_NOT_READY' }, 503);
  }
  const baseUrl = safeProviderBase(String(config.base_url || ''));
  const apiKey = decryptSecretValue(typeof config.api_key_encrypted === 'string' ? config.api_key_encrypted : null, env.ENCRYPTION_KEY);
  let approvedVerifyPlatformOrigin = false;
  try { approvedVerifyPlatformOrigin = Boolean(baseUrl && new URL(baseUrl).hostname.toLowerCase() === 'verifyplatform.com'); } catch { approvedVerifyPlatformOrigin = false; }
  if (!baseUrl || !approvedVerifyPlatformOrigin || !apiKey) return json({ error: 'The live VerifyPlatform configuration is incomplete or does not use the official provider origin. No request was sent and no charge was made.', code: 'PROVIDER_NOT_READY' }, 503);

  const mappings = parseJson<Record<string, unknown>>(config.endpoint_mappings_json, {});
  const providerName = String(config.provider_name || '').trim();
  if (providerName.toLowerCase() !== 'verifyplatform') {
    return json({ error: 'VerifyPlatform is not the configured identity provider. No provider request was sent and no wallet charge was made.', code: 'PROVIDER_NOT_READY' }, 503);
  }
  const supportedVerifyPlatformServices = new Set(['nin_verify','bvn_verify','ipe_clearance','ipe_modification_clearance','nin_personalisation', ...VERIFYPLATFORM_MANUAL_SERVICES]);
  const isVerifyPlatformLookup = serviceCode.startsWith('vp_lookup_') || serviceCode === 'cac_verify';
  const manualCodeInfo = resolveVerifyPlatformManualCode(serviceCode);
  const providerManualServiceCode = manualCodeInfo?.serviceCode || serviceCode;
  const isVerifyPlatformManual = Boolean(manualCodeInfo);
  const manualCatalogue = parseJson<{ services?: Array<{ service?: string; type?: string; price?: number; available?: boolean; fields?: Array<{ name?: string; required?: boolean }>; files?: Array<{ name?: string; required?: boolean; accept?: string }> }> }>(mappings.__verifyplatform_manual_catalog, {});
  const manualTypes = Array.isArray(manualCatalogue.services) ? manualCatalogue.services : [];
  const requestedManualType = String(manualCodeInfo?.type || fields.type || fields.modificationType || '').trim().toLowerCase();
  const manualMatches = isVerifyPlatformManual ? manualTypes.filter(item => item.service === providerManualServiceCode) : [];
  const selectedManual = isVerifyPlatformManual
    ? manualMatches.find(item => item.type === requestedManualType) || (manualMatches.length === 1 ? manualMatches[0] : undefined)
    : undefined;
  if (isVerifyPlatformManual && (!selectedManual || selectedManual.available !== true)) {
    return json({ error: 'This VerifyPlatform manual service/type is not currently available in your account catalogue. No provider request was sent and no wallet charge was made.', code: 'PROVIDER_SERVICE_UNAVAILABLE' }, 503);
  }
  const instantCatalogue = parseJson<{ services?: Array<{ service?: string; available?: boolean }> }>(mappings.__verifyplatform_catalog, {});
  const availableLookupCodes = new Set((Array.isArray(instantCatalogue.services) ? instantCatalogue.services : [])
    .filter((item) => item && item.available === true && typeof item.service === 'string').map((item) => item.service as string));
  const lookupCode = serviceCode === 'cac_verify' ? 'cac_basic' : serviceCode.startsWith('vp_lookup_') ? serviceCode.slice('vp_lookup_'.length) : '';
  if (isVerifyPlatformLookup && !availableLookupCodes.has(lookupCode)) {
    return json({ error: 'This lookup is not currently available in your VerifyPlatform account. No provider request was sent and no wallet charge was made.', code: 'PROVIDER_SERVICE_UNAVAILABLE' }, 503);
  }
  if (!supportedVerifyPlatformServices.has(providerManualServiceCode) && !isVerifyPlatformLookup) {
    return json({ error: 'This service is not yet connected to VerifyPlatform. No provider request was sent and no wallet charge was made.', code: 'PROVIDER_MAPPING_NOT_DOCUMENTED' }, 503);
  }
  const operation = String(service.provider_operation || '');
  const verifyplatform = true;
  const providerOrderReference = generateReference('VER');
  const providerFields = isVerifyPlatformManual
    ? { ...fields, ...(selectedManual?.type ? { type: selectedManual.type } : {}) }
    : fields;
  const verifyPlatformRequest = buildVerifyPlatformRequest({ serviceCode: providerManualServiceCode, fields: providerFields, apiKey, slipType: slipType || 'regular', verificationMethod: verificationMethod || 'nin', reference: providerOrderReference });
  if (!verifyPlatformRequest || (verifyPlatformRequest.contentType !== 'json' && verifyPlatformRequest.contentType !== 'form')) {
    return json({ error: 'This service does not yet have a safe VerifyPlatform request mapping. No provider request was sent and no wallet charge was made.', code: 'PROVIDER_MAPPING_NOT_DOCUMENTED' }, 503);
  }
  const endpointPath = verifyPlatformRequest.path;
  if (!endpointPath.startsWith('/') || endpointPath.startsWith('//') || endpointPath.includes('://') || endpointPath.includes('..') || endpointPath.includes('\\') || /[\\r\\n]/.test(endpointPath) || endpointPath.length > 200) {
    return json({ error: 'This service has no approved VerifyPlatform endpoint configured. No request was sent and no charge was made.', code: 'PROVIDER_ENDPOINT_NOT_CONFIGURED' }, 503);
  }
  const method = verifyPlatformRequest.method;
  const payload = verifyPlatformRequest.body;
  let providerRequestBody: BodyInit | undefined;
  if (method === 'POST' && verifyPlatformRequest.contentType === 'form') {
    const formData = new FormData();
    for (const [key, value] of Object.entries(payload)) {
      if (typeof value !== 'string') return json({ error: 'The manual service form contains an invalid field. No provider request was sent and no wallet charge was made.' }, 400);
      const match = /^data:(application\/pdf|image\/jpeg|image\/png);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
      if (match) {
        let binary: string;
        try { binary = atob(match[2]); } catch { return json({ error: 'A provider-required upload is not valid base64 data. No provider request was sent and no wallet charge was made.' }, 400); }
        if (binary.length <= 0 || binary.length > 5 * 1024 * 1024) return json({ error: 'Each provider-required upload must be 5 MB or smaller. No provider request was sent and no wallet charge was made.' }, 400);
        const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
        const fileBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
        const mime = match[1];
        const extension = mime === 'application/pdf' ? 'pdf' : mime === 'image/png' ? 'png' : 'jpg';
        const fileSpec = selectedManual?.files?.find(file => file.name === key);
        if (!fileSpec) return json({ error: 'This upload is not listed as a required file for the selected VerifyPlatform service. No provider request was sent and no wallet charge was made.' }, 400);
        const providerAccept = String(fileSpec.accept || '').toLowerCase();
        if (providerAccept && !providerAccept.includes(extension) && !providerAccept.includes(mime)) {
          return json({ error: 'The uploaded file type does not match VerifyPlatform’s requirements for ' + key + '. No provider request was sent and no wallet charge was made.' }, 400);
        }
        formData.append(key, new Blob([fileBuffer], { type: mime }), key + '.' + extension);
      } else {
        formData.append(key, value);
      }
    }
    providerRequestBody = formData;
  } else if (method === 'POST') {
    providerRequestBody = JSON.stringify(payload);
  }

  const validationPrices = parseJson<Record<string, number>>(mappings.__nin_validation_prices__, {});
  const configuredValidationPrice = serviceCode === 'nin_validation' ? Number(validationPrices[fields.validationType || '']) : NaN;
  const manualProviderPriceKobo = isVerifyPlatformManual && selectedManual
    ? Math.round(Number(selectedManual.price) * 100) : NaN;
  let priceKobo = isVerifyPlatformManual
    ? manualProviderPriceKobo
    : Number.isSafeInteger(configuredValidationPrice) && configuredValidationPrice > 0 && configuredValidationPrice <= 100_000_000
      ? configuredValidationPrice : (serviceCode === 'nin_validation' ? 95000 : Number(service.price_kobo));
  if (!Number.isSafeInteger(priceKobo) || priceKobo <= 0) return json({ error: 'The service price is invalid. Please contact support.' }, 503);
  const wallet = await db.prepare('SELECT id, balance_kobo FROM wallets WHERE user_id = ? LIMIT 1')
    .bind(user.id).first<{ id: number; balance_kobo: number }>();
  if (!wallet) return json({ error: 'Wallet not found.' }, 404);
  if (Number(wallet.balance_kobo) < priceKobo) return json({ error: 'Insufficient wallet balance. Please fund your wallet and try again.', requiredKobo: priceKobo, balanceKobo: Number(wallet.balance_kobo) }, 402);

  const reference = generateReference('VER');
  const now = new Date().toISOString();
  let inserted: { id: number } | null = null;
  try {
    inserted = await db.prepare(
      `INSERT INTO verification_requests
       (user_id, service_id, reference, idempotency_key, wallet_transaction_id, masked_identifier, identifier_hash,
        consent_accepted, consent_purpose, consent_timestamp, slip_type, verification_method, is_refundable, status,
        environment, amount_due_kobo, amount_charged_kobo)
       VALUES (?, ?, ?, ?, NULL, ?, ?, 1, ?, ?, ?, ?, ?, 'processing', 'live', ?, 0)
       RETURNING id`,
    ).bind(user.id, Number(service.id), reference, idempotencyKey,
      String(service.category) === 'CAC' ? rawIdentifier.toUpperCase().slice(0, 80) : maskIdentifier(rawIdentifier),
      identifierHash,
      consentPurpose, now, slipType || null, verificationMethod || null, Number(service.is_refundable), priceKobo)
      .first<{ id: number }>();
  } catch {
    // A concurrent retry can win the unique idempotency constraint after our initial lookup.
    // Re-read the owner-scoped request rather than turning a safe duplicate into an HTTP 500.
    const duplicate = await db.prepare('SELECT reference, status FROM verification_requests WHERE user_id = ? AND idempotency_key = ? LIMIT 1')
      .bind(user.id, idempotencyKey).first<{ reference: string; status: string }>();
    if (duplicate) return json({ duplicate: true, reference: duplicate.reference, status: duplicate.status, message: 'Existing request returned safely; no second provider request or wallet charge was made.' });
    return json({ error: 'Unable to reserve this request safely. Check your history before retrying.' }, 503);
  }
  if (!inserted?.id) {
    const duplicate = await db.prepare('SELECT reference, status FROM verification_requests WHERE user_id = ? AND idempotency_key = ? LIMIT 1')
      .bind(user.id, idempotencyKey).first<{ reference: string; status: string }>();
    if (duplicate) return json({ duplicate: true, reference: duplicate.reference, status: duplicate.status });
    return json({ error: 'Unable to reserve this request safely. Check your history before retrying.' }, 409);
  }

  const controller = new AbortController();
  const timeoutMs = Math.max(3000, Math.min(90000, Number(config.timeout_ms) || 90000));
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  let responseBody: Record<string, unknown>;
  let rawProviderText = '';
  let networkFailureCode = 'PROVIDER_NETWORK_UNKNOWN';
  const startedAt = Date.now();
  try {
    const target = joinProviderEndpoint(baseUrl, endpointPath);
    const fetchUrl = target;
    response = await fetch(fetchUrl, {
      method,
      headers: verifyPlatformRequest.headers,
      body: providerRequestBody,
      signal: controller.signal,
      redirect: 'error',
    });
    const rawText = await response.text();
    rawProviderText = rawText;
    if (rawText.length > 15 * 1024 * 1024) throw new Error('Provider response exceeded the 15 MB safety limit.');
    try {
      const parsed: unknown = rawText ? JSON.parse(rawText) : {};
      responseBody = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
    } catch { responseBody = {}; }
  } catch (error) {
    networkFailureCode = error instanceof Error && error.name === 'AbortError' ? 'PROVIDER_TIMEOUT' : 'PROVIDER_NETWORK_UNKNOWN';
    clearTimeout(timer);
    const networkDurationMs = Date.now() - startedAt;
    const networkDiagnostic = networkFailureCode === 'PROVIDER_TIMEOUT'
      ? 'The provider request timed out before VerifyPlus received a complete response.'
      : 'The provider connection ended before VerifyPlus could confirm the response.';
    await db.prepare(
      `INSERT INTO api_request_logs
       (request_id, service_code, endpoint_path, http_method, http_status, duration_ms, environment, request_redacted, response_redacted, error_code, created_at)
       VALUES (?, ?, ?, ?, NULL, ?, 'live', ?, ?, ?, ?)`,
    ).bind(Number(inserted.id), serviceCode, endpointPath, method, networkDurationMs,
      JSON.stringify({ reference, maskedIdentifier: maskIdentifier(rawIdentifier), operation }),
      JSON.stringify({ status: 'PROVIDER_OUTCOME_UNKNOWN', providerMessage: networkDiagnostic }),
      networkFailureCode, new Date().toISOString()).run();
    await db.prepare(
      "UPDATE verification_requests SET status = 'needs_reconciliation', provider_status = 'PROVIDER_OUTCOME_UNKNOWN', error_code = ?, error_message = 'The provider outcome could not be confirmed. Check status before retrying; no wallet charge was made.' WHERE id = ?",
    ).bind(networkFailureCode, Number(inserted.id)).run();
    return json({ reference, status: 'needs_reconciliation', charged: false, error: 'The provider outcome could not be confirmed. Check status before retrying; no wallet charge was made.' }, 202);
  } finally { clearTimeout(timer); }

  const durationMs = Date.now() - startedAt;
  const dataNode = responseBody.data && typeof responseBody.data === 'object' ? responseBody.data as Record<string, unknown> : {};
  const resultNode = dataNode.result && typeof dataNode.result === 'object' ? dataNode.result as Record<string, unknown> : {};
  const statusText = String(responseBody.status ?? dataNode.status ?? resultNode.status ?? '').toLowerCase();
  const responseCode = String(responseBody.response_code ?? dataNode.response_code ?? resultNode.response_code ?? '');
  const lookupNotFound = false; // VerifyPlatform not-found results are not billable successes.
  const explicitSuccess = responseCode === '00' || responseBody.success === true || dataNode.success === true || resultNode.success === true ||
    responseBody.status === true || ['success', 'succeeded', 'verified', 'ok', 'true', 'completed', 'complete'].includes(statusText);
  const explicitFailure = !lookupNotFound && ((verifyplatform && ['01', '02', '03', '04', '05', '06', '07', '08', '09'].includes(responseCode)) || responseBody.success === false || dataNode.success === false || resultNode.success === false ||
    ['failed', 'failure', 'error', 'false', 'not_found', 'rejected', 'invalid nin'].includes(statusText));
  if (isVerifyPlatformManual && response.ok && (responseBody.success === true || dataNode.success === true)) {
    const providerAmountNaira = Number(dataNode.amount_charged ?? responseBody.amount_charged);
    const providerAmountKobo = Math.round(providerAmountNaira * 100);
    if (!Number.isFinite(providerAmountNaira) || !Number.isSafeInteger(providerAmountKobo) || providerAmountKobo <= 0 || providerAmountKobo > 100_000_000) {
      const uncertainTransaction = String(dataNode.transaction_id || responseBody.transaction_id || '').slice(0, 120);
      await db.prepare("UPDATE verification_requests SET status = 'needs_reconciliation', provider_reference = ?, provider_status = 'ACCEPTED_PRICE_UNCONFIRMED', error_code = 'PROVIDER_AMOUNT_UNCONFIRMED', error_message = 'VerifyPlatform accepted the manual order but did not return a valid amount_charged. Customer settlement is paused for reconciliation.' WHERE id = ?")
        .bind(uncertainTransaction || reference, Number(inserted.id)).run();
      return json({ reference, status: 'needs_reconciliation', providerStatus: 'ACCEPTED_PRICE_UNCONFIRMED', charged: false, error: 'VerifyPlatform accepted the order but its charged amount could not be verified. The request is saved for safe reconciliation; do not submit it again.' }, 202);
    }
    priceKobo = providerAmountKobo;
    await db.prepare("UPDATE verification_requests SET amount_due_kobo = ? WHERE id = ? AND status = 'processing' AND wallet_transaction_id IS NULL")
      .bind(priceKobo, Number(inserted.id)).run();
  }
  const pending = response.status === 202 || ['pending', 'processing', 'queued', 'submitted', 'accepted', 'in_progress'].includes(statusText) || ['pending','processing','accepted','queued'].includes(String(dataNode.status || '').toLowerCase());
  const providerReference = isVerifyPlatformManual
    ? providerOrderReference
    : ['ipe_clearance', 'ipe_modification_clearance', 'ipe_modification'].includes(serviceCode)
      ? String(fields.trackingId || fields.trackingID || resultNode.trackingID || dataNode.trackingID || '').slice(0, 120)
      : String(responseBody.ticket_id || resultNode.ticket_id || dataNode.ticket_id || responseBody.transaction_id || resultNode.transaction_id || dataNode.transaction_id || dataNode.reference || responseBody.reference || reference).slice(0, 120);
  const safeStatus = response.ok ? (pending ? 'SUBMITTED_PENDING' : lookupNotFound ? 'NOT_FOUND' : explicitSuccess ? 'VERIFIED' : explicitFailure ? 'PROVIDER_FAILED' : 'SUCCESS_UNCONFIRMED') : `HTTP_${response.status}`;

  await db.prepare(
    `INSERT INTO api_request_logs
     (request_id, service_code, endpoint_path, http_method, http_status, duration_ms, environment, request_redacted, response_redacted, error_code, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'live', ?, ?, ?, ?)`,
  ).bind(Number(inserted.id), serviceCode, endpointPath, method, response.status, durationMs,
    JSON.stringify({ reference, maskedIdentifier: maskIdentifier(rawIdentifier), operation }),
    JSON.stringify({ status: safeStatus, providerReference, responseCode: responseCode || null,
      providerMessage: safeProviderDiagnostic(responseBody, rawProviderText),
      responseKeys: Object.keys(responseBody).slice(0, 30) }),
    explicitFailure || !response.ok ? 'PROVIDER_FAILED' : null, new Date().toISOString()).run();

  if (!response.ok && response.status < 500 && response.status !== 429 || explicitFailure) {
    await db.prepare(
      "UPDATE verification_requests SET status = 'failed', provider_reference = ?, provider_status = ?, error_code = 'PROVIDER_FAILED', error_message = ?, completed_at = ? WHERE id = ?",
    ).bind(providerReference, safeStatus,
      safeProviderDiagnostic(responseBody, rawProviderText) || 'The provider could not complete this verification. Your wallet was not charged.',
      new Date().toISOString(), Number(inserted.id)).run();
    return json({ reference, status: 'failed', charged: false, error: 'The provider could not complete this verification. Your wallet was not charged.' }, 422);
  }
  const chargeOnProviderAcceptance = response.ok && pending &&
    (isVerifyPlatformManual || (['nin_personalisation', 'ipe_clearance', 'ipe_modification_clearance'].includes(serviceCode) && Number(service.is_refundable) === 0));
  if (chargeOnProviderAcceptance) {
    const pendingData = extractAuthorizedData(responseBody, parseJson(service.authorized_fields_json, []), rawIdentifier);
    const pendingEncrypted = encryptSecretValue(JSON.stringify({ ...pendingData, requestStatus: 'pending', trackingNote: String(responseBody.message || dataNode.message || 'Provider accepted the request and is processing it.'), __settlementAmountKobo: priceKobo }), env.ENCRYPTION_KEY);
    if (!pendingEncrypted) {
      await db.prepare("UPDATE verification_requests SET status = 'needs_reconciliation', provider_reference = ?, provider_status = 'ACCEPTED_AWAITING_SECURE_STORAGE', error_code = 'RESULT_ENCRYPTION_FAILED', error_message = 'The provider accepted this non-refundable request, but secure result storage needs support review.' WHERE id = ?")
        .bind(providerReference, Number(inserted.id)).run();
      return json({ reference, status: 'needs_reconciliation', charged: false, error: 'Provider accepted the request, but secure result storage needs support review.' }, 202);
    }
    const expiry = new Date(Date.now() + 30 * 86400000).toISOString();
    await db.prepare("INSERT OR IGNORE INTO verification_results (request_id, user_id, summary_status, authorized_data_encrypted, retention_expires_at) VALUES (?, ?, 'PENDING', ?, ?)")
      .bind(Number(inserted.id), user.id, pendingEncrypted, expiry).run();
    const ledgerKey = `debit:${idempotencyKey}`;
    const acceptedAt = new Date().toISOString();
    const acceptedBatch = await db.batch([
      db.prepare("UPDATE wallets SET balance_kobo = balance_kobo - ?, total_spent_kobo = total_spent_kobo + ?, version = version + 1, updated_at = ? WHERE id = ? AND balance_kobo >= ? AND NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?) AND EXISTS (SELECT 1 FROM verification_requests WHERE id = ? AND user_id = ? AND status = 'processing' AND wallet_transaction_id IS NULL)")
        .bind(priceKobo, priceKobo, acceptedAt, Number(wallet.id), priceKobo, ledgerKey, Number(inserted.id), user.id),
      db.prepare("INSERT INTO wallet_transactions (wallet_id, user_id, reference, idempotency_key, type, category, amount_kobo, balance_before_kobo, balance_after_kobo, status, description, metadata_json, created_at) SELECT ?, ?, ?, ?, 'debit', 'verification', ?, balance_kobo + ?, balance_kobo, 'completed', ?, ?, ? FROM wallets WHERE id = ? AND changes() > 0")
        .bind(Number(wallet.id), user.id, generateReference('WAL'), ledgerKey, priceKobo, priceKobo, `${String(service.name)} (${maskIdentifier(rawIdentifier)})`, JSON.stringify({ verificationReference: reference, serviceCode, chargedOnProviderAcceptance: true }), acceptedAt, Number(wallet.id)),
      db.prepare("UPDATE verification_requests SET wallet_transaction_id = (SELECT id FROM wallet_transactions WHERE idempotency_key = ?), status = 'pending', provider_reference = ?, provider_status = ?, amount_charged_kobo = ?, error_code = NULL, error_message = NULL WHERE id = ? AND status = 'processing' AND EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)")
        .bind(ledgerKey, providerReference, safeStatus, priceKobo, Number(inserted.id), ledgerKey),
    ]);
    if (Number(acceptedBatch[2]?.meta.changes || 0) !== 1) {
      await db.prepare("UPDATE verification_requests SET status = 'needs_reconciliation', provider_reference = ?, provider_status = 'ACCEPTED_AWAITING_SETTLEMENT', error_code = 'WALLET_SETTLEMENT_PENDING', error_message = 'The provider accepted the request. VerifyPlus wallet settlement needs reconciliation.' WHERE id = ? AND status = 'processing'")
        .bind(providerReference, Number(inserted.id)).run();
      return json({ reference, status: 'needs_reconciliation', charged: false, error: 'The provider accepted the request, but wallet settlement needs reconciliation. Do not submit it again.' }, 202);
    }
    const acceptedWallet = await db.prepare('SELECT balance_kobo FROM wallets WHERE id = ?').bind(Number(wallet.id)).first<{ balance_kobo: number }>();
    return json({ reference, status: 'pending', providerStatus: safeStatus, charged: true, amountChargedKobo: priceKobo, balanceAfterKobo: Number(acceptedWallet?.balance_kobo || 0), message: 'Provider accepted your request. Payment is complete and processing is underway.' }, 202);
  }
  if (!response.ok || pending || !explicitSuccess) {
    const message = pending
      ? 'Your request is being processed. Check your verification history for updates.'
      : 'The provider outcome is not confirmed. Check status before retrying; no wallet charge was made.';
    await db.prepare(
      "UPDATE verification_requests SET status = 'needs_reconciliation', provider_reference = ?, provider_status = ?, error_code = 'PROVIDER_OUTCOME_UNKNOWN', error_message = ? WHERE id = ?",
    ).bind(providerReference, safeStatus, message, Number(inserted.id)).run();
    return json({ reference, status: 'needs_reconciliation', providerStatus: safeStatus, charged: false, error: message }, 202);
  }

  const lookupAllowedFields = parseJson<string[]>(service.authorized_fields_json, []);
  if (isVerifyPlatformLookup || serviceCode === 'cac_verify') {
    const lookupData = responseBody.data && typeof responseBody.data === 'object' && !Array.isArray(responseBody.data) ? responseBody.data as Record<string, unknown> : {};
    for (const key of Object.keys(lookupData).filter((key) => /^[A-Za-z][A-Za-z0-9_]{0,49}$/.test(key) && !/(photo|image|base64|token|password|secret|raw_document)/i.test(key)).slice(0, 50)) lookupAllowedFields.push(key);
  }
  const authorizedData = extractAuthorizedData(responseBody, lookupAllowedFields, rawIdentifier);
  if (lookupNotFound) authorizedData.verificationStatus = 'NOT_FOUND';

  // NIN and BVN slip services are not complete for the customer until the provider PDF
  // is securely captured and validated. Never debit the wallet when the slip is absent.
  if (verifyplatform && ['nin_verify', 'bvn_verify'].includes(serviceCode) && typeof authorizedData.pdfBase64 !== 'string') {
    const identityLabel = serviceCode === 'bvn_verify' ? 'BVN' : 'NIN';
    const partialEncrypted = encryptSecretValue(JSON.stringify({
      ...authorizedData,
      verificationStatus: 'VERIFIED',
      __settlementAmountKobo: priceKobo,
    }), env.ENCRYPTION_KEY);
    const missingSlipMessage = `VerifyPlatform confirmed the ${identityLabel} result, but VerifyPlus did not receive a valid PDF slip. Your wallet has not been charged. Support must recover and verify the original slip before completion.`;
    if (partialEncrypted) {
      const partialExpiry = new Date(Date.now() + 30 * 86400000).toISOString();
      await db.batch([
        db.prepare("INSERT INTO verification_results (request_id, user_id, summary_status, authorized_data_encrypted, retention_expires_at) VALUES (?, ?, 'VERIFIED', ?, ?) ON CONFLICT(request_id) DO UPDATE SET summary_status = 'VERIFIED', authorized_data_encrypted = excluded.authorized_data_encrypted, retention_expires_at = excluded.retention_expires_at")
          .bind(Number(inserted.id), user.id, partialEncrypted, partialExpiry),
        db.prepare("UPDATE verification_requests SET status = 'needs_reconciliation', provider_reference = ?, provider_status = 'VERIFIED_SLIP_MISSING', error_code = 'PROVIDER_SLIP_MISSING', error_message = ? WHERE id = ? AND status = 'processing'")
          .bind(providerReference, missingSlipMessage, Number(inserted.id)),
      ]);
    } else {
      await db.prepare("UPDATE verification_requests SET status = 'needs_reconciliation', provider_reference = ?, provider_status = 'VERIFIED_SLIP_MISSING', error_code = 'PROVIDER_SLIP_MISSING', error_message = ? WHERE id = ? AND status = 'processing'")
        .bind(providerReference, `VerifyPlatform confirmed the ${identityLabel} result, but the slip could not be securely stored. Your wallet has not been charged; administrator recovery is required.`, Number(inserted.id)).run();
    }
    return json({ reference, status: 'needs_reconciliation', providerStatus: 'VERIFIED_SLIP_MISSING', charged: false, error: `VerifyPlatform confirmed the ${identityLabel} result, but the PDF slip could not be securely captured. Your wallet has not been charged.` }, 202);
  }

  const encrypted = encryptSecretValue(JSON.stringify({ ...authorizedData, __settlementAmountKobo: priceKobo }), env.ENCRYPTION_KEY);
  if (!encrypted) {
    await db.prepare(
      "UPDATE verification_requests SET status = 'needs_reconciliation', provider_reference = ?, provider_status = 'VERIFIED_AWAITING_SECURE_STORAGE', error_code = 'RESULT_ENCRYPTION_FAILED', error_message = 'Provider success was confirmed, but secure result storage needs support review. No wallet charge was made.' WHERE id = ?",
    ).bind(providerReference, Number(inserted.id)).run();
    return json({ reference, status: 'needs_reconciliation', charged: false, error: 'Provider success was confirmed but secure result storage needs review. No wallet charge was made.' }, 202);
  }

  const expiry = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO verification_results (request_id, user_id, summary_status, authorized_data_encrypted, retention_expires_at) VALUES (?, ?, 'VERIFIED', ?, ?)")
      .bind(Number(inserted.id), user.id, encrypted, expiry),
    db.prepare("UPDATE verification_requests SET status = 'needs_reconciliation', provider_reference = ?, provider_status = 'VERIFIED_AWAITING_SETTLEMENT', error_code = 'WALLET_SETTLEMENT_PENDING', error_message = 'Provider success was confirmed. Wallet settlement is pending.' WHERE id = ? AND status = 'processing'")
      .bind(providerReference, Number(inserted.id)),
  ]);

  const ledgerKey = `debit:${idempotencyKey}`;
  const settlement = await db.batch([
    db.prepare(
      "UPDATE wallets SET balance_kobo = balance_kobo - ?, total_spent_kobo = total_spent_kobo + ?, version = version + 1, updated_at = ? WHERE id = ? AND balance_kobo >= ? AND EXISTS (SELECT 1 FROM verification_requests WHERE id = ? AND user_id = ? AND status = 'needs_reconciliation' AND provider_status = 'VERIFIED_AWAITING_SETTLEMENT' AND wallet_transaction_id IS NULL) AND NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)",
    ).bind(priceKobo, priceKobo, new Date().toISOString(), Number(wallet.id), priceKobo, Number(inserted.id), user.id, ledgerKey),
    db.prepare(
      "INSERT INTO wallet_transactions (wallet_id, user_id, reference, idempotency_key, type, category, amount_kobo, balance_before_kobo, balance_after_kobo, status, description, metadata_json, created_at) SELECT ?, ?, ?, ?, 'debit', 'verification', ?, balance_kobo + ?, balance_kobo, 'completed', ?, ?, ? FROM wallets WHERE id = ? AND changes() > 0",
    ).bind(Number(wallet.id), user.id, generateReference('WAL'), ledgerKey, priceKobo, priceKobo,
      `${String(service.name)} (${maskIdentifier(rawIdentifier)})`,
      JSON.stringify({ verificationReference: reference, serviceCode }), new Date().toISOString(), Number(wallet.id)),
    db.prepare(
      "UPDATE verification_requests SET wallet_transaction_id = (SELECT id FROM wallet_transactions WHERE idempotency_key = ?), status = 'succeeded', provider_status = 'VERIFIED', amount_charged_kobo = ?, error_code = NULL, error_message = NULL, completed_at = ? WHERE id = ? AND status = 'needs_reconciliation' AND EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)",
    ).bind(ledgerKey, priceKobo, new Date().toISOString(), Number(inserted.id), ledgerKey),
    db.prepare(
      "INSERT INTO notifications (user_id, title, message, type, is_read, created_at) SELECT ?, 'Verification completed', ?, 'success', 0, ? WHERE EXISTS (SELECT 1 FROM verification_requests WHERE id = ? AND status = 'succeeded')",
    ).bind(user.id, `Your ${String(service.name)} request (${reference}) was completed successfully.`, new Date().toISOString(), Number(inserted.id)),
  ]);
  const walletChanged = Number(settlement[0]?.meta.changes || 0) > 0;
  const ledgerAdded = Number(settlement[1]?.meta.changes || 0) > 0;
  const requestSettled = Number(settlement[2]?.meta.changes || 0) > 0;
  if (!walletChanged || !ledgerAdded || !requestSettled) {
    return json({ reference, status: 'needs_reconciliation', charged: false, error: 'Provider success was confirmed, but wallet settlement is pending. Add funds if needed, then contact support or use Check Status. The provider will not be called again.' }, 202);
  }
  const walletAfter = await db.prepare('SELECT balance_kobo FROM wallets WHERE id = ?').bind(Number(wallet.id))
    .first<{ balance_kobo: number }>();
  // Provider slip tokens and signed URLs stay encrypted at rest and are never returned to browsers.
  const customerAuthorizedData: Record<string, string | boolean> = { ...authorizedData };
  delete customerAuthorizedData.__providerSlipFileToken;
  delete customerAuthorizedData.__providerSlipDownloadUrl;
  delete customerAuthorizedData.pdfBase64;
  delete customerAuthorizedData.slipBase64;
  return json({
    reference, serviceName: String(service.name), serviceCategory: String(service.category),
    maskedIdentifier: String(service.category) === 'CAC' ? rawIdentifier.toUpperCase().slice(0, 80) : maskIdentifier(rawIdentifier),
    status: 'succeeded', environment: 'live', isMockResult: false, providerStatus: 'VERIFIED',
    amountChargedKobo: priceKobo, charged: true, balanceAfterKobo: Number(walletAfter?.balance_kobo || 0),
    authorizedData: customerAuthorizedData, createdAt: now, completedAt: new Date().toISOString(),
  });
}
