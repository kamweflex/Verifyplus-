import type { D1Database, SessionUser, WorkerApiEnv } from './d1Api.ts';
import { decryptSecretValue } from './d1Crypto.ts';

interface DetailRouteDeps {
  json: (data: unknown, status?: number, extraHeaders?: Record<string, string>) => Response;
  getAuthenticatedUser: (request: Request, db: D1Database) => Promise<SessionUser | null>;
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
    const row = await db
      .prepare('SELECT endpoint_mappings_json FROM api_configurations ORDER BY id DESC LIMIT 1')
      .first<{ endpoint_mappings_json: string | null }>();
    const mappings = parseJsonSafe<Record<string, unknown>>(row?.endpoint_mappings_json, {});
    const raw = mappings.__low_balance_alert__;
    const config = raw && typeof raw === 'object' && !Array.isArray(raw)
      ? raw as Record<string, unknown>
      : {};
    const threshold = Number(config.thresholdNaira);
    const cooldown = Number(config.cooldownMinutes);
    const lastBalance = config.lastAlertBalanceNaira;
    return json({
      ok: true,
      config: {
        enabled: typeof config.enabled === 'boolean' ? config.enabled : true,
        thresholdNaira: Number.isFinite(threshold) && threshold >= 0 ? Math.round(threshold * 100) / 100 : 5000,
        alertEmail: typeof config.alertEmail === 'string' ? config.alertEmail.trim().slice(0, 180) : '',
        cooldownMinutes: Number.isFinite(cooldown) ? Math.min(1440, Math.max(5, Math.round(cooldown))) : 60,
        lastAlertSentAt: typeof config.lastAlertSentAt === 'string' ? config.lastAlertSentAt : null,
        lastAlertBalanceNaira: typeof lastBalance === 'number' && Number.isFinite(lastBalance) ? Math.round(lastBalance * 100) / 100 : null,
      },
      mail: { configured: Boolean(env.RESEND_API_KEY?.trim() || (env.SMTP_HOST?.trim() && env.SMTP_USER?.trim() && env.SMTP_PASS?.trim())), provider: env.RESEND_API_KEY?.trim() ? 'resend' : (env.SMTP_HOST?.trim() && env.SMTP_USER?.trim() && env.SMTP_PASS?.trim()) ? 'smtp' : 'none' },
    });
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
    // Provider probes make outbound requests against production-capable credentials.
    // Keep them disabled unless an operator explicitly enables this Worker secret/var.
    if ((env.ALLOW_PROVIDER_PROBES || '').trim().toLowerCase() !== 'true') {
      return json({ ok: false, error: 'Provider connection checks are disabled by Worker configuration.' }, 403);
    }

    const token = (env.MEGADATA4U_API_TOKEN || '').trim();
    const baseUrl = (env.MEGADATA4U_API_BASE_URL || 'https://megadata4u.com').trim().replace(/\/+$/, '');
    const authScheme = (env.MEGADATA4U_AUTH_SCHEME || 'Token').trim();
    const accountPath = (env.MEGADATA4U_ACCOUNT_ENDPOINT || '/api/user/').trim();
    if (!token || !/^https:\/\/([a-z0-9-]+\.)*megadata4u\.com$/i.test(baseUrl)) {
      return json({ ok: false, error: 'MEGADATA4U_API_TOKEN or valid MEGADATA4U_API_BASE_URL is not configured.' }, 503);
    }

    const res = await fetch(`${baseUrl}${accountPath}`, {
      method: 'GET',
      headers: { Authorization: `${authScheme} ${token}`, Accept: 'application/json' },
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return json({ ok: false, status: res.status, error: 'Megadata4u rejected the connection check.' }, 502);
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
         WHERE user_id = ? AND category = 'vtu'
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
    const pricing = parseJsonSafe<{ pricesKobo?: Record<string, number>; updatedAt?: string }>(
      mappings.__nin_modification_pricing__,
      {},
    );
    return json({
      pricesKobo: pricing.pricesKobo || {},
      updatedAt: pricing.updatedAt || null,
    });
  }

  return null;
}
