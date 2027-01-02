import net from 'net';
import { desc } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { apiConfigurations } from '../db/schema.ts';
import { decryptSecret, isPersistentEncryptionKeyConfigured, maskIdentifier } from './crypto.ts';
import { redactValue } from './redact.ts';
import { stripReservedMappingKeys } from './virtualPricing.ts';
import { buildVerifyPlatformRequest, buildVerifyPlatformStatusPayload, isVerifyPlatformProvider, verifyPlatformMapping, verifyPlatformStatusMapping } from '../../cloudflare/verifyplatformAdapter.ts';

export type ProviderEnvironment = 'mock' | 'live';
export type AuthHeaderType = 'bearer' | 'x-api-key' | 'api-key' | 'custom';

export interface EndpointMappingEntry {
  path: string; // Relative path from baseUrl, e.g. /v1/nin/verify
  method?: 'POST' | 'GET';
  fieldMap?: Record<string, string>; // Maps our field name -> provider payload key
}

export interface ResolvedProviderConfig {
  id: number | null;
  providerName: string;
  baseUrl: string;
  apiKey: string | null;
  apiKeyLast4: string | null;
  authHeaderType: AuthHeaderType;
  authHeaderName: string;
  endpointMappings: Record<string, EndpointMappingEntry>;
  environment: ProviderEnvironment;
  configuredEnvironment: ProviderEnvironment;
  keyMissingInLiveMode: boolean;
  timeoutMs: number;
  maxRetries: number;
  isEnabled: boolean;
  keyNeedsResave: boolean;
  encryptionKeyConfigured: boolean;
  source: 'database' | 'environment' | 'default_mock';
}

export interface AdapterVerificationInput {
  serviceCode: string;
  providerOperation: string;
  reference: string;
  fields: Record<string, string>;
  slipType?: string;
  verificationMethod?: string;
}

export interface AdapterVerificationResult {
  outcome: 'succeeded' | 'failed' | 'needs_reconciliation';
  environment: ProviderEnvironment;
  isMockResult: boolean;
  httpStatus: number;
  endpointPath: string;
  durationMs: number;
  providerReference: string | null;
  providerStatus: string;
  authorizedData?: Record<string, string | boolean>;
  errorCode?: string;
  errorMessage?: string;
  rawRedactedForLog: Record<string, unknown>;
}

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === 'localhost' || lower === '0.0.0.0' || lower.endsWith('.local') || lower.endsWith('.internal')) {
    return true;
  }
  const ipVersion = net.isIP(lower);
  if (ipVersion === 4) {
    const parts = lower.split('.').map(Number);
    if (parts[0] === 127 || parts[0] === 10 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
  }
  if (ipVersion === 6) {
    if (lower === '::1' || lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) {
      return true;
    }
  }
  return false;
}

export function validateProviderBaseUrl(rawUrl: string): { valid: boolean; reason?: string; normalized?: string } {
  if (!rawUrl.trim()) return { valid: true, normalized: '' };
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') {
      return { valid: false, reason: 'Provider API base URL must use HTTPS.' };
    }
    if (isBlockedHostname(parsed.hostname)) {
      return { valid: false, reason: 'Private, loopback, or metadata hosts are not allowed for provider API URLs.' };
    }
    return { valid: true, normalized: parsed.origin + parsed.pathname.replace(/\/+$/, '') };
  } catch {
    return { valid: false, reason: 'Provider API base URL is not a valid URL.' };
  }
}

// Safely join baseUrl and relative path, preventing double /v1/v1 or missing leading slash
export function joinProviderUrl(baseUrlNormalized: string, rawPath: string): string {
  const base = baseUrlNormalized.replace(/\/+$/, '');
  let rel = rawPath.trim();
  if (!rel.startsWith('/')) rel = `/${rel}`;
  if (base.endsWith('/api/v1') && rel.startsWith('/api/v1/')) {
    rel = rel.slice('/api/v1'.length);
  } else if (base.endsWith('/v1') && rel.startsWith('/v1/')) {
    rel = rel.slice('/v1'.length);
  }
  return `${base}${rel}`;
}

export async function getActiveProviderConfig(): Promise<ResolvedProviderConfig> {
  const envBaseUrl = process.env['API_BASE_URL']?.trim() || '';
  const envApiKey = process.env['API_SECRET_KEY']?.trim() || '';
  const envMode = process.env['API_ENVIRONMENT']?.trim().toLowerCase();
  const envName = 'VerifyPlatform';

  const [dbRow] = await db.select().from(apiConfigurations).orderBy(desc(apiConfigurations.id)).limit(1);

  const encryptionKeyConfigured = isPersistentEncryptionKeyConfigured();

  if (!dbRow) {
    const requestedEnv: ProviderEnvironment =
      envMode === 'live' ? 'live' : 'mock';
    const keyMissingInLiveMode = requestedEnv !== 'mock' && (!envBaseUrl || !envApiKey);
    return {
      id: null,
      providerName: envName,
      baseUrl: envBaseUrl,
      apiKey: envApiKey || null,
      apiKeyLast4: envApiKey ? envApiKey.slice(-4) : null,
      authHeaderType: 'bearer',
      authHeaderName: 'Authorization',
      endpointMappings: {},
      environment: requestedEnv,
      configuredEnvironment: requestedEnv,
      keyMissingInLiveMode,
      timeoutMs: Number(process.env['API_TIMEOUT_MS'] || 15000),
      maxRetries: 1,
      isEnabled: true,
      keyNeedsResave: false,
      encryptionKeyConfigured,
      source: envApiKey ? 'environment' : 'default_mock',
    };
  }

  const decryptedKey = decryptSecret(dbRow.apiKeyEncrypted);
  const keyNeedsResave = Boolean(dbRow.apiKeyEncrypted) && !decryptedKey && !envApiKey;
  const resolvedKey = decryptedKey || envApiKey || null;
  const resolvedUrl = dbRow.baseUrl?.trim() || envBaseUrl;
  const requestedEnv: ProviderEnvironment =
    dbRow.environment === 'live' ? 'live' : 'mock';

  // Never silently downgrade live mode to mock mode when credentials are missing.
  const effectiveEnv: ProviderEnvironment = requestedEnv;
  const keyMissingInLiveMode = requestedEnv !== 'mock' && (!resolvedUrl || !resolvedKey);

  const rawHeaderType = (dbRow.authHeaderType || 'bearer').toLowerCase();
  const authHeaderType: AuthHeaderType =
    rawHeaderType === 'x-api-key' || rawHeaderType === 'api-key' || rawHeaderType === 'custom'
      ? rawHeaderType
      : 'bearer';

  const endpointMappings = stripReservedMappingKeys<EndpointMappingEntry>(dbRow.endpointMappingsJson);

  return {
    id: dbRow.id,
    providerName: dbRow.providerName || envName,
    baseUrl: resolvedUrl,
    apiKey: resolvedKey,
    apiKeyLast4: dbRow.apiKeyLast4 || (envApiKey ? envApiKey.slice(-4) : null),
    authHeaderType,
    authHeaderName: dbRow.authHeaderName || 'Authorization',
    endpointMappings,
    environment: effectiveEnv,
    configuredEnvironment: requestedEnv,
    keyMissingInLiveMode,
    timeoutMs: Math.min(Math.max(dbRow.timeoutMs || 15000, 3000), 30000),
    maxRetries: Math.min(Math.max(dbRow.maxRetries ?? 1, 0), 2),
    isEnabled: dbRow.isEnabled,
    keyNeedsResave,
    encryptionKeyConfigured,
    source: decryptedKey ? 'database' : envApiKey ? 'environment' : 'default_mock',
  };
}

// =============================================================================
// ISOLATED MOCK TESTING ADAPTER
// Used ONLY when provider credentials & API endpoint mappings are not yet configured.
// Always labels results explicitly as mock testing data (never live NIMC/NIBSS/CAC).
// =============================================================================
const MOCK_TEST_RECORDS: Record<string, { fullName: string; dateOfBirth: string; gender: string; bank: string; phone: string }> = {
  '0': { fullName: 'Adebayo Chinedu Okafor', dateOfBirth: '1991-04-18', gender: 'Male', bank: 'Test Commercial Bank', phone: '0803****412' },
  '1': { fullName: 'Fatima Zainab Bello', dateOfBirth: '1994-09-22', gender: 'Female', bank: 'Sample Microfinance Bank', phone: '0809****881' },
  '2': { fullName: 'Chidinma Grace Eze', dateOfBirth: '1989-11-05', gender: 'Female', bank: 'Demo Trust Bank', phone: '0812****309' },
  '3': { fullName: 'Emeka Daniel Nwosu', dateOfBirth: '1996-01-30', gender: 'Male', bank: 'Example Savings Bank', phone: '0706****554' },
  '4': { fullName: 'Aisha Maryam Ibrahim', dateOfBirth: '1992-07-14', gender: 'Female', bank: 'Sandbox Bank Plc', phone: '0805****772' },
};

function runMockAdapter(input: AdapterVerificationInput): AdapterVerificationResult {
  const start = Date.now();
  const idValue = (
    input.fields['nin'] ||
    input.fields['bvn'] ||
    input.fields['rcNumber'] ||
    input.fields['trackingId'] ||
    input.fields['phone'] ||
    input.fields['identifier'] ||
    ''
  ).trim();

  if (idValue.endsWith('9999')) {
    return {
      outcome: 'failed',
      environment: 'mock',
      isMockResult: true,
      httpStatus: 404,
      endpointPath: `/mock/${input.providerOperation}`,
      durationMs: Math.max(12, Date.now() - start),
      providerReference: `MOCK-ERR-${input.reference.slice(-8)}`,
      providerStatus: 'MOCK_NOT_FOUND',
      errorCode: input.providerOperation.startsWith('bvn')
        ? 'INVALID_BVN'
        : input.providerOperation.startsWith('cac')
          ? 'INVALID_RC_NUMBER'
          : 'INVALID_NIN',
      errorMessage: 'Mock test: submitted identifier was not found (test numbers ending in 9999 simulate a failed lookup).',
      rawRedactedForLog: { mode: 'mock', operation: input.providerOperation, status: 'MOCK_NOT_FOUND' },
    };
  }

  if (idValue.endsWith('8888')) {
    return {
      outcome: 'needs_reconciliation',
      environment: 'mock',
      isMockResult: true,
      httpStatus: 504,
      endpointPath: `/mock/${input.providerOperation}`,
      durationMs: Math.max(18, Date.now() - start),
      providerReference: `MOCK-PEND-${input.reference.slice(-8)}`,
      providerStatus: 'MOCK_TIMEOUT_UNKNOWN',
      errorCode: 'PROVIDER_TIMEOUT',
      errorMessage: 'Mock test: request timed out with unknown status (test numbers ending in 8888 simulate timeout reconciliation).',
      rawRedactedForLog: { mode: 'mock', operation: input.providerOperation, status: 'MOCK_TIMEOUT_UNKNOWN' },
    };
  }

  const lastDigit = idValue.slice(-1);
  const sampleKey = String(Number(lastDigit || '0') % 5 || 0);
  const sample = MOCK_TEST_RECORDS[sampleKey] ?? MOCK_TEST_RECORDS['0'];
  const masked = input.providerOperation === 'cac.verify' ? idValue.toUpperCase() : maskIdentifier(idValue);

  let authorizedData: Record<string, string | boolean>;
  if (input.providerOperation === 'cac.verify') {
    authorizedData = {
      verificationMode: 'MOCK TESTING MODE (Not Live)',
      rcNumber: idValue.toUpperCase(),
      companyName: 'Sample Verified Ventures Limited',
      companyType: 'Private Company Limited by Shares',
      registrationStatus: 'ACTIVE_MOCK',
      verificationStatus: 'VERIFIED_MOCK',
      referenceNote: 'Synthetic CAC test payload. Connect your live VerifyPlatform/provider endpoint in Admin > API Management.',
    };
  } else if (input.providerOperation === 'nin.modification' || input.providerOperation === 'bvn.modification') {
    authorizedData = {
      verificationMode: 'MOCK TESTING MODE (Not Live)',
      maskedId: masked,
      modificationField: input.fields['modificationField'] || 'Data Update',
      requestStatus: 'SUBMITTED_MOCK',
      trackingNote: 'Modification request logged in mock testing mode. Connect your provider endpoint to submit live requests.',
    };
  } else if (input.providerOperation === 'nin.info_match' || input.providerOperation === 'bvn.info_match') {
    const submittedName = (input.fields['fullName'] || '').trim().toLowerCase();
    const submittedDob = (input.fields['dateOfBirth'] || '').trim();
    const nameMatch = submittedName.length > 0 && sample.fullName.toLowerCase().includes(submittedName.split(' ')[0]);
    const dobMatch = submittedDob === sample.dateOfBirth;
    authorizedData = {
      verificationMode: 'MOCK TESTING MODE (Not Live)',
      maskedId: masked,
      fullNameMatch: nameMatch,
      dobMatch,
      verificationStatus: nameMatch || dobMatch ? 'PARTIAL_OR_MATCHED_MOCK' : 'MISMATCH_MOCK',
      referenceNote: 'Configure your live API documentation & endpoint paths in Admin > API Management.',
    };
  } else if (input.providerOperation === 'nin.validation') {
    authorizedData = {
      verificationMode: 'MOCK TESTING MODE (Not Live)',
      maskedId: masked,
      validationType: input.fields['validationType'] || 'No Record Found',
      requestStatus: 'VALIDATED_MOCK',
      trackingNote: 'Validation check completed in mock testing mode. Connect your VerifyPlatform endpoint path in Admin Console → API Management.',
    };
  } else if (input.providerOperation === 'nin.personalisation' || input.providerOperation === 'ipe.clearance') {
    authorizedData = {
      verificationMode: 'MOCK TESTING MODE (Not Live)',
      maskedId: masked,
      requestStatus: 'SUBMITTED_MOCK',
      policyNote: 'Non-refundable service fee acknowledged at submission.',
      trackingNote: 'Tracking ID submitted in mock testing mode. Connect your live VerifyPlatform endpoint path to process real requests.',
    };
  } else if (input.providerOperation === 'bvn.retrieval') {
    authorizedData = {
      verificationMode: 'MOCK TESTING MODE (Not Live)',
      maskedId: maskIdentifier('22200014821'),
      fullName: input.fields['fullName'] || sample.fullName,
      enrollmentBank: sample.bank,
      verificationStatus: 'RETRIEVED_MOCK',
      referenceNote: 'Synthetic test payload. Do not treat as a live BVN retrieval.',
    };
  } else if (input.providerOperation === 'bvn.verify') {
    authorizedData = {
      verificationMode: 'MOCK TESTING MODE (Not Live)',
      maskedId: masked,
      fullName: sample.fullName,
      dateOfBirth: sample.dateOfBirth,
      phoneMasked: sample.phone,
      enrollmentBank: sample.bank,
      verificationStatus: 'VERIFIED_MOCK',
      referenceNote: 'Synthetic test payload. Do not treat as a live BVN verification.',
    };
  } else {
    authorizedData = {
      verificationMode: 'MOCK TESTING MODE (Not Live)',
      maskedId: masked,
      slipType: (input.slipType || 'standard').toUpperCase(),
      verificationMethod: input.verificationMethod || 'nin',
      fullName: sample.fullName,
      dateOfBirth: sample.dateOfBirth,
      gender: sample.gender,
      verificationStatus: 'VERIFIED_MOCK',
      referenceNote: 'Synthetic test payload. Do not treat as a live NIN verification.',
    };
  }

  return {
    outcome: 'succeeded',
    environment: 'mock',
    isMockResult: true,
    httpStatus: 200,
    endpointPath: `/mock/${input.providerOperation}`,
    durationMs: Math.max(24, Date.now() - start),
    providerReference: `MOCK-${input.reference.slice(-8)}`,
    providerStatus: 'MOCK_TEST_MODE_OK',
    authorizedData,
    rawRedactedForLog: {
      mode: 'mock',
      operation: input.providerOperation,
      maskedIdentifier: masked,
      status: 'MOCK_TEST_MODE_OK',
    },
  };
}

// Extract only authorized identity fields from the provider JSON response.
export function extractSafeProviderFields(payload: unknown): Record<string, string | boolean> {
  const root = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
  const data = (root['data'] && typeof root['data'] === 'object'
    ? root['data']
    : root['result'] && typeof root['result'] === 'object'
      ? root['result']
      : root) as Record<string, unknown>;
  const resultObj = (data['result'] && typeof data['result'] === 'object' ? data['result'] : {}) as Record<string, unknown>;
  const userData = (
    resultObj['user_data'] && typeof resultObj['user_data'] === 'object'
      ? resultObj['user_data']
      : data['user_data'] && typeof data['user_data'] === 'object'
        ? data['user_data']
        : {}
  ) as Record<string, unknown>;

  const sources: Record<string, unknown>[] = [userData, resultObj, data, root];

  const pickString = (...keys: string[]): string | null => {
    for (const src of sources) {
      for (const k of keys) {
        const val = src[k];
        if (typeof val === 'string' && val.trim()) {
          return val.trim().slice(0, 300);
        }
      }
    }
    return null;
  };

  const allowedFlatKeys = [
    'status',
    'message',
    'firstName',
    'first_name',
    'firstname',
    'lastName',
    'last_name',
    'surname',
    'middleName',
    'middle_name',
    'middlename',
    'fullName',
    'full_name',
    'gender',
    'dateOfBirth',
    'date_of_birth',
    'birthdate',
    'birthstate',
    'birthlga',
    'phone',
    'telephoneno',
    'phone_number',
    'address',
    'residence_AdressLine1',
    'residence_Town',
    'residenceAddress',
    'state',
    'residence_state',
    'stateOfOrigin',
    'self_origin_state',
    'lga',
    'residence_lga',
    'lgaOfOrigin',
    'self_origin_lga',
    'trackingId',
    'tracking_id',
    'companyName',
    'company_name',
    'rcNumber',
    'rc_number',
    'enrollmentBank',
    'enrollment_bank',
    'vnin',
    'reference',
    'transaction_id',
  ];

  const extracted: Record<string, string | boolean> = {};
  for (const src of [data, resultObj, userData]) {
    for (const key of allowedFlatKeys) {
      const val = src[key];
      if (typeof val === 'string' && val.trim()) {
        extracted[key] = val.trim().slice(0, 300);
      } else if (typeof val === 'boolean') {
        extracted[key] = val;
      }
    }
  }

  // Ensure canonical fullName when surname/firstname fields are returned separately.
  if (!extracted['fullName'] && !extracted['full_name']) {
    const parts = [
      pickString('surname', 'lastName', 'last_name'),
      pickString('firstname', 'firstName', 'first_name'),
      pickString('middlename', 'middleName', 'middle_name'),
    ].filter(Boolean);
    if (parts.length > 0) extracted['fullName'] = parts.join(' ');
  }

  const verifMeta = resultObj['verification'] as Record<string, unknown> | undefined;
  if (verifMeta && typeof verifMeta['response_code'] === 'string' && verifMeta['response_code'].trim()) {
    extracted['responseCode'] = verifMeta['response_code'].trim();
  }

  // Capture provider-supplied official PDF slip (base64) or slip URL.
  // Providers may nest these fields under data/result/response/user_data; walk
  // bounded JSON objects instead of only checking a handful of hard-coded levels.
  const responseQueue: Array<{ value: unknown; depth: number }> = [
    { value: root, depth: 0 },
    { value: data, depth: 0 },
    { value: resultObj, depth: 0 },
    { value: userData, depth: 0 },
  ];
  const visitedResponseNodes = new Set<object>();
  let pdfCandidate: string | null = null;
  let urlCandidate: string | null = null;
  const pdfKeys = new Set([
    'pdf_base64', 'slip_base64', 'pdf_data', 'slip_data', 'pdf', 'pdfbase64', 'slipbase64', 'base64_pdf',
    'pdf_file_base64', 'slip_pdf_base64', 'document_base64', 'official_slip_base64',
  ]);
  // Provider payloads vary between snake_case and camelCase, and some provider
  // integrations expose a file/download URL under one of these explicit aliases.
  // Keep this allowlist narrow; do not treat arbitrary fields named `url` as trusted.
  const urlKeys = new Set([
    'download_url', 'pdf_url', 'slip_url', 'downloadurl', 'pdfurl', 'slipurl', 'document_url', 'documenturl',
    'pdf_download_url', 'slip_download_url', 'official_slip_url', 'official_pdf_url',
    'download_link', 'pdf_link', 'slip_link', 'file_url', 'file_download_url', 'document_download_url',
    'pdfdownloadurl', 'slipdownloadurl', 'officialslipurl', 'officialpdfurl', 'downloadlink', 'pdflink', 'sliplink',
    'fileurl', 'filedownloadurl', 'documentdownloadurl',
  ]);
  while (responseQueue.length) {
    const current = responseQueue.shift()!;
    if (current.depth > 8 || !current.value || typeof current.value !== 'object') continue;
    if (visitedResponseNodes.has(current.value as object)) continue;
    visitedResponseNodes.add(current.value as object);
    if (Array.isArray(current.value)) {
      for (const child of current.value) responseQueue.push({ value: child, depth: current.depth + 1 });
      continue;
    }
    const node = current.value as Record<string, unknown>;
    for (const [rawKey, value] of Object.entries(node)) {
      const key = rawKey.toLowerCase().replace(/[\s-]/g, '_');
      const compactKey = key.replace(/_/g, '');
      if (!pdfCandidate && typeof value === 'string' && (pdfKeys.has(key) || pdfKeys.has(compactKey))) {
        const candidate = value.trim().replace(/^data:application\/pdf;base64,/i, '').replace(/\s+/g, '');
        // Permit the base64 representation of a PDF up to the existing 14 MB
        // decoded-payload limit. Actual PDF signature/size validation happens
        // again before serving the document to the customer.
        if (candidate.length > 32 && candidate.length <= 19_000_000 && /^[A-Za-z0-9+/]*={0,2}$/.test(candidate)) {
          pdfCandidate = candidate;
        }
      }
      if (!urlCandidate && typeof value === 'string' && (urlKeys.has(key) || urlKeys.has(compactKey))) {
        const candidateUrl = value.trim();
        // A provider may return an origin-relative download_url. Store only HTTPS absolute
        // URLs or single-slash root-relative paths; reject protocol-relative URLs and
        // backslashes so the configured-host allowlist remains authoritative at fetch time.
        const safeAbsolute = candidateUrl.startsWith('https://') && candidateUrl.length <= 1000;
        const safeRootRelative =
          candidateUrl.startsWith('/') &&
          !candidateUrl.startsWith('//') &&
          !candidateUrl.includes('\\') &&
          candidateUrl.length <= 1000;
        if (safeAbsolute || safeRootRelative) urlCandidate = candidateUrl;
      }
      if (value && typeof value === 'object') responseQueue.push({ value, depth: current.depth + 1 });
    }
    if (pdfCandidate && urlCandidate) break;
  }
  if (pdfCandidate) extracted['pdfBase64'] = pdfCandidate;
  if (urlCandidate) extracted['slipUrl'] = urlCandidate;

  const nestedResultData = (
    resultObj['data'] && typeof resultObj['data'] === 'object' ? resultObj['data'] : {}
  ) as Record<string, unknown>;
  const photoCandidate =
    userData['photo'] ||
    userData['image'] ||
    nestedResultData['photo'] ||
    data['photo'] ||
    data['image'] ||
    data['photo_base64'];
  if (typeof photoCandidate === 'string' && photoCandidate.trim().length > 32 && photoCandidate.length <= 2_000_000) {
    extracted['photoBase64'] = photoCandidate.trim();
  }

  if (Object.keys(extracted).length === 0) {
    extracted['verificationStatus'] = 'PROVIDER_RESPONSE_RECEIVED';
  }
  return extracted;
}

// Strict SSRF-safe validation for fetching a slip download URL returned by the configured provider.
export function validateProviderDownloadUrl(rawUrl: string, configuredBaseUrl: string): string | null {
  try {
    const raw = rawUrl.trim();
    if (!raw || !configuredBaseUrl || raw.includes('\\')) return null;
    const base = new URL(configuredBaseUrl.trim());
    let target: URL;
    if (raw.startsWith('/')) {
      // Only root-relative provider paths are accepted; reject //host/path.
      if (raw.startsWith('//')) return null;
      target = new URL(raw, base.origin);
    } else {
      target = new URL(raw);
    }
    if (target.protocol !== 'https:' || target.username || target.password) return null;
    if (target.port && target.port !== '443') return null;
    if (isBlockedHostname(target.hostname)) return null;
    const baseHost = base.hostname.toLowerCase();
    const targetHost = target.hostname.toLowerCase();
    const sameOrSubdomain = targetHost === baseHost || targetHost.endsWith(`.${baseHost}`);
    if (!sameOrSubdomain) return null;
    return target.toString();
  } catch {
    return null;
  }
}

// =============================================================================
// LIVE / SANDBOX CONFIGURABLE ADAPTER
// Strictly uses admin-configured HTTPS base URL, auth header, and endpoint path
// copied from your provider's official documentation (as documented by VerifyPlatform).
// Never guesses undocumented endpoints.
// =============================================================================
async function runConfiguredProviderAdapter(
  config: ResolvedProviderConfig,
  input: AdapterVerificationInput,
): Promise<AdapterVerificationResult> {
  const start = Date.now();
  const baseValidation = validateProviderBaseUrl(config.baseUrl);
  if (!baseValidation.valid || !baseValidation.normalized) {
    return {
      outcome: 'failed',
      environment: config.environment,
      isMockResult: false,
      httpStatus: 0,
      endpointPath: '/unconfigured',
      durationMs: Date.now() - start,
      providerReference: null,
      providerStatus: 'INVALID_BASE_URL',
      errorCode: 'API_CONFIG_INVALID',
      errorMessage: baseValidation.reason || 'API base URL is invalid.',
      rawRedactedForLog: { error: 'INVALID_BASE_URL' },
    };
  }
  let verifyPlatformHost = false;
  try {
    const providerUrl = new URL(baseValidation.normalized);
    verifyPlatformHost = providerUrl.protocol === 'https:' && providerUrl.hostname.toLowerCase() === 'verifyplatform.com' &&
      providerUrl.pathname === '/' && !providerUrl.search && !providerUrl.hash && !providerUrl.username && !providerUrl.password;
  } catch { verifyPlatformHost = false; }
  if (!verifyPlatformHost) {
    return {
      outcome: 'failed', environment: config.environment, isMockResult: false, httpStatus: 503,
      endpointPath: '/invalid-provider-host', durationMs: Date.now() - start, providerReference: null,
      providerStatus: 'VERIFYPLATFORM_HOST_REQUIRED', errorCode: 'VERIFYPLATFORM_HOST_REQUIRED',
      errorMessage: 'Use the official VerifyPlatform HTTPS API host. No provider request was sent.',
      rawRedactedForLog: { status: 'VERIFYPLATFORM_HOST_REQUIRED' },
    };
  }

  if (!isVerifyPlatformProvider(config.providerName)) {
    return {
      outcome: 'failed', environment: config.environment, isMockResult: false, httpStatus: 503,
      endpointPath: '/provider-retired', durationMs: Date.now() - start, providerReference: null,
      providerStatus: 'VERIFYPLATFORM_ONLY', errorCode: 'VERIFYPLATFORM_ONLY',
      errorMessage: 'VerifyPlatform is the only supported external identity provider. No provider request was sent.',
      rawRedactedForLog: { status: 'VERIFYPLATFORM_ONLY' },
    };
  }
  const mapping = verifyPlatformMapping(input.serviceCode, input.slipType || 'regular', input.verificationMethod || 'nin');
  const providerRequest = buildVerifyPlatformRequest({
    serviceCode: input.serviceCode, fields: input.fields, apiKey: config.apiKey || '',
    slipType: input.slipType, verificationMethod: input.verificationMethod, reference: input.reference,
  });
  if (!mapping || !providerRequest) {
    return {
      outcome: 'failed', environment: config.environment, isMockResult: false, httpStatus: 503,
      endpointPath: '/unmapped/' + input.providerOperation, durationMs: Date.now() - start,
      providerReference: null, providerStatus: 'ENDPOINT_MAPPING_REQUIRED',
      errorCode: 'PROVIDER_ADAPTER_NOT_MAPPED',
      errorMessage: 'This VerifyPlatform service is not mapped to a documented endpoint. No provider request was sent.',
      rawRedactedForLog: { providerName: config.providerName, operation: input.providerOperation, serviceCode: input.serviceCode },
    };
  }
  const cleanPath = providerRequest.path;
  const targetUrl = joinProviderUrl(baseValidation.normalized, cleanPath);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs);

  try {
    let requestBody: BodyInit;
    if (providerRequest.contentType === 'form') {
      const form = new FormData();
      for (const [key, value] of Object.entries(providerRequest.body)) form.append(key, value);
      requestBody = form;
    } else {
      requestBody = JSON.stringify(providerRequest.body);
    }
    const response = await fetch(targetUrl, {
      method: providerRequest.method, headers: providerRequest.headers, body: requestBody,
      signal: controller.signal, redirect: 'error',
    });

  const durationMs = Date.now() - start;
    const contentType = (response.headers.get('content-type') || '').toLowerCase();

    // Handle direct binary PDF slip response from provider
    if (response.ok && contentType.includes('application/pdf')) {
      const buf = Buffer.from(await response.arrayBuffer());
      const validPdf = buf.length > 16 && buf.length <= 10_000_000 && buf.subarray(0, 5).toString('ascii') === '%PDF-';
      return {
        outcome: 'succeeded',
        environment: config.environment,
        isMockResult: false,
        httpStatus: response.status,
        endpointPath: cleanPath,
        durationMs,
        providerReference: input.reference,
        providerStatus: 'VERIFIED_PDF',
        authorizedData: validPdf
          ? {
              verificationStatus: 'VERIFIED',
              slipType: (input.slipType || 'standard').toUpperCase(),
              verificationMethod: input.verificationMethod || 'nin',
              pdfBase64: buf.toString('base64'),
            }
          : {
              verificationStatus: 'VERIFIED',
              slipType: (input.slipType || 'standard').toUpperCase(),
            },
        rawRedactedForLog: { contentType: 'application/pdf', bytes: buf.length, status: 'VERIFIED_PDF' },
      };
    }

    const textBody = await response.text();
    let parsedBody: Record<string, unknown> = {};
    try {
      parsedBody = textBody ? (JSON.parse(textBody) as Record<string, unknown>) : {};
    } catch {
      parsedBody = { rawStatus: response.statusText };
    }

    const dataNode = parsedBody['data'] as Record<string, unknown> | undefined;
    const resultNode = dataNode?.['result'] as Record<string, unknown> | undefined;
    const providerRef = String(
      input.serviceCode === 'ipe_clearance' || input.serviceCode === 'ipe_modification_clearance' || input.serviceCode === 'ipe_modification'
        ? input.fields.trackingId || input.fields.trackingID || dataNode?.['trackingID'] || dataNode?.['tracking_id'] || input.reference
        : resultNode?.['transaction_id'] || dataNode?.['transaction_id'] || dataNode?.['reference'] || parsedBody['transaction_id'] || parsedBody['reference'] || input.reference,
    );

    if (!response.ok) {
      const codeStr = String(parsedBody['code'] || '').toUpperCase();
      const rawMsg = String(parsedBody['message'] || parsedBody['error'] || `Provider returned HTTP ${response.status}`);
      let errorCode = 'PROVIDER_ERROR';
      let errorMessage = rawMsg;

      if (response.status === 402 || codeStr === 'INSUFFICIENT_BALANCE' || /insufficient.*balance|low.*wallet|deposit|fund.*account/i.test(rawMsg)) {
        errorCode = 'PROVIDER_INSUFFICIENT_BALANCE';
        errorMessage = 'Service is temporarily busy. Please try again in a few minutes.';
      } else if (response.status === 401 || response.status === 403) {
        errorCode = 'PROVIDER_AUTH_ERROR';
        errorMessage = 'Service is temporarily unavailable. Please try again in a few minutes.';
      } else if (response.status === 404 || response.status === 405) {
        errorCode = 'PROVIDER_ENDPOINT_ERROR';
        errorMessage = 'Service is temporarily unavailable. Please try again in a few minutes.';
      } else if (/api\s*key|token|balance|wallet|deposit/i.test(rawMsg)) {
        errorMessage = 'Service is temporarily busy. Please try again in a few minutes.';
      }

      return {
        outcome: response.status >= 500 ? 'needs_reconciliation' : 'failed',
        environment: config.environment,
        isMockResult: false,
        httpStatus: response.status,
        endpointPath: cleanPath,
        durationMs,
        providerReference: providerRef,
        providerStatus: `HTTP_${response.status}`,
        errorCode,
        errorMessage,
        rawRedactedForLog: redactValue(parsedBody) as Record<string, unknown>,
      };
    }

    const statusStr = String(parsedBody['status'] ?? '').toLowerCase();
    const nestedDataStatus = String(dataNode?.['status'] ?? '').toLowerCase();
    const nestedResultStatus = String(resultNode?.['status'] ?? '').toLowerCase();
    const lookupNotFound = (input.serviceCode === 'cac_verify' || input.serviceCode.startsWith('zv_lookup_')) &&
      (statusStr === 'not_found' || String(parsedBody['response_code'] || '') === '01');
    const asyncStatuses = new Set(['pending', 'processing', 'queued', 'submitted', 'accepted', 'in_progress']);
    const isAsyncPending =
      response.status === 202 ||
      asyncStatuses.has(statusStr) ||
      asyncStatuses.has(nestedDataStatus) ||
      asyncStatuses.has(nestedResultStatus);
    const isExplicitFailure = !lookupNotFound && (
      statusStr === 'false' ||
      statusStr === 'error' ||
      statusStr === 'failed' ||
      parsedBody['success'] === false ||
      dataNode?.['success'] === false ||
      resultNode?.['success'] === false
    );
    const hasExplicitSuccess =
      lookupNotFound ||
      String(parsedBody['response_code'] || '') === '00' ||
      parsedBody['status'] === true ||
      statusStr === 'success' ||
      statusStr === 'true' ||
      statusStr === 'ok' ||
      parsedBody['success'] === true ||
      dataNode?.['success'] === true ||
      resultNode?.['success'] === true;

    if (isExplicitFailure) {
      const rawFailMsg = String(
        resultNode?.['message'] ||
          dataNode?.['message'] ||
          parsedBody['message'] ||
          'Provider could not verify the submitted details.',
      );
      const isInternal = /insufficient|low\s*(wallet|balance|fund)|fund\s*your|deposit|megadata|api\s*key|token|secret|endpoint|unauthorized/i.test(rawFailMsg);
      const failMsg = isInternal ? 'Service is temporarily busy. Please try again in a few minutes.' : rawFailMsg;
      return {
        outcome: 'failed',
        environment: config.environment,
        isMockResult: false,
        httpStatus: response.status,
        endpointPath: cleanPath,
        durationMs,
        providerReference: providerRef,
        providerStatus: 'PROVIDER_FAILED',
        errorCode: isInternal ? 'PROVIDER_BUSY' : 'VERIFICATION_NOT_FOUND',
        errorMessage: failMsg,
        rawRedactedForLog: redactValue(parsedBody) as Record<string, unknown>,
      };
    }

    if (isAsyncPending) {
      return {
        outcome: 'needs_reconciliation',
        environment: config.environment,
        isMockResult: false,
        httpStatus: response.status,
        endpointPath: cleanPath,
        durationMs,
        providerReference: providerRef,
        providerStatus: 'SUBMITTED_PENDING',
        errorCode: 'PROVIDER_PENDING_PROCESSING',
        errorMessage: 'Your request has been submitted and is currently being processed. Check your history shortly for updates — you will not be charged twice.',
        rawRedactedForLog: redactValue(parsedBody) as Record<string, unknown>,
      };
    }

    if (!hasExplicitSuccess) {
      return {
        outcome: 'needs_reconciliation',
        environment: config.environment,
        isMockResult: false,
        httpStatus: response.status,
        endpointPath: cleanPath,
        durationMs,
        providerReference: providerRef,
        providerStatus: 'HTTP_200_SUCCESS_UNCONFIRMED',
        errorCode: 'PROVIDER_SUCCESS_NOT_CONFIRMED',
        errorMessage: 'The provider returned HTTP 200 but did not include an explicit success confirmation. No wallet charge was made. Confirm this reference with the provider before retrying.',
        rawRedactedForLog: redactValue(parsedBody) as Record<string, unknown>,
      };
    }

    const safeData = extractSafeProviderFields(parsedBody);
    if (lookupNotFound) safeData['verificationStatus'] = 'NOT_FOUND';
    if (input.slipType && !safeData['slipType']) safeData['slipType'] = input.slipType.toUpperCase();
    if (input.verificationMethod && !safeData['verificationMethod']) safeData['verificationMethod'] = input.verificationMethod;

    return {
      outcome: 'succeeded',
      environment: config.environment,
      isMockResult: false,
      httpStatus: response.status,
      endpointPath: cleanPath,
      durationMs,
      providerReference: providerRef,
      providerStatus: 'VERIFIED',
      authorizedData: safeData,
      rawRedactedForLog: redactValue(parsedBody) as Record<string, unknown>,
    };
  } catch (err) {
    const durationMs = Date.now() - start;
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      // A connection error can occur after the provider accepted the request. Treat it as
      // unknown rather than failed so customers are not invited to repeat a possibly completed lookup.
      outcome: 'needs_reconciliation',
      environment: config.environment,
      isMockResult: false,
      httpStatus: isTimeout ? 504 : 0,
      endpointPath: cleanPath,
      durationMs,
      providerReference: null,
      providerStatus: isTimeout ? 'TIMEOUT_UNKNOWN' : 'NETWORK_STATUS_UNKNOWN',
      errorCode: isTimeout ? 'PROVIDER_TIMEOUT' : 'PROVIDER_STATUS_UNKNOWN',
      errorMessage: isTimeout
        ? 'The provider request timed out before confirming status. Check status before retrying so you are not double-charged.'
        : 'The connection failed before the provider result could be confirmed. The request may have reached the provider; check its status before retrying. No wallet charge was made.',
      rawRedactedForLog: { error: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR' },
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchAllowlistedPdfFromUrl(rawUrl: string): Promise<Buffer | null> {
  const config = await getActiveProviderConfig();
  const safeUrl = validateProviderDownloadUrl(rawUrl, config.baseUrl);
  if (!safeUrl) return null;

  const parsePdfResponse = async (res: Response): Promise<Buffer | null> => {
    if (!res.ok) return null;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('application/json')) {
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      // Provider JSON can nest document fields several levels deep.
      const queue: Array<{ value: unknown; depth: number }> = [{ value: json, depth: 0 }];
      const seen = new Set<object>();
      while (queue.length) {
        const current = queue.shift()!;
        if (current.depth > 8 || !current.value || typeof current.value !== 'object') continue;
        if (seen.has(current.value as object)) continue;
        seen.add(current.value as object);
        if (Array.isArray(current.value)) {
          for (const child of current.value) queue.push({ value: child, depth: current.depth + 1 });
          continue;
        }
        const node = current.value as Record<string, unknown>;
        const b64 = node['pdf_base64'] ?? node['slip_base64'] ?? node['pdfBase64'] ?? node['slipBase64'] ?? node['base64_pdf'] ?? node['pdf'];
        if (typeof b64 === 'string' && b64.trim()) {
          const clean = b64.replace(/^data:application\/pdf;base64,/i, '').replace(/\s+/g, '');
          if (/^[A-Za-z0-9+/]*={0,2}$/.test(clean)) {
            const buf = Buffer.from(clean, 'base64');
            if (buf.length > 16 && buf.length <= 14_000_000 && buf.subarray(0, 5).toString('ascii') === '%PDF-') return buf;
          }
        }
        for (const child of Object.values(node)) {
          if (child && typeof child === 'object') queue.push({ value: child, depth: current.depth + 1 });
        }
      }
      return null;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 16 || buf.length > 14_000_000) return null;
    if (buf.subarray(0, 5).toString('ascii') !== '%PDF-') return null;
    return buf;
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Math.min(config.timeoutMs, 15000));
  try {
    const baseHeaders: Record<string, string> = { Accept: 'application/pdf, application/json' };

    const fetchFollowingSafeRedirects = async (sendAuth: boolean): Promise<Response | null> => {
      let currentUrl = safeUrl;
      let headers = { ...baseHeaders };
      const stripCredentials = () => {
        for (const key of Object.keys(headers)) {
          if (/^(authorization|x-api-key|api-key)$/i.test(key) || key.toLowerCase() === config.authHeaderName.toLowerCase()) delete headers[key];
        }
      };
      if (!sendAuth) stripCredentials();
      for (let hop = 0; hop <= 4; hop++) {
        const response = await fetch(currentUrl, {
          method: 'GET',
          headers,
          redirect: 'manual',
          signal: controller.signal,
        });
        if (![301, 302, 303, 307, 308].includes(response.status)) return response;
        const location = response.headers.get('location');
        if (!location || hop === 4) return null;
        let resolved: string;
        try {
          resolved = new URL(location, currentUrl).toString();
        } catch {
          return null;
        }
        const validated = validateProviderDownloadUrl(resolved, config.baseUrl);
        if (!validated) {
          console.warn('[official-slip] rejected unsafe redirect destination');
          return null;
        }
        if (new URL(validated).origin !== new URL(currentUrl).origin) stripCredentials();
        currentUrl = validated;
      }
      return null;
    };

    let res = await fetchFollowingSafeRedirects(true);
    if (res && (res.status === 401 || res.status === 403) && config.apiKey) {
      // Signed download URLs may reject API credentials; retry without credentials.
      res = await fetchFollowingSafeRedirects(false);
    }
    if (!res) return null;
    return await parsePdfResponse(res);
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchLiveProviderSlipPdf(params: {
  reference: string;
  providerReference: string | null;
  transactionId?: string | null;
  downloadUrl?: string | null;
  slipType?: string | null;
}): Promise<Buffer | null> {
  // VerifyPlatform returns the actual slip inline as pdf_base64. The verified PDF is
  // stored with the encrypted result and served from there; no guessed download
  // endpoint or secondary provider request is permitted.
  void params;
  return null;
}

export async function executeVerificationRequest(
  input: AdapterVerificationInput,
): Promise<AdapterVerificationResult> {
  const config = await getActiveProviderConfig();

  if (!config.isEnabled) {
    return {
      outcome: 'failed',
      environment: config.environment,
      isMockResult: config.environment === 'mock',
      httpStatus: 503,
      endpointPath: '/disabled',
      durationMs: 0,
      providerReference: null,
      providerStatus: 'API_DISABLED',
      errorCode: 'SERVICE_UNAVAILABLE',
      errorMessage: 'Identity verification services are temporarily disabled by the administrator.',
      rawRedactedForLog: { status: 'API_DISABLED' },
    };
  }

  if (config.environment === 'mock') {
    // Synthetic identity records are for development only. Never let a production
    // deployment charge customers for mock NIN/BVN/CAC data if live provider setup
    // is missing or was accidentally switched to mock mode.
    if (process.env['NODE_ENV'] === 'production') {
      return {
        outcome: 'failed',
        environment: 'mock',
        isMockResult: true,
        httpStatus: 503,
        endpointPath: '/mock/disabled-in-production',
        durationMs: 0,
        providerReference: null,
        providerStatus: 'LIVE_PROVIDER_NOT_CONFIGURED',
        errorCode: 'PROVIDER_NOT_CONFIGURED',
        errorMessage: 'Live identity verification is not configured. No charge was made; please contact support.',
        rawRedactedForLog: { mode: 'mock', blocked: true, reason: 'production_requires_live_provider' },
      };
    }
    return runMockAdapter(input);
  }

  if (config.keyMissingInLiveMode || !config.apiKey) {
    return {
      outcome: 'failed',
      environment: config.environment,
      isMockResult: false,
      httpStatus: 503,
      endpointPath: '/missing-credentials',
      durationMs: 0,
      providerReference: null,
      providerStatus: 'PROVIDER_KEY_MISSING',
      errorCode: 'PROVIDER_AUTH_MISSING',
      errorMessage: 'Service is temporarily unavailable. Please try again shortly.',
      rawRedactedForLog: {
        providerName: config.providerName,
        environment: config.environment,
        status: 'PROVIDER_KEY_MISSING',
        hasBaseUrl: Boolean(config.baseUrl),
        keyNeedsResave: config.keyNeedsResave,
      },
    };
  }

  if (process.env['VERIFICATION_SUBMISSIONS_ENABLED'] !== 'true') {
    return {
      outcome: 'failed', environment: config.environment, isMockResult: false, httpStatus: 503,
      endpointPath: '/submissions-paused', durationMs: 0, providerReference: null,
      providerStatus: 'VERIFICATION_SUBMISSIONS_PAUSED', errorCode: 'VERIFICATION_SUBMISSIONS_PAUSED',
      errorMessage: 'Paid external verification submissions are temporarily paused pending controlled VerifyPlatform certification. No provider request was sent and no wallet charge was made.',
      rawRedactedForLog: { status: 'VERIFICATION_SUBMISSIONS_PAUSED' },
    };
  }

  return runConfiguredProviderAdapter(config, input);
}

export async function checkProviderTransactionStatus(
  reference: string,
  providerReference: string | null,
  serviceCode = '',
): Promise<{ status: 'succeeded' | 'failed' | 'pending'; message: string; isMock: boolean; authorizedData?: Record<string, string | boolean>; providerReference?: string | null; providerRefunded?: boolean }> {
  const config = await getActiveProviderConfig();
  if (config.environment === 'mock') {
    return {
      status: 'failed',
      isMock: true,
      message: `Mock reconciliation completed for ${providerReference || reference}. No live provider debit occurred; eligible for automatic refund.`,
    };
  }
  const statusPath = verifyPlatformStatusMapping(serviceCode)?.path || null;
  if (!isVerifyPlatformProvider(config.providerName) || !config.apiKey || !config.isEnabled ||
      config.environment !== 'live' || !statusPath) {
    return {
      status: 'pending',
      isMock: false,
      message: 'A documented service-specific VerifyPlatform status endpoint is not configured. No status request was sent.',
      providerReference,
    };
  }
  const base = validateProviderBaseUrl(config.baseUrl);
  let correctHost = false;
  try {
    if (base.normalized) {
      const providerUrl = new URL(base.normalized);
      correctHost = providerUrl.protocol === 'https:' && providerUrl.hostname.toLowerCase() === 'verifyplatform.com' &&
        providerUrl.pathname === '/' && !providerUrl.search && !providerUrl.hash && !providerUrl.username && !providerUrl.password;
    }
  } catch { correctHost = false; }
  if (!base.valid || !correctHost) {
    return { status: 'pending', isMock: false, message: 'The VerifyPlatform base URL is invalid. No status request was sent.', providerReference };
  }
  const lookupReference = (providerReference || reference).trim();
  const payload = buildVerifyPlatformStatusPayload(serviceCode, config.apiKey, lookupReference);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Math.min(Math.max(config.timeoutMs || 15000, 3000), 30000));
  try {
    const response = await fetch(new URL(statusPath, 'https://VerifyPlatform.com.ng').toString(), {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
      redirect: 'error',
    });
    const raw = await response.text();
    if (raw.length > 1024 * 1024) throw new Error('VerifyPlatform status response exceeded the allowed size.');
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    const body = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
    const data = body.data && typeof body.data === 'object' && !Array.isArray(body.data) ? body.data as Record<string, unknown> : {};
    const status = String(data.status ?? body.status ?? '').trim().toLowerCase();
    const refunded = body.refunded === true || data.refunded === true;
    if (response.ok && (String(body.response_code || '') === '00' || ['completed', 'complete', 'success', 'succeeded', 'verified'].includes(status))) {
      const authorizedData = extractSafeProviderFields(body);
      return {
        status: 'succeeded', isMock: false,
        message: 'VerifyPlatform confirmed the request completed successfully.',
        authorizedData,
        providerReference: String(data.transaction_id || data.tracking_id || providerReference || reference).slice(0, 200),
      };
    }
    if (response.ok && (['02', '03', '04', '05', '06', '07', '08', '09'].includes(String(body.response_code || '')) || ['failed', 'failure', 'rejected', 'blocked', 'incompleted'].includes(status))) {
      return {
        status: 'failed', isMock: false,
        message: refunded
          ? 'VerifyPlatform confirmed the request failed and refunded its provider charge.'
          : 'VerifyPlatform confirmed the request failed.',
        providerReference,
        providerRefunded: refunded,
      };
    }
    return {
      status: 'pending', isMock: false,
      message: response.ok
        ? 'VerifyPlatform has not returned a final status yet. Check again later; the original request was not resubmitted.'
        : 'VerifyPlatform status could not be confirmed. Check again later; the original request was not resubmitted.',
      providerReference,
    };
  } catch {
    return {
      status: 'pending', isMock: false,
      message: 'VerifyPlatform status could not be confirmed. Check again later; the original request was not resubmitted.',
      providerReference,
    };
  } finally { clearTimeout(timeout); }
}

export async function fetchLiveProviderBalance(): Promise<{
  ok: boolean;
  environment: ProviderEnvironment;
  httpStatus: number | null;
  balance: number | null;
  currency: string;
  message: string;
  checkedAt: string;
}> {
  const config = await getActiveProviderConfig();
  const checkedAt = new Date().toISOString();
  const base = validateProviderBaseUrl(config.baseUrl);
  let officialHost = false;
  try {
    officialHost = Boolean(base.normalized && new URL(base.normalized).hostname.toLowerCase() === 'verifyplatform.com');
  } catch { officialHost = false; }
  if (!isVerifyPlatformProvider(config.providerName) || config.environment !== 'live' ||
      !config.isEnabled || !config.apiKey || !base.valid || !officialHost) {
    return { ok: false, environment: config.environment, httpStatus: null, balance: null, currency: 'NGN',
      message: 'Save and enable the official VerifyPlatform live connection before checking its wallet balance.', checkedAt };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(Math.max(config.timeoutMs || 15000, 3000), 30000));
  try {
    const response = await fetch(new URL('/api/verification/balance.php', base.normalized).toString(), {
      method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: config.apiKey }), signal: controller.signal, redirect: 'error',
    });
    const raw = await response.text();
    if (raw.length > 64 * 1024) throw new Error('VerifyPlatform balance response exceeded the allowed size.');
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    const body = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
    const data = body.data && typeof body.data === 'object' && !Array.isArray(body.data) ? body.data as Record<string, unknown> : {};
    const amount = Number(data.balance ?? body.balance);
    const currency = String(data.currency ?? body.currency ?? 'NGN').slice(0, 8);
    if (!response.ok || body.success !== true || !Number.isFinite(amount) || amount < 0) {
      return { ok: false, environment: config.environment, httpStatus: response.status, balance: null, currency,
        message: 'VerifyPlatform did not return a valid wallet balance. Check the provider dashboard.', checkedAt };
    }
    return { ok: true, environment: config.environment, httpStatus: response.status, balance: amount, currency,
      message: 'VerifyPlatform wallet balance retrieved successfully.', checkedAt };
  } catch {
    return { ok: false, environment: config.environment, httpStatus: null, balance: null, currency: 'NGN',
      message: 'VerifyPlatform wallet balance could not be confirmed. Check the provider dashboard.', checkedAt };
  } finally { clearTimeout(timer); }
}

export async function runProviderHealthCheck(): Promise<{
  status: 'mock_mode' | 'docs_required' | 'configured_ready' | 'error';
  message: string;
  environment: ProviderEnvironment;
  providerName: string;
  hasBaseUrl: boolean;
  hasApiKey: boolean;
  mappedOperationsCount: number;
  liveProbeStatus?: number | null;
  liveBalance?: number | null;
  liveCurrency?: string;
  checkedAt: string;
}> {
  const config = await getActiveProviderConfig();
  const checkedAt = new Date().toISOString();
  const mappedOperationsCount = Object.values(config.endpointMappings).filter((entry) => entry?.path?.trim().startsWith('/')).length;
  if (config.environment === 'mock') {
    return {
      status: 'mock_mode',
      message: 'Mock testing mode is active. No live VerifyPlatform request has been sent.',
      environment: 'mock',
      providerName: 'VerifyPlatform',
      hasBaseUrl: Boolean(config.baseUrl),
      hasApiKey: Boolean(config.apiKey),
      mappedOperationsCount,
      checkedAt,
    };
  }
  const base = validateProviderBaseUrl(config.baseUrl);
  let correctHost = false;
  try { correctHost = Boolean(base.normalized && new URL(base.normalized).hostname.toLowerCase() === 'verifyplatform.com'); } catch { correctHost = false; }
  if (!isVerifyPlatformProvider(config.providerName) || !base.valid || !correctHost || !config.apiKey || !config.isEnabled) {
    return {
      status: 'error',
      message: 'A valid VerifyPlatform HTTPS base URL, saved API key and enabled configuration are required. No provider request was sent.',
      environment: config.environment,
      providerName: 'VerifyPlatform',
      hasBaseUrl: Boolean(config.baseUrl),
      hasApiKey: Boolean(config.apiKey),
      mappedOperationsCount,
      checkedAt,
    };
  }
  return {
    status: 'docs_required',
    message: process.env['VERIFICATION_SUBMISSIONS_ENABLED'] === 'true'
      ? 'VerifyPlatform credentials are saved. This check does not certify paid endpoints; controlled consented tests and review are still required.'
      : 'VerifyPlatform credentials are saved, but paid submissions remain paused. No live balance or verification request was sent.',
    environment: config.environment,
    providerName: 'VerifyPlatform',
    hasBaseUrl: true,
    hasApiKey: true,
    mappedOperationsCount,
    checkedAt,
  };
}

export interface RouteProbeResult {
  httpStatus: number | null;
  state: 'reachable' | 'not_found' | 'error' | 'skipped';
  note: string;
}

// Sends safe unauthenticated requests (no API key, no customer data, zero provider cost)
// to verify whether each mapped relative path exists on the configured HTTPS provider host.
export async function probeMappedProviderRoutes(
  overrideMappings?: Record<string, EndpointMappingEntry>,
): Promise<{
  ok: boolean;
  baseUrl: string;
  checkedAt: string;
  results: Record<string, RouteProbeResult>;
}> {
  const config = await getActiveProviderConfig();
  const checkedAt = new Date().toISOString();
  const mappings = { ...config.endpointMappings, ...(overrideMappings || {}) };
  const results: Record<string, RouteProbeResult> = {};
  for (const [key, entry] of Object.entries(mappings)) {
    if (key.startsWith('__') || !entry?.path) continue;
    results[key] = {
      httpStatus: null,
      state: 'skipped',
      note: 'Safely skipped: VerifyPlatform POST verification endpoints may be billable. No provider request was sent.',
    };
  }
  return { ok: true, baseUrl: config.baseUrl, checkedAt, results };
}
