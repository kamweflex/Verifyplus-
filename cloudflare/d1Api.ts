import {
  decryptSecretValue,
  generateReference,
  generateSessionToken,
  readEncryptionKeyBuffer,
  sha256Hex,
  verifyPaystackSignatureHex,
  verifyPaystackWebhookSignature,
  verifyScryptPassword,
} from './d1Crypto.ts';
import { handleD1ExtendedRoutes } from './d1ExtendedRoutes.ts';
import { handleD1AdminRoutes } from './d1AdminRoutes.ts';
import { handleD1MegadataAndDetailRoutes } from './d1MegadataRoutes.ts';
import { handleD1VerificationSubmit } from './d1VerificationRoutes.ts';
import { handleD1NinModificationRoutes } from './d1NinModRoutes.ts';
import { handleD1BvnRequestRoutes } from './d1BvnManualRoutes.ts';
import { handleD1VtuRoutes } from './d1VtuRoutes.ts';
import { handleD1DeveloperApiRoutes } from './d1DeveloperApiRoutes.ts';
import { DEFAULT_SITE_THEME, SITE_THEME_STORAGE_KEY, normalizeSiteTheme } from './d1Theme.ts';

export interface D1Meta {
  changes?: number;
  last_row_id?: number;
}

export interface D1Result<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta: D1Meta;
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = Record<string, unknown>>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
}

export interface WorkerApiEnv {
  DB?: D1Database;
  NODE_ENV?: string;
  APP_URL?: string;
  PRODUCTION_CUSTOM_DOMAIN_ROUTE_CONFIRMED?: string;
  ENCRYPTION_KEY?: string;
  PAYSTACK_SECRET_KEY?: string;
  PAYSTACK_WEBHOOK_SECRET?: string;
  ADMIN_SETUP_PASSWORD?: string;
  MEGADATA4U_API_TOKEN?: string;
  MEGADATA4U_API_BASE_URL?: string;
  MEGADATA4U_AUTH_SCHEME?: string;
  MEGADATA4U_ACCOUNT_ENDPOINT?: string;
  MEGADATA4U_ENVIRONMENT?: string;
  ALLOW_PROVIDER_PROBES?: string;
  VERIFICATION_SUBMISSIONS_ENABLED?: string;
  VERIFICATION_SUBMISSIONS_RELEASE_GATE?: string;
  VERIFYPLATFORM_RECONCILIATION_ENABLED?: string;
  NIN_VALIDATION_MANUAL_ENABLED?: string;
  RESEND_API_KEY?: string;
  SMTP_HOST?: string;
  SMTP_USER?: string;
  SMTP_PASS?: string;
  SMTP_FROM?: string;
}

const SESSION_COOKIE_NAME = 'nt_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 14;

function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

function parseCookies(header: string | null): Record<string, string> {
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function extractSessionToken(request: Request): string | null {
  const auth = request.headers.get('authorization') || '';
  if (/^Bearer\s+/i.test(auth)) {
    const token = auth.replace(/^Bearer\s+/i, '').trim();
    if (token) return token;
  }
  const cookies = parseCookies(request.headers.get('cookie'));
  return cookies[SESSION_COOKIE_NAME] || null;
}

function buildSessionCookie(token: string, clear = false): string {
  if (clear) {
    return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;
  }
  const expires = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000).toUTCString();
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_MAX_AGE_SECONDS}; Expires=${expires}`;
}

async function consumeD1RateLimit(db: D1Database, key: string, limit: number, windowMs: number): Promise<boolean> {
  const now = Date.now();
  const windowStart = now - windowMs;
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

async function resolvePaystackConfig(db: D1Database, env: WorkerApiEnv) {
  const envSecret = (env.PAYSTACK_SECRET_KEY || '').trim();
  const rawWebhook = (env.PAYSTACK_WEBHOOK_SECRET || '').trim();
  const envWebhook = /^https?:\/\//i.test(rawWebhook) ? '' : rawWebhook;
  const encryptionKeyConfigured = Boolean(readEncryptionKeyBuffer(env.ENCRYPTION_KEY));

  let dbSecret: string | null = null;
  let dbLast4: string | null = null;
  let dbHasRow = false;

  try {
    const row = await db
      .prepare(
        'SELECT paystack_secret_key_encrypted, paystack_secret_key_last4 FROM api_configurations ORDER BY id DESC LIMIT 1',
      )
      .first<{ paystack_secret_key_encrypted: string | null; paystack_secret_key_last4: string | null }>();
    if (row?.paystack_secret_key_encrypted) {
      dbHasRow = true;
      dbSecret = decryptSecretValue(row.paystack_secret_key_encrypted, env.ENCRYPTION_KEY);
      dbLast4 = row.paystack_secret_key_last4 || null;
    }
  } catch {
    // Fallback to environment secrets cleanly
  }

  const secretKey = dbSecret || envSecret || null;
  const restrictedKey = Boolean(secretKey && /^rk_(test|live)_/i.test(secretKey));
  const webhookSecret = envWebhook || (restrictedKey ? null : secretKey);
  const keyNeedsResave = dbHasRow && !dbSecret && !envSecret;
  const mode: 'live_configured' | 'sandbox_test' =
    secretKey && /^(?:sk|rk)_live_/i.test(secretKey) ? 'live_configured' : 'sandbox_test';

  return {
    secretKey,
    webhookSecret,
    restrictedKey,
    secretKeyLast4: dbLast4 || (envSecret ? envSecret.slice(-4) : null),
    hasSecretKey: Boolean(secretKey),
    keyNeedsResave,
    encryptionKeyConfigured,
    mode,
  };
}

function isAllowedPaystackCheckoutUrl(raw: string | null | undefined): raw is string {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'checkout.paystack.com' || host.endsWith('.paystack.com') || host.endsWith('.paystack.co');
  } catch {
    return false;
  }
}

export type BoundedBodyReadResult =
  | { ok: true; body: string }
  | { ok: false; reason: 'too_large' | 'invalid_utf8' };

export type BoundedResponseReadResult =
  | { ok: true; body: string }
  | { ok: false; reason: 'too_large' | 'invalid_utf8' };

/** Reads an upstream response with a strict UTF-8 byte cap before buffering it fully. */
async function readBoundedResponseBody(response: Response, maxBytes = 1024 * 1024): Promise<BoundedResponseReadResult> {
  const reader = response.body?.getReader();
  if (!reader) return { ok: true, body: '' };
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel('Upstream response exceeds configured byte limit').catch(() => undefined);
        return { ok: false, reason: 'too_large' };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, reason: 'invalid_utf8' };
  }
  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try {
    return { ok: true, body: new TextDecoder('utf-8', { fatal: true }).decode(bytes) };
  } catch {
    return { ok: false, reason: 'invalid_utf8' };
  }
}

/**
 * Reads a request body with a strict UTF-8 byte limit before buffering it fully.
 * Valid UTF-8 round-trips losslessly, preserving the exact bytes used for HMAC input.
 */
export async function readBoundedUtf8Body(
  request: Request,
  maxBytes = 1024 * 1024,
): Promise<BoundedBodyReadResult> {
  const reader = request.body?.getReader();
  if (!reader) return { ok: true, body: '' };

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel('Request body exceeds configured byte limit').catch(() => undefined);
        return { ok: false, reason: 'too_large' };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, reason: 'invalid_utf8' };
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return { ok: true, body: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes) };
  } catch {
    return { ok: false, reason: 'invalid_utf8' };
  }
}

export interface SessionUser {
  id: number;
  email: string;
  phone: string;
  fullName: string;
  companyName: string;
  profilePictureDataUrl: string | null;
  accountRole: string;
  accountStatus: string;
  emailVerified: boolean;
  hasTransactionPin: boolean;
  wallet: {
    id: number;
    currency: string;
    balanceKobo: number;
    totalFundedKobo: number;
    totalSpentKobo: number;
  };
  admin: {
    adminId: number;
    roleId: number;
    roleName: string;
    department: string;
    permissions: string[];
  } | null;
}

async function getAuthenticatedUser(request: Request, db: D1Database): Promise<SessionUser | null> {
  const token = extractSessionToken(request);
  if (!token) return null;
  const tokenHash = sha256Hex(token);
  const nowIso = new Date().toISOString();

  const row = await db
    .prepare(
      `SELECT u.id, u.email, u.phone, u.full_name, u.company_name, u.profile_picture_data_url,
              u.account_role, u.account_status, u.email_verified, u.transaction_pin_hash,
              w.id AS wallet_id, w.currency, w.balance_kobo, w.total_funded_kobo, w.total_spent_kobo
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN wallets w ON w.user_id = u.id
       WHERE s.token_hash = ? AND s.expires_at > ?
       LIMIT 1`,
    )
    .bind(tokenHash, nowIso)
    .first<Record<string, unknown>>();

  if (!row || String(row.account_status) === 'suspended') return null;

  const userId = Number(row.id);
  let adminInfo: SessionUser['admin'] = null;
  const adminRow = await db
    .prepare(
      `SELECT a.id AS admin_id, a.role_id, a.department, r.name AS role_name
       FROM admins a
       JOIN roles r ON r.id = a.role_id
       WHERE a.user_id = ? AND a.is_active = 1
       LIMIT 1`,
    )
    .bind(userId)
    .first<{ admin_id: number; role_id: number; department: string; role_name: string }>();

  if (adminRow) {
    const perms = await db
      .prepare(
        `SELECT p.code FROM role_permissions rp
         JOIN permissions p ON p.id = rp.permission_id
         WHERE rp.role_id = ?`,
      )
      .bind(adminRow.role_id)
      .all<{ code: string }>();
    adminInfo = {
      adminId: Number(adminRow.admin_id),
      roleId: Number(adminRow.role_id),
      roleName: adminRow.role_name,
      department: adminRow.department,
      permissions: perms.results.map((p) => p.code),
    };
  }

  return {
    id: userId,
    email: String(row.email),
    phone: String(row.phone || ''),
    fullName: String(row.full_name),
    companyName: String(row.company_name || ''),
    profilePictureDataUrl: row.profile_picture_data_url ? String(row.profile_picture_data_url) : null,
    accountRole: String(row.account_role || 'customer'),
    accountStatus: String(row.account_status || 'active'),
    emailVerified: Boolean(Number(row.email_verified)),
    hasTransactionPin: Boolean(row.transaction_pin_hash),
    wallet: {
      id: Number(row.wallet_id || 0),
      currency: String(row.currency || 'NGN'),
      balanceKobo: Number(row.balance_kobo || 0),
      totalFundedKobo: Number(row.total_funded_kobo || 0),
      totalSpentKobo: Number(row.total_spent_kobo || 0),
    },
    admin: adminInfo,
  };
}

export async function settlePaymentD1(params: {
  db: D1Database;
  reference: string;
  webhookEventId: string;
  gatewayReference: string;
  rawStatusRedacted: string;
  expectedUserId?: number;
  expectedAmountKobo?: number;
  expectedGateway?: 'paystack' | 'sandbox';
}): Promise<{ settled: boolean; duplicate?: boolean; newBalanceKobo?: number; error?: string }> {
  const pay = await params.db
    .prepare(
      'SELECT id, user_id, wallet_id, amount_kobo, status, webhook_verified, gateway FROM payment_transactions WHERE reference = ? LIMIT 1',
    )
    .bind(params.reference)
    .first<{
      id: number;
      user_id: number;
      wallet_id: number;
      amount_kobo: number;
      status: string;
      webhook_verified: number;
      gateway: string;
    }>();

  if (!pay) return { settled: false, error: 'Payment reference not found.' };
  if (params.expectedUserId && pay.user_id !== params.expectedUserId) {
    return { settled: false, error: 'Payment does not belong to this account.' };
  }
  if (params.expectedGateway && pay.gateway !== params.expectedGateway) {
    return { settled: false, error: 'Payment gateway does not match the verified transaction.' };
  }
  if (params.expectedAmountKobo !== undefined && pay.amount_kobo !== params.expectedAmountKobo) {
    return { settled: false, error: 'Verified Paystack amount does not match deposit amount.' };
  }

  const creditKey = `credit:${params.reference}`;
  const existingCredit = await params.db
    .prepare('SELECT id FROM wallet_transactions WHERE idempotency_key = ? LIMIT 1')
    .bind(creditKey)
    .first<{ id: number }>();

  if (pay.status === 'verified' || Number(pay.webhook_verified) === 1) {
    if (existingCredit) return { settled: true, duplicate: true };
    // Never report a verified payment as safely settled if its ledger credit is absent.
    return { settled: false, error: 'Payment is marked verified but its wallet credit is missing; reconciliation is required.' };
  }

  const wallet = await params.db
    .prepare('SELECT id FROM wallets WHERE id = ? LIMIT 1')
    .bind(pay.wallet_id)
    .first<{ id: number }>();
  if (!wallet) return { settled: false, error: 'Wallet not found; payment requires reconciliation.' };

  const nowIso = new Date().toISOString();
  const formatted = `₦${(pay.amount_kobo / 100).toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;

  // Claim, wallet credit, ledger entry, and notification commit in one D1 batch transaction.
  // SQLite changes() gates each dependent statement on the immediately preceding mutation.
  // This prevents a failed ledger write from leaving a permanently "verified" but uncredited payment.
  const settlement = await params.db.batch([
    params.db
      .prepare(
        `UPDATE payment_transactions
         SET status = 'verified', webhook_verified = 1, webhook_event_id = ?,
             gateway_reference = ?, raw_status_redacted = ?, verified_at = ?
         WHERE id = ? AND status != 'verified' AND webhook_verified = 0`,
      )
      .bind(params.webhookEventId, params.gatewayReference, params.rawStatusRedacted, nowIso, pay.id),
    params.db
      .prepare(
        `UPDATE wallets
         SET balance_kobo = balance_kobo + ?,
             total_funded_kobo = total_funded_kobo + ?,
             version = version + 1,
             updated_at = ?
         WHERE id = ? AND changes() > 0
           AND NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)`,
      )
      .bind(pay.amount_kobo, pay.amount_kobo, nowIso, pay.wallet_id, creditKey),
    params.db
      .prepare(
        `INSERT INTO wallet_transactions
         (wallet_id, user_id, reference, idempotency_key, type, category, amount_kobo, balance_before_kobo, balance_after_kobo, status, description, metadata_json, created_at)
         SELECT ?, ?, ?, ?, 'credit', 'funding', ?, balance_kobo - ?, balance_kobo, 'completed', ?, ?, ?
         FROM wallets WHERE id = ? AND changes() > 0`,
      )
      .bind(
        pay.wallet_id,
        pay.user_id,
        generateReference('WAL'),
        creditKey,
        pay.amount_kobo,
        pay.amount_kobo,
        `Verified wallet funding (${params.reference})`,
        JSON.stringify({ paymentReference: params.reference, gatewayReference: params.gatewayReference }),
        nowIso,
        pay.wallet_id,
      ),
  ]);

  if ((settlement[0]?.meta.changes || 0) === 0) {
    const ledger = await params.db
      .prepare('SELECT id FROM wallet_transactions WHERE idempotency_key = ? LIMIT 1')
      .bind(creditKey)
      .first<{ id: number }>();
    if (ledger) return { settled: true, duplicate: true };
    return { settled: false, error: 'Payment settlement was concurrently claimed; reconciliation is required.' };
  }

  const walletUpdated = (settlement[1]?.meta.changes || 0) > 0;
  const ledgerInserted = (settlement[2]?.meta.changes || 0) > 0;
  if (!walletUpdated || !ledgerInserted) {
    // Fail closed and surface the inconsistent payment for the reconciliation workflow.
    await params.db
      .prepare("UPDATE payment_transactions SET status = 'needs_reconciliation', webhook_verified = 0 WHERE id = ? AND status = 'verified'")
      .bind(pay.id)
      .run();
    return { settled: false, error: 'Wallet credit could not be recorded safely; reconciliation is required.' };
  }

  // Notifications are secondary: never let their failure roll back or block a committed wallet credit.
  try {
    await params.db
      .prepare(
        `INSERT INTO notifications (user_id, title, message, type, is_read, created_at)
         VALUES (?, 'Wallet Funded', ?, 'success', 0, ?)`,
      )
      .bind(pay.user_id, `${formatted} has been credited to your wallet (Ref ${params.reference}).`, nowIso)
      .run();
  } catch {
    // The financial transaction and its ledger are already committed; notification delivery is best-effort.
  }

  const walletAfter = await params.db
    .prepare('SELECT balance_kobo FROM wallets WHERE id = ? LIMIT 1')
    .bind(pay.wallet_id)
    .first<{ balance_kobo: number }>();
  return { settled: true, newBalanceKobo: Number(walletAfter?.balance_kobo || 0) };
}

async function verifyWithPaystackApi(secretKey: string, reference: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  let res: Response;
  try {
    res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      },
      redirect: 'error',
      signal: controller.signal,
    });
  } catch (error) {
    const errorName = error instanceof Error ? error.name : 'UnknownError';
    const errorMessage = error instanceof Error ? error.message.slice(0, 240) : String(error).slice(0, 240);
    // Never log authorization headers, credentials, customer data, or payment payloads.
    console.error('[paystack:verify] upstream fetch failed', { reference, errorName, errorMessage });
    return { ok: false as const, error: errorName === 'AbortError' ? 'Paystack verification timed out.' : 'Unable to reach Paystack for transaction verification.' };
  } finally {
    clearTimeout(timer);
  }
  const responseRead = await readBoundedResponseBody(res, 1024 * 1024);
  if (!responseRead.ok) return { ok: false as const, error: responseRead.reason === 'too_large' ? 'Paystack verification response exceeded the allowed size.' : 'Paystack verification returned an invalid response.' };
  const raw = responseRead.body;
  let parsed: unknown = {};
  try { parsed = raw ? JSON.parse(raw) : {}; } catch { parsed = {}; }
  const payload = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as {
    status?: boolean;
    message?: string;
    data?: { id?: number | string; status?: string; amount?: number; requested_amount?: number | string | null; currency?: string; reference?: string };
  } : {};
  if (!res.ok || !payload.status || !payload.data) {
    const providerMessage = String(payload.message || '').slice(0, 160);
    console.warn('[paystack:verify] provider rejected verification', { reference, httpStatus: res.status, providerMessage });
    return { ok: false as const, error: payload.message || `Paystack verification failed (HTTP ${res.status}).` };
  }
  if (String(payload.data.reference || '') !== reference) {
    return { ok: false as const, error: 'Paystack verification reference mismatch.' };
  }
  const amountKobo = Number(payload.data.amount || 0);
  const rawRequestedAmount = payload.data.requested_amount;
  // Paystack can add pass-through fees to the customer charge. Validate the
  // original requested amount against the wallet deposit, not the fee-inclusive charge.
  const requestedAmountKobo = rawRequestedAmount === undefined || rawRequestedAmount === null
    ? amountKobo
    : Number(rawRequestedAmount);
  return {
    ok: true as const,
    status: String(payload.data.status || '').toLowerCase(),
    amountKobo,
    requestedAmountKobo,
    currency: String(payload.data.currency || 'NGN').toUpperCase(),
    gatewayReference: String(payload.data.id || reference),
    eventId: `paystack-verify:${payload.data.id || reference}`,
  };
}

/**
 * Handles core Verify Plus API endpoints directly on Cloudflare D1 with zero external backend dependency.
 * Returns `null` for routes not yet ported to native D1; the Worker responds with a clear 501
 * JSON message and never proxies API requests to a legacy backend.
 */
export async function handleD1ApiRequest(request: Request, env: WorkerApiEnv): Promise<Response | null> {
  const db = env.DB;
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  // Report a missing D1 binding as a service-readiness failure, not as an
  // unported-route 501. This keeps deployment diagnostics unambiguous.
  if (!db) {
    if (method === 'GET' && path === '/api/health') {
      return json(
        {
          ok: false,
          ready: false,
          service: 'Verify Plus API',
          runtime: 'cloudflare-workers',
          systemOfRecord: 'cloudflare-d1',
          database: 'binding_missing',
        },
        503,
      );
    }
    return null;
  }

  // 1. Health check (verifies live D1 connectivity & schema presence)
  if (method === 'GET' && path === '/api/health') {
    try {
      const check = await db
        .prepare(
          `SELECT COUNT(*) AS cnt
           FROM sqlite_master
           WHERE type = 'table' AND name IN (
             'roles', 'permissions', 'role_permissions', 'users', 'admins', 'sessions',
             'wallets', 'wallet_transactions', 'verification_services', 'verification_requests',
             'verification_results', 'payment_transactions', 'notifications', 'api_configurations',
             'api_request_logs', 'audit_logs', 'customer_api_keys', 'dedicated_virtual_accounts',
             'auth_rate_limits'
           )`,
        )
        .first<{ cnt: number }>();
      const schemaPresent = Number(check?.cnt || 0) === 19;
      // Only query seed tables after confirming they exist; a partial schema must return a
      // controlled 503 readiness response rather than failing the whole health handler.
      const seedCheck = schemaPresent
        ? await db
            .prepare(
              `SELECT
                 EXISTS (SELECT 1 FROM roles WHERE name = 'Super Admin') AS super_admin_role_seeded,
                 (SELECT COUNT(*) FROM permissions) AS permission_count,
                 (SELECT COUNT(*) FROM verification_services WHERE is_enabled = 1) AS enabled_service_count`,
            )
            .first<{ super_admin_role_seeded: number; permission_count: number; enabled_service_count: number }>()
        : null;
      const ready =
        schemaPresent &&
        Number(seedCheck?.super_admin_role_seeded || 0) === 1 &&
        Number(seedCheck?.permission_count || 0) > 0 &&
        Number(seedCheck?.enabled_service_count || 0) > 0;
      return json(
        {
          ok: ready,
          ready,
          service: 'Verify Plus API',
          runtime: 'cloudflare-workers',
          systemOfRecord: 'cloudflare-d1',
          database: ready ? 'ready' : schemaPresent ? 'seed_data_missing' : 'schema_missing',
          serviceCatalogReady: Number(seedCheck?.enabled_service_count || 0) > 0,
          enabledServiceCount: Number(seedCheck?.enabled_service_count || 0),
        },
        ready ? 200 : 503,
      );
    } catch {
      return json(
        {
          ok: false,
          ready: false,
          service: 'Verify Plus API',
          runtime: 'cloudflare-workers',
          systemOfRecord: 'cloudflare-d1',
          database: 'unreachable',
        },
        503,
      );
    }
  }

  // 2. Public theme
  if (method === 'GET' && path === '/api/theme') {
    try {
      const row = await db
        .prepare('SELECT endpoint_mappings_json FROM api_configurations ORDER BY id DESC LIMIT 1')
        .first<{ endpoint_mappings_json: string | null }>();
      const mappings = parseJsonSafe<Record<string, unknown>>(row?.endpoint_mappings_json, {});
      const theme = normalizeSiteTheme(mappings[SITE_THEME_STORAGE_KEY]);
      return json({ ok: true, theme }, 200, { 'Cache-Control': 'no-store' });
    } catch {
      return json({ ok: true, theme: { ...DEFAULT_SITE_THEME } }, 200, { 'Cache-Control': 'no-store' });
    }
  }

  // 3. Public services catalog (matches customerRoutes.ts shape without faking live readiness)
  if (method === 'GET' && path === '/api/services') {
    try {
      const [rows, cfgRow] = await Promise.all([
        db
          .prepare(
            `SELECT id, code, name, category, description, provider_operation, price_kobo, is_enabled, is_refundable,
                    input_fields_json, authorized_fields_json, sort_order
             FROM verification_services
             WHERE is_enabled = 1
             ORDER BY sort_order ASC, id ASC`,
          )
          .all<Record<string, unknown>>(),
        db
          .prepare(
            "SELECT provider_name, base_url, environment, api_key_encrypted, endpoint_mappings_json, is_enabled FROM provider_api_configurations WHERE provider_name = 'VerifyPlatform' LIMIT 1",
          )
          .first<{
            provider_name: string;
            base_url: string;
            environment: string;
            api_key_encrypted: string | null;
            endpoint_mappings_json: string | null;
            is_enabled: number;
          }>(),
      ]);

      const providerName = cfgRow?.provider_name || 'VerifyPlatform';
      const environment = cfgRow?.environment || 'mock';
      const mappings = parseJsonSafe<Record<string, unknown>>(cfgRow?.endpoint_mappings_json, {});
      const hasApiKey = Boolean(decryptSecretValue(cfgRow?.api_key_encrypted, env.ENCRYPTION_KEY));
      let safeProviderOrigin = false;
      try {
        const base = new URL(String(cfgRow?.base_url || ''));
        safeProviderOrigin = base.protocol === 'https:' && base.hostname.toLowerCase() === 'verifyplatform.com' &&
          !base.username && !base.password && !base.search && !base.hash &&
          (base.pathname === '/' || base.pathname === '');
      } catch { safeProviderOrigin = false; }
      const hasConfiguredCredentials =
        env.VERIFICATION_SUBMISSIONS_ENABLED === 'true' && env.VERIFICATION_SUBMISSIONS_RELEASE_GATE === 'true' && Boolean(cfgRow?.is_enabled) &&
        environment === 'live' && safeProviderOrigin && hasApiKey;

      const ninValidationPrices = parseJsonSafe<Record<string, number>>(
        mappings.__nin_validation_prices__,
        {},
      );
      const ninModPricing = parseJsonSafe<{ pricesKobo?: Record<string, number> }>(
        mappings.__nin_mod_pricing__,
        {},
      );
      const instantCatalogue = parseJsonSafe<{ services?: Array<{ service?: string; available?: boolean }> }>(
        mappings.__verifyplatform_catalog,
        {},
      );
      const instantAvailable = new Set((Array.isArray(instantCatalogue.services) ? instantCatalogue.services : [])
        .filter((entry) => entry && entry.available === true && typeof entry.service === 'string')
        .map((entry) => entry.service as string));
      const manualCatalogue = parseJsonSafe<{ services?: Array<{ service?: string; type?: string; available?: boolean; optionPrices?: Record<string, number>; conditionalPrices?: Record<string, Record<string, number>> }> }>(
        mappings.__verifyplatform_manual_catalog, {},
      );
      const manualEntries = Array.isArray(manualCatalogue.services) ? manualCatalogue.services : [];
      const manualAvailable = new Set(manualEntries
        .filter((entry) => entry && entry.available === true && typeof entry.service === 'string' && typeof entry.type === 'string')
        .map((entry) => 'vp_manual_' + entry.service + '_' + entry.type));
      const manualOptionPricesKobo = new Map(manualEntries
        .filter((entry) => entry && typeof entry.service === 'string' && typeof entry.type === 'string')
        .map((entry) => ['vp_manual_' + entry.service + '_' + entry.type,
          Object.fromEntries(Object.entries(entry.optionPrices || {}).filter(([, price]) =>
            Number.isFinite(Number(price)) && Number(price) > 0 && Number(price) <= 1000000)
            .map(([option, price]) => [option, Math.round(Number(price) * 100)]))] as const));
      const manualConditionalPricesKobo = new Map(manualEntries
        .filter((entry) => entry && typeof entry.service === 'string' && typeof entry.type === 'string')
        .map((entry) => ['vp_manual_' + entry.service + '_' + entry.type,
          Object.fromEntries(Object.entries(entry.conditionalPrices || {}).map(([field, choices]) => [
            field, Object.fromEntries(Object.entries(choices || {}).filter(([, price]) =>
              Number.isFinite(Number(price)) && Number(price) > 0 && Number(price) <= 1000000)
              .map(([choice, price]) => [choice, Math.round(Number(price) * 100)])),
          ]))] as const));
      const supportedVerifyPlatformServices = new Set([
        'nin_verify', 'bvn_verify', 'ipe_clearance',
        'ipe_modification_clearance', 'nin_personalisation',
      ]);
      const services = rows.results.map((r) => {
        const code = String(r.code);
        const providerOp = String(r.provider_operation || '');
        const isDynamicLookup = code.startsWith('vp_lookup_');
        const lookupService = isDynamicLookup ? code.slice('vp_lookup_'.length) : '';
        const isDynamicManual = code.startsWith('vp_manual_');
        const operationReady = (supportedVerifyPlatformServices.has(code) && (code !== 'cac_verify' || instantAvailable.has('cac_basic'))) ||
          (isDynamicLookup && instantAvailable.has(lookupService)) ||
          (isDynamicManual && manualAvailable.has(code));
        return {
          id: Number(r.id),
          code,
          name: String(r.name),
          description: String(r.description),
          priceKobo: Number(r.price_kobo),
          ...(manualOptionPricesKobo.has(code) && Object.keys(manualOptionPricesKobo.get(code) || {}).length
            ? { optionPricesKobo: manualOptionPricesKobo.get(code) } : {}),
          ...(manualConditionalPricesKobo.has(code) && Object.keys(manualConditionalPricesKobo.get(code) || {}).length
            ? { conditionalPricesKobo: manualConditionalPricesKobo.get(code) } : {}),
          isEnabled: Boolean(Number(r.is_enabled)),
          isRefundable: Boolean(Number(r.is_refundable)),
          inputFieldsJson: parseJsonSafe(r.input_fields_json, []),
          authorizedFieldsJson: parseJsonSafe(r.authorized_fields_json, []),
          sortOrder: Number(r.sort_order),
          validationPricesJson:
            code === 'nin_validation'
              ? ninValidationPrices
              : code === 'nin_modification'
                ? ninModPricing.pricesKobo || {}
                : {},
          // Imported manual services are provider-ready only when the exact service/type is
          // marked available in the live account catalogue; is_enabled remains a separate admin gate.
          isProviderReady: (code === 'nin_validation' && env.VERIFICATION_SUBMISSIONS_ENABLED === 'true' && env.VERIFICATION_SUBMISSIONS_RELEASE_GATE === 'true' && env.NIN_VALIDATION_MANUAL_ENABLED === 'true') || (hasConfiguredCredentials && operationReady),
        };
      });

      return json({
        services,
        environment,
        isMockMode: environment === 'mock',
        providerName,
      });
    } catch {
      return json({ error: 'Unable to load services from D1.' }, 500);
    }
  }

  // 4. Auth bootstrap status (matches authRoutes.ts JSON shape exactly)
  if (method === 'GET' && path === '/api/auth/bootstrap-status') {
    try {
      const row = await db.prepare('SELECT COUNT(*) AS cnt FROM admins').first<{ cnt: number }>();
      const adminCount = Number(row?.cnt || 0);
      return json({
        adminConfigured: adminCount > 0,
        canClaimInitialAdmin: adminCount === 0,
        requiresSetupPasscode: Boolean((env.ADMIN_SETUP_PASSWORD || '').trim()),
      });
    } catch {
      return json({ error: 'Unable to check bootstrap status.' }, 500);
    }
  }

  // 5. Current authenticated session
  if (method === 'GET' && path === '/api/auth/me') {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);
    return json({ user });
  }

  // 6. Login (supports existing Postgres scrypt password hashes via nodejs_compat)
  if (method === 'POST' && path === '/api/auth/login') {
    const body = (await request.json().catch(() => ({}))) as { email?: string; password?: string };
    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';
    if (!email || !password) return json({ error: 'Email and password are required.' }, 400);

    // Apply persistent D1 throttles before the password hash lookup to limit credential guessing.
    const loginIp = request.headers.get('cf-connecting-ip') || 'unknown';
    const ipAllowed = await consumeD1RateLimit(db, `login:ip:${sha256Hex(loginIp)}`, 25, 60_000);
    const accountAllowed = await consumeD1RateLimit(db, `login:account:${sha256Hex(email)}`, 10, 15 * 60_000);
    if (!ipAllowed || !accountAllowed) {
      return json({ error: 'Too many authentication attempts. Please wait before trying again.' }, 429);
    }

    const row = await db
      .prepare('SELECT id, password_hash, account_status FROM users WHERE lower(email) = ? LIMIT 1')
      .bind(email)
      .first<{ id: number; password_hash: string; account_status: string }>();

    if (!row || !(await verifyScryptPassword(password, row.password_hash))) {
      return json({ error: 'Invalid email or password.' }, 401);
    }
    if (row.account_status === 'suspended') {
      return json({ error: 'Your account has been suspended. Please contact support.' }, 403);
    }

    const token = generateSessionToken();
    const tokenHash = sha256Hex(token);
    const nowIso = new Date().toISOString();
    const expiresIso = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000).toISOString();
    const ip = request.headers.get('cf-connecting-ip') || '';
    const ua = (request.headers.get('user-agent') || '').slice(0, 250);

    await db.batch([
      db
        .prepare('INSERT INTO sessions (user_id, token_hash, user_agent, ip_address, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(row.id, tokenHash, ua, ip, expiresIso, nowIso),
      db.prepare('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?').bind(nowIso, nowIso, row.id),
    ]);

    const fakeAuthReq = new Request(request.url, { headers: { Authorization: `Bearer ${token}` } });
    const user = await getAuthenticatedUser(fakeAuthReq, db);
    return json({ user, token }, 200, { 'Set-Cookie': buildSessionCookie(token) });
  }

  // 7. Logout
  if (method === 'POST' && path === '/api/auth/logout') {
    const token = extractSessionToken(request);
    if (token) {
      await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(sha256Hex(token)).run();
    }
    return json({ ok: true }, 200, { 'Set-Cookie': buildSessionCookie('', true) });
  }

  // 8. Wallet overview
  if (method === 'GET' && path === '/api/customer/wallet') {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);

    const [txRows, payRows, paystack] = await Promise.all([
      db
        .prepare("SELECT * FROM wallet_transactions wt WHERE wt.user_id = ? AND NOT EXISTS (SELECT 1 FROM audit_logs al WHERE al.action = 'admin.history_archived' AND al.resource_type = 'wallet_transaction' AND al.resource_id = wt.reference) ORDER BY wt.created_at DESC LIMIT 100")
        .bind(user.id)
        .all<Record<string, unknown>>(),
      db
        .prepare("SELECT * FROM payment_transactions pt WHERE pt.user_id = ? AND NOT EXISTS (SELECT 1 FROM audit_logs al WHERE al.action = 'admin.history_archived' AND al.resource_type = 'payment_transaction' AND al.resource_id = pt.reference) ORDER BY pt.created_at DESC LIMIT 50")
        .bind(user.id)
        .all<Record<string, unknown>>(),
      resolvePaystackConfig(db, env),
    ]);

    return json({
      wallet: user.wallet,
      transactions: txRows.results.map((t) => ({
        id: Number(t.id),
        walletId: Number(t.wallet_id),
        userId: Number(t.user_id),
        reference: String(t.reference),
        type: String(t.type),
        category: String(t.category),
        amountKobo: Number(t.amount_kobo),
        balanceBeforeKobo: Number(t.balance_before_kobo),
        balanceAfterKobo: Number(t.balance_after_kobo),
        status: String(t.status),
        description: String(t.description),
        createdAt: String(t.created_at),
      })),
      payments: payRows.results.map((p) => ({
        id: Number(p.id),
        reference: String(p.reference),
        gateway: String(p.gateway),
        amountKobo: Number(p.amount_kobo),
        currency: String(p.currency),
        status: String(p.status),
        webhookVerified: Boolean(Number(p.webhook_verified)),
        createdAt: String(p.created_at),
        verifiedAt: p.verified_at ? String(p.verified_at) : null,
      })),
      gateway: {
        provider: 'paystack',
        hasSecretKey: paystack.hasSecretKey,
        keyNeedsResave: paystack.keyNeedsResave,
        encryptionKeyConfigured: paystack.encryptionKeyConfigured,
        mode: paystack.mode,
      },
    });
  }

  // 9. Paystack initialize wallet funding
  if (method === 'POST' && path === '/api/customer/wallet/initialize-funding') {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);

    const ip = request.headers.get('cf-connecting-ip') || 'unknown';
    if (!(await consumeD1RateLimit(db, 'paystack:init:user:' + user.id, 5, 5 * 60 * 1000)) ||
        !(await consumeD1RateLimit(db, 'paystack:init:ip:' + sha256Hex(ip), 15, 5 * 60 * 1000))) {
      return json({ error: 'Too many wallet funding attempts. Please wait before trying again.' }, 429);
    }

    const parsedBody: unknown = await request.json().catch(() => null);
    const body = (parsedBody && typeof parsedBody === 'object' && !Array.isArray(parsedBody) ? parsedBody : {}) as { amountNaira?: number };
    const amountNaira = Number(body.amountNaira);
    if (!Number.isInteger(amountNaira) || amountNaira < 500 || amountNaira > 5_000_000) {
      return json({ error: 'Enter a whole Naira amount between ₦500 and ₦5,000,000.' }, 400);
    }

    const paystack = await resolvePaystackConfig(db, env);
    if (paystack.mode !== 'live_configured' || !paystack.secretKey) {
      return json(
        {
          error: 'Wallet funding requires a live Paystack secret key (sk_live_...) or restricted key (rk_live_...) with transaction initialize and verify permissions.',
          code: 'LIVE_PAYMENT_GATEWAY_REQUIRED',
        },
        503,
      );
    }

    if (paystack.restrictedKey && (!paystack.webhookSecret || !/^whsec_[A-Za-z0-9_-]{16,}$/.test(paystack.webhookSecret))) {
      return json({
        error: 'A Paystack restricted key requires a valid PAYSTACK_WEBHOOK_SECRET (whsec_...) before wallet funding can be enabled.',
        code: 'PAYSTACK_WEBHOOK_SIGNING_SECRET_REQUIRED',
      }, 503);
    }

    const amountKobo = amountNaira * 100;
    const configuredOrigin = (env.APP_URL || '').trim().replace(/\/+$/, '');
    const origin = configuredOrigin && (!env.NODE_ENV || env.NODE_ENV !== 'production' || configuredOrigin.startsWith('https://'))
      ? configuredOrigin
      : url.origin;
    if (env.NODE_ENV === 'production' && !origin.startsWith('https://')) {
      return json({ error: 'APP_URL must use HTTPS in production before initializing Paystack checkout.', code: 'PAYSTACK_CALLBACK_ORIGIN_INVALID' }, 503);
    }
    // Create a local reference first and pass it to Paystack so a lost initialize response can still be reconciled.
    const reference = generateReference('PAY');
    const nowIso = new Date().toISOString();
    try {
      await db.prepare(
        `INSERT INTO payment_transactions
         (user_id, wallet_id, reference, gateway, amount_kobo, currency, status, webhook_verified, created_at)
         VALUES (?, ?, ?, 'paystack', ?, 'NGN', 'pending', 0, ?)`,
      ).bind(user.id, user.wallet.id, reference, amountKobo, nowIso).run();
    } catch {
      console.error('[paystack:init] failed to persist pending payment reference', { reference });
      return json({ error: 'Unable to prepare payment reference right now. Please try again shortly.' }, 500);
    }

    const initController = new AbortController();
    const initTimer = setTimeout(() => initController.abort(), 12000);
    let initRes: Response;
    try {
      initRes = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${paystack.secretKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        },
        body: JSON.stringify({
          email: user.email,
          amount: amountKobo,
          currency: 'NGN',
          reference,
          callback_url: `${origin}/`,
        }),
        redirect: 'error',
        signal: initController.signal,
      });
    } catch (error) {
      const isTimeout = error instanceof Error && error.name === 'AbortError';
      const errorName = error instanceof Error ? error.name : 'UnknownError';
      const errorMessage = (error instanceof Error ? error.message : String(error))
        .slice(0, 180)
        .replace(/\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]+\b/gi, '[redacted]');
      // The request outcome is ambiguous: Paystack may have created the session before the
      // connection failed. Keep the reference for safe verification, but mark it for reconciliation.
      try {
        await db.prepare("UPDATE payment_transactions SET status='needs_reconciliation' WHERE reference=? AND status='pending'")
          .bind(reference).run();
      } catch {
        console.error('[paystack:init] unable to flag ambiguous initialization for reconciliation', { reference });
      }
      // Log sanitized diagnostics only; never log credentials, customer data, or request payloads.
      console.error('[paystack:init] upstream fetch failed', {
        reference,
        httpStatus: null,
        providerMessage: isTimeout ? 'timeout' : 'network_error',
        errorName,
        errorMessage,
      });
      return json({
        error: isTimeout ? 'Paystack checkout initialization timed out. Please check Funding History before retrying.' : 'Unable to reach Paystack. Please check Funding History before retrying.',
        code: 'PAYSTACK_UPSTREAM_FETCH_FAILED',
        reference,
        status: 'needs_reconciliation',
      }, 502);
    } finally {
      clearTimeout(initTimer);
    }

    const initRead = await readBoundedResponseBody(initRes, 1024 * 1024);
    if (!initRead.ok) {
      await db.prepare("UPDATE payment_transactions SET status='needs_reconciliation' WHERE reference=? AND status='pending'").bind(reference).run();
      console.warn('[paystack:init] upstream response could not be safely read', { reference, httpStatus: initRes.status, providerMessage: initRead.reason });
      return json({ error: initRead.reason === 'too_large' ? 'Paystack checkout response exceeded the allowed size. Check payment history before retrying.' : 'Paystack returned an invalid checkout response. Check payment history before retrying.', reference }, 502);
    }
    const rawInit = initRead.body;
    let parsedInit: unknown = {};
    try { parsedInit = rawInit ? JSON.parse(rawInit) : {}; } catch { parsedInit = {}; }
    const initData = (parsedInit && typeof parsedInit === 'object' && !Array.isArray(parsedInit) ? parsedInit : {}) as {
      status?: boolean;
      message?: string;
      data?: { authorization_url?: string; reference?: string };
    };
    if (!initRes.ok || !initData.status || !initData.data?.authorization_url || !initData.data?.reference) {
      const providerMessage = String(initData.message || '').slice(0, 160);
      // Never log authorization headers, secret keys, customer emails, or request bodies.
      console.warn('[paystack:init] provider rejected initialization', { reference, httpStatus: initRes.status, providerMessage });
      if (initRes.status >= 400 && initRes.status < 500) {
        await db.prepare("UPDATE payment_transactions SET status='failed' WHERE reference=? AND status='pending'").bind(reference).run();
      } else {
        await db.prepare("UPDATE payment_transactions SET status='needs_reconciliation' WHERE reference=? AND status='pending'").bind(reference).run();
      }
      return json({ error: initData.message || 'Paystack rejected transaction initialization. Check payment history before retrying.', reference }, 502);
    }
    if (String(initData.data.reference).trim() !== reference) {
      console.warn('[paystack:init] reference mismatch', { reference, httpStatus: initRes.status });
      await db.prepare("UPDATE payment_transactions SET status='needs_reconciliation' WHERE reference=? AND status='pending'").bind(reference).run();
      return json({ error: 'Paystack returned a different payment reference. This attempt has been held for reconciliation.', reference }, 502);
    }
    if (!isAllowedPaystackCheckoutUrl(initData.data.authorization_url)) {
      console.warn('[paystack:init] invalid checkout URL host', { reference, httpStatus: initRes.status });
      await db.prepare("UPDATE payment_transactions SET status='needs_reconciliation' WHERE reference=? AND status='pending'").bind(reference).run();
      return json({ error: 'Paystack returned an unrecognized checkout URL. This attempt has been held for reconciliation.', reference }, 502);
    }

    return json(
      {
        payment: {
          reference,
          gateway: 'paystack',
          amountKobo,
          currency: 'NGN',
          status: 'pending',
          webhookVerified: false,
          createdAt: nowIso,
        },
        authorizationUrl: initData.data.authorization_url,
        gatewayMode: paystack.mode,
        gatewayProvider: 'paystack',
        message: 'Checkout is ready. Complete payment on Paystack; your balance updates after verification.',
      },
      201,
    );
  }

  // 10. Paystack verify single deposit
  if (method === 'POST' && path === '/api/customer/wallet/verify-paystack') {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);

    const ip = request.headers.get('cf-connecting-ip') || 'unknown';
    if (!(await consumeD1RateLimit(db, 'paystack:verify:user:' + user.id, 10, 5 * 60 * 1000)) ||
        !(await consumeD1RateLimit(db, 'paystack:verify:ip:' + sha256Hex(ip), 30, 5 * 60 * 1000))) {
      return json({ error: 'Too many payment verification attempts. Please wait before trying again.' }, 429);
    }

    const body = (await request.json().catch(() => ({}))) as { reference?: string };
    const reference = (body.reference || '').trim();
    if (reference.length < 5 || reference.length > 80) {
      return json({ error: 'Valid Paystack reference required.' }, 400);
    }

    const paystack = await resolvePaystackConfig(db, env);
    if (paystack.mode !== 'live_configured' || !paystack.secretKey) {
      return json({ error: 'Live Paystack credentials are required.', code: 'LIVE_PAYMENT_GATEWAY_REQUIRED' }, 503);
    }

    const payment = await db
      .prepare('SELECT id, user_id, amount_kobo, status, gateway FROM payment_transactions WHERE reference = ? LIMIT 1')
      .bind(reference)
      .first<{ id: number; user_id: number; amount_kobo: number; status: string; gateway: string }>();

    if (!payment || payment.user_id !== user.id || payment.gateway !== 'paystack') {
      return json({ error: 'Payment reference not found on this account.' }, 404);
    }
    if (payment.status === 'verified') {
      const ledgerCredit = await db
        .prepare('SELECT id FROM wallet_transactions WHERE idempotency_key = ? LIMIT 1')
        .bind(`credit:${reference}`)
        .first<{ id: number }>();
      if (ledgerCredit) {
        return json({ success: true, duplicate: true, message: 'Payment was already verified and credited.' });
      }
      return json({
        success: false,
        code: 'PAYMENT_RECONCILIATION_REQUIRED',
        error: 'Payment is marked verified but its wallet credit is missing. Please contact support for reconciliation.',
      }, 409);
    }

    const verify = await verifyWithPaystackApi(paystack.secretKey, reference);
    if (!verify.ok) return json({ error: verify.error }, 502);
    if (verify.status !== 'success') {
      return json({ error: `Paystack reports payment status as "${verify.status}".` }, 400);
    }
    if (
      verify.currency !== 'NGN' ||
      !Number.isSafeInteger(verify.amountKobo) || verify.amountKobo <= 0 ||
      !Number.isSafeInteger(verify.requestedAmountKobo) || verify.requestedAmountKobo !== payment.amount_kobo ||
      verify.amountKobo < verify.requestedAmountKobo
    ) {
      return json({ error: 'Paystack payment amount or currency does not match this deposit.' }, 400);
    }

    const settled = await settlePaymentD1({
      db,
      reference,
      webhookEventId: verify.eventId,
      gatewayReference: verify.gatewayReference,
      rawStatusRedacted: `paystack_verify:${verify.status}`,
      expectedUserId: user.id,
      expectedAmountKobo: verify.requestedAmountKobo,
      expectedGateway: 'paystack',
    });
    if (!settled.settled) return json({ error: settled.error || 'Unable to settle payment.' }, 400);

    return json({
      success: true,
      duplicate: Boolean(settled.duplicate),
      newBalanceKobo: settled.newBalanceKobo,
      creditedAmountKobo: payment.amount_kobo,
      message: settled.duplicate
        ? 'Payment was already verified and credited.'
        : `Paystack payment verified! ₦${(payment.amount_kobo / 100).toLocaleString('en-NG', { minimumFractionDigits: 2 })} credited.`,
    });
  }

  // 11. Paystack reconcile pending deposits
  if (method === 'POST' && path === '/api/customer/wallet/reconcile-pending') {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);

    const ip = request.headers.get('cf-connecting-ip') || 'unknown';
    if (!(await consumeD1RateLimit(db, 'paystack:reconcile:user:' + user.id, 2, 5 * 60 * 1000)) ||
        !(await consumeD1RateLimit(db, 'paystack:reconcile:ip:' + sha256Hex(ip), 5, 5 * 60 * 1000))) {
      return json({ error: 'Too many pending-payment reconciliation attempts. Please wait before trying again.' }, 429);
    }

    const paystack = await resolvePaystackConfig(db, env);
    if (paystack.mode !== 'live_configured' || !paystack.secretKey) {
      return json({
        checked: 0,
        credited: 0,
        keyNeedsResave: paystack.keyNeedsResave,
        code: 'LIVE_PAYMENT_GATEWAY_REQUIRED',
        message: 'Pending wallet deposits can only be reconciled with a configured live Paystack secret key.',
      }, 503);
    }

    const pending = await db
      .prepare(
        `SELECT reference, amount_kobo FROM payment_transactions
         WHERE user_id = ? AND gateway = 'paystack' AND status IN ('pending', 'needs_reconciliation')
         ORDER BY created_at DESC LIMIT 5`,
      )
      .bind(user.id)
      .all<{ reference: string; amount_kobo: number }>();

    const settledAmounts = await Promise.all(pending.results.map(async (pay) => {
      const verify = await verifyWithPaystackApi(paystack.secretKey!, pay.reference);
      if (!verify.ok || verify.status !== 'success' || verify.currency !== 'NGN' ||
          !Number.isSafeInteger(verify.amountKobo) || verify.amountKobo <= 0 ||
          !Number.isSafeInteger(verify.requestedAmountKobo) || verify.requestedAmountKobo !== pay.amount_kobo ||
          verify.amountKobo < verify.requestedAmountKobo) return 0;
      const settled = await settlePaymentD1({
        db,
        reference: pay.reference,
        webhookEventId: verify.eventId,
        gatewayReference: verify.gatewayReference,
        rawStatusRedacted: `paystack_reconcile:${verify.status}`,
        expectedUserId: user.id,
        expectedAmountKobo: verify.requestedAmountKobo,
        expectedGateway: 'paystack',
      });
      return settled.settled && !settled.duplicate ? Number(pay.amount_kobo) : 0;
    }));
    const credited = settledAmounts.filter(amount => amount > 0).length;
    const totalCreditedKobo = settledAmounts.reduce((sum, amount) => sum + amount, 0);

    return json({
      checked: pending.results.length,
      credited,
      totalCreditedKobo,
      message:
        credited > 0
          ? `Credited ${credited} confirmed Paystack deposit(s) totaling ₦${(totalCreditedKobo / 100).toLocaleString('en-NG', { minimumFractionDigits: 2 })}.`
          : pending.results.length === 0
            ? 'No pending Paystack deposits found.'
            : `Checked ${pending.results.length} pending deposit(s); none are confirmed paid yet.`,
    });
  }

  // 12. Signed Paystack webhook (HMAC-SHA512 over exact raw bytes)
  if (method === 'POST' && path === '/api/webhooks/payments') {
    const paystack = await resolvePaystackConfig(db, env);
    if (paystack.mode !== 'live_configured' || !paystack.webhookSecret) {
      return json({ error: 'Live Paystack credentials are required to accept production payment webhooks.' }, 503);
    }

    const bodyRead = await readBoundedUtf8Body(request, 1024 * 1024);
    if (!bodyRead.ok) {
      return bodyRead.reason === 'too_large'
        ? json({ error: 'Webhook payload is too large.' }, 413)
        : json({ error: 'Webhook payload must be valid UTF-8.' }, 400);
    }
    const rawBody = bodyRead.body;
    const restrictedKey = Boolean(paystack.secretKey && /^rk_(test|live)_/i.test(paystack.secretKey));
    const timestampedSignature = request.headers.get('paystack-signature');
    const legacySignature = request.headers.get('x-paystack-signature');
    const signatureValid = restrictedKey
      ? verifyPaystackWebhookSignature(rawBody, timestampedSignature, paystack.webhookSecret)
      : (timestampedSignature
          ? verifyPaystackWebhookSignature(rawBody, timestampedSignature, paystack.webhookSecret)
          : verifyPaystackSignatureHex(rawBody, legacySignature, paystack.secretKey || ''));
    if (!signatureValid) {
      return json({ error: 'Invalid Paystack webhook signature. Restricted keys require the PAYSTACK_WEBHOOK_SECRET signing secret and Paystack-Signature header.' }, 401);
    }

    let payload: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(rawBody);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return json({ error: 'Paystack webhook payload must be a JSON object.' }, 400);
      }
      payload = parsed as Record<string, unknown>;
    } catch {
      return json({ error: 'Malformed Paystack webhook JSON.' }, 400);
    }
    const eventName = String(payload.event || '').toLowerCase();
    const rawData = payload.data;
    if (eventName === 'charge.success' && (!rawData || typeof rawData !== 'object' || Array.isArray(rawData))) {
      return json({ error: 'Invalid payment data in Paystack webhook payload.' }, 400);
    }
    const data = (rawData || {}) as Record<string, unknown>;
    const reference = String(data.reference || '');
    const amountKobo = Number(data.amount || 0);
    const rawRequestedAmount = data.requested_amount;
    const requestedAmountKobo = rawRequestedAmount === undefined || rawRequestedAmount === null
      ? amountKobo
      : Number(rawRequestedAmount);
    const currency = String(data.currency || '').toUpperCase();
    const status = String(data.status || '').toLowerCase();
    const eventId = String(payload.id || data.id || `paystack:${reference}`);

    if (eventName === 'charge.success' && !reference) {
      return json({ error: 'Missing payment reference in Paystack webhook payload.' }, 400);
    }

    if (eventName === 'charge.success' && status === 'success' && currency === 'NGN' &&
        Number.isSafeInteger(amountKobo) && amountKobo > 0 &&
        Number.isSafeInteger(requestedAmountKobo) && requestedAmountKobo > 0 &&
        amountKobo >= requestedAmountKobo) {
      const result = await settlePaymentD1({
        db,
        reference,
        webhookEventId: eventId,
        gatewayReference: String(data.id || reference),
        rawStatusRedacted: `webhook:paystack:${status}`,
        expectedAmountKobo: requestedAmountKobo,
        expectedGateway: 'paystack',
      });
      if (!result.settled) return json({ error: result.error || 'Webhook amount or reference mismatch.' }, 400);
    }

    return json({ received: true });
  }

  const extended = await handleD1ExtendedRoutes(request, env, db, {
    json,
    buildSessionCookie,
    getAuthenticatedUser,
  });
  if (extended) return extended;

  const ninMod = await handleD1NinModificationRoutes(request, env, db, {
    json,
    getAuthenticatedUser,
  });
  if (ninMod) return ninMod;

  const bvnManual = await handleD1BvnRequestRoutes(request, env, db, { json, getAuthenticatedUser });
  if (bvnManual) return bvnManual;

  const vtu = await handleD1VtuRoutes(request, env, db, { json, getAuthenticatedUser });
  if (vtu) return vtu;

  const verificationSubmit = await handleD1VerificationSubmit(request, env, db, {
    json,
    getAuthenticatedUser,
  });
  if (verificationSubmit) return verificationSubmit;

  const developerApi = await handleD1DeveloperApiRoutes(request, env, db, { json, getAuthenticatedUser });
  if (developerApi) return developerApi;

  const detailOrVtu = await handleD1MegadataAndDetailRoutes(request, env, db, {
    json,
    getAuthenticatedUser,
  });
  if (detailOrVtu) return detailOrVtu;

  return handleD1AdminRoutes(request, env, db, {
    json,
    getAuthenticatedUser,
  });
}
