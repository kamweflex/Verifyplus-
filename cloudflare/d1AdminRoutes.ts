import type { D1Database, SessionUser, WorkerApiEnv } from './d1Api.ts';
import { decryptSecretValue, encryptSecretValue, generateReference, hashScryptPassword, readEncryptionKeyBuffer } from './d1Crypto.ts';
import { getD1MegadataAdminCatalog, getD1MegadataAdminHistory, notifyLowProviderBalance, testD1MegadataAccount } from './d1VtuRoutes.ts';
import { SITE_THEME_STORAGE_KEY, THEME_PRESETS, normalizeSiteTheme, parseSiteThemeUpdate } from './d1Theme.ts';

interface AdminRouteDeps {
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

async function consumeAdminProviderLimit(db:D1Database,adminId:number,action:string,limit=10):Promise<boolean>{
 const now=Date.now(),windowStart=now-60_000;
 const row=await db.prepare(`INSERT INTO auth_rate_limits(rate_key,window_started_at,request_count,updated_at) VALUES(?,?,1,?)
 ON CONFLICT(rate_key) DO UPDATE SET request_count=CASE WHEN auth_rate_limits.window_started_at<=? THEN 1 ELSE auth_rate_limits.request_count+1 END,
 window_started_at=CASE WHEN auth_rate_limits.window_started_at<=? THEN excluded.window_started_at ELSE auth_rate_limits.window_started_at END,
 updated_at=excluded.updated_at RETURNING request_count`).bind('admin-provider:'+adminId+':'+action,now,new Date(now).toISOString(),windowStart,windowStart).first<{request_count:number}>();
 return Boolean(row&&Number(row.request_count)<=limit);
}

function csvEscape(value: unknown): string {
  const text = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function hasAdminPerm(user: SessionUser | null, perm?: string): user is SessionUser {
  if (!user?.admin) return false;
  if (!perm) return true;
  if (user.admin.roleName === 'Super Admin') return true;
  return user.admin.permissions.includes(perm);
}

function validateProviderBaseUrl(rawUrl: string): { valid: boolean; normalized?: string; reason?: string } {
  const trimmed = (rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) return { valid: true, normalized: '' };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: 'Invalid provider API base URL.' };
  }
  if (parsed.protocol !== 'https:') {
    return { valid: false, reason: 'Provider API base URL must use HTTPS.' };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'Provider API base URL must not contain embedded credentials.' };
  }
  const decodedPath = (() => { try { return decodeURIComponent(parsed.pathname); } catch { return '\\0'; } })();
  if (parsed.search || parsed.hash || parsed.port && parsed.port !== '443' ||
      parsed.pathname.includes('\\') || parsed.pathname.includes('//') ||
      decodedPath.split('/').some((part) => part === '.' || part === '..') || decodedPath.includes('\\')) {
    return { valid: false, reason: 'Provider API base URL may include a safe path prefix (for example /api/v1), but must not contain credentials, query strings, fragments, traversal segments, or an unsafe port.' };
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const privateHost = host === 'localhost' || host === '0.0.0.0' || host === '::1' ||
    host.endsWith('.local') || host.endsWith('.internal') || host.includes(':') ||
    /^(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|198\.(18|19)\.|224\.|240\.)/.test(host);
  if (privateHost) return { valid: false, reason: 'Provider API base URL must use a public HTTPS hostname.' };
  return { valid: true, normalized: parsed.toString().replace(/\/+$/, '') };
}

function normalizeProviderBaseUrl(baseUrl: string): string {
  const parsed = new URL(baseUrl);
  return parsed.toString().replace(/\/+$/, '');
}

const NIN_MOD_DEFAULT_PRICING: Record<string, number> = {
  dob: 3330000, name: 550000, phone: 550000, address: 550000,
  name_dob: 3870000, dob_phone: 3870000, dob_address: 3870000,
  name_phone: 840000, name_address: 840000, address_phone: 840000, gender: 1500000,
  dob_gap_6_9: 7500000, dob_gap_10_15: 8500000, dob_gap_16_20: 10500000,
  dob_gap_21_25: 11500000, dob_gap_26_30: 12500000, dob_gap_31_35: 15500000,
  attestation_form: 1800000, delink_dob: 5300000, delink_name: 1800000,
  delink_phone: 1800000, delink_address: 1800000, delink_email: 700000, recover_email: 450000,
};
const NIN_MOD_OPTIONS = [
  ['dob','standard','Change of Date of Birth'],['name','standard','Change of Name'],['phone','standard','Change of Phone Number'],['address','standard','Change of Address'],
  ['name_dob','standard','Change Name and DOB'],['dob_phone','standard','Change DOB and Phone Number'],['dob_address','standard','Change DOB and Address'],
  ['name_phone','standard','Change Name and Phone Number'],['name_address','standard','Change Name and Address'],['address_phone','standard','Change Address and Phone Number'],['gender','standard','Change of Gender'],
  ['dob_gap_6_9','dob_gap','DOB 6 - 9 years gap'],['dob_gap_10_15','dob_gap','DOB 10 - 15 years gap'],['dob_gap_16_20','dob_gap','DOB 16 - 20 years gap'],
  ['dob_gap_21_25','dob_gap','DOB 21 - 25 years gap'],['dob_gap_26_30','dob_gap','DOB 26 - 30 years gap'],['dob_gap_31_35','dob_gap','DOB 31 - 35 years gap'],
  ['attestation_form','attestation','Attestation Form'],['delink_dob','delink_mod','Change of Date of Birth (Delink Issue)'],['delink_name','delink_mod','Change of Name (Delink Issue)'],
  ['delink_phone','delink_mod','Change of Phone Number (Delink Issue)'],['delink_address','delink_mod','Change of Address (Delink Issue)'],
  ['delink_email','self_unlinking','Delink email'],['recover_email','self_unlinking','Recover email'],
].map(([key,mode,label])=>({key,mode,label,defaultPriceKobo:NIN_MOD_DEFAULT_PRICING[key]}));

async function resolveD1AdminRole(db: D1Database, userId: number, permissionCodes: string[], permissionIds: Map<string, number>, preferredRoleName?: string): Promise<{ roleId: number; roleName: string }> {
  const target = [...new Set(permissionCodes)].sort();
  const systemRoles = await db.prepare('SELECT id, name FROM roles WHERE is_system = 1 ORDER BY id').all<{ id: number; name: string }>();
  for (const role of systemRoles.results) {
    const rows = await db.prepare('SELECT p.code FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = ? ORDER BY p.code').bind(role.id).all<{ code: string }>();
    const existing = rows.results.map(row => row.code).sort();
    if (existing.length === target.length && existing.every((code, index) => code === target[index])) return { roleId: Number(role.id), roleName: role.name };
  }
  const roleName = 'Custom Admin #' + userId;
  await db.prepare("INSERT OR IGNORE INTO roles (name, description, is_system) VALUES (?, ?, 0)").bind(roleName, 'Custom admin permissions assigned to user #' + userId).run();
  const role = await db.prepare('SELECT id FROM roles WHERE name = ? LIMIT 1').bind(roleName).first<{ id: number }>();
  if (!role) throw new Error('Unable to create custom administrator role.');
  const statements = [db.prepare('DELETE FROM role_permissions WHERE role_id = ?').bind(role.id)];
  for (const code of target) {
    if (!permissionIds.has(code)) throw new Error('Unknown administrator permission: ' + code);
    statements.push(db.prepare('INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)').bind(role.id, permissionIds.get(code)!));
  }
  await db.batch(statements);
  return { roleId: Number(role.id), roleName };
}

export async function handleD1AdminRoutes(
  request: Request,
  env: WorkerApiEnv,
  db: D1Database,
  deps: AdminRouteDeps,
): Promise<Response | null> {
  const { json, getAuthenticatedUser } = deps;
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (!path.startsWith('/api/admin/')) return null;

  // Enforce authentication & RBAC consistently for every /api/admin/* route handled here
  const requireAdminUser = async (perm?: string): Promise<SessionUser | Response> => {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);
    if (!hasAdminPerm(user, perm)) return json({ error: 'Administrator permission required.' }, 403);
    return user;
  };

  // GET /api/admin/release-check — read-only production release gate; never deploys or mutates settings.
  if (method === 'GET' && path === '/api/admin/release-check') {
    const auth = await requireAdminUser('api_config:manage');
    if (auth instanceof Response) return auth;
    const checks: Array<{ key: string; passed: boolean; detail: string }> = [];
    const migrationNames = new Set<string>();
    try {
      const applied = await db.prepare("SELECT name FROM d1_migrations").all<{ name: string }>();
      for (const row of applied.results) migrationNames.add(String(row.name).replace(/\.sql$/i, ''));
    } catch {
      // A missing migration ledger is a release blocker, not an empty successful result.
    }
    checks.push({ key: 'd1_migration_0001', passed: migrationNames.has('0001_initial_schema'), detail: migrationNames.has('0001_initial_schema') ? 'Base D1 schema migration applied.' : 'Apply migration 0001_initial_schema.sql.' });
    checks.push({ key: 'd1_migration_0002', passed: migrationNames.has('0002_seed_defaults'), detail: migrationNames.has('0002_seed_defaults') ? 'Default roles and permissions migration applied.' : 'Apply migration 0002_seed_defaults.sql.' });
    checks.push({ key: 'd1_migration_0003', passed: migrationNames.has('0003_auth_rate_limits'), detail: migrationNames.has('0003_auth_rate_limits') ? 'Persistent rate-limit migration applied.' : 'Apply migration 0003_auth_rate_limits.sql.' });
    checks.push({ key: 'd1_migration_0004', passed: migrationNames.has('0004_seed_default_verification_services'), detail: migrationNames.has('0004_seed_default_verification_services') ? 'Default verification service catalog migration applied.' : 'Apply migration 0004_seed_default_verification_services.sql.' });
    checks.push({ key: 'd1_migration_0005', passed: migrationNames.has('0005_disable_unauthorized_bvn_services'), detail: migrationNames.has('0005_disable_unauthorized_bvn_services') ? 'BVN services default-disabled pending documented authorization.' : 'Apply migration 0005_disable_unauthorized_bvn_services.sql to keep restricted BVN services disabled by default.' });
    checks.push({ key: 'd1_migration_0006', passed: migrationNames.has('0006_disable_unconfigured_cac_verification'), detail: migrationNames.has('0006_disable_unconfigured_cac_verification') ? 'Unconfigured CAC verification is disabled.' : 'Apply migration 0006_disable_unconfigured_cac_verification.sql to disable CAC until its endpoint is approved.' });
    checks.push({ key: 'd1_migration_0007', passed: migrationNames.has('0007_reassert_identity_service_safety'), detail: migrationNames.has('0007_reassert_identity_service_safety') ? 'Restricted BVN and unconfigured CAC services are disabled in the service catalogue.' : 'Apply migration 0007_reassert_identity_service_safety.sql to reassert BVN/CAC safety after catalogue seeding.' });
    checks.push({ key: 'd1_migration_0008', passed: migrationNames.has('0008_enable_full_service_catalogue'), detail: migrationNames.has('0008_enable_full_service_catalogue') ? 'Full verification service catalogue is enabled; runtime transaction safeguards remain active.' : 'Apply migration 0008_enable_full_service_catalogue.sql to enable all catalogue entries while preserving runtime transaction safeguards.' });
    checks.push({ key: 'd1_migration_0011', passed: migrationNames.has('0011_preserve_provider_configurations'), detail: migrationNames.has('0011_preserve_provider_configurations') ? 'Provider configuration preservation migration is applied.' : 'Apply migration 0011_preserve_provider_configurations.sql before the provider retirement migration.' });
    checks.push({ key: 'd1_migration_0012', passed: migrationNames.has('0012_retire_legacy_provider_configuration'), detail: migrationNames.has('0012_retire_legacy_provider_configuration') ? 'The prior provider configuration migration is applied.' : 'Apply the provider-retirement migration before the final VerifyPlatform cutover.' });
    checks.push({ key: 'd1_migration_0013', passed: migrationNames.has('0013_bvn_manual_requests'), detail: migrationNames.has('0013_bvn_manual_requests') ? 'Encrypted manual BVN Retrieval and Modification request storage is applied.' : 'Apply migration 0013_bvn_manual_requests.sql before accepting manual BVN requests.' });
    checks.push({ key: 'd1_migration_0014', passed: migrationNames.has('0014_bvn_manual_wallet_billing'), detail: migrationNames.has('0014_bvn_manual_wallet_billing') ? 'BVN request wallet billing and charge snapshots are applied.' : 'Apply migration 0014_bvn_manual_wallet_billing.sql before accepting charged BVN requests.' });
    checks.push({ key: 'd1_migration_0015', passed: migrationNames.has('0015_restore_multi_provider_identity_configuration'), detail: migrationNames.has('0015_restore_multi_provider_identity_configuration') ? 'Separate provider configuration schema is applied.' : 'Apply migration 0015_restore_multi_provider_identity_configuration.sql.' });
    checks.push({ key: 'd1_migration_0016', passed: migrationNames.has('0016_complete_verifyplatform_cutover'), detail: migrationNames.has('0016_complete_verifyplatform_cutover') ? 'VerifyPlatform cutover and legacy provider retirement are applied.' : 'Apply migration 0016_complete_verifyplatform_cutover.sql.' });
    checks.push({ key: 'd1_migration_0017', passed: migrationNames.has('0017_verification_reconciliation_claims'), detail: migrationNames.has('0017_verification_reconciliation_claims') ? 'Scheduled reconciliation claim fields and queue index are applied.' : 'Apply migration 0017_verification_reconciliation_claims.sql before enabling scheduled reconciliation.' });


    const [config, providerConfig, adminCount, serviceRows] = await Promise.all([
      db.prepare('SELECT paystack_secret_key_encrypted FROM api_configurations ORDER BY id DESC LIMIT 1').first<Record<string, unknown>>(),
      db.prepare("SELECT provider_name,base_url,environment,api_key_encrypted,is_enabled,endpoint_mappings_json FROM provider_api_configurations WHERE provider_name = 'VerifyPlatform' LIMIT 1").first<Record<string, unknown>>(),
      db.prepare('SELECT COUNT(*) AS count FROM admins WHERE is_active=1').first<{ count: number }>(),
      db.prepare('SELECT code,provider_operation,is_enabled FROM verification_services WHERE is_enabled=1 ORDER BY sort_order,id').all<{ code: string; provider_operation: string; is_enabled: number }>(),
    ]);
    const encryptionReady = Boolean(readEncryptionKeyBuffer(env.ENCRYPTION_KEY));
    checks.push({ key: 'encryption_key', passed: encryptionReady, detail: encryptionReady ? 'Worker encryption key is configured.' : 'Configure the ENCRYPTION_KEY Worker secret.' });
    checks.push({ key: 'first_admin', passed: Number(adminCount?.count || 0) > 0, detail: Number(adminCount?.count || 0) > 0 ? 'At least one active administrator exists.' : 'Complete secure first-administrator bootstrap.' });

    // Read-only financial integrity scan: successful work must always have its matching wallet ledger entry.
    let ledgerCounts: { verification_mismatches: number; payment_mismatches: number; wallet_balance_mismatches: number; pending_verification_reconciliation: number; pending_payment_reconciliation: number } | null = null;
    try {
      ledgerCounts = await db.prepare(`
        SELECT
          (SELECT COUNT(*) FROM verification_requests vr
           WHERE vr.status = 'succeeded'
             AND (vr.amount_charged_kobo <= 0 OR vr.wallet_transaction_id IS NULL
               OR NOT EXISTS (
                 SELECT 1 FROM wallet_transactions wt
                 WHERE wt.id = vr.wallet_transaction_id
                   AND wt.user_id = vr.user_id
                   AND wt.wallet_id = (SELECT w.id FROM wallets w WHERE w.user_id = vr.user_id LIMIT 1)
                   AND (wt.idempotency_key = 'debit:' || vr.idempotency_key
                     OR wt.idempotency_key = 'ninmod:' || vr.user_id || ':' || vr.idempotency_key)
                   AND wt.type = 'debit' AND wt.category = 'verification'
                   AND wt.amount_kobo = vr.amount_charged_kobo AND wt.balance_before_kobo - wt.amount_kobo = wt.balance_after_kobo AND wt.status = 'completed'
               ))) AS verification_mismatches,
          (SELECT COUNT(*) FROM payment_transactions pt
           WHERE (pt.status = 'verified' OR pt.webhook_verified = 1)
             AND (pt.amount_kobo <= 0
               OR NOT EXISTS (
                 SELECT 1 FROM wallet_transactions wt
                 WHERE wt.idempotency_key = 'credit:' || pt.reference
                   AND wt.user_id = pt.user_id AND wt.wallet_id = pt.wallet_id
                   AND wt.type = 'credit' AND wt.category = 'funding'
                   AND wt.amount_kobo = pt.amount_kobo AND wt.balance_before_kobo + wt.amount_kobo = wt.balance_after_kobo AND wt.status = 'completed'
               ))) AS payment_mismatches,
          (SELECT COUNT(*) FROM wallets w
           LEFT JOIN (SELECT wallet_id, MAX(id) AS latest_id FROM wallet_transactions GROUP BY wallet_id) latest
             ON latest.wallet_id = w.id
           LEFT JOIN wallet_transactions last_tx ON last_tx.id = latest.latest_id
           WHERE (last_tx.id IS NULL AND w.balance_kobo <> 0)
              OR (last_tx.id IS NOT NULL AND w.balance_kobo <> last_tx.balance_after_kobo)
          ) AS wallet_balance_mismatches,
          (SELECT COUNT(*) FROM verification_requests WHERE status = 'needs_reconciliation') AS pending_verification_reconciliation,
          (SELECT COUNT(*) FROM payment_transactions WHERE status = 'needs_reconciliation') AS pending_payment_reconciliation
      `).first<{ verification_mismatches: number; payment_mismatches: number; wallet_balance_mismatches: number; pending_verification_reconciliation: number; pending_payment_reconciliation: number }>();
    } catch {
      // A missing or unreadable ledger is a release blocker; never interpret it as zero mismatches.
    }
    const verificationLedgerReady = ledgerCounts !== null && Number(ledgerCounts.verification_mismatches) === 0;
    const paymentLedgerReady = ledgerCounts !== null && Number(ledgerCounts.payment_mismatches) === 0;
    checks.push({
      key: 'verification_wallet_ledger',
      passed: verificationLedgerReady,
      detail: verificationLedgerReady
        ? 'Every successful identity verification has its matching completed wallet debit.'
        : ledgerCounts
          ? Number(ledgerCounts.verification_mismatches) + ' successful verification(s) have a missing or mismatched wallet debit; reconcile before release.'
          : 'Could not verify the identity-verification wallet ledger; check the D1 schema and transaction records before release.',
    });
    checks.push({
      key: 'payment_wallet_ledger',
      passed: paymentLedgerReady,
      detail: paymentLedgerReady
        ? 'Every verified wallet-funding payment has its matching completed wallet credit.'
        : ledgerCounts
          ? Number(ledgerCounts.payment_mismatches) + ' verified payment(s) have a missing or mismatched wallet credit; reconcile before release.'
          : 'Could not verify the payment wallet ledger; check the D1 schema and transaction records before release.',
    });
    const walletBalanceLedgerReady = ledgerCounts !== null && Number(ledgerCounts.wallet_balance_mismatches) === 0;
    checks.push({
      key: 'wallet_balance_ledger',
      passed: walletBalanceLedgerReady,
      detail: walletBalanceLedgerReady
        ? 'Every wallet balance matches its latest completed ledger balance.'
        : ledgerCounts
          ? Number(ledgerCounts.wallet_balance_mismatches) + ' wallet(s) do not match their latest ledger balance; reconcile before release.'
          : 'Could not verify wallet balances against the ledger; check D1 before release.',
    });
    const verificationQueueReady = ledgerCounts !== null && Number(ledgerCounts.pending_verification_reconciliation) === 0;
    checks.push({
      key: 'verification_reconciliation_queue',
      passed: verificationQueueReady,
      detail: verificationQueueReady
        ? 'No identity verification is awaiting financial/provider reconciliation.'
        : ledgerCounts
          ? Number(ledgerCounts.pending_verification_reconciliation) + ' identity verification(s) still need reconciliation.'
          : 'Could not inspect the identity-verification reconciliation queue.',
    });
    const paymentQueueReady = ledgerCounts !== null && Number(ledgerCounts.pending_payment_reconciliation) === 0;
    checks.push({
      key: 'payment_reconciliation_queue',
      passed: paymentQueueReady,
      detail: paymentQueueReady
        ? 'No wallet-funding payment is awaiting reconciliation.'
        : ledgerCounts
          ? Number(ledgerCounts.pending_payment_reconciliation) + ' wallet-funding payment(s) still need reconciliation.'
          : 'Could not inspect the payment reconciliation queue.',
    });

    const baseCheck = validateProviderBaseUrl(String(providerConfig?.base_url || ''));
    const providerKey = decryptSecretValue(providerConfig?.api_key_encrypted as string | null, env.ENCRYPTION_KEY);
    let verifyPlatformBaseUrlValid = false;
    try {
      const providerUrl = new URL(baseCheck.normalized || '');
      verifyPlatformBaseUrlValid = providerUrl.protocol === 'https:' && providerUrl.hostname.toLowerCase() === 'verifyplatform.com' &&
        providerUrl.pathname === '/' && !providerUrl.search && !providerUrl.hash && !providerUrl.username && !providerUrl.password;
    } catch { verifyPlatformBaseUrlValid = false; }
    const providerLive = Boolean(providerConfig && String(providerConfig.provider_name || '').toLowerCase() === 'verifyplatform' &&
      Number(providerConfig.is_enabled) === 1 && String(providerConfig.environment) === 'live' && verifyPlatformBaseUrlValid && providerKey);
    const mappings = parseJsonSafe<Record<string, unknown>>(providerConfig?.endpoint_mappings_json, {});
    const instantCatalogue = parseJsonSafe<{ services?: Array<{ service?: string; available?: boolean }> }>(mappings.__verifyplatform_catalog, {});
    const instantAvailable = new Set((Array.isArray(instantCatalogue.services) ? instantCatalogue.services : [])
      .filter(service => service?.available === true && typeof service.service === 'string')
      .map(service => service.service as string));
    const manualCatalogue = parseJsonSafe<{ services?: Array<{ service?: string; type?: string; available?: boolean }> }>(
      mappings.__verifyplatform_manual_catalog, {},
    );
    const manualAvailable = new Set((Array.isArray(manualCatalogue.services) ? manualCatalogue.services : [])
      .filter(service => service?.available === true && typeof service.service === 'string' && typeof service.type === 'string')
      .map(service => 'vp_manual_' + service.service + '_' + service.type));
    const verifyPlatformOperations = new Set([
      'nin_verify','bvn_verify','ipe_clearance','ipe_modification_clearance','nin_personalisation',
    ]);
    const documentedServices = serviceRows.results.filter(service =>
      verifyPlatformOperations.has(String(service.code)) || String(service.code).startsWith('vp_lookup_') || String(service.code).startsWith('vp_manual_'));
    const missingProviderOperations = documentedServices.filter(service => {
      const code = String(service.code);
      if (!providerLive) return true;
      if (code === 'cac_verify') return !instantAvailable.has('cac_basic');
      if (code.startsWith('vp_lookup_')) return !instantAvailable.has(code.slice('vp_lookup_'.length));
      if (code.startsWith('vp_manual_')) return !manualAvailable.has(code);
      return !verifyPlatformOperations.has(code);
    }).map(service => String(service.code));
    const identityProviderReady = documentedServices.length === 0 ||
      (providerLive && missingProviderOperations.length === 0);
    checks.push({ key: 'service_catalog', passed: serviceRows.results.length > 0, detail: serviceRows.results.length > 0 ? serviceRows.results.length + ' enabled verification services are available in the D1 catalogue.' : 'Apply the service catalogue migration and enable at least one supported service.' });
    checks.push({ key: 'identity_provider', passed: identityProviderReady, detail: identityProviderReady
      ? (documentedServices.length === 0
        ? 'No externally routed VerifyPlatform service is enabled; internal queues remain separate.'
        : 'VerifyPlatform is live and every enabled supported service has a documented route and account availability.')
      : 'Configure VerifyPlatform live credentials and ensure every enabled service is supported and available in the saved account catalogue. Not ready: ' + missingProviderOperations.join(', ') });
    const externalVerificationEnabled = documentedServices.length > 0;
    const submissionsGateReady = !externalVerificationEnabled || (env.VERIFICATION_SUBMISSIONS_ENABLED === 'true' && env.VERIFICATION_SUBMISSIONS_RELEASE_GATE === 'true');
    checks.push({
      key: 'verification_submissions_gate',
      passed: submissionsGateReady,
      detail: submissionsGateReady
        ? (externalVerificationEnabled ? 'Paid VerifyPlatform submissions are enabled after controlled release approval.' : 'No externally routed VerifyPlatform service is enabled; internal manual queues remain separate.')
        : 'Paid VerifyPlatform submissions remain paused until BOTH VERIFICATION_SUBMISSIONS_ENABLED and VERIFICATION_SUBMISSIONS_RELEASE_GATE are explicitly true after mocked integration checks and authorized production readiness review.',
    });

    const paystackEnv = (env.PAYSTACK_SECRET_KEY || '').trim();
    const paystackEncryptedInD1 = Boolean(config?.paystack_secret_key_encrypted);
    const paystackDb = decryptSecretValue(config?.paystack_secret_key_encrypted as string | null, env.ENCRYPTION_KEY);
    const paystackSecret = paystackDb || paystackEnv;
    const paystackLive = Boolean(paystackSecret && /^(?:sk|rk)_live_/i.test(paystackSecret));
    const restrictedPaystackKey = Boolean(paystackSecret && /^rk_(test|live)_/i.test(paystackSecret));
    const webhookSecretReady = Boolean((env.PAYSTACK_WEBHOOK_SECRET || '').trim() && /^whsec_[A-Za-z0-9_-]{16,}$/.test((env.PAYSTACK_WEBHOOK_SECRET || '').trim()));
    const webhookReady = paystackLive && (restrictedPaystackKey ? webhookSecretReady : Boolean(paystackSecret || webhookSecretReady));
    const envLabel = env.NODE_ENV === 'preview' ? 'Preview' : 'Production';
    const paystackSource = paystackDb ? `${envLabel} D1` : paystackEnv ? 'Worker environment' : 'none';
    const paystackDetail = paystackLive && webhookReady
      ? 'Live Paystack key is available from ' + paystackSource + (restrictedPaystackKey ? ' and the restricted-key webhook signing secret is configured.' : '; the standard secret key also verifies webhook signatures.')
      : !paystackSecret && paystackEncryptedInD1
        ? `A Paystack key is saved in ${envLabel} D1 but cannot be decrypted with this Worker ENCRYPTION_KEY. Re-save the key in this ${envLabel} Admin API Management page using the current ${envLabel} encryption key.`
        : !paystackSecret
          ? `No Paystack key is available to this ${envLabel} Worker. Save it in ${envLabel} Admin API Management or configure PAYSTACK_SECRET_KEY on the ${envLabel} Worker.`
          : !paystackLive
            ? 'A Paystack key is available from ' + paystackSource + ', but it is not a recognised live key. Use an sk_live_... or rk_live_... key.'
            : 'A restricted rk_live_... key is configured, but PAYSTACK_WEBHOOK_SECRET is missing or invalid. Configure a whsec_... Worker secret.';
    checks.push({ key: 'paystack_live', passed: paystackLive && webhookReady, detail: paystackDetail });

    const vtuBase = (env.MEGADATA4U_API_BASE_URL || 'https://megadata4u.com').trim();
    const vtuBaseCheck = validateProviderBaseUrl(vtuBase);
    const vtuCredentialsReady = Boolean((env.MEGADATA4U_API_TOKEN || '').trim() && vtuBaseCheck.valid && vtuBaseCheck.normalized);
    // Consider several recent successful tests, ordered by timestamp rather than row id.
    // This avoids false negatives if audit ids are not monotonic across restored/imported databases.
    const vtuTests = await db.prepare("SELECT details_redacted, created_at FROM audit_logs WHERE action='megadata4u_connection_tested' ORDER BY created_at DESC LIMIT 20").all<{details_redacted:string|null;created_at:string|null}>();
    const now = Date.now();
    // Cloudflare edge clocks can differ slightly; tolerate up to five minutes of future skew while retaining the 30-day freshness limit.
    const vtuConnectionVerified = (vtuTests.results || []).some(test => {
      const details = parseJsonSafe<Record<string,unknown>>(test.details_redacted,{});
      const age = test.created_at ? now - Date.parse(test.created_at) : Number.POSITIVE_INFINITY;
      return details.connected === true && Number.isFinite(age) && age >= -5*60*1000 && age <= 30*24*60*60*1000;
    });
    const vtuReady = vtuCredentialsReady && vtuConnectionVerified;
    checks.push({ key: 'megadata4u_vtu', passed: vtuReady, detail: vtuReady
      ? 'Megadata4u credentials are configured and a successful live account connection test was recorded within the last 30 days.'
      : !vtuCredentialsReady
        ? 'Configure the Megadata4u Worker token and HTTPS base URL.'
        : 'Run the Admin Console Megadata4u connection test successfully; a verified connection is required within the last 30 days.' });

    // BVN service readiness is covered only for the explicitly supported VerifyPlatform BVN slip operation.

    // Unsupported products must remain unavailable, but their absence must not block unrelated production services.
    // If either category appears in the enabled service catalogue, keep the full-release gate blocked.
    const officialSlipServiceEnabled = serviceRows.results.some(service =>
      /slip/i.test(String(service.code)) || /slip/i.test(String(service.provider_operation))
    );
    const examPinServiceEnabled = serviceRows.results.some(service =>
      /exam|result.?checker|recharge.?card|pin/i.test(String(service.code)) ||
      /exam|result.?checker|recharge.?card/i.test(String(service.provider_operation))
    );
    checks.push({
      key: 'official_identity_slips',
      passed: !officialSlipServiceEnabled,
      detail: officialSlipServiceEnabled
        ? 'Blocked: an official-slip service is enabled before provider/NIMC retrieval is certified. Disable it until the integration is approved.'
        : 'Non-blocking: official provider/NIMC slip retrieval is not certified and no slip service is enabled. platform receipts are not official slips.'
    });
    checks.push({
      key: 'vtu_exam_pins',
      passed: !examPinServiceEnabled,
      detail: examPinServiceEnabled
        ? 'Blocked: an exam PIN, result-checker PIN, or recharge-card service is enabled before its provider contract is confirmed. Disable it until approved.'
        : 'Non-blocking: the Result Checker PIN and recharge-card provider contracts are unconfirmed and no such service is enabled; purchases must remain unavailable.'
    });
    checks.push({ key: 'admin_asset_optimizer', passed: true, detail: 'Optional admin in-place optimization is intentionally disabled on Workers; customer services and existing static assets are unaffected. Use build-time image optimization for asset changes.' });
    // A successful HTTPS request to the canonical production domain is direct evidence
    // that DNS/TLS and the existing Worker route are serving this Worker. Keep the
    // explicit runtime flag as an alternate confirmation for controlled diagnostics.
    const productionDomainRequest = url.protocol === 'https:' &&
      ['verifyplus.com.ng', 'www.verifyplus.com.ng'].includes(url.hostname.toLowerCase());
    const productionDomainConfirmed = env.PRODUCTION_CUSTOM_DOMAIN_ROUTE_CONFIRMED === 'true' || productionDomainRequest;
    checks.push({ key: 'custom_domain_route', passed: productionDomainConfirmed, detail: productionDomainConfirmed
      ? 'The production domain is serving this Worker over HTTPS, or its route was explicitly confirmed.'
      : 'Confirm the production domain is routed to this Worker and its DNS/TLS are verified before deployment. Do not switch existing production traffic until validated.' });

    const blockers = checks.filter(check => !check.passed);
    return json({ ok: true, releaseReady: blockers.length === 0, productionSiteChanged: false, deploymentPerformed: false,
      checkedAt: new Date().toISOString(), enabledServiceCount: serviceRows.results.length, checks, blockers });
  }

  // GET /api/admin/overview
  if (method === 'GET' && path === '/api/admin/overview') {
    const auth = await requireAdminUser('overview:read');
    if (auth instanceof Response) return auth;

    const [userStats, verStats, fundingStats, dailyRows, cfgRow] = await Promise.all([
      db
        .prepare(
          `SELECT
             SUM(CASE WHEN account_role = 'customer' THEN 1 ELSE 0 END) AS totalCustomers,
             SUM(CASE WHEN account_role = 'customer' AND account_status = 'active' THEN 1 ELSE 0 END) AS activeCustomers,
             SUM(CASE WHEN account_role = 'customer' AND account_status = 'suspended' THEN 1 ELSE 0 END) AS suspendedCustomers
           FROM users`,
        )
        .first<Record<string, number | null>>(),
      db
        .prepare(
          `SELECT
             COUNT(*) AS totalVerifications,
             SUM(CASE WHEN status = 'succeeded' THEN 1 ELSE 0 END) AS succeeded,
             SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed,
             SUM(CASE WHEN status IN ('pending','processing','needs_reconciliation') THEN 1 ELSE 0 END) AS pending,
             SUM(CASE WHEN status = 'succeeded' THEN amount_charged_kobo ELSE 0 END) AS revenueKobo
           FROM verification_requests`,
        )
        .first<Record<string, number | null>>(),
      db
        .prepare(
          `SELECT
             COALESCE(SUM(CASE WHEN status = 'verified' THEN amount_kobo ELSE 0 END), 0) AS totalFundedKobo,
             (SELECT COALESCE(SUM(balance_kobo), 0) FROM wallets) AS totalWalletLiabilityKobo
           FROM payment_transactions`,
        )
        .first<Record<string, number | null>>(),
      db
        .prepare(
          `SELECT
             substr(created_at, 1, 10) AS day,
             COUNT(*) AS total,
             SUM(CASE WHEN status = 'succeeded' THEN 1 ELSE 0 END) AS succeeded,
             COALESCE(SUM(CASE WHEN status = 'succeeded' THEN amount_charged_kobo ELSE 0 END), 0) AS revenue_kobo
           FROM verification_requests
           WHERE created_at >= datetime('now', '-14 days')
           GROUP BY substr(created_at, 1, 10)
           ORDER BY day ASC`,
        )
        .all<Record<string, unknown>>(),
      db.prepare("SELECT provider_name, environment FROM provider_api_configurations WHERE provider_name = 'VerifyPlatform' LIMIT 1").first<{
        provider_name: string;
        environment: string;
      }>(),
    ]);

    return json({
      overview: {
        totalCustomers: Number(userStats?.totalCustomers || 0),
        activeCustomers: Number(userStats?.activeCustomers || 0),
        suspendedCustomers: Number(userStats?.suspendedCustomers || 0),
        totalVerifications: Number(verStats?.totalVerifications || 0),
        succeeded: Number(verStats?.succeeded || 0),
        failed: Number(verStats?.failed || 0),
        pending: Number(verStats?.pending || 0),
        revenueKobo: Number(verStats?.revenueKobo || 0),
        totalFundedKobo: Number(fundingStats?.totalFundedKobo || 0),
        totalWalletLiabilityKobo: Number(fundingStats?.totalWalletLiabilityKobo || 0),
        providerEnvironment: cfgRow?.environment || 'mock',
        providerName: cfgRow?.provider_name || 'VerifyPlatform',
      },
      dailySeries: dailyRows.results.map((d) => ({
        day: String(d.day),
        total: Number(d.total || 0),
        succeeded: Number(d.succeeded || 0),
        revenue_kobo: Number(d.revenue_kobo || 0),
      })),
    });
  }

  // GET /api/admin/customers
  if (method === 'GET' && path === '/api/admin/customers') {
    const auth = await requireAdminUser('customers:manage');
    if (auth instanceof Response) return auth;

    const q = (url.searchParams.get('q') || '').trim().toLowerCase();
    const roleFilter = (url.searchParams.get('role') || 'all').trim().toLowerCase();
    if (!['all', 'customer', 'admin'].includes(roleFilter)) return json({ error: 'Invalid account role filter.' }, 400);
    const rows = q
      ? await db
          .prepare(
            `SELECT u.id, u.email, u.phone, u.full_name, u.company_name, u.account_role, u.account_status,
                    u.email_verified, u.last_login_at, u.created_at,
                    COALESCE(w.balance_kobo, 0) AS balance_kobo,
                    COALESCE(w.total_funded_kobo, 0) AS total_funded_kobo,
                    COALESCE(w.total_spent_kobo, 0) AS total_spent_kobo
             FROM users u
             LEFT JOIN wallets w ON w.user_id = u.id
             WHERE (? = 'all' OR u.account_role = ?) AND (lower(u.email) LIKE ? OR lower(u.full_name) LIKE ? OR lower(u.phone) LIKE ?)
             ORDER BY u.created_at DESC LIMIT 200`,
          )
          .bind(roleFilter, roleFilter, `%${q}%`, `%${q}%`, `%${q}%`)
          .all<Record<string, unknown>>()
      : await db
          .prepare(
            `SELECT u.id, u.email, u.phone, u.full_name, u.company_name, u.account_role, u.account_status,
                    u.email_verified, u.last_login_at, u.created_at,
                    COALESCE(w.balance_kobo, 0) AS balance_kobo,
                    COALESCE(w.total_funded_kobo, 0) AS total_funded_kobo,
                    COALESCE(w.total_spent_kobo, 0) AS total_spent_kobo
             FROM users u
             LEFT JOIN wallets w ON w.user_id = u.id
             WHERE (? = 'all' OR u.account_role = ?)
             ORDER BY u.created_at DESC LIMIT 200`,
          )
          .bind(roleFilter, roleFilter)
          .all<Record<string, unknown>>();

    return json({
      customers: rows.results.map((u) => ({
        id: Number(u.id),
        email: String(u.email),
        phone: String(u.phone || ''),
        fullName: String(u.full_name),
        companyName: String(u.company_name || ''),
        accountRole: String(u.account_role),
        accountStatus: String(u.account_status),
        emailVerified: Boolean(Number(u.email_verified)),
        lastLoginAt: u.last_login_at ? String(u.last_login_at) : null,
        createdAt: String(u.created_at),
        balanceKobo: Number(u.balance_kobo || 0),
        totalFundedKobo: Number(u.total_funded_kobo || 0),
        totalSpentKobo: Number(u.total_spent_kobo || 0),
      })),
    });
  }

  // PATCH /api/admin/customers/:id/status
  const statusMatch = method === 'PATCH' ? path.match(/^\/api\/admin\/customers\/(\d+)\/status$/) : null;
  if (statusMatch) {
    const auth = await requireAdminUser('customers:manage');
    if (auth instanceof Response) return auth;

    const targetId = Number(statusMatch[1]);
    const body = (await request.json().catch(() => ({}))) as { status?: string };
    if (body.status !== 'active' && body.status !== 'suspended') {
      return json({ error: 'Status must be "active" or "suspended".' }, 400);
    }

    const nowIso = new Date().toISOString();
    const updated = await db
      .prepare("UPDATE users SET account_status = ?, updated_at = ? WHERE id = ? AND account_role = 'customer' RETURNING id, email, full_name, account_status")
      .bind(body.status, nowIso, targetId)
      .first<Record<string, unknown>>();
    if (!updated) return json({ error: 'Customer not found.' }, 404);

    await db.prepare("INSERT INTO audit_logs (actor_user_id, actor_role, action, resource_type, resource_id, details_redacted, ip_address, created_at) VALUES (?, ?, ?, 'user', ?, ?, ?, ?)")
      .bind(auth.id, auth.admin!.roleName, 'customer.' + body.status, String(targetId), JSON.stringify({ email: updated.email }), request.headers.get('cf-connecting-ip') || '', nowIso).run();

    return json({
      customer: {
        id: Number(updated.id),
        email: String(updated.email),
        fullName: String(updated.full_name),
        accountStatus: String(updated.account_status),
      },
    });
  }

  // GET /api/admin/customers/:id/transactions
  const custTxMatch = method === 'GET' ? path.match(/^\/api\/admin\/customers\/(\d+)\/transactions$/) : null;
  if (custTxMatch) {
    const auth = await requireAdminUser('customers:manage');
    if (auth instanceof Response) return auth;

    const targetId = Number(custTxMatch[1]);
    const rows = await db
      .prepare('SELECT * FROM wallet_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 100')
      .bind(targetId)
      .all<Record<string, unknown>>();
    return json({
      transactions: rows.results.map((t) => ({
        id: Number(t.id),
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
    });
  }

  // POST /api/admin/customers/:id/wallet-adjust
  const adjustMatch = method === 'POST' ? path.match(/^\/api\/admin\/customers\/(\d+)\/wallet-adjust$/) : null;
  if (adjustMatch) {
    const auth = await requireAdminUser('finance:manage');
    if (auth instanceof Response) return auth;

    const targetId = Number(adjustMatch[1]);
    const body = (await request.json().catch(() => ({}))) as {
      mode?: 'credit' | 'debit' | 'set';
      amountNaira?: number;
      reason?: string;
    };
    const mode = body.mode;
    const amountNaira = Number(body.amountNaira);
    const reason = (body.reason || '').trim();
    if ((mode !== 'credit' && mode !== 'debit' && mode !== 'set') || !Number.isFinite(amountNaira) || amountNaira < 0 || amountNaira > 50_000_000) {
      return json({ error: 'Provide a valid adjustment mode and amount (₦0–₦50,000,000).' }, 400);
    }
    if (reason.length < 3) return json({ error: 'Provide a brief reason for this balance update.' }, 400);

    const targetUser = await db.prepare('SELECT id, email FROM users WHERE id = ? LIMIT 1')
      .bind(targetId).first<{ id: number; email: string }>();
    if (!targetUser) return json({ error: 'Account not found.' }, 404);
    await db.prepare("INSERT OR IGNORE INTO wallets (user_id, currency, balance_kobo) VALUES (?, 'NGN', 0)")
      .bind(targetId).run();
    const target = await db
      .prepare('SELECT id AS wallet_id, balance_kobo FROM wallets WHERE user_id = ? LIMIT 1')
      .bind(targetId)
      .first<{ wallet_id: number; balance_kobo: number }>();
    if (!target) return json({ error: 'Account wallet not found.' }, 404);

    const amountKobo = Math.round(amountNaira * 100);
    const before = Number(target.balance_kobo);
    const after = mode === 'credit' ? before + amountKobo : mode === 'debit' ? before - amountKobo : amountKobo;
    if (after < 0) return json({ error: 'Insufficient wallet balance for this debit.' }, 400);

    const delta = after - before;
    const nowIso = new Date().toISOString();
    if (delta !== 0) {
      const ref = generateReference('WAL');
      const txType = delta > 0 ? 'credit' : 'debit';
      await db.batch([
        db
          .prepare('UPDATE wallets SET balance_kobo = ?, version = version + 1, updated_at = ? WHERE id = ? AND balance_kobo = ?')
          .bind(after, nowIso, target.wallet_id, before),
        db
          .prepare(
            `INSERT INTO wallet_transactions
             (wallet_id, user_id, reference, type, category, amount_kobo, balance_before_kobo, balance_after_kobo, status, description, metadata_json, created_at)
             SELECT ?, ?, ?, ?, 'adjustment', ?, ?, ?, 'completed', ?, ?, ? WHERE changes() > 0`,
          )
          .bind(target.wallet_id, targetId, ref, txType, Math.abs(delta), before, after, `Admin balance ${mode} (${reason})`, JSON.stringify({ adjustedByAdminUserId: auth.id, mode, reason }), nowIso),
        db
          .prepare(
            `INSERT INTO audit_logs (actor_user_id, actor_role, action, resource_type, resource_id, details_redacted, ip_address, created_at)
             SELECT ?, ?, 'wallet.admin_adjusted', 'wallet', ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM wallet_transactions WHERE reference = ?)`,
          )
          .bind(auth.id, auth.admin!.roleName, String(targetId), JSON.stringify({ mode, deltaKobo: delta, reason }), request.headers.get('cf-connecting-ip') || '', nowIso, ref),
        db.prepare(`INSERT INTO notifications (user_id, title, message, type, is_read, created_at)
          SELECT ?, ?, ?, ?, 0, ? WHERE EXISTS (SELECT 1 FROM wallet_transactions WHERE reference = ?)`)
          .bind(targetId, delta > 0 ? 'Wallet Credited by Admin' : 'Wallet Adjusted by Admin',
            'Your Verify Plus balance was updated from ₦' + (before / 100).toLocaleString('en-NG', { minimumFractionDigits: 2 }) + ' to ₦' + (after / 100).toLocaleString('en-NG', { minimumFractionDigits: 2 }) + '. Reason: ' + reason,
            delta > 0 ? 'success' : 'warning', nowIso, ref),
      ]);
      const committed = await db.prepare('SELECT id FROM wallet_transactions WHERE reference = ? LIMIT 1').bind(ref).first<{ id: number }>();
      if (!committed) return json({ error: 'Wallet changed during this adjustment. No ledger entry was created; refresh the balance and retry.' }, 409);
    }

    return json({
      success: true,
      balanceKobo: after,
      beforeKobo: before,
      deltaKobo: delta,
      message: `Updated ${targetUser.email} balance to ₦${(after / 100).toLocaleString('en-NG', { minimumFractionDigits: 2 })}.`,
    });
  }

  // GET /api/admin/nin-modifications/pricing
  if (method === 'GET' && path === '/api/admin/nin-modifications/pricing') {
    const auth = await requireAdminUser('pricing:manage');
    if (auth instanceof Response) return auth;
    const row = await db.prepare('SELECT endpoint_mappings_json FROM api_configurations ORDER BY id DESC LIMIT 1').first<{ endpoint_mappings_json: string | null }>();
    const mappings = parseJsonSafe<Record<string, unknown>>(row?.endpoint_mappings_json, {});
    const saved = parseJsonSafe<{ pricesKobo?: Record<string, number>; affidavitAssistanceFeeKobo?: number; updatedAt?: string }>(mappings.__nin_mod_pricing__, {});
    const pricesKobo = { ...NIN_MOD_DEFAULT_PRICING };
    for (const [key, value] of Object.entries(saved.pricesKobo || {})) {
      if (Object.prototype.hasOwnProperty.call(pricesKobo, key) && Number.isInteger(Number(value)) && Number(value) >= 100 && Number(value) <= 100000000) pricesKobo[key] = Number(value);
    }
    const fee = Number(saved.affidavitAssistanceFeeKobo);
    return json({ ok: true, pricing: { pricesKobo, affidavitAssistanceFeeKobo: Number.isInteger(fee) && fee >= 0 && fee <= 50000000 ? fee : 200000, updatedAt: saved.updatedAt || null }, options: NIN_MOD_OPTIONS });
  }

  // PUT /api/admin/nin-modifications/pricing
  if (method === 'PUT' && path === '/api/admin/nin-modifications/pricing') {
    const auth = await requireAdminUser('pricing:manage');
    if (auth instanceof Response) return auth;
    const body = (await request.json().catch(() => ({}))) as { pricesKobo?: Record<string, number>; affidavitAssistanceFeeKobo?: number };
    if (!body.pricesKobo || typeof body.pricesKobo !== 'object' || Array.isArray(body.pricesKobo)) return json({ error: 'Provide valid NIN Modification prices.' }, 400);
    const pricesKobo = { ...NIN_MOD_DEFAULT_PRICING };
    for (const [key, value] of Object.entries(body.pricesKobo)) {
      if (!Object.prototype.hasOwnProperty.call(pricesKobo, key) || !Number.isInteger(value) || value < 100 || value > 100000000) return json({ error: 'Invalid NIN Modification price for ' + key + '.' }, 400);
      pricesKobo[key] = value;
    }
    const fee = body.affidavitAssistanceFeeKobo ?? 200000;
    if (!Number.isInteger(fee) || fee < 0 || fee > 50000000) return json({ error: 'Invalid affidavit assistance fee.' }, 400);
    const row = await db.prepare('SELECT id, endpoint_mappings_json FROM api_configurations ORDER BY id DESC LIMIT 1').first<{ id: number; endpoint_mappings_json: string | null }>();
    if (!row?.id) return json({ error: 'API configuration is not initialized. Save provider settings first.' }, 409);
    const mappings = parseJsonSafe<Record<string, unknown>>(row.endpoint_mappings_json, {});
    const pricing = { pricesKobo, affidavitAssistanceFeeKobo: fee, updatedAt: new Date().toISOString() };
    mappings.__nin_mod_pricing__ = pricing;
    await db.prepare('UPDATE api_configurations SET endpoint_mappings_json = ?, updated_by_admin_id = ?, updated_at = ? WHERE id = ?')
      .bind(JSON.stringify(mappings), auth.admin!.adminId, pricing.updatedAt, row.id).run();
    await db.prepare("INSERT INTO audit_logs (actor_user_id, actor_role, action, resource_type, resource_id, details_redacted, ip_address, created_at) VALUES (?, ?, 'nin_modification.pricing_updated', 'nin_mod_pricing', 'global', ?, ?, ?)")
      .bind(auth.id, auth.admin!.roleName, JSON.stringify({ updatedCount: Object.keys(body.pricesKobo).length, affidavitAssistanceFeeKobo: fee }), request.headers.get('cf-connecting-ip') || '', pricing.updatedAt).run();
    return json({ ok: true, pricing });
  }

  // GET /api/admin/nin-modifications/counts
  if (method === 'GET' && path === '/api/admin/nin-modifications/counts') {
    const auth = await requireAdminUser('verifications:read');
    if (auth instanceof Response) return auth;
    const counts = await db.prepare(`
      SELECT COUNT(*) AS total,
        SUM(CASE WHEN status IN ('pending','needs_reconciliation') THEN 1 ELSE 0 END) AS pending,
        SUM(CASE WHEN status = 'processing' THEN 1 ELSE 0 END) AS processing,
        SUM(CASE WHEN status = 'succeeded' THEN 1 ELSE 0 END) AS successful,
        SUM(CASE WHEN status = 'failed' AND upper(COALESCE(provider_status,'')) = 'REJECTED' THEN 1 ELSE 0 END) AS rejected,
        SUM(CASE WHEN status = 'failed' AND upper(COALESCE(provider_status,'')) <> 'REJECTED' THEN 1 ELSE 0 END) AS failed
      FROM verification_requests vr JOIN verification_services vs ON vs.id = vr.service_id
      WHERE vs.code = 'nin_modification'
        AND NOT EXISTS (SELECT 1 FROM audit_logs al WHERE al.action = 'admin.history_archived' AND al.resource_type = 'verification_request' AND al.resource_id = vr.reference)`).first<Record<string, unknown>>();
    const deleted = await db.prepare("SELECT (SELECT COUNT(*) FROM audit_logs WHERE action = 'nin_modification.deleted' AND resource_type = 'verification_request') + (SELECT COUNT(*) FROM audit_logs al JOIN verification_requests vr ON vr.reference = al.resource_id JOIN verification_services vs ON vs.id = vr.service_id WHERE al.action = 'admin.history_archived' AND al.resource_type = 'verification_request' AND vs.code = 'nin_modification') AS total").first<{ total: number }>();
    return json({ ok: true, counts: {
      total: Number(counts?.total || 0), pending: Number(counts?.pending || 0), processing: Number(counts?.processing || 0),
      successful: Number(counts?.successful || 0), failed: Number(counts?.failed || 0), rejected: Number(counts?.rejected || 0), deleted: Number(deleted?.total || 0),
    } }, 200, { 'Cache-Control': 'no-store, private' });
  }

  // GET /api/admin/nin-modifications — masked NIN modification queue.
  if (method === 'GET' && path === '/api/admin/nin-modifications') {
    const auth = await requireAdminUser('verifications:read');
    if (auth instanceof Response) return auth;
    const q = (url.searchParams.get('q') || '').trim().toLowerCase();
    const statusFilter = (url.searchParams.get('status') || 'all').trim().toLowerCase();
    const modeFilter = (url.searchParams.get('mode') || 'all').trim().toLowerCase();
    const allowedStatuses = ['all','pending','needs_reconciliation','processing','succeeded','failed','rejected'];
    const allowedModes = ['all','standard','dob_gap','attestation','delink_mod','self_unlinking'];
    if (!allowedStatuses.includes(statusFilter) || !allowedModes.includes(modeFilter)) return json({ error: 'Invalid NIN Modification filter.' }, 400);
    const rows = await db.prepare(`
      SELECT vr.id, vr.reference, u.email AS customer_email, u.full_name AS customer_name,
        vr.masked_identifier, vr.slip_type, vr.verification_method, vr.amount_charged_kobo,
        vr.status, vr.provider_status, vr.provider_reference, vr.error_message, vr.created_at, vr.completed_at,
        wt.metadata_json,
        EXISTS (SELECT 1 FROM wallet_transactions refund WHERE refund.idempotency_key = 'admin-refund:' || vr.reference OR refund.idempotency_key = 'ninmod-refund:' || vr.reference) AS is_refunded
      FROM verification_requests vr
      JOIN verification_services vs ON vs.id = vr.service_id
      JOIN users u ON u.id = vr.user_id
      LEFT JOIN wallet_transactions wt ON wt.id = vr.wallet_transaction_id
      WHERE vs.code = 'nin_modification'
        AND NOT EXISTS (SELECT 1 FROM audit_logs al WHERE al.action = 'admin.history_archived' AND al.resource_type = 'verification_request' AND al.resource_id = vr.reference)
      ORDER BY vr.created_at DESC LIMIT 200`).all<Record<string, unknown>>();
    const records = rows.results.map(row => {
      const metadata = parseJsonSafe<Record<string, unknown>>(row.metadata_json, {});
      const meta = metadata.ninMod && typeof metadata.ninMod === 'object' ? metadata.ninMod as Record<string, unknown> : {};
      const serviceKey = String(meta.serviceKey || row.slip_type || '');
      const mode = String(meta.mode || row.verification_method || 'standard');
      const status = String(row.status);
      const providerStatus = String(row.provider_status || '');
      const outcomeLabel = status === 'succeeded' ? 'Successful' : status === 'processing' ? 'Processing' : status === 'failed' ? (providerStatus.toUpperCase() === 'FAILED' ? 'Failed' : 'Rejected') : 'Pending';
      return {
        id: Number(row.id), reference: String(row.reference), customerEmail: String(row.customer_email), customerName: String(row.customer_name),
        maskedNin: String(row.masked_identifier), mode, serviceKey, serviceType: String(meta.serviceLabel || serviceKey || 'NIN Modification'),
        trackingId: String(meta.trackingId || row.provider_reference || ('NMT-' + String(row.reference).replace(/^NT-VER-/, ''))),
        amountChargedKobo: Number(row.amount_charged_kobo || 0), isRefunded: Boolean(Number(row.is_refunded)), status,
        providerStatus: providerStatus || undefined, outcomeLabel, hasAttachments: Boolean(meta.hasAttachments),
        attachmentCount: Number(meta.attachmentCount || 0), hasResultFile: Boolean(meta.hasResultFile),
        resultFileName: meta.resultFileName || null, resultNote: String(meta.resultNote || row.error_message || ''),
        requestAffidavitAssistance: Boolean(meta.requestAffidavitAssistance), createdAt: String(row.created_at),
        completedAt: row.completed_at ? String(row.completed_at) : null,
      };
    }).filter(record => {
      if (modeFilter !== 'all' && record.mode !== modeFilter) return false;
      if (statusFilter === 'rejected' && !(record.status === 'failed' && record.outcomeLabel === 'Rejected')) return false;
      if (statusFilter === 'failed' && !(record.status === 'failed' && record.outcomeLabel === 'Failed')) return false;
      if (statusFilter !== 'all' && statusFilter !== 'failed' && statusFilter !== 'rejected' && record.status !== statusFilter) return false;
      return !q || [record.reference,record.customerEmail,record.customerName,record.serviceType,record.trackingId].some(value => value.toLowerCase().includes(q));
    });
    return json({ ok: true, records }, 200, { 'Cache-Control': 'no-store, private' });
  }

  // PATCH /api/admin/nin-modifications/:reference — admin workflow update with encrypted result-file handling.
  const ninModUpdateMatch = method === 'PATCH' ? path.match(/^\/api\/admin\/nin-modifications\/([^/]+)$/) : null;
  if (ninModUpdateMatch) {
    const auth = await requireAdminUser('verifications:read');
    if (auth instanceof Response) return auth;
    const reference = decodeURIComponent(ninModUpdateMatch[1]).trim();
    const body = (await request.json().catch(() => ({}))) as {
      status?: string; outcome?: string; trackingId?: string; resultNote?: string;
      resultFile?: { fileName?: string; mimeType?: string; dataBase64?: string; fieldLabel?: string };
      refundCustomer?: boolean; confirmStatusChange?: boolean;
    };
    if (!['pending','processing','succeeded','failed'].includes(String(body.status))) return json({ error: 'Choose a valid request status.' }, 400);
    if (body.status === 'failed' && body.outcome !== undefined && !['failed','rejected'].includes(body.outcome)) return json({ error: 'Choose a valid failed outcome.' }, 400);
    const trackingId = body.trackingId === undefined ? undefined : String(body.trackingId).trim();
    const resultNote = body.resultNote === undefined ? undefined : String(body.resultNote).trim();
    if (trackingId !== undefined && trackingId.length > 120) return json({ error: 'Tracking ID is too long.' }, 400);
    if (resultNote !== undefined && resultNote.length > 500) return json({ error: 'Result note must not exceed 500 characters.' }, 400);
    const row = await db.prepare(`
      SELECT vr.id, vr.user_id, vr.wallet_transaction_id, vr.amount_charged_kobo, vr.status, vr.provider_reference,
        vr.error_message, vr.provider_status, wt.metadata_json, res.id AS result_id, res.authorized_data_encrypted,
        res.retention_expires_at, u.email, u.full_name
      FROM verification_requests vr JOIN verification_services vs ON vs.id = vr.service_id
      JOIN users u ON u.id = vr.user_id
      LEFT JOIN wallet_transactions wt ON wt.id = vr.wallet_transaction_id
      LEFT JOIN verification_results res ON res.request_id = vr.id
      WHERE vr.reference = ? AND vs.code = 'nin_modification' LIMIT 1`)
      .bind(reference).first<Record<string, unknown>>();
    if (!row) return json({ error: 'Submission not found.' }, 404);
    if (row.status === 'succeeded' && body.status !== 'succeeded' && body.confirmStatusChange !== true) return json({ error: 'This request is already marked Successful. Confirm explicitly before changing its status.', confirmationRequired: true }, 409);
    if (!row.result_id || !row.authorized_data_encrypted) return json({ error: 'Encrypted NIN Modification request data is unavailable.' }, 409);
    const plaintext = decryptSecretValue(String(row.authorized_data_encrypted), env.ENCRYPTION_KEY);
    const stored = parseJsonSafe<Record<string, unknown> | null>(plaintext, null);
    if (!stored) return json({ error: 'Encrypted NIN Modification data could not be opened.' }, 409);
    if (body.status === 'succeeded' && !(body.resultFile || stored.resultFile) ) {
      return json({ error: 'Upload the completed official result document before marking this request Successful.' }, 400);
    }
    const nextTrackingId = trackingId !== undefined ? trackingId : String(stored.trackingId || row.provider_reference || '');
    if (body.status === 'succeeded' && !nextTrackingId) return json({ error: 'A valid provider or processing tracking ID is required before marking this request Successful.' }, 400);
    const nextNote = resultNote !== undefined ? resultNote : String(stored.resultNote || row.error_message || '');
    let validatedResultFile: Record<string, unknown> | null = null;
    if (body.resultFile) {
      const fileName = String(body.resultFile.fileName || '').replace(/[/\\]/g, '_').replace(/[^a-zA-Z0-9._ -]/g, '').slice(0, 140);
      let mime = String(body.resultFile.mimeType || '').toLowerCase();
      const encoded = String(body.resultFile.dataBase64 || '').replace(/^data:[^,]*;base64,/i, '');
      const allowed = new Set(['application/pdf','image/jpeg','image/png','image/webp','image/gif','image/bmp','image/tiff','image/heic','image/heif']);
      if (!fileName || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded) || encoded.length < 16 || encoded.length > 1300000) return json({ error: 'Upload a supported result document no larger than 900 KB.' }, 400);
      let bytes: Uint8Array;
      try { const binary = atob(encoded); bytes = Uint8Array.from(binary, ch => ch.charCodeAt(0)); } catch { return json({ error: 'Result document encoding is invalid.' }, 400); }
      if (bytes.byteLength > 900 * 1024) return json({ error: 'Result document cannot exceed 900 KB.' }, 400);
      const existingAttachmentBytes = Array.isArray(stored.attachments)
        ? (stored.attachments as Array<Record<string,unknown>>).reduce((sum,file)=>sum+Math.max(0,Number(file.sizeBytes)||0),0)
        : 0;
      if (existingAttachmentBytes + bytes.byteLength > 900 * 1024) {
        return json({ error: 'Supporting documents and the completed result document cannot exceed 900 KB combined in D1.' }, 400);
      }
      if (!mime || mime === 'application/octet-stream') {
        mime = bytes[0]===0x25&&bytes[1]===0x50&&bytes[2]===0x44&&bytes[3]===0x46&&bytes[4]===0x2d ? 'application/pdf'
          : bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff ? 'image/jpeg'
          : bytes[0]===0x89&&bytes[1]===0x50&&bytes[2]===0x4e&&bytes[3]===0x47 ? 'image/png'
          : String.fromCharCode(...bytes.slice(0,6)).startsWith('GIF8') ? 'image/gif'
          : String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP' ? 'image/webp'
          : bytes[0]===0x42&&bytes[1]===0x4d ? 'image/bmp'
          : bytes[0]===0x49&&bytes[1]===0x49&&bytes[2]===0x2a&&bytes[3]===0 ? 'image/tiff'
          : bytes[0]===0x4d&&bytes[1]===0x4d&&bytes[2]===0&&bytes[3]===0x2a ? 'image/tiff'
          : String.fromCharCode(...bytes.slice(4,8))==='ftyp' ? 'image/heic' : '';
      }
      if (!allowed.has(mime)) return json({ error: 'Result document type is not supported.' }, 400);
      const starts = (...sig: number[]) => sig.every((value,index)=>bytes[index]===value);
      const magicValid = mime === 'application/pdf' ? starts(0x25,0x50,0x44,0x46,0x2d)
        : mime === 'image/jpeg' ? starts(0xff,0xd8,0xff)
        : mime === 'image/png' ? starts(0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a)
        : mime === 'image/gif' ? ['GIF87a','GIF89a'].includes(String.fromCharCode(...bytes.slice(0,6)))
        : mime === 'image/webp' ? String.fromCharCode(...bytes.slice(0,4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8,12)) === 'WEBP'
        : mime === 'image/bmp' ? starts(0x42,0x4d)
        : mime === 'image/tiff' ? starts(0x49,0x49,0x2a,0x00) || starts(0x4d,0x4d,0x00,0x2a)
        : mime === 'image/heic' || mime === 'image/heif' ? String.fromCharCode(...bytes.slice(4,8)) === 'ftyp'
        : false;
      if (!magicValid) return json({ error: 'The uploaded file contents do not match the selected document type.' }, 400);
      validatedResultFile = { fieldLabel: 'Result Document', fileName, mimeType: mime, sizeBytes: bytes.byteLength, base64Data: encoded };
    }
    stored.trackingId = nextTrackingId;
    stored.resultNote = nextNote;
    if (validatedResultFile) stored.resultFile = validatedResultFile;
    const metadata = parseJsonSafe<Record<string, unknown>>(row.metadata_json, {});
    const oldMeta = metadata.ninMod && typeof metadata.ninMod === 'object' ? metadata.ninMod as Record<string, unknown> : {};
    const nextMetadata = { ...metadata, ninMod: { ...oldMeta, trackingId: nextTrackingId, resultNote: nextNote,
      hasResultFile: Boolean(stored.resultFile), resultFileName: (stored.resultFile as Record<string, unknown> | null)?.fileName || null } };
    const providerStatus = body.status === 'succeeded' ? 'ADMIN_COMPLETED_WITH_DOCUMENT' : body.status === 'failed' ? (body.outcome === 'failed' ? 'FAILED' : 'REJECTED') : body.status === 'processing' ? 'PROCESSING' : 'PENDING';
    const now = new Date().toISOString();
    await db.batch([
      db.prepare('UPDATE verification_results SET summary_status = ?, authorized_data_encrypted = ? WHERE id = ?')
        .bind(body.status, encryptSecretValue(JSON.stringify(stored), env.ENCRYPTION_KEY), row.result_id),
      db.prepare('UPDATE verification_requests SET status = ?, provider_reference = ?, provider_status = ?, error_message = ?, completed_at = ? WHERE id = ?')
        .bind(body.status, nextTrackingId || null, providerStatus, nextNote || null, (body.status === 'succeeded' || body.status === 'failed') ? now : null, row.id),
      db.prepare('UPDATE wallet_transactions SET metadata_json = ? WHERE id = ?')
        .bind(JSON.stringify(nextMetadata), row.wallet_transaction_id || 0),
    ]);
    let refunded = false;
    const charged = Number(row.amount_charged_kobo || 0);
    if (body.status === 'failed' && body.refundCustomer === true && charged > 0 && row.wallet_transaction_id) {
      const refundKey = 'ninmod-refund:' + reference;
      const prior = await db.prepare('SELECT id FROM wallet_transactions WHERE idempotency_key IN (?, ?) LIMIT 1').bind(refundKey, 'admin-refund:' + reference).first<{ id: number }>();
      if (!prior) {
        await db.prepare("INSERT OR IGNORE INTO wallets (user_id, currency, balance_kobo) VALUES (?, 'NGN', 0)").bind(row.user_id).run();
        const wallet = await db.prepare('SELECT id, balance_kobo, total_spent_kobo FROM wallets WHERE user_id = ? LIMIT 1')
          .bind(row.user_id).first<{ id: number; balance_kobo: number; total_spent_kobo: number }>();
        if (wallet) {
          const before = Number(wallet.balance_kobo); const after = before + charged;
          const refundRef = generateReference('REF');
          const result = await db.batch([
            db.prepare('UPDATE wallets SET balance_kobo = ?, total_spent_kobo = MAX(0, total_spent_kobo - ?), version = version + 1, updated_at = ? WHERE id = ? AND balance_kobo = ? AND NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key IN (?, ?))')
              .bind(after, charged, now, wallet.id, before, refundKey, 'admin-refund:' + reference),
            db.prepare(`INSERT INTO wallet_transactions (wallet_id,user_id,reference,idempotency_key,type,category,amount_kobo,balance_before_kobo,balance_after_kobo,status,description,metadata_json,created_at)
              SELECT ?,?,?,?,'refund','refund',?,?,?,'completed',?,?,? WHERE changes() > 0`)
              .bind(wallet.id, row.user_id, refundRef, refundKey, charged, before, after, 'Refund for NIN Modification (' + reference + ')', JSON.stringify({ adjustedByAdminUserId: auth.id, verificationReference: reference }), now),
            db.prepare(`INSERT INTO notifications (user_id,title,message,type,is_read,created_at)
              SELECT ?,'Refund Issued',?,'success',0,? WHERE EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)`)
              .bind(row.user_id, '₦' + (charged/100).toLocaleString('en-NG',{minimumFractionDigits:2}) + ' has been refunded for reference ' + reference + '.', now, refundKey),
          ]);
          refunded = Number(result[0]?.meta.changes || 0) === 1 && Number(result[1]?.meta.changes || 0) === 1;
        }
      }
    }
    const statusLabel = body.status === 'succeeded' ? 'Successful' : body.status === 'processing' ? 'Processing' : body.status === 'failed' ? (providerStatus === 'FAILED' ? 'Failed' : 'Rejected') : 'Pending';
    await db.prepare('INSERT INTO notifications (user_id,title,message,type,is_read,created_at) VALUES (?,?,?,?,0,?)')
      .bind(row.user_id, 'Modification Update: ' + statusLabel,
        'NIN Modification (' + reference + ') is now ' + statusLabel + '.' + (nextTrackingId ? ' Tracking ID: ' + nextTrackingId + '.' : '') + (nextNote ? ' Note: ' + nextNote : '') + (refunded ? ' Your wallet refund has been issued.' : ''),
        body.status === 'succeeded' ? 'success' : body.status === 'failed' ? 'warning' : 'info', now).run();
    await db.prepare("INSERT INTO audit_logs (actor_user_id,actor_role,action,resource_type,resource_id,details_redacted,ip_address,created_at) VALUES (?,?,'nin_modification.updated','verification_request',?,?,?,?)")
      .bind(auth.id, auth.admin!.roleName, reference, JSON.stringify({ status: body.status, providerStatus, hasTrackingId: Boolean(nextTrackingId), uploadedResultFile: Boolean(validatedResultFile), refunded }), request.headers.get('cf-connecting-ip') || '', now).run();
    return json({ ok: true, refunded, status: body.status, providerStatus, outcomeLabel: statusLabel, message: 'Updated ' + reference + ' to ' + statusLabel + (refunded ? ' and refunded customer wallet.' : '.') });
  }

  // GET /api/admin/nin-modifications/:reference/files/:fileIndex and /result-file
  const ninModFileMatch = method === 'GET' ? path.match(/^\/api\/admin\/nin-modifications\/([^/]+)\/(files\/(\d+)|result-file)$/) : null;
  if (ninModFileMatch) {
    const auth = await requireAdminUser('verifications:read');
    if (auth instanceof Response) return auth;
    const reference = decodeURIComponent(ninModFileMatch[1]).trim();
    const row = await db.prepare(`
      SELECT res.authorized_data_encrypted, res.retention_expires_at
      FROM verification_requests vr
      JOIN verification_services vs ON vs.id = vr.service_id
      JOIN verification_results res ON res.request_id = vr.id
      WHERE vr.reference = ? AND vs.code = 'nin_modification' LIMIT 1`)
      .bind(reference).first<{ authorized_data_encrypted: string; retention_expires_at: string }>();
    if (!row) return json({ error: 'Document not found.' }, 404);
    if (!row.retention_expires_at || Date.parse(row.retention_expires_at) <= Date.now()) return json({ error: 'The document retention period has expired.' }, 410);
    const plaintext = decryptSecretValue(row.authorized_data_encrypted, env.ENCRYPTION_KEY);
    const stored = parseJsonSafe<Record<string, unknown> | null>(plaintext, null);
    if (!stored) return json({ error: 'Stored document could not be opened.' }, 410);
    const file = ninModFileMatch[2] === 'result-file'
      ? stored.resultFile as Record<string, unknown> | null
      : (Array.isArray(stored.attachments) ? stored.attachments[Number(ninModFileMatch[3])] as Record<string, unknown> | undefined : undefined);
    if (!file || typeof file.base64Data !== 'string' || typeof file.mimeType !== 'string' || typeof file.fileName !== 'string') return json({ error: 'Document not found.' }, 404);
    const mime = file.mimeType.toLowerCase();
    const allowed = new Set(['application/pdf','image/jpeg','image/png','image/webp','image/gif','image/bmp','image/tiff','image/heic','image/heif']);
    if (!allowed.has(mime)) return json({ error: 'Unsupported document type.' }, 415);
    const encoded = file.base64Data.replace(/^data:[^,]*;base64,/i, '');
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded) || encoded.length > 12000000) return json({ error: 'Stored document data is invalid.' }, 410);
    let bytes: Uint8Array;
    try { const binary = atob(encoded); bytes = Uint8Array.from(binary, ch => ch.charCodeAt(0)); } catch { return json({ error: 'Stored document data is invalid.' }, 410); }
    if (bytes.byteLength > 900 * 1024) return json({ error: 'Stored document exceeds the permitted size.' }, 413);
    const safeName = file.fileName.replace(/[^a-zA-Z0-9._ -]/g, '_').replace(/["\r\n]/g, '').slice(0, 140) || 'document';
    const inline = url.searchParams.get('inline') === '1' && ['application/pdf','image/jpeg','image/png','image/webp','image/gif','image/bmp'].includes(mime);
    const bodyBytes = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    return new Response(bodyBytes, { status: 200, headers: {
      'Content-Type': mime, 'Content-Disposition': (inline ? 'inline' : 'attachment') + '; filename="' + safeName + '"',
      'Content-Length': String(bytes.byteLength), 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
    }});
  }

  // GET /api/admin/nin-modifications/:reference — detail includes full fields only for authorized administrators.
  const ninModDetailMatch = method === 'GET' ? path.match(/^\/api\/admin\/nin-modifications\/([^/]+)$/) : null;
  if (ninModDetailMatch) {
    const auth = await requireAdminUser('verifications:read');
    if (auth instanceof Response) return auth;
    const reference = decodeURIComponent(ninModDetailMatch[1]).trim();
    const row = await db.prepare(`
      SELECT vr.id, vr.reference, vr.masked_identifier, vr.slip_type, vr.verification_method, vr.amount_charged_kobo,
        vr.status, vr.provider_status, vr.provider_reference, vr.error_message, vr.created_at, vr.completed_at,
        u.email AS customer_email, u.full_name AS customer_name, wt.metadata_json, res.authorized_data_encrypted, res.retention_expires_at,
        EXISTS (SELECT 1 FROM wallet_transactions refund WHERE refund.idempotency_key = 'admin-refund:' || vr.reference OR refund.idempotency_key = 'ninmod-refund:' || vr.reference) AS is_refunded
      FROM verification_requests vr
      JOIN verification_services vs ON vs.id = vr.service_id
      JOIN users u ON u.id = vr.user_id
      LEFT JOIN wallet_transactions wt ON wt.id = vr.wallet_transaction_id
      LEFT JOIN verification_results res ON res.request_id = vr.id
      WHERE vr.reference = ? AND vs.code = 'nin_modification' LIMIT 1`)
      .bind(reference).first<Record<string, unknown>>();
    if (!row) return json({ error: 'Submission not found.' }, 404);
    const metadata = parseJsonSafe<Record<string, unknown>>(row.metadata_json, {});
    const meta = metadata.ninMod && typeof metadata.ninMod === 'object' ? metadata.ninMod as Record<string, unknown> : {};
    const plaintext = row.authorized_data_encrypted ? decryptSecretValue(String(row.authorized_data_encrypted), env.ENCRYPTION_KEY) : null;
    const stored = parseJsonSafe<Record<string, unknown> | null>(plaintext, null);
    const retained = Boolean(row.retention_expires_at && Date.parse(String(row.retention_expires_at)) > Date.now());
    const attachments = retained && Array.isArray(stored?.attachments) ? stored!.attachments as Array<Record<string, unknown>> : [];
    const resultFile = retained && stored?.resultFile && typeof stored.resultFile === 'object' ? stored.resultFile as Record<string, unknown> : null;
    const status = String(row.status); const providerStatus = String(row.provider_status || '');
    const outcomeLabel = status === 'succeeded' ? 'Successful' : status === 'processing' ? 'Processing' : status === 'failed' ? (providerStatus.toUpperCase() === 'FAILED' ? 'Failed' : 'Rejected') : 'Pending';
    const serviceKey = String(meta.serviceKey || row.slip_type || '');
    return json({ ok: true, record: {
      id: Number(row.id), reference: String(row.reference), customerEmail: String(row.customer_email), customerName: String(row.customer_name),
      maskedNin: String(row.masked_identifier), nin: String(stored?.nin || row.masked_identifier),
      mode: String(meta.mode || row.verification_method || 'standard'), serviceKey,
      serviceType: String(meta.serviceLabel || stored?.serviceLabel || serviceKey || 'NIN Modification'),
      trackingId: String(meta.trackingId || row.provider_reference || ''), amountChargedKobo: Number(row.amount_charged_kobo || 0),
      isRefunded: Boolean(Number(row.is_refunded)), status, providerStatus: providerStatus || undefined, outcomeLabel,
      hasAttachments: attachments.length > 0, attachmentCount: attachments.length,
      hasResultFile: Boolean(resultFile), resultFileName: resultFile?.fileName ? String(resultFile.fileName) : null,
      resultNote: String(meta.resultNote || stored?.resultNote || row.error_message || ''),
      requestAffidavitAssistance: Boolean(meta.requestAffidavitAssistance || stored?.requestAffidavitAssistance),
      fields: stored?.fields && typeof stored.fields === 'object' ? stored.fields : {},
      attachments: attachments.map((file,index)=>({ index, fieldLabel: String(file.fieldLabel || 'Supporting Document'), fileName: String(file.fileName || 'document'), mimeType: String(file.mimeType || 'application/octet-stream'), sizeBytes: Number(file.sizeBytes || 0) })),
      resultFileMime: resultFile?.mimeType ? String(resultFile.mimeType) : null,
      resultFileSizeBytes: Number(resultFile?.sizeBytes || 0) || null,
      createdAt: String(row.created_at), completedAt: row.completed_at ? String(row.completed_at) : null,
    } }, 200, { 'Cache-Control': 'no-store, private' });
  }

  // POST /api/admin/nin-modifications/:reference/delete — remove the request and encrypted attachments, never refund automatically.
  const deleteNinModMatch = method === 'POST' ? path.match(/^\/api\/admin\/nin-modifications\/([^/]+)\/delete$/) : null;
  if (deleteNinModMatch) {
    const auth = await requireAdminUser('verifications:read');
    if (auth instanceof Response) return auth;
    const reference = decodeURIComponent(deleteNinModMatch[1]).trim();
    if (!reference || reference.length > 100) return json({ error: 'Invalid request reference.' }, 400);
    const row = await db.prepare("SELECT vr.id, vr.reference, vr.user_id FROM verification_requests vr JOIN verification_services vs ON vs.id = vr.service_id WHERE vr.reference = ? AND vs.code = 'nin_modification' LIMIT 1").bind(reference).first<{ id: number; reference: string; user_id: number }>();
    if (!row) return json({ error: 'NIN Modification request was not found or was already deleted.' }, 404);
    const now = new Date().toISOString();
    // Hide from normal history without destroying the request or encrypted attachments.
    // Financial ledger entries and files must remain available for audit/reconciliation.
    await db.prepare("INSERT INTO audit_logs (actor_user_id, actor_role, action, resource_type, resource_id, details_redacted, ip_address, created_at) SELECT ?, ?, 'admin.history_archived', 'verification_request', ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM audit_logs WHERE action = 'admin.history_archived' AND resource_type = 'verification_request' AND resource_id = ?)")
      .bind(auth.id, auth.admin!.roleName, row.reference, JSON.stringify({ archived: true, encryptedDocumentsPreserved: true, refundIssued: false }), request.headers.get('cf-connecting-ip') || '', now, row.reference).run();
    return json({ ok: true, archived: true, filesPreserved: true, refundIssued: false, message: 'NIN Modification history was hidden from normal lists. Encrypted files and financial records were preserved for audit; no refund was issued.' });
  }

  // POST /api/admin/verifications/:reference/resolve — approve only provider-confirmed success; never manually invent a result.
  const resolveVerificationMatch = method === 'POST' ? path.match(/^\/api\/admin\/verifications\/([^/]+)\/resolve$/) : null;
  if (resolveVerificationMatch) {
    const auth = await requireAdminUser('verifications:read');
    if (auth instanceof Response) return auth;
    const reference = decodeURIComponent(resolveVerificationMatch[1]).trim();
    const body = (await request.json().catch(() => ({}))) as { action?: string; note?: string };
    if (body.action !== 'approve') return json({ error: 'Manual failure is disabled. Only the provider can confirm a failed verification; use Check Status for unresolved requests.' }, 409);
    const row = await db.prepare('SELECT id, user_id, reference, status, provider_status, idempotency_key, amount_due_kobo, wallet_transaction_id FROM verification_requests WHERE reference = ? LIMIT 1').bind(reference).first<{ id: number; user_id: number; reference: string; status: string; provider_status: string | null; idempotency_key: string | null; amount_due_kobo: number; wallet_transaction_id: number | null }>();
    if (!row) return json({ error: 'Verification request not found.' }, 404);
    if (row.status === 'succeeded') return json({ error: 'This verification is already completed.' }, 409);
    if (row.status !== 'needs_reconciliation' || row.provider_status !== 'VERIFIED_AWAITING_SETTLEMENT' || !row.idempotency_key || row.wallet_transaction_id) return json({ error: 'Provider success has not been confirmed for settlement. No wallet charge was made.' }, 409);
    const result = await db.prepare('SELECT authorized_data_encrypted FROM verification_results WHERE request_id = ? AND user_id = ? LIMIT 1').bind(row.id, row.user_id).first<{ authorized_data_encrypted: string }>();
    const decrypted = result?.authorized_data_encrypted ? decryptSecretValue(result.authorized_data_encrypted, env.ENCRYPTION_KEY) : null;
    let resultData: Record<string, unknown> = {}; try { resultData = decrypted ? JSON.parse(decrypted) as Record<string, unknown> : {}; } catch { resultData = {}; }
    const amount = Number(resultData.__settlementAmountKobo || row.amount_due_kobo || 0);
    if (!decrypted || resultData.verificationStatus !== 'VERIFIED' || !Number.isSafeInteger(amount) || amount <= 0 || amount !== Number(row.amount_due_kobo)) return json({ error: 'A valid encrypted provider-confirmed result and original price snapshot are required. No wallet charge was made.' }, 409);
    const wallet = await db.prepare('SELECT id, balance_kobo FROM wallets WHERE user_id = ? LIMIT 1').bind(row.user_id).first<{ id: number; balance_kobo: number }>();
    if (!wallet) return json({ error: 'Customer wallet was not found. No charge was made.' }, 404);
    if (Number(wallet.balance_kobo) < amount) return json({ error: 'Customer wallet has insufficient funds. No charge was made; the customer must fund the wallet before settlement.' }, 409);
    const ledgerKey = 'debit:' + row.idempotency_key; const now = new Date().toISOString();
    const batch = await db.batch([
      db.prepare("UPDATE wallets SET balance_kobo = balance_kobo - ?, total_spent_kobo = total_spent_kobo + ?, version = version + 1, updated_at = ? WHERE id = ? AND balance_kobo >= ? AND EXISTS (SELECT 1 FROM verification_requests WHERE id = ? AND user_id = ? AND status = 'needs_reconciliation' AND provider_status = 'VERIFIED_AWAITING_SETTLEMENT' AND wallet_transaction_id IS NULL) AND NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)").bind(amount, amount, now, wallet.id, amount, row.id, row.user_id, ledgerKey),
      db.prepare("INSERT INTO wallet_transactions (wallet_id, user_id, reference, idempotency_key, type, category, amount_kobo, balance_before_kobo, balance_after_kobo, status, description, metadata_json, created_at) SELECT ?, ?, ?, ?, 'debit', 'verification', ?, balance_kobo + ?, balance_kobo, 'completed', ?, ?, ? FROM wallets WHERE id = ? AND changes() > 0").bind(wallet.id, row.user_id, generateReference('WAL'), ledgerKey, amount, amount, 'Admin-approved provider verification (' + reference + ')', JSON.stringify({ verificationReference: reference, approvedByAdminUserId: auth.id }), now, wallet.id),
      db.prepare("UPDATE verification_requests SET wallet_transaction_id = (SELECT id FROM wallet_transactions WHERE idempotency_key = ?), status = 'succeeded', amount_charged_kobo = ?, error_code = NULL, error_message = NULL, completed_at = ? WHERE id = ? AND status = 'needs_reconciliation' AND provider_status = 'VERIFIED_AWAITING_SETTLEMENT' AND EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)").bind(ledgerKey, amount, now, row.id, ledgerKey),
      db.prepare("INSERT INTO notifications (user_id, title, message, type, is_read, created_at) SELECT ?, 'Verification completed', ?, 'success', 0, ? WHERE EXISTS (SELECT 1 FROM verification_requests WHERE id = ? AND status = 'succeeded')").bind(row.user_id, 'Your verification request (' + reference + ') was completed after provider success was confirmed.', now, row.id),
      db.prepare("INSERT INTO audit_logs (actor_user_id, actor_role, action, resource_type, resource_id, details_redacted, ip_address, created_at) SELECT ?, ?, 'verification.admin_settled', 'verification_request', ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM verification_requests WHERE id = ? AND status = 'succeeded')").bind(auth.id, auth.admin!.roleName, reference, JSON.stringify({ amountKobo: amount, providerStatus: row.provider_status }), request.headers.get('cf-connecting-ip') || '', now, row.id),
    ]);
    if (Number(batch[0]?.meta.changes || 0) !== 1 || Number(batch[1]?.meta.changes || 0) !== 1 || Number(batch[2]?.meta.changes || 0) !== 1) return json({ error: 'Provider success is confirmed, but settlement did not complete. The request remains eligible for a safe status retry; do not resubmit it.' }, 409);
    return json({ ok: true, message: 'Provider-confirmed verification settled successfully.', amountChargedKobo: amount });
  }

  // Permanently remove identity-verification history on explicit admin confirmation.
  // Keep a minimal redacted audit tombstone and all wallet/payment ledger rows intact.
  // Financial history entries remain hide-only so balances and payment evidence cannot be destroyed.
  if (method === 'POST' && path === '/api/admin/history/archive') {
    const body = (await request.json().catch(() => ({}))) as { resourceType?: string; reference?: string };
    const resourceType = String(body.resourceType || '').trim();
    const reference = String(body.reference || '').trim();
    if (!reference || reference.length > 120 || !/^[A-Za-z0-9_.:-]+$/.test(reference)) return json({ error: 'A valid history reference is required.' }, 400);
    if (!['verification_request', 'payment_transaction', 'wallet_transaction'].includes(resourceType)) return json({ error: 'This history type cannot be deleted through this action.' }, 400);
    const permission = resourceType === 'verification_request' ? 'verifications:read' : 'finance:manage';
    const auth = await requireAdminUser(permission);
    if (auth instanceof Response) return auth;
    const now = new Date().toISOString();
    if (resourceType === 'verification_request') {
      const row = await db.prepare('SELECT id, reference, status, provider_status, provider_reference, amount_charged_kobo, amount_due_kobo, wallet_transaction_id FROM verification_requests WHERE reference = ? LIMIT 1')
        .bind(reference).first<{ id: number; reference: string; status: string; provider_status: string | null; provider_reference: string | null; amount_charged_kobo: number; amount_due_kobo: number; wallet_transaction_id: number | null }>();
      if (!row) return json({ error: 'History record not found.' }, 404);
      const details = JSON.stringify({
        permanentlyDeleted: true,
        reference: row.reference,
        previousStatus: row.status,
        providerStatus: row.provider_status,
        providerReference: row.provider_reference,
        amountChargedKobo: Number(row.amount_charged_kobo || 0),
        amountDueKobo: Number(row.amount_due_kobo || 0),
        walletTransactionId: row.wallet_transaction_id,
        financialLedgerPreserved: true,
        providerRefundOrCancellationClaimed: false,
      });
      const result = await db.batch([
        db.prepare("INSERT INTO audit_logs (actor_user_id, actor_role, action, resource_type, resource_id, details_redacted, ip_address, created_at) VALUES (?, ?, 'admin.history_permanently_deleted', 'verification_request', ?, ?, ?, ?)")
          .bind(auth.id, auth.admin!.roleName, reference, details, request.headers.get('cf-connecting-ip') || '', now),
        db.prepare('DELETE FROM verification_requests WHERE id = ? AND reference = ?').bind(row.id, reference),
      ]);
      if (Number(result?.[1]?.meta.changes || 0) !== 1) return json({ error: 'The history record changed before deletion. Refresh and try again.' }, 409);
      return json({ ok: true, permanentlyDeleted: true, financialRecordsPreserved: true, message: 'Verification history permanently deleted from active records. The wallet/payment ledger and a minimal redacted audit record remain unchanged; no refund or provider cancellation was performed.' });
    }
    let exists: { reference: string } | null = null;
    if (resourceType === 'payment_transaction') {
      exists = await db.prepare('SELECT reference FROM payment_transactions WHERE reference = ? LIMIT 1').bind(reference).first<{ reference: string }>();
    } else {
      exists = await db.prepare('SELECT reference FROM wallet_transactions WHERE reference = ? LIMIT 1').bind(reference).first<{ reference: string }>();
    }
    if (!exists) return json({ error: 'History record not found.' }, 404);
    const details = JSON.stringify({ archived: true, underlyingRecordPreserved: true, reference });
    const statements = [
      db.prepare("INSERT INTO audit_logs (actor_user_id, actor_role, action, resource_type, resource_id, details_redacted, ip_address, created_at) SELECT ?, ?, 'admin.history_archived', ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM audit_logs WHERE action = 'admin.history_archived' AND resource_type = ? AND resource_id = ?)")
        .bind(auth.id, auth.admin!.roleName, resourceType, reference, details, request.headers.get('cf-connecting-ip') || '', now, resourceType, reference),
    ];
    if (resourceType === 'payment_transaction') {
      statements.push(db.prepare("INSERT INTO audit_logs (actor_user_id, actor_role, action, resource_type, resource_id, details_redacted, ip_address, created_at) SELECT ?, ?, 'admin.history_archived', 'wallet_transaction', wt.reference, ?, ?, ? FROM wallet_transactions wt WHERE wt.idempotency_key = ? AND NOT EXISTS (SELECT 1 FROM audit_logs al WHERE al.action = 'admin.history_archived' AND al.resource_type = 'wallet_transaction' AND al.resource_id = wt.reference)")
        .bind(auth.id, auth.admin!.roleName, JSON.stringify({ archived: true, underlyingRecordPreserved: true, linkedPaymentReference: reference }), request.headers.get('cf-connecting-ip') || '', now, 'credit:' + reference));
    }
    await db.batch(statements);
    return json({ ok: true, archived: true, financialRecordsPreserved: true, message: 'Financial history hidden from normal lists. The underlying transaction and audit trail were preserved; no wallet balance was changed.' });
  }

  // Dedicated manual NIN Validation queue. This remains an internal VerifyPlus workflow and is never sent to an external provider.
  if (method === 'GET' && path === '/api/admin/nin-validation') {
    const auth = await requireAdminUser('verifications:read');
    if (auth instanceof Response) return auth;
    const rows = await db.prepare(`
      SELECT vr.id, vr.reference, vr.user_id, vr.masked_identifier, vr.status, vr.amount_due_kobo,
             vr.amount_charged_kobo, vr.created_at, vr.completed_at, u.email AS customer_email,
             res.authorized_data_encrypted
      FROM verification_requests vr
      JOIN verification_services vs ON vs.id = vr.service_id
      JOIN users u ON u.id = vr.user_id
      LEFT JOIN verification_results res ON res.request_id = vr.id
      WHERE vs.code = 'nin_validation'
      ORDER BY CASE vr.status WHEN 'pending' THEN 0 WHEN 'processing' THEN 1 ELSE 2 END, vr.created_at ASC
      LIMIT 200`).all<Record<string, unknown>>();
    const requests = rows.results.map(row => {
      const decrypted = row.authorized_data_encrypted ? decryptSecretValue(String(row.authorized_data_encrypted), env.ENCRYPTION_KEY) : null;
      let data: Record<string, unknown> = {};
      try { data = decrypted ? JSON.parse(decrypted) as Record<string, unknown> : {}; } catch { data = {}; }
      return {
        reference: String(row.reference), customerEmail: String(row.customer_email),
        maskedNin: String(row.masked_identifier), nin: String(data.nin || ''),
        validationType: String(data.validationType || ''), status: String(row.status),
        amountKobo: Number(row.amount_charged_kobo || row.amount_due_kobo),
        adminNote: String(data.adminNote || ''), resultStatus: String(data.resultStatus || ''),
        customerResult: String(data.customerResult || ''), createdAt: String(row.created_at),
        completedAt: row.completed_at ? String(row.completed_at) : null,
      };
    });
    return json({ ok: true, requests });
  }

  const manualNinMatch = method === 'PATCH' && path.startsWith('/api/admin/nin-validation/') ? path.slice('/api/admin/nin-validation/'.length) : null;
  if (manualNinMatch) {
    const auth = await requireAdminUser('verifications:read');
    if (auth instanceof Response) return auth;
    const reference = decodeURIComponent(manualNinMatch).trim();
    const body = await request.json().catch(() => ({})) as { status?: string; adminNote?: string; resultStatus?: string; customerResult?: string };
    if (!['processing', 'succeeded', 'failed', 'needs_reconciliation'].includes(String(body.status))) return json({ error: 'Select a valid manual request status.' }, 400);
    const row = await db.prepare(`
      SELECT vr.id, vr.user_id, vr.status, vr.amount_charged_kobo, vr.wallet_transaction_id,
             vr.reference, res.authorized_data_encrypted
      FROM verification_requests vr
      JOIN verification_services vs ON vs.id = vr.service_id
      LEFT JOIN verification_results res ON res.request_id = vr.id
      WHERE vr.reference = ? AND vs.code = 'nin_validation' LIMIT 1`)
      .bind(reference).first<Record<string, unknown>>();
    if (!row || !row.authorized_data_encrypted) return json({ error: 'Manual NIN Validation request not found.' }, 404);
    const plaintext = decryptSecretValue(String(row.authorized_data_encrypted), env.ENCRYPTION_KEY);
    let stored: Record<string, unknown> = {};
    try { stored = plaintext ? JSON.parse(plaintext) as Record<string, unknown> : {}; } catch { return json({ error: 'Encrypted request details could not be opened.' }, 409); }
    if (!stored.nin || !stored.validationType) return json({ error: 'Encrypted request details are incomplete.' }, 409);
    const status = String(body.status);
    if (['succeeded', 'failed'].includes(String(row.status)) && String(row.status) !== status) return json({ error: 'This request already has a final outcome. Contact a senior administrator before attempting to reopen it.' }, 409);
    const adminNote = body.adminNote === undefined ? String(stored.adminNote || '') : String(body.adminNote).trim().slice(0, 500);
    const resultStatus = body.resultStatus === undefined ? String(stored.resultStatus || '') : String(body.resultStatus);
    const customerResult = body.customerResult === undefined ? String(stored.customerResult || '') : String(body.customerResult).trim().slice(0, 1500);
    if (status === 'succeeded' && (!['valid', 'invalid', 'not_found'].includes(resultStatus) || !customerResult)) return json({ error: 'Enter the final validation outcome and a customer-facing result before completing this request.' }, 400);
    if (status === 'failed' && Number(row.amount_charged_kobo) <= 0) return json({ error: 'This request has no recorded charge to refund. Contact support before closing it.' }, 409);
    const updated = { ...stored, adminNote, resultStatus, customerResult, updatedAt: new Date().toISOString() };
    const encrypted = encryptSecretValue(JSON.stringify(updated), env.ENCRYPTION_KEY);
    if (!encrypted) return json({ error: 'Could not securely save the updated request.' }, 503);
    if (status === 'failed' && String(row.status) !== 'failed') {
      const charged = Number(row.amount_charged_kobo);
      const wallet = await db.prepare('SELECT id, balance_kobo, total_spent_kobo FROM wallets WHERE user_id = ? LIMIT 1').bind(Number(row.user_id))
        .first<{ id: number; balance_kobo: number; total_spent_kobo: number }>();
      if (!wallet) return json({ error: 'Customer wallet not found. The request was not marked failed.' }, 409);
      const now = new Date().toISOString();
      const refundKey = 'nin-validation-refund:' + reference;
      const before = Number(wallet.balance_kobo), after = before + charged;
      const refund = await db.batch([
        db.prepare('UPDATE wallets SET balance_kobo = ?, total_spent_kobo = MAX(0, total_spent_kobo - ?), version = version + 1, updated_at = ? WHERE id = ? AND balance_kobo = ? AND NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)')
          .bind(after, charged, now, wallet.id, before, refundKey),
        db.prepare(`INSERT INTO wallet_transactions (wallet_id,user_id,reference,idempotency_key,type,category,amount_kobo,balance_before_kobo,balance_after_kobo,status,description,metadata_json,created_at)
          SELECT ?,?,?,?,'refund','refund',?,?,?,'completed',?,?,? WHERE changes() > 0`)
          .bind(wallet.id, Number(row.user_id), generateReference('REF'), refundKey, charged, before, after, 'Refund for NIN Validation (' + reference + ')', JSON.stringify({ adjustedByAdminUserId: auth.id, verificationReference: reference }), now),
        db.prepare("UPDATE verification_requests SET status = 'failed', provider_status = 'ADMIN_REJECTED_REFUNDED', completed_at = ? WHERE id = ? AND status <> 'failed' AND EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)")
          .bind(now, Number(row.id), refundKey),
      ]);
      if (Number(refund[0]?.meta.changes || 0) !== 1 || Number(refund[1]?.meta.changes || 0) !== 1 || Number(refund[2]?.meta.changes || 0) !== 1) return json({ error: 'Refund did not complete safely. The request status was not changed; refresh and retry.' }, 409);
    }
    const now = new Date().toISOString();
    const providerStatus = status === 'succeeded' ? 'MANUAL_RESULT_READY' : status === 'processing' ? 'ADMIN_PROCESSING' : status === 'failed' ? 'ADMIN_REJECTED_REFUNDED' : 'ADMIN_ATTENTION_REQUIRED';
    await db.batch([
      db.prepare('UPDATE verification_results SET authorized_data_encrypted = ?, summary_status = ? WHERE request_id = ? AND user_id = ?')
        .bind(encrypted, status === 'succeeded' ? resultStatus.toUpperCase() : status.toUpperCase(), Number(row.id), Number(row.user_id)),
      db.prepare('UPDATE verification_requests SET status = ?, provider_status = ?, error_message = ?, completed_at = ? WHERE id = ? AND reference = ?')
        .bind(status, providerStatus, adminNote || null, status === 'succeeded' || status === 'failed' ? now : null, Number(row.id), reference),
      db.prepare('INSERT INTO notifications (user_id,title,message,type,is_read,created_at) VALUES (?,?,?,?,0,?)')
        .bind(Number(row.user_id), 'NIN Validation update', status === 'succeeded' ? 'Your NIN Validation result is ready (' + reference + ').' : status === 'failed' ? 'Your NIN Validation request was closed and the wallet payment was refunded (' + reference + ').' : status === 'processing' ? 'Your NIN Validation request is being processed (' + reference + ').' : 'Your NIN Validation request needs further review (' + reference + ').', status === 'succeeded' ? 'success' : status === 'failed' ? 'warning' : 'info', now),
      db.prepare("INSERT INTO audit_logs (actor_user_id,actor_role,action,resource_type,resource_id,details_redacted,ip_address,created_at) VALUES (?,?, 'nin_validation.admin_updated','verification_request',?,?,?,?)")
        .bind(auth.id, auth.admin!.roleName, reference, JSON.stringify({ status, resultStatus, hasCustomerResult: Boolean(customerResult), refunded: status === 'failed' }), request.headers.get('cf-connecting-ip') || '', now),
    ]);
    return json({ ok: true, reference, status, refunded: status === 'failed', message: 'NIN Validation request updated.' });
  }

  // GET /api/admin/verifications
  if (method === 'GET' && path === '/api/admin/verifications') {
    const auth = await requireAdminUser('verifications:read');
    if (auth instanceof Response) return auth;

    const q = (url.searchParams.get('q') || '').trim().toLowerCase();
    const category = (url.searchParams.get('category') || 'ALL').trim().toUpperCase();
    const status = (url.searchParams.get('status') || 'all').trim().toLowerCase();
    if (!['ALL', 'NIN', 'BVN', 'CAC', 'OTHER'].includes(category) || !['all', 'pending', 'processing', 'needs_reconciliation', 'succeeded', 'failed'].includes(status)) return json({ error: 'Invalid verification filter.' }, 400);
    const rows = await db
      .prepare(
        `SELECT vr.id, vr.reference, u.email AS customer_email, vs.name AS service_name, vs.category AS service_category,
                vr.masked_identifier, vr.status, vr.environment, vr.amount_charged_kobo, vr.provider_status, vr.created_at
         FROM verification_requests vr
         JOIN users u ON u.id = vr.user_id
         JOIN verification_services vs ON vs.id = vr.service_id
         WHERE vr.status = 'needs_reconciliation'
            OR NOT EXISTS (SELECT 1 FROM audit_logs al WHERE al.action = 'admin.history_archived' AND al.resource_type = 'verification_request' AND al.resource_id = vr.reference)
         ORDER BY CASE WHEN vr.status = 'needs_reconciliation' THEN 0 ELSE 1 END, vr.created_at DESC LIMIT 200`,
      )
      .all<Record<string, unknown>>();

    return json({
      verifications: rows.results.filter(r => (!q || String(r.reference).toLowerCase().includes(q) || String(r.customer_email).toLowerCase().includes(q)) && (category === 'ALL' || String(r.service_category) === category) && (status === 'all' || (status === 'pending' ? ['pending', 'processing', 'needs_reconciliation'].includes(String(r.status)) : String(r.status) === status))).map((r) => ({
        id: Number(r.id),
        reference: String(r.reference),
        customerEmail: String(r.customer_email),
        serviceName: String(r.service_name),
        serviceCategory: String(r.service_category),
        maskedIdentifier: String(r.masked_identifier),
        status: String(r.status),
        environment: String(r.environment),
        amountChargedKobo: Number(r.amount_charged_kobo),
        providerStatus: r.provider_status ? String(r.provider_status) : null,
        createdAt: String(r.created_at),
      })),
    });
  }

  // Megadata4u Virtual Purchases administration. Pricing and alert preferences are stored in reserved endpoint-mapping keys.
  if (path.startsWith('/api/admin/megadata4u/')) {
    const isPricing = path === '/api/admin/megadata4u/pricing';
    const isVtuOrders = path === '/api/admin/megadata4u/orders' || path.startsWith('/api/admin/megadata4u/orders/');
    const permission = isPricing ? 'pricing:manage' : isVtuOrders ? 'finance:manage' : 'api_config:manage';
    const auth = await requireAdminUser(permission);
    if (auth instanceof Response) return auth;
    const configRow = await db.prepare('SELECT id,endpoint_mappings_json FROM api_configurations ORDER BY id DESC LIMIT 1')
      .first<{id:number;endpoint_mappings_json:string|null}>();
    const mappings = parseJsonSafe<Record<string, unknown>>(configRow?.endpoint_mappings_json, {});
    const readStored = (key:string, fallback:Record<string, unknown>) => {
      const value=mappings[key];
      return value && typeof value==='object' && !Array.isArray(value) ? value as Record<string,unknown> : fallback;
    };
    const defaultPricing = {dataGlobalMarkupKobo:0,dataGlobalPercent:0,airtimePercent:0,cableGlobalFeeKobo:0,electricityFeeKobo:0,examGlobalMarkupKobo:0,dataPlanOverrides:{},cablePlanOverrides:{},examPriceOverrides:{},updatedAt:null};
    const pricing = readStored('__virtual_purchase_pricing__',defaultPricing);
    const alertConfig = readStored('__low_balance_alert__',{enabled:true,thresholdNaira:5000,cooldownMinutes:60,lastAlertSentAt:null,lastAlertBalanceNaira:null});
    const saveReserved = async (key:string,value:Record<string,unknown>) => {
      const next={...mappings,[key]:value};
      if(configRow?.id) await db.prepare('UPDATE api_configurations SET endpoint_mappings_json=?,updated_by_admin_id=?,updated_at=? WHERE id=?')
        .bind(JSON.stringify(next),auth.admin!.adminId,new Date().toISOString(),configRow.id).run();
      else await db.prepare('INSERT INTO api_configurations(provider_name,endpoint_mappings_json,updated_by_admin_id,updated_at) VALUES(?,?,?,?)')
        .bind('VerifyPlatform',JSON.stringify(next),auth.admin!.adminId,new Date().toISOString()).run();
    };
    if (method==='GET' && path==='/api/admin/megadata4u/status') {
      const base=(env.MEGADATA4U_API_BASE_URL||'https://megadata4u.com').trim();
      let baseValid=false;try{const u=new URL(base);baseValid=u.protocol==='https:'&&(u.hostname==='megadata4u.com'||u.hostname.endsWith('.megadata4u.com'))&&!u.username&&!u.password&&u.pathname==='/';}catch{}
      const configured=Boolean((env.MEGADATA4U_API_TOKEN||'').trim()&&baseValid);
      return json({ok:true,provider:'Megadata4u',configured,keyEnvName:'MEGADATA4U_API_TOKEN',keyLast4:(env.MEGADATA4U_API_TOKEN||'').slice(-4),baseUrl:base,baseUrlValid:baseValid,authScheme:env.MEGADATA4U_AUTH_SCHEME||'Token',environment:'live',accountEndpointConfigured:true,accountEndpointPath:env.MEGADATA4U_ACCOUNT_ENDPOINT||'/api/user/',purchasesEnabled:configured,connectionStatus:configured?'configured_not_verified':'not_configured',
       modules:[{key:'balance',name:'Account & Balance Check',state:configured?'Configured — connection not verified':'Not configured'},{key:'data',name:'Data Bundles',state:configured?'Configured — connection not verified':'Not configured'},{key:'airtime',name:'Airtime Top-up',state:configured?'Configured — connection not verified':'Not configured'},{key:'cable',name:'Cable TV',state:configured?'Configured — connection not verified':'Not configured'},{key:'electricity',name:'Electricity',state:configured?'Configured — connection not verified':'Not configured'},{key:'education',name:'Result Checker PINs',state:'Coming soon'},{key:'history',name:'Transaction History',state:configured?'Configured — connection not verified':'Not configured'},{key:'recharge_card',name:'Recharge Card Printing',state:'Coming soon'},{key:'sms',name:'Bulk SMS',state:'Coming soon'}]});
    }
    if(method==='GET'&&path==='/api/admin/megadata4u/pricing')return json({ok:true,pricing});
    if(method==='PUT'&&path==='/api/admin/megadata4u/pricing'){
      const body=parseJsonSafe<Record<string,unknown>>(await request.text().catch(()=>''),{});
      const number=(key:string,min:number,max:number,decimals=false)=>{const n=Number(body[key]??0);return Number.isFinite(n)&&n>=min&&n<=max&&(decimals||Number.isInteger(n))?n:null;};
      const dataGlobalMarkupKobo=number('dataGlobalMarkupKobo',0,500000),dataGlobalPercent=number('dataGlobalPercent',-20,100,true),airtimePercent=number('airtimePercent',-15,50,true),
       cableGlobalFeeKobo=number('cableGlobalFeeKobo',0,1000000),electricityFeeKobo=number('electricityFeeKobo',0,1000000),examGlobalMarkupKobo=number('examGlobalMarkupKobo',0,1000000);
      const map=(value:unknown,pattern:RegExp)=>{if(!value||typeof value!=='object'||Array.isArray(value))return null;const entries=Object.entries(value as Record<string,unknown>);if(entries.length>500)return null;const out:Record<string,number>={};for(const [key,raw] of entries){const n=Number(raw);if(!pattern.test(key)||!Number.isInteger(n)||n<100||n>50000000)return null;out[key]=n;}return out;};
      const dataPlanOverrides=map(body.dataPlanOverrides,/^(MTN|AIRTEL|GLO|9MOBILE):\d{1,12}$/),cablePlanOverrides=map(body.cablePlanOverrides,/^(GOTV|DSTV|STARTIME|STARTIMES):\d{1,12}$/),examPriceOverrides=map(body.examPriceOverrides,/^(WAEC|NECO|NABTEB)$/);
      if([dataGlobalMarkupKobo,dataGlobalPercent,airtimePercent,cableGlobalFeeKobo,electricityFeeKobo,examGlobalMarkupKobo].some(v=>v===null)||!dataPlanOverrides||!cablePlanOverrides||!examPriceOverrides)return json({ok:false,error:'Invalid Virtual Purchases pricing configuration.'},400);
      const saved={dataGlobalMarkupKobo,dataGlobalPercent,airtimePercent,cableGlobalFeeKobo,electricityFeeKobo,examGlobalMarkupKobo,dataPlanOverrides,cablePlanOverrides,examPriceOverrides,updatedAt:new Date().toISOString()};
      await saveReserved('__virtual_purchase_pricing__',saved);
      await db.prepare('INSERT INTO audit_logs(actor_user_id,actor_role,action,resource_type,resource_id,details_redacted,created_at) VALUES(?,?,?,?,?,?,?)')
       .bind(auth.id,auth.admin?.roleName||'admin','virtual_purchases_pricing_updated','virtual_pricing','global',JSON.stringify({dataGlobalMarkupKobo,dataGlobalPercent,airtimePercent,cableGlobalFeeKobo,electricityFeeKobo,examGlobalMarkupKobo,dataOverrideCount:Object.keys(dataPlanOverrides).length,cableOverrideCount:Object.keys(cablePlanOverrides).length,examOverrideCount:Object.keys(examPriceOverrides).length}),new Date().toISOString()).run().catch(()=>{});
      return json({ok:true,pricing:saved,message:'Virtual Purchases pricing saved.'});
    }
    if(method==='GET'&&path==='/api/admin/megadata4u/low-balance-alert')return json({ok:true,config:alertConfig});
    if(method==='PUT'&&path==='/api/admin/megadata4u/low-balance-alert'){
      const body=parseJsonSafe<Record<string,unknown>>(await request.text().catch(()=>''),{});
      const threshold=Number(body.thresholdNaira),cooldown=Number(body.cooldownMinutes??60),enabled=body.enabled;
      if(typeof enabled!=='boolean'||!Number.isFinite(threshold)||threshold<0||threshold>100000000||!Number.isInteger(cooldown)||cooldown<5||cooldown>1440)return json({ok:false,error:'Invalid low balance warning settings. Enter a valid warning threshold and cooldown.'},400);
      const saved={enabled,thresholdNaira:Math.round(threshold*100)/100,cooldownMinutes:cooldown,lastAlertSentAt:alertConfig.lastAlertSentAt??null,lastAlertBalanceNaira:alertConfig.lastAlertBalanceNaira??null};
      await saveReserved('__low_balance_alert__',saved);
      await db.prepare('INSERT INTO audit_logs(actor_user_id,actor_role,action,resource_type,resource_id,details_redacted,created_at) VALUES(?,?,?,?,?,?,?)')
       .bind(auth.id,auth.admin?.roleName||'admin','provider_low_balance_alert_updated','low_balance_alert','virtual_purchases',JSON.stringify({enabled,thresholdNaira:saved.thresholdNaira,cooldownMinutes:cooldown}),new Date().toISOString()).run().catch(()=>{});
      return json({ok:true,config:saved,message:'Low provider balance in-app warning settings saved.'});
    }
    if(method==='POST'&&path==='/api/admin/megadata4u/low-balance-alert/test'){
      const admins=await db.prepare('SELECT user_id FROM admins WHERE is_active=1').all<{user_id:number}>();
      const now=new Date().toISOString();
      const message='This is a test low-provider-balance alert. Your Verify Plus admin bell notifications are working. Check the Virtual Purchases page for the current provider balance.';
      if(!admins.results.length)return json({ok:false,message:'No active administrators are available to receive the test notification.'},409);
      await db.batch(admins.results.map(admin=>db.prepare('INSERT INTO notifications(user_id,title,message,type,created_at) VALUES(?,?,?,?,?)').bind(admin.user_id,'Test Provider Balance Alert',message,'info',now)));
      await db.prepare('INSERT INTO audit_logs(actor_user_id,actor_role,action,resource_type,resource_id,details_redacted,created_at) VALUES(?,?,?,?,?,?,?)')
        .bind(auth.id,auth.admin?.roleName||'admin','provider_low_balance_bell_tested','low_balance_alert','virtual_purchases',JSON.stringify({created:true,channel:'admin_bell'}),now).run().catch(()=>{});
      return json({ok:true,created:true,message:'Test notification added to the admin bell.'});
    }
    if(method==='POST'&&path==='/api/admin/megadata4u/test-connection'){
      if(!(await consumeAdminProviderLimit(db,auth.admin!.adminId,'connection',3)))return json({ok:false,message:'Too many provider connection tests. Please wait a minute.'},429);
      const result=await testD1MegadataAccount(env);
      if(!result.ok)return json({ok:false,configured:Boolean((env.MEGADATA4U_API_TOKEN||'').trim()),providerHttpStatus:result.status,message:result.error||'Unable to verify Virtual Purchases connection.'},502);
      await db.prepare('INSERT INTO audit_logs(actor_user_id,actor_role,action,resource_type,resource_id,details_redacted,created_at) VALUES(?,?,?,?,?,?,?)')
        .bind(auth.id,auth.admin?.roleName||'admin','megadata4u_connection_tested','provider','megadata4u',JSON.stringify({connected:true,providerHttpStatus:result.status}),new Date().toISOString()).run();
      return json({ok:true,configured:true,providerHttpStatus:result.status,message:'Virtual Purchases account connected and verified live.',account:result.account});
    }
    if(method==='GET'&&path==='/api/admin/megadata4u/catalog'){
      if(!(await consumeAdminProviderLimit(db,auth.admin!.adminId,'catalog',6)))return json({ok:false,message:'Too many provider catalogue refreshes. Please wait a minute.'},429);
      const result=await getD1MegadataAdminCatalog(env,url.searchParams.get('refresh')==='1');
      if(!result.ok)return json({ok:false,message:result.error||'Unable to fetch live Virtual Purchases catalogue.'},502);
      if(result.account?.balanceAvailable===true&&typeof result.account.accountBalance==='number')await notifyLowProviderBalance(db,result.account.accountBalance,false);
      return json({ok:true,account:result.account,dataPlans:result.dataPlans,cablePlans:result.cablePlans,examPrices:result.examPrices,airtimePercentages:result.airtimePercentages,pricing});
    }
    if(method==='GET'&&path==='/api/admin/megadata4u/orders'){
      const status=String(url.searchParams.get('status')||'pending').toLowerCase();
      if(!['pending','all','completed','failed'].includes(status))return json({ok:false,error:'Unsupported order status filter.'},400);
      const rows=await db.prepare(
        "SELECT wt.id,wt.user_id,wt.wallet_id,wt.reference,wt.idempotency_key,wt.amount_kobo,wt.balance_before_kobo,wt.balance_after_kobo,wt.status,wt.description,wt.metadata_json,wt.created_at,u.full_name,u.email FROM wallet_transactions wt JOIN users u ON u.id=wt.user_id WHERE wt.category='vtu_purchase' AND (?='all' OR wt.status=?) ORDER BY wt.created_at DESC LIMIT 100"
      ).bind(status,status).all<Record<string,unknown>>();
      const orders=rows.results.map(row=>{
        const raw=parseJsonSafe<Record<string,unknown>>(row.metadata_json,{});
        const metadata:Record<string,unknown>={};
        for(const key of ['provider','serviceType','network','recipient','amountNaira','planId','planName','validity','cablename','packageName','discoName','meterType','providerReference','providerStatus','providerMessage']){
          const value=raw[key];
          if(typeof value==='string')metadata[key]=value.slice(0,240);
          else if(typeof value==='number'||typeof value==='boolean')metadata[key]=value;
        }
        return {id:Number(row.id),userId:Number(row.user_id),customerName:String(row.full_name||''),customerEmail:String(row.email||''),reference:String(row.reference),
          amountKobo:Number(row.amount_kobo),balanceBeforeKobo:Number(row.balance_before_kobo),balanceAfterKobo:Number(row.balance_after_kobo),
          status:String(row.status),description:String(row.description),metadata,createdAt:String(row.created_at)};
      });
      return json({ok:true,orders});
    }
    const vtuResolveMatch=method==='POST'?path.match(/^\/api\/admin\/megadata4u\/orders\/([A-Za-z0-9_-]{4,80})\/resolve$/):null;
    if(vtuResolveMatch){
      if(!(await consumeAdminProviderLimit(db,auth.admin!.adminId,'vtu-order-resolution',10)))return json({ok:false,error:'Too many Virtual Purchase order resolutions. Please wait a minute.'},429);
      const rawBody=await request.text().catch(()=>'');
      if(rawBody.length>16_384)return json({ok:false,error:'Virtual Purchase resolution payload is too large.'},413);
      const body=parseJsonSafe<Record<string,unknown>>(rawBody,{});
      const resolution=String(body.resolution||'').toLowerCase(),reason=String(body.reason||'').trim();
      if(!['succeeded','failed'].includes(resolution)||reason.length<8||reason.length>200){
        return json({ok:false,error:'Choose succeeded or failed and provide an 8–200 character provider-check reason.'},400);
      }
      const reference=vtuResolveMatch[1];
      const order=await db.prepare("SELECT id,user_id,wallet_id,idempotency_key,amount_kobo,status,description,metadata_json FROM wallet_transactions WHERE reference=? AND category='vtu_purchase' AND type='debit' LIMIT 1")
        .bind(reference).first<Record<string,unknown>>();
      if(!order)return json({ok:false,error:'Virtual Purchase order not found.'},404);
      if(String(order.status)!=='pending')return json({ok:false,error:'Only pending Virtual Purchase orders can be resolved. Refresh the order history.'},409);
      const amount=Number(order.amount_kobo),userId=Number(order.user_id),walletId=Number(order.wallet_id),orderId=Number(order.id);
      if(!Number.isSafeInteger(amount)||amount<=0||!Number.isSafeInteger(userId)||!Number.isSafeInteger(walletId))return json({ok:false,error:'The pending order has invalid wallet data and needs manual support.'},409);
      const priorMeta=parseJsonSafe<Record<string,unknown>>(order.metadata_json,{});
      const providerToken=typeof body.providerToken==='string'?body.providerToken.trim():'';
      if(providerToken.length>1000||/[\r\n\u0000-\u001f]/.test(providerToken)||(resolution==='failed'&&providerToken)){
        return json({ok:false,error:'Provider token is invalid or can only be saved when confirming a successful order.'},400);
      }
      const prepaidElectricity=priorMeta.serviceType==='electricity'&&String(priorMeta.meterType||'').toUpperCase()==='PREPAID';
      if(resolution==='succeeded'&&prepaidElectricity&&!providerToken){
        return json({ok:false,error:'A provider-issued electricity token is required before confirming a prepaid electricity order.'},400);
      }
      if(providerToken&&!readEncryptionKeyBuffer(env.ENCRYPTION_KEY)){
        return json({ok:false,error:'The encrypted provider token cannot be stored because the Worker encryption key is unavailable.'},503);
      }
      const encryptedToken=providerToken?encryptSecretValue(JSON.stringify({token:providerToken}),env.ENCRYPTION_KEY):null;
      const now=new Date().toISOString();
      const nextMeta={...priorMeta,...(encryptedToken?{sensitiveResultEncrypted:encryptedToken}:{}),adminResolution:{resolution,reason,adminUserId:auth.admin!.adminId,resolvedAt:now}};
      if(resolution==='succeeded'){
        await db.batch([
          db.prepare("UPDATE wallet_transactions SET status='completed',metadata_json=? WHERE id=? AND status='pending' AND category='vtu_purchase'").bind(JSON.stringify(nextMeta),orderId),
          db.prepare("INSERT INTO notifications(user_id,title,message,type,is_read,created_at) SELECT ?,'Virtual Purchase Confirmed',?,'success',0,? WHERE changes()>0")
            .bind(userId,'Your Virtual Purchase '+reference+' was confirmed by support. No additional wallet charge was made.',now),
          db.prepare("INSERT INTO audit_logs(actor_user_id,actor_role,action,resource_type,resource_id,details_redacted,ip_address,created_at) SELECT ?,?,'vtu_order.manually_confirmed','wallet_transaction',?,?,?,? WHERE changes()>0")
            .bind(auth.id,auth.admin!.roleName,reference,JSON.stringify({resolution,reason,amountKobo:amount}),request.headers.get('cf-connecting-ip')||'',now),
        ]);
        const final=await db.prepare("SELECT status FROM wallet_transactions WHERE id=?").bind(orderId).first<{status:string}>();
        if(final?.status!=='completed')return json({ok:false,error:'Order status changed during resolution. Refresh history before retrying.'},409);
        return json({ok:true,reference,status:'completed',message:'Provider-confirmed order marked completed. No additional wallet debit was made.'});
      }
      const debitKey=String(order.idempotency_key||'');
      const refundKey=debitKey.startsWith('vtu:'+userId+':')?'vtu-refund:'+debitKey.slice(('vtu:'+userId+':').length):'';
      if(!refundKey)return json({ok:false,error:'The original idempotency key is invalid; automatic-safe refund is blocked.'},409);
      const wallet=await db.prepare('SELECT balance_kobo,total_spent_kobo FROM wallets WHERE id=? AND user_id=? LIMIT 1')
        .bind(walletId,userId).first<{balance_kobo:number;total_spent_kobo:number}>();
      if(!wallet)return json({ok:false,error:'Customer wallet was not found.'},404);
      const before=Number(wallet.balance_kobo),after=before+amount;
      const refundMeta={...nextMeta,originalReference:reference};
      await db.batch([
        db.prepare("UPDATE wallets SET balance_kobo=?,total_spent_kobo=MAX(0,total_spent_kobo-?),version=version+1,updated_at=? WHERE id=? AND user_id=? AND balance_kobo=? AND EXISTS(SELECT 1 FROM wallet_transactions WHERE id=? AND status='pending') AND NOT EXISTS(SELECT 1 FROM wallet_transactions WHERE idempotency_key=?)")
          .bind(after,amount,now,walletId,userId,before,orderId,refundKey),
        db.prepare("UPDATE wallet_transactions SET status='failed',metadata_json=? WHERE id=? AND status='pending' AND changes()>0")
          .bind(JSON.stringify(nextMeta),orderId),
        db.prepare("INSERT INTO wallet_transactions(wallet_id,user_id,reference,idempotency_key,type,category,amount_kobo,balance_before_kobo,balance_after_kobo,status,description,metadata_json,created_at) SELECT ?,?,?,?,'refund','vtu_refund',?,?,?,'completed',?,?,? WHERE changes()>0")
          .bind(walletId,userId,generateReference('REF'),refundKey,amount,before,after,'Admin refund: '+String(order.description||'Virtual Purchase')+' ('+reference+')',JSON.stringify(refundMeta),now),
        db.prepare("INSERT INTO notifications(user_id,title,message,type,is_read,created_at) SELECT ?,'Virtual Purchase Refunded',?,'success',0,? WHERE changes()>0")
          .bind(userId,'Your Virtual Purchase '+reference+' was marked failed after provider review. ₦'+(amount/100).toLocaleString('en-NG',{minimumFractionDigits:2})+' has been refunded to your wallet.',now),
        db.prepare("INSERT INTO audit_logs(actor_user_id,actor_role,action,resource_type,resource_id,details_redacted,ip_address,created_at) SELECT ?,?,'vtu_order.manually_refunded','wallet_transaction',?,?,?,? WHERE changes()>0")
          .bind(auth.id,auth.admin!.roleName,reference,JSON.stringify({resolution,reason,amountKobo:amount}),request.headers.get('cf-connecting-ip')||'',now),
      ]);
      const refund=await db.prepare("SELECT id FROM wallet_transactions WHERE idempotency_key=? LIMIT 1").bind(refundKey).first<{id:number}>();
      if(!refund)return json({ok:false,error:'Refund was not applied because the wallet changed during processing. Refresh the order and retry.'},409);
      return json({ok:true,reference,status:'failed',refundedKobo:amount,message:'The pending order was marked failed and its wallet debit was refunded.'});
    }
    if(method==='GET'&&path==='/api/admin/megadata4u/history'){
      if(!(await consumeAdminProviderLimit(db,auth.admin!.adminId,'history',10)))return json({ok:false,message:'Too many provider history requests. Please wait a minute.'},429);
      const type=String(url.searchParams.get('type')||'topup').toLowerCase();
      const result=await getD1MegadataAdminHistory(env,type);
      if(!result.ok)return json({ok:false,message:result.error||'Unable to load Virtual Purchases transaction history.',providerHttpStatus:result.status},result.status>=400&&result.status<600?result.status:502);
      return json({ok:true,type,count:result.count,transactions:result.transactions});
    }
    return json({error:'Admin Virtual Purchases route not found.'},404);
  }

  // GET /api/admin/services
  if (method === 'GET' && path === '/api/admin/services') {
    const auth = await requireAdminUser('pricing:manage');
    if (auth instanceof Response) return auth;

    const [rows, cfg] = await Promise.all([
      db.prepare('SELECT * FROM verification_services ORDER BY sort_order ASC, id ASC').all<Record<string, unknown>>(),
      db.prepare('SELECT endpoint_mappings_json FROM api_configurations ORDER BY id DESC LIMIT 1').first<{ endpoint_mappings_json: string | null }>(),
    ]);
    const mappings = parseJsonSafe<Record<string, unknown>>(cfg?.endpoint_mappings_json, {});
    const ninValPrices = parseJsonSafe<Record<string, number>>(mappings.__nin_validation_prices__, {});
    const ninModPricing = parseJsonSafe<{ pricesKobo?: Record<string, number> }>(mappings.__nin_mod_pricing__, {});

    return json({
      services: rows.results.map((s) => {
        const code = String(s.code);
        return {
          id: Number(s.id),
          code,
          name: String(s.name),
          category: String(s.category),
          description: String(s.description),
          providerOperation: String(s.provider_operation),
          baseCostKobo: Number(s.base_cost_kobo),
          priceKobo: Number(s.price_kobo),
          marginPercent: Number(s.margin_percent),
          isEnabled: Boolean(Number(s.is_enabled)),
          isRefundable: Boolean(Number(s.is_refundable)),
          supportsStatusCheck: Boolean(Number(s.supports_status_check)),
          inputFieldsJson: parseJsonSafe(s.input_fields_json, []),
          authorizedFieldsJson: parseJsonSafe(s.authorized_fields_json, []),
          sortOrder: Number(s.sort_order),
          validationPricesJson:
            code === 'nin_validation' ? ninValPrices : code === 'nin_modification' ? ninModPricing.pricesKobo || {} : {},
        };
      }),
    });
  }

  // PATCH /api/admin/services/:id
  const svcMatch = method === 'PATCH' ? path.match(/^\/api\/admin\/services\/(\d+)$/) : null;
  if (svcMatch) {
    const auth = await requireAdminUser('pricing:manage');
    if (auth instanceof Response) return auth;

    const svcId = Number(svcMatch[1]);
    const body = (await request.json().catch(() => ({}))) as {
      priceKobo?: number;
      baseCostKobo?: number;
      isEnabled?: boolean;
      isRefundable?: boolean;
      validationPricesKobo?: Record<string, number>;
    };
    const current = await db.prepare('SELECT * FROM verification_services WHERE id = ? LIMIT 1').bind(svcId).first<Record<string, unknown>>();
    if (!current) return json({ error: 'Service not found.' }, 404);

    const priceKobo = body.priceKobo !== undefined ? Number(body.priceKobo) : Number(current.price_kobo);
    const baseCostKobo = body.baseCostKobo !== undefined ? Number(body.baseCostKobo) : Number(current.base_cost_kobo);
    if (!Number.isSafeInteger(priceKobo) || priceKobo < 0 || priceKobo > 100_000_000 ||
        !Number.isSafeInteger(baseCostKobo) || baseCostKobo < 0 || baseCostKobo > 100_000_000) {
      return json({ error: 'Prices must be valid whole-kobo amounts within the allowed range.' }, 400);
    }
    const marginPercent = baseCostKobo > 0 ? Math.round(((priceKobo - baseCostKobo) / baseCostKobo) * 100) : 0;
    const isEnabled = body.isEnabled !== undefined ? (body.isEnabled ? 1 : 0) : Number(current.is_enabled);
    // Catalogue activation is separate from transaction authorization.
    // Runtime submission routes independently enforce the paid-trial allowlist,
    // provider mapping readiness, and BVN authorization before PIN/wallet/provider work.
    // This lets administrators expose every service while setup is completed safely.
    const isRefundable = body.isRefundable !== undefined ? (body.isRefundable ? 1 : 0) : Number(current.is_refundable);
    const now = new Date().toISOString();
    const statements = [
      db.prepare('UPDATE verification_services SET price_kobo = ?, base_cost_kobo = ?, margin_percent = ?, is_enabled = ?, is_refundable = ?, updated_at = ? WHERE id = ?')
        .bind(priceKobo, baseCostKobo, marginPercent, isEnabled, isRefundable, now, svcId),
    ];

    if (body.validationPricesKobo !== undefined) {
      const allowedValidationTypes = [
        'No Record Found', 'SIM Validation', 'vNIN Validation', 'Update Records Validation',
        'Bank Validation', 'Modification Validation', 'Photographic Error',
      ];
      if (String(current.code) !== 'nin_validation' || !body.validationPricesKobo ||
          typeof body.validationPricesKobo !== 'object' || Array.isArray(body.validationPricesKobo)) {
        return json({ error: 'Validation prices can only be updated for NIN Validation.' }, 400);
      }
      for (const [key, value] of Object.entries(body.validationPricesKobo)) {
        if (!allowedValidationTypes.includes(key) || !Number.isSafeInteger(value) || value < 100 || value > 100_000_000) {
          return json({ error: `Invalid NIN validation price for ${key}.` }, 400);
        }
      }
      const config = await db.prepare('SELECT id, endpoint_mappings_json FROM api_configurations ORDER BY id DESC LIMIT 1')
        .first<{ id: number; endpoint_mappings_json: string | null }>();
      if (!config?.id) return json({ error: 'API configuration is not initialized; save provider settings first.' }, 409);
      const mappings = parseJsonSafe<Record<string, unknown>>(config.endpoint_mappings_json, {});
      const currentPrices = parseJsonSafe<Record<string, number>>(mappings.__nin_validation_prices__, {});
      const updatedPrices = { ...currentPrices, ...body.validationPricesKobo };
      mappings.__nin_validation_prices__ = updatedPrices;
      statements.push(
        db.prepare('UPDATE api_configurations SET endpoint_mappings_json = ?, updated_by_admin_id = ?, updated_at = ? WHERE id = ?')
          .bind(JSON.stringify(mappings), auth.admin!.adminId, now, config.id),
      );
      statements.push(
        db.prepare("INSERT INTO audit_logs (actor_user_id, actor_role, action, resource_type, resource_id, details_redacted, ip_address, created_at) VALUES (?, ?, 'service.pricing_updated', 'verification_service', ?, ?, ?, ?)")
          .bind(auth.id, auth.admin!.roleName, String(svcId), JSON.stringify({ serviceCode: String(current.code), updatedValidationPriceCount: Object.keys(body.validationPricesKobo).length }), request.headers.get('cf-connecting-ip') || '', now),
      );
    } else {
      statements.push(
        db.prepare("INSERT INTO audit_logs (actor_user_id, actor_role, action, resource_type, resource_id, details_redacted, ip_address, created_at) VALUES (?, ?, 'service.updated', 'verification_service', ?, ?, ?, ?)")
          .bind(auth.id, auth.admin!.roleName, String(svcId), JSON.stringify({ serviceCode: String(current.code), priceKobo, baseCostKobo, isEnabled: Boolean(isEnabled), isRefundable: Boolean(isRefundable) }), request.headers.get('cf-connecting-ip') || '', now),
      );
    }
    await db.batch(statements);

    return json({ ok: true, id: svcId, priceKobo, baseCostKobo, marginPercent, isEnabled: Boolean(isEnabled), isRefundable: Boolean(isRefundable) });
  }

  // VerifyPlatform credentials are stored independently from Paystack.
  // Saving this configuration does not enable paid services or change provider routing.
  if (method === 'GET' && path === '/api/admin/api-config/verifyplatform') {
    const auth = await requireAdminUser('api_config:manage');
    if (auth instanceof Response) return auth;
    const row = await db.prepare("SELECT base_url, environment, api_key_encrypted, api_key_last4, timeout_ms, is_enabled, updated_at FROM provider_api_configurations WHERE provider_name = 'VerifyPlatform' LIMIT 1")
      .first<Record<string, unknown>>();
    const key = decryptSecretValue(typeof row?.api_key_encrypted === 'string' ? row.api_key_encrypted : null, env.ENCRYPTION_KEY);
    return json({ config: {
      providerName: 'VerifyPlatform',
      baseUrl: String(row?.base_url || 'https://verifyplatform.com'),
      environment: String(row?.environment || 'mock'),
      hasApiKey: Boolean(key),
      apiKeyMasked: row?.api_key_last4 ? '••••••••••••' + String(row.api_key_last4) : 'Not configured',
      apiKeyNeedsResave: Boolean(row?.api_key_encrypted) && !key,
      encryptionKeyConfigured: Boolean(readEncryptionKeyBuffer(env.ENCRYPTION_KEY)),
      timeoutMs: Number(row?.timeout_ms || 15000),
      isEnabled: Boolean(Number(row?.is_enabled || 0)),
      updatedAt: row?.updated_at ? String(row.updated_at) : null,
    }});
  }

  if (method === 'PUT' && path === '/api/admin/api-config/verifyplatform') {
    const auth = await requireAdminUser('api_config:manage');
    if (auth instanceof Response) return auth;
    const body = (await request.json().catch(() => ({}))) as {
      baseUrl?: string; environment?: 'mock' | 'live'; apiSecretKey?: string;
      timeoutMs?: number; isEnabled?: boolean;
    };
    const submittedKey = typeof body.apiSecretKey === 'string' ? body.apiSecretKey.trim() : '';
    if (body.apiSecretKey !== undefined && (typeof body.apiSecretKey !== 'string' ||
        (submittedKey.length > 0 && (submittedKey.length < 8 || submittedKey.length > 4096)))) {
      return json({ error: 'VerifyPlatform API key format is invalid.' }, 400);
    }
    if (submittedKey && !readEncryptionKeyBuffer(env.ENCRYPTION_KEY)) {
      return json({ error: 'Set ENCRYPTION_KEY in Cloudflare Worker Secrets before saving provider credentials.', code: 'PERSISTENT_ENCRYPTION_KEY_REQUIRED' }, 503);
    }
    const urlCheck = validateProviderBaseUrl(body.baseUrl || 'https://verifyplatform.com');
    if (!urlCheck.valid || !urlCheck.normalized) return json({ error: urlCheck.reason || 'Enter the official VerifyPlatform API base URL.' }, 400);
    let parsedBase: URL;
    try { parsedBase = new URL(urlCheck.normalized); } catch { return json({ error: 'Invalid VerifyPlatform base URL.' }, 400); }
    if (parsedBase.hostname.toLowerCase() !== 'verifyplatform.com' || parsedBase.pathname !== '/' ||
        parsedBase.search || parsedBase.hash || parsedBase.username || parsedBase.password) {
      return json({ error: 'Use the official VerifyPlatform API base URL: https://verifyplatform.com.' }, 400);
    }
    if (body.environment !== undefined && body.environment !== 'mock' && body.environment !== 'live') {
      return json({ error: 'Environment must be mock or live.' }, 400);
    }
    const timeoutMs = Number(body.timeoutMs ?? 15000);
    if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 30000) {
      return json({ error: 'Provider timeout must be between 1,000 and 30,000 ms.' }, 400);
    }
    const existing = await db.prepare("SELECT api_key_encrypted, api_key_last4 FROM provider_api_configurations WHERE provider_name = 'VerifyPlatform' LIMIT 1")
      .first<{ api_key_encrypted: string | null; api_key_last4: string | null }>();
    const encrypted = submittedKey ? encryptSecretValue(submittedKey, env.ENCRYPTION_KEY) : existing?.api_key_encrypted || null;
    const last4 = submittedKey ? submittedKey.slice(-4) : existing?.api_key_last4 || null;
    const now = new Date().toISOString();
    await db.prepare(`
      INSERT INTO provider_api_configurations
        (provider_name, base_url, environment, api_key_encrypted, api_key_last4,
         auth_header_type, auth_header_name, endpoint_mappings_json, timeout_ms,
         max_retries, is_enabled, updated_by_admin_id, updated_at)
      VALUES ('VerifyPlatform', ?, ?, ?, ?, 'api_key_body', 'api_key', '{}', ?, 0, ?, ?, ?)
      ON CONFLICT(provider_name) DO UPDATE SET
        base_url = excluded.base_url, environment = excluded.environment,
        api_key_encrypted = excluded.api_key_encrypted, api_key_last4 = excluded.api_key_last4,
        timeout_ms = excluded.timeout_ms, is_enabled = excluded.is_enabled,
        updated_by_admin_id = excluded.updated_by_admin_id, updated_at = excluded.updated_at
    `).bind(urlCheck.normalized, body.environment || 'mock', encrypted, last4, timeoutMs,
      Boolean(body.isEnabled) && body.environment === 'live' && Boolean(encrypted) ? 1 : 0,
      auth.admin!.adminId, now).run();
    await db.prepare("INSERT INTO audit_logs (actor_user_id, actor_role, action, resource_type, resource_id, details_redacted, ip_address, created_at) VALUES (?, ?, 'provider.configuration_saved', 'identity_provider', 'VerifyPlatform', ?, ?, ?)")
      .bind(auth.id, auth.admin!.roleName, JSON.stringify({ environment: body.environment || 'mock', enabled: Boolean(body.isEnabled) && body.environment === 'live' && Boolean(encrypted), keyChanged: Boolean(submittedKey) }), request.headers.get('cf-connecting-ip') || '', now).run();
    return json({ success: true, message: 'VerifyPlatform credentials saved encrypted. Customer services and provider routing remain unchanged until separately certified and enabled.' });
  }

  // Fetch VerifyPlatform's free instant-lookup catalogue. Imported services remain disabled.
  if (method === 'POST' && path === '/api/admin/api-config/verifyplatform-service-list') {
    const auth = await requireAdminUser('api_config:manage');
    if (auth instanceof Response) return auth;
    if (!readEncryptionKeyBuffer(env.ENCRYPTION_KEY)) return json({ error: 'Configure ENCRYPTION_KEY before using the saved provider key.' }, 503);
    if (!await consumeAdminProviderLimit(db, auth.admin!.adminId, 'verifyplatform-service-list', 3)) {
      return json({ error: 'Service-list refresh limit reached. Try again later.' }, 429);
    }
    const config = await db.prepare("SELECT base_url, environment, api_key_encrypted, endpoint_mappings_json, timeout_ms, is_enabled FROM provider_api_configurations WHERE provider_name = 'VerifyPlatform' LIMIT 1")
      .first<Record<string, unknown>>();
    if (!config || String(config.environment) !== 'live' || Number(config.is_enabled) !== 1) {
      return json({ error: 'Save and enable the VerifyPlatform live configuration before loading its service list.' }, 409);
    }
    const mappings = parseJsonSafe<Record<string, unknown>>(config.endpoint_mappings_json, {});
    const cached = mappings.__verifyplatform_catalog as { fetchedAt?: string; services?: unknown[] } | undefined;
    if (cached?.fetchedAt && Array.isArray(cached.services) && Date.now() - new Date(cached.fetchedAt).getTime() < 86400000) {
      return json({ cached: true, fetchedAt: cached.fetchedAt, imported: 0, services: cached.services, message: 'Showing the cached VerifyPlatform service list. It refreshes once every 24 hours.' });
    }
    const apiKey = decryptSecretValue(typeof config.api_key_encrypted === 'string' ? config.api_key_encrypted : null, env.ENCRYPTION_KEY);
    if (!apiKey) return json({ error: 'VerifyPlatform API key is missing or cannot be decrypted.' }, 503);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.max(3000, Math.min(30000, Number(config.timeout_ms) || 15000)));
    let response: Response;
    let body: Record<string, unknown>;
    try {
      response = await fetch('https://verifyplatform.com/api/verification/lookup.php', {
        method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: apiKey, service: 'list' }), signal: controller.signal, redirect: 'error',
      });
      const raw = await response.text();
      if (raw.length > 1024 * 1024) return json({ error: 'The VerifyPlatform catalogue response exceeded the safe size limit.' }, 502);
      const parsed: unknown = raw ? JSON.parse(raw) : {};
      body = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
    } catch {
      return json({ error: 'Could not retrieve VerifyPlatform service list. No service entries were changed.' }, 502);
    } finally { clearTimeout(timer); }
    const data = body.data && typeof body.data === 'object' && !Array.isArray(body.data) ? body.data as Record<string, unknown> : {};
    const source = Array.isArray(data.services) ? data.services : Array.isArray(body.services) ? body.services : [];
    const expected = ['tin','tin_by_nin','tin_by_phone','tin_by_cac','tcc','business_tax','cac_basic','cac_advance','cac_premium','scuml','voters_card','drivers_license','passport','plate_number','plate_advance','vin_chassis','bank_account','bank_account_match','bvn_bank_verify','meter_address'];
    if (!response.ok || body.status !== 'success' || String(body.response_code || '') !== '00' || source.length !== 20) {
      return json({ error: String(body.message || 'VerifyPlatform did not return its complete 20-service lookup catalogue. No service entries were changed.'), received: source.length, providerStatus: String(body.response_code || response.status) }, 502);
    }
    const safeServices: Array<{ service: string; label: string; category: string; description: string; price: number; available: boolean; fields: Array<{ name: string; label: string; required: boolean; format: string; helpText: string; sensitive: boolean; options?: string[] }> }> = [];
    const statements = [];
    for (let i = 0; i < source.length; i += 1) {
      const rawItem = source[i];
      if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) continue;
      const item = rawItem as Record<string, unknown>;
      const code = String(item.service || '').trim().toLowerCase();
      const price = Number(item.price);
      if (!expected.includes(code) || !Number.isFinite(price) || price < 0 || price > 100000) continue;
      const rawFields = Array.isArray(item.fields) ? item.fields : [];
      if (!rawFields.length || rawFields.length > 20) continue;
      const fields = rawFields.flatMap((rawField) => {
        if (!rawField || typeof rawField !== 'object' || Array.isArray(rawField)) return [];
        const field = rawField as Record<string, unknown>;
        const name = String(field.name || '').trim();
        if (!/^[A-Za-z][A-Za-z0-9_]{0,49}$/.test(name)) return [];
        const options = Array.isArray(field.allowed) ? field.allowed.map((v) => String(v).slice(0, 80)).filter(Boolean).slice(0, 100)
          : field.allowed && typeof field.allowed === 'object' ? Object.keys(field.allowed as Record<string, unknown>).map((v) => v.slice(0, 80)).slice(0, 100) : [];
        const format = String(field.format || '').slice(0, 150);
        return [{ name, label: String(field.label || name).slice(0, 100), required: field.required !== false, format,
          helpText: format, sensitive: /nin|bvn|number|account|passport|vin|meter/i.test(name), ...(options.length ? { options } : {}) }];
      });
      if (!fields.length) continue;
      safeServices.push({ service: code, label: String(item.label || code).slice(0, 120),
        category: String(item.category || 'Other verification').slice(0, 80),
        description: String(item.description || item.label || code).slice(0, 240),
        price, available: item.available === true, fields });
      const inputFields = fields.map((field) => ({ name: field.name, label: field.label, type: field.options?.length ? 'select' : 'text',
        ...(field.options?.length ? { options: field.options } : {}), placeholder: field.format || `Enter ${field.label}`,
        required: field.required, sensitive: field.sensitive, helpText: field.helpText }));
      if (item.available === true) {
        const baseCostKobo = Math.round(price * 100);
        statements.push(db.prepare(`
          INSERT INTO verification_services
            (code, name, category, description, provider_operation, base_cost_kobo, price_kobo, margin_percent,
             is_enabled, is_refundable, supports_status_check, input_fields_json, authorized_fields_json, sort_order)
          VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, ?, '[]', ?)
          ON CONFLICT(code) DO UPDATE SET
            name = excluded.name, category = excluded.category, description = excluded.description,
            provider_operation = excluded.provider_operation, base_cost_kobo = excluded.base_cost_kobo,
            input_fields_json = excluded.input_fields_json, authorized_fields_json = excluded.authorized_fields_json,
            supports_status_check = 0, is_refundable = 0
        `).bind('vp_lookup_' + code, String(item.label || code).slice(0, 120), String(item.category || 'Other verification').slice(0, 80),
          String(item.description || item.label || code).slice(0, 240), 'verifyplatform.lookup.' + code,
          baseCostKobo, baseCostKobo, JSON.stringify(inputFields), 200 + i));
      } else {
        // A missing/false availability flag is treated as unavailable, never inferred active.
        statements.push(db.prepare('UPDATE verification_services SET is_enabled = 0 WHERE code = ?')
          .bind('vp_lookup_' + code));
      }
    }
    const returned = new Set(safeServices.map((item) => item.service));
    const missing = expected.filter((code) => !returned.has(code));
    if (safeServices.length !== 20 || missing.length || statements.length !== 20) {
      return json({ error: 'VerifyPlatform catalogue was incomplete or contained invalid fields. No service entries were changed.', received: safeServices.length, missingServices: missing }, 502);
    }
    const fetchedAt = new Date().toISOString();
    statements.push(db.prepare("UPDATE provider_api_configurations SET endpoint_mappings_json = ?, updated_at = ? WHERE provider_name = 'VerifyPlatform'")
      .bind(JSON.stringify({ ...mappings, __verifyplatform_catalog: { fetchedAt, services: safeServices } }), fetchedAt));
    await db.batch(statements);
    const activeCount = safeServices.filter((service) => service.available).length;
    return json({ cached: false, fetchedAt, imported: activeCount, activeCount,
      inactiveCount: safeServices.length - activeCount, services: safeServices,
      message: `Checked all 20 VerifyPlatform instant lookups. Only ${activeCount} currently available services were added to the VerifyPlus catalogue; unavailable services were not added and any previous entries were disabled. All imported services remain disabled until pricing, status and settlement checks are approved.` });
  }

  // Fetch VerifyPlatform's free manual-service catalogue. This is read-only; it never submits an order.
  if (method === 'POST' && path === '/api/admin/api-config/verifyplatform-manual-service-list') {
    const auth = await requireAdminUser('api_config:manage');
    if (auth instanceof Response) return auth;
    if (!readEncryptionKeyBuffer(env.ENCRYPTION_KEY)) return json({ error: 'Configure ENCRYPTION_KEY before using the saved provider key.' }, 503);
    if (!await consumeAdminProviderLimit(db, auth.admin!.adminId, 'verifyplatform-manual-service-list', 3)) {
      return json({ error: 'Manual-service refresh limit reached. Try again later.' }, 429);
    }
    const config = await db.prepare("SELECT environment, api_key_encrypted, endpoint_mappings_json, timeout_ms, is_enabled FROM provider_api_configurations WHERE provider_name = 'VerifyPlatform' LIMIT 1")
      .first<Record<string, unknown>>();
    if (!config || String(config.environment) !== 'live' || Number(config.is_enabled) !== 1) {
      return json({ error: 'Save and enable the VerifyPlatform live configuration before loading manual services.' }, 409);
    }
    const mappings = parseJsonSafe<Record<string, unknown>>(config.endpoint_mappings_json, {});
    const cached = mappings.__verifyplatform_manual_catalog as { fetchedAt?: string; services?: unknown[] } | undefined;
    const forceRefresh = new URL(request.url).searchParams.get('refresh') === '1';
    if (!forceRefresh && cached?.fetchedAt && Array.isArray(cached.services) && Date.now() - new Date(cached.fetchedAt).getTime() < 86400000) {
      return json({ cached: true, fetchedAt: cached.fetchedAt, services: cached.services, message: 'Showing the cached VerifyPlatform manual-service list. Use Sync Manual Services to request a fresh provider catalogue.' });
    }
    const apiKey = decryptSecretValue(typeof config.api_key_encrypted === 'string' ? config.api_key_encrypted : null, env.ENCRYPTION_KEY);
    if (!apiKey) return json({ error: 'VerifyPlatform API key is missing or cannot be decrypted.' }, 503);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.max(3000, Math.min(30000, Number(config.timeout_ms) || 15000)));
    let response: Response;
    let body: Record<string, unknown>;
    try {
      // services.php is a free catalogue endpoint (GET or POST). The general
      // VerifyPlatform API authentication contract requires api_key in the
      // request payload; Bearer auth is documented for manual order submissions.
      // Use POST JSON here so the free catalogue request follows its own documented
      // API-key contract instead of incorrectly reusing the order auth scheme.
      response = await fetch('https://verifyplatform.com/api/verification/services.php', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: apiKey }),
        signal: controller.signal, redirect: 'error',
      });
      const raw = await response.text();
      if (raw.length > 1024 * 1024) return json({ error: 'The VerifyPlatform manual catalogue response exceeded the safe size limit.' }, 502);
      const parsed: unknown = raw ? JSON.parse(raw) : {};
      body = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
    } catch {
      return json({ error: 'Could not retrieve VerifyPlatform manual-service list. No catalogue entries were changed.' }, 502);
    } finally { clearTimeout(timer); }
    // Support provider envelopes where the catalogue is data:[...], data.services:[...],
    // services:[...], or an object keyed by service code.
    const dataValue = body.data;
    const data = dataValue && typeof dataValue === 'object' && !Array.isArray(dataValue) ? dataValue as Record<string, unknown> : {};
    const rawCatalogue = Array.isArray(dataValue) ? dataValue : data.services ?? data.catalogue ?? body.services ?? data;
    const expected = new Set(['nin_modification','bvn_modification','cac_registration','nin_attestation','bvn_licence','self_service_modification','modification_after_delinking','bvn_crm']);
    // The documented manual catalogue is hierarchical: data.services[service].types[type]
    // contains the actual price, availability, fields and files. Flatten each type before
    // validation; never read price from the service-group parent.
    const source: Array<Record<string, unknown>> = [];
    if (Array.isArray(rawCatalogue)) {
      for (const value of rawCatalogue) {
        if (value && typeof value === 'object' && !Array.isArray(value)) source.push(value as Record<string, unknown>);
      }
    } else if (rawCatalogue && typeof rawCatalogue === 'object') {
      for (const [serviceKey, serviceValue] of Object.entries(rawCatalogue as Record<string, unknown>)) {
        const service = serviceKey.trim().toLowerCase();
        if (!expected.has(service) || !serviceValue || typeof serviceValue !== 'object' || Array.isArray(serviceValue)) continue;
        const serviceItem = serviceValue as Record<string, unknown>;
        const types = serviceItem.types;
        if (types && typeof types === 'object' && !Array.isArray(types)) {
          for (const [typeKey, typeValue] of Object.entries(types as Record<string, unknown>)) {
            if (typeValue === null || typeValue === undefined || Array.isArray(typeValue)) continue;
            // Provider versions may expose a type as an object, a JSON-encoded object,
            // or a scalar price/label. Normalize each shape without inventing values.
            let typeItem: Record<string, unknown> = {};
            if (typeof typeValue === 'object') typeItem = typeValue as Record<string, unknown>;
            else if (typeof typeValue === 'string') {
              const scalar = typeValue.trim();
              if (scalar.startsWith('{') && scalar.endsWith('}')) {
                typeItem = parseJsonSafe<Record<string, unknown>>(scalar, {});
              } else if (/^\d+(?:\.\d{1,2})?$/.test(scalar)) {
                typeItem.price = scalar;
              } else {
                typeItem.label = scalar;
              }
            } else if (typeof typeValue === 'number') {
              typeItem.price = typeValue;
            } else if (typeof typeValue === 'boolean') {
              typeItem.available = typeValue;
            }
            const priceMap = serviceItem.prices && typeof serviceItem.prices === 'object'
              ? serviceItem.prices as Record<string, unknown> : {};
            const parentPriceMap = serviceItem.price && typeof serviceItem.price === 'object'
              ? serviceItem.price as Record<string, unknown> : {};
            const fieldsMap = serviceItem.fields && typeof serviceItem.fields === 'object' && !Array.isArray(serviceItem.fields)
              ? serviceItem.fields as Record<string, unknown> : {};
            const filesMap = serviceItem.files && typeof serviceItem.files === 'object' && !Array.isArray(serviceItem.files)
              ? serviceItem.files as Record<string, unknown> : {};
            const availabilityMap = serviceItem.type_availability && typeof serviceItem.type_availability === 'object'
              ? serviceItem.type_availability as Record<string, unknown> : {};
            const parentPrice = typeof serviceItem.price === 'number' || typeof serviceItem.price === 'string'
              ? serviceItem.price : undefined;
            source.push({
              ...serviceItem,
              ...typeItem,
              service,
              type: typeKey.trim().toLowerCase(),
              label: String(typeItem.label || typeItem.title || serviceItem.label || service) +
                (typeItem.label || typeItem.title ? '' : ' · ' + typeKey.trim()),
              price: typeItem.price ?? priceMap[typeKey] ?? parentPriceMap[typeKey] ?? parentPrice,
              fields: typeItem.fields ?? fieldsMap[typeKey] ?? serviceItem.fields,
              files: typeItem.files ?? filesMap[typeKey] ?? serviceItem.files,
              available: typeof typeItem.available === 'boolean' ? typeItem.available
                : typeof availabilityMap[typeKey] === 'boolean' ? availabilityMap[typeKey] : serviceItem.available === true,
            });
          }
        } else {
          source.push({ ...serviceItem, service });
        }
      }
    }
    const normalized: Array<{ service: string; type: string; label: string; price: number; priceKnown: boolean; optionPrices: Record<string, number>; conditionalPrices: Record<string, Record<string, number>>; providerAvailable: boolean; available: boolean; fields: Array<{ name: string; required: boolean; label: string; format: string; inputType: string; pattern: string; options: string[]; conditionalOn?: { field: string; value: string } }>; files: Array<{ name: string; required: boolean; label: string; accept: string; multiple: boolean; conditionalOn?: { field: string; value: string } }> }> = [];
    // Summarize the provider's raw price shapes on successful syncs too. Never return
    // raw price values, credentials, customer fields, or uploaded file metadata here.
    const priceShapeCounts = { missing: 0, number: 0, string: 0, object: 0, array: 0, boolean: 0, other: 0 };
    const priceShapeSamples: Array<{ service: string; type: string; shape: string; keys?: string[]; properties?: Array<{ name: string; shape: string; childKeys?: string[]; children?: Array<{ name: string; shape: string; childKeys?: string[]; children?: Array<{ name: string; shape: string; childKeys?: string[] }> }> }> }> = [];
    for (const rawItem of source) {
      const item = rawItem;
      const service = String(item.service || item.code || item.name || '').trim().toLowerCase();
      if (!expected.has(service)) continue;
      const type = String(item.type || item.modification_type || '').trim().toLowerCase();
      if (!type || !/^[a-z0-9_.-]{1,64}$/.test(type)) continue;
      const priceObject = item.price && typeof item.price === 'object' && !Array.isArray(item.price)
        ? item.price as Record<string, unknown> : null;
      const extraObject = (priceObject?.extra ?? item.extra) && typeof (priceObject?.extra ?? item.extra) === 'object' &&
        !Array.isArray(priceObject?.extra ?? item.extra) ? (priceObject?.extra ?? item.extra) as Record<string, unknown> : null;
      const extraPrice = extraObject?.amount;
      const rawPrice = item.price ?? item.amount ?? extraPrice;
      const nestedAmount = priceObject?.amount ?? extraPrice ?? item.amount;
      const parseProviderPrice = (value: unknown): number | null => {
        const text = typeof value === 'string'
          ? value.trim().replace(/^(?:NGN|Naira|₦)\s*/i, '').replace(/,/g, '').trim()
          : value;
        const parsed = typeof text === 'number' ? text
          : typeof text === 'string' && /^\d+(?:\.\d{1,2})?$/.test(text) ? Number(text) : Number.NaN;
        return Number.isFinite(parsed) && parsed >= 0 && parsed <= 1000000 ? parsed : null;
      };
      // VerifyPlatform uses { amount: "4500", extra: {...} } for fixed-price
      // entries, but uses direct service-name keys for true selectable price maps.
      const nestedOptions = priceObject?.options && typeof priceObject.options === 'object' && !Array.isArray(priceObject.options)
        ? priceObject.options as Record<string, unknown> : null;
      const rawOptionPrices = nestedOptions
        ? nestedOptions
        : priceObject && priceObject.amount === undefined
          ? priceObject
          : item.options && typeof item.options === 'object' && !Array.isArray(item.options)
            ? item.options as Record<string, unknown> : {};
      const optionPrices: Record<string, number> = {};
      for (const [option, value] of Object.entries(rawOptionPrices).slice(0, 100)) {
        const optionPrice = parseProviderPrice(value);
        if (optionPrice !== null && /^[A-Za-z0-9_. -]{1,80}$/.test(option)) optionPrices[option] = optionPrice;
      }
      const priceShape = rawPrice === undefined || rawPrice === null ? 'missing'
        : Array.isArray(rawPrice) ? 'array'
        : typeof rawPrice === 'number' ? 'number'
        : typeof rawPrice === 'string' ? 'string'
        : typeof rawPrice === 'boolean' ? 'boolean'
        : typeof rawPrice === 'object' ? 'object' : 'other';
      priceShapeCounts[priceShape as keyof typeof priceShapeCounts]++;
      if (priceShapeSamples.length < 22 && (priceShape !== 'number' && priceShape !== 'string' || priceShape === 'string' && !/^\d+(?:\.\d{1,2})?$/.test((rawPrice as string).trim()))) {
        const safeKey = (key: string) => /^[A-Za-z0-9_. -]{1,64}$/.test(key) ? key : '[redacted-key]';
        const objectValue = rawPrice && typeof rawPrice === 'object' && !Array.isArray(rawPrice) ? rawPrice as Record<string, unknown> : null;
        const describeShape = (value: unknown, depth: number): Array<{ name: string; shape: string; childKeys?: string[]; children?: Array<{ name: string; shape: string; childKeys?: string[]; children?: Array<{ name: string; shape: string; childKeys?: string[] }> }> }> | undefined => {
          if (!value || typeof value !== 'object' || Array.isArray(value) || depth <= 0) return undefined;
          return Object.entries(value as Record<string, unknown>).slice(0, 20).map(([name, child]) => ({
            name: safeKey(name),
            shape: Array.isArray(child) ? 'array' : child === null ? 'null' : typeof child,
            ...(child && typeof child === 'object' && !Array.isArray(child)
              ? { childKeys: Object.keys(child as Record<string, unknown>).slice(0, 20).map(safeKey) } : {}),
            ...(depth > 1 && child && typeof child === 'object' && !Array.isArray(child)
              ? { children: describeShape(child, depth - 1) } : {}),
          }));
        };
        const properties = objectValue ? describeShape(objectValue, 3) : undefined;
        priceShapeSamples.push({ service, type, shape: priceShape,
          ...(objectValue ? { keys: Object.keys(objectValue).slice(0, 20).map(safeKey), properties } : {}) });
      }
      const price = parseProviderPrice(priceObject ? nestedAmount : rawPrice);
      const priceKnown = price !== null;
      const conditionalExtraPrice = parseProviderPrice(extraPrice);
      const requiresConditionalAttestationFee =
        (service === 'nin_modification' || service === 'modification_after_delinking') && type === 'dob';
      const hasConditionalAttestationFee = requiresConditionalAttestationFee && conditionalExtraPrice !== null;
      const conditionalPrices: Record<string, Record<string, number>> = hasConditionalAttestationFee
        ? { has_attestation: { NO: conditionalExtraPrice as number } } : {};
      const providerAvailable = item.available === true || item.available === 1 ||
        (typeof item.available === 'string' && ['true','1','yes','available','active'].includes(item.available.trim().toLowerCase()));
      const normalizedPrice = priceKnown ? Number(price) : 0;
      const normalizeRequirements = (value: unknown) => {
        const entries: unknown[] = Array.isArray(value) ? value
          : value && typeof value === 'object' ? Object.entries(value as Record<string, unknown>).map(([name, detail]) =>
              typeof detail === 'string' ? { name, format: detail } :
              detail && typeof detail === 'object' && !Array.isArray(detail) ? { name, ...(detail as Record<string, unknown>) } : { name, required: detail !== false })
          : [];
        return entries.flatMap((entry) => {
          const field = typeof entry === 'string' ? { name: entry } : entry && typeof entry === 'object' && !Array.isArray(entry) ? entry as Record<string, unknown> : null;
          if (!field) return [];
          const name = String(field.name || field.field || field.key || '').trim();
          if (!/^[A-Za-z][A-Za-z0-9_.\[\]_-]{0,79}$/.test(name)) return [];
          const allowed = Array.isArray(field.allowed) ? field.allowed.map(value => String(value).slice(0,80)).filter(Boolean).slice(0,100)
            : field.allowed && typeof field.allowed === 'object' ? Object.keys(field.allowed as Record<string, unknown>).slice(0,100) : [];
          const requiredFlag = field.required;
          const isRequired = !(requiredFlag === false || requiredFlag === 0 || requiredFlag === 'no' || requiredFlag === 'No');
          const mayBeEmpty = field.may_be_empty === true || field.allow_empty === true || field.empty_allowed === true;
          return [{ name, required: isRequired && !mayBeEmpty, label: String(field.label || name).slice(0,100),
            format: String(field.format || field.description || '').slice(0,160),
            inputType: ['text','tel','email','date','number'].includes(String(field.type || '').toLowerCase()) ? String(field.type).toLowerCase() : 'text',
            pattern: String(field.pattern || '').slice(0,160), options: allowed,
            accept: String(field.accept || field.formats || '').slice(0,120),
            multiple: field.multiple === true || name.endsWith('[]') }];
        });
      };
      const hasConditionalDobAttestation = requiresConditionalAttestationFee;
      const declarationFields = [
        'surname','firstname','middlename','gsm','gender','marital_status','state_of_origin','lga_of_origin',
        'town_of_origin','place_of_birth','state_of_birth','lga_of_birth','current_address','education_level',
        'occupation','work_address','father_surname','father_firstname','father_state_of_origin','father_lga_of_origin',
        'father_town','mother_surname','mother_firstname','mother_middlename','mother_state_of_origin',
        'mother_lga_of_origin','mother_town',
      ];
      const conditionalFields = normalizeRequirements(item.fields).map((field) => {
        const conditionalOn = hasConditionalDobAttestation && ['attestation_number','attestation_no'].includes(field.name)
          ? { field: 'has_attestation', value: 'YES' }
          : hasConditionalDobAttestation && declarationFields.includes(field.name)
            ? { field: 'has_attestation', value: 'NO' } : undefined;
        return {
          ...field,
          required: field.required,
          ...(conditionalOn ? { conditionalOn } : {}),
          ...(hasConditionalDobAttestation && field.name === 'has_attestation' ? { options: ['YES','NO'], inputType: 'text' } : {}),
          ...(hasConditionalDobAttestation && field.name === 'gender' ? { options: ['Male','Female'], inputType: 'text' } : {}),
        };
      });
      if (hasConditionalDobAttestation) {
        const existingFields = new Set(conditionalFields.map(field => field.name));
        for (const name of declarationFields) {
          if (existingFields.has(name)) continue;
          conditionalFields.push({
            name, required: name !== 'middlename',
            label: name.split('_').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(' '),
            format: 'Required NPC declaration detail when no attestation certificate is available.',
            inputType: name === 'gsm' ? 'tel' : 'text', pattern: '', options: [], accept: '', multiple: false,
            conditionalOn: { field: 'has_attestation', value: 'NO' },
          });
        }
      }
      const conditionalFiles = normalizeRequirements(item.files).map((file) => {
        const conditionalOn = hasConditionalDobAttestation && file.name === 'attestation_doc'
          ? { field: 'has_attestation', value: 'YES' } : undefined;
        return { ...file, ...(conditionalOn ? { required: true, conditionalOn } : {}) };
      });
      normalized.push({
        service, type, label: String(item.label || item.title || (service + ' · ' + type)).slice(0,140),
        price: normalizedPrice, priceKnown, optionPrices, conditionalPrices,
        available: providerAvailable && (priceKnown || Object.keys(optionPrices).length > 0) &&
          (!requiresConditionalAttestationFee || hasConditionalAttestationFee),
        providerAvailable,
        fields: conditionalFields.map(({ name, required, label, format, inputType, pattern, options, conditionalOn }) => ({
          name, required, label, format, inputType, pattern, options, ...(conditionalOn ? { conditionalOn } : {}),
        })),
        files: conditionalFiles.map(({ name, required, label, accept, multiple, conditionalOn }) => ({
          name, required, label, accept, multiple, ...(conditionalOn ? { conditionalOn } : {}),
        })),
      });
    }
    if (!response.ok || !(body.success === true || body.status === 'success') || normalized.length === 0) {
      const responseKeys = Object.keys(body).slice(0, 20);
      const dataShape = Array.isArray(dataValue) ? 'array' : dataValue === undefined ? 'missing' : typeof dataValue;
      // Report only object-property names and value shapes, never provider values,
      // identity data, credentials, or raw response content.
      const safeKeys = (value: unknown) => value && typeof value === 'object' && !Array.isArray(value)
        ? Object.keys(value as Record<string, unknown>).filter((key) => /^[A-Za-z0-9_. -]{1,64}$/.test(key)).slice(0, 20)
        : [];
      const dataKeys = safeKeys(dataValue);
      const nestedDataShape = dataValue && typeof dataValue === 'object' && !Array.isArray(dataValue)
        ? Object.entries(dataValue as Record<string, unknown>).slice(0, 20).map(([key, value]) => ({
            key: /^[A-Za-z0-9_. -]{1,64}$/.test(key) ? key : '[redacted-key]',
            shape: Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value,
            childKeys: safeKeys(value),
            entries: value && typeof value === 'object' && !Array.isArray(value)
              ? Object.entries(value as Record<string, unknown>).slice(0, 12).map(([childKey, childValue]) => ({
                  key: /^[A-Za-z0-9_. -]{1,64}$/.test(childKey) ? childKey : '[redacted-key]',
                  shape: Array.isArray(childValue) ? 'array' : childValue === null ? 'null' : typeof childValue,
                  childKeys: safeKeys(childValue),
                  entries: childValue && typeof childValue === 'object' && !Array.isArray(childValue)
                    ? Object.entries(childValue as Record<string, unknown>).slice(0, 12).map(([typeKey, typeValue]) => ({
                        key: /^[A-Za-z0-9_. -]{1,64}$/.test(typeKey) ? typeKey : '[redacted-key]',
                        shape: Array.isArray(typeValue) ? 'array' : typeValue === null ? 'null' : typeof typeValue,
                        childKeys: safeKeys(typeValue),
                        scalarValue: typeof typeValue === 'string' || typeof typeValue === 'number' || typeof typeValue === 'boolean'
                          ? String(typeValue).slice(0, 120) : undefined,
                        entries: typeValue && typeof typeValue === 'object' && !Array.isArray(typeValue)
                          ? Object.entries(typeValue as Record<string, unknown>).slice(0, 16).map(([propertyKey, propertyValue]) => ({
                              key: /^[A-Za-z0-9_. -]{1,64}$/.test(propertyKey) ? propertyKey : '[redacted-key]',
                              shape: Array.isArray(propertyValue) ? 'array' : propertyValue === null ? 'null' : typeof propertyValue,
                              childKeys: safeKeys(propertyValue),
                              scalarValue: /^(price|available|label|title|currency|type|endpoint)$/i.test(propertyKey) &&
                                (typeof propertyValue === 'string' || typeof propertyValue === 'number' || typeof propertyValue === 'boolean')
                                ? String(propertyValue).slice(0, 120) : undefined,
                            }))
                          : [],
                      }))
                    : [],
                }))
              : [],
          }))
        : [];
      // Show only safe, relevant metadata values for each service type when normalization fails.
      // This lets us distinguish missing prices, formatted prices and non-boolean availability
      // without exposing credentials, identity fields or uploaded customer data.
      const manualTypeDetails: string[] = [];
      const serviceGroups = data.services && typeof data.services === 'object' && !Array.isArray(data.services)
        ? data.services as Record<string, unknown> : {};
      for (const [serviceKey, serviceValue] of Object.entries(serviceGroups).slice(0, 8)) {
        if (!expected.has(serviceKey) || !serviceValue || typeof serviceValue !== 'object' || Array.isArray(serviceValue)) continue;
        const typeGroups = (serviceValue as Record<string, unknown>).types;
        if (!typeGroups || typeof typeGroups !== 'object' || Array.isArray(typeGroups)) continue;
        for (const [typeKey, typeValue] of Object.entries(typeGroups as Record<string, unknown>).slice(0, 12)) {
          if (!typeValue || typeof typeValue !== 'object' || Array.isArray(typeValue)) continue;
          const item = typeValue as Record<string, unknown>;
          const safeMeta = (key: string) => {
            const value = item[key];
            if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value).slice(0, 100);
            if (value && typeof value === 'object') return Array.isArray(value) ? 'array' : 'object[' + Object.keys(value as Record<string, unknown>).slice(0, 12).join(',') + ']';
            return String(value);
          };
          manualTypeDetails.push(serviceKey + '.' + typeKey + '{price=' + safeMeta('price') + ',available=' + safeMeta('available') +
            ',label=' + safeMeta('label') + ',fields=' + safeMeta('fields') + ',files=' + safeMeta('files') + '}');
        }
      }
      const providerMessage = String(body.message || body.error || '').slice(0, 240);
      const nestedSummary = nestedDataShape.map((entry) => {
        const children = entry.entries.map((child) => {
          const grandchildren = child.entries.map((nested) => {
            const greatGrandchildren = nested.entries.map((property) => `${property.key}:${property.shape}${property.childKeys.length ? '[' + property.childKeys.join(',') + ']' : ''}${property.scalarValue !== undefined ? '=' + property.scalarValue : ''}`);
            return `${nested.key}:${nested.shape}${nested.childKeys.length ? '[' + nested.childKeys.join(',') + ']' : ''}${nested.scalarValue !== undefined ? '=' + nested.scalarValue : ''}${greatGrandchildren.length ? ' {' + greatGrandchildren.join('; ') + '}' : ''}`;
          });
          return `${child.key}:${child.shape}${child.childKeys.length ? '[' + child.childKeys.join(',') + ']' : ''}${grandchildren.length ? ' {' + grandchildren.join('; ') + '}' : ''}`;
        });
        return `${entry.key}:${entry.shape}${entry.childKeys.length ? '[' + entry.childKeys.join(',') + ']' : ''}${children.length ? ' {' + children.join('; ') + '}' : ''}`;
      }).join('; ');
      const diagnostic = `HTTP ${response.status}; response keys: ${responseKeys.join(', ') || 'none'}; data: ${dataShape}; data keys: ${dataKeys.join(', ') || 'none'}; nested data: ${nestedSummary || 'none'}; manual type metadata: ${manualTypeDetails.join('; ') || 'none'}; recognized manual entries: ${normalized.length}.`;
      return json({
        error: `VerifyPlatform manual catalogue was not recognized. ${providerMessage ? providerMessage + ' ' : ''}${diagnostic} No catalogue entries were changed.`,
        received: normalized.length, providerHttpStatus: response.status,
        providerStatus: typeof body.status === 'string' ? body.status : null,
        providerSuccess: typeof body.success === 'boolean' ? body.success : null,
        responseKeys, dataShape, dataKeys, nestedDataShape,
      }, 502);
    }
    const unique = new Set(normalized.map((item) => item.service + ':' + item.type));
    if (unique.size !== normalized.length || normalized.length > 200) {
      return json({ error: 'VerifyPlatform returned duplicate or excessive manual-service entries. No catalogue entries were changed.' }, 502);
    }
    const fetchedAt = new Date().toISOString();
    // Persist every provider type, including unavailable or temporarily unpriced options,
    // so the admin catalogue is complete. Customer-facing rows are always disabled at import.
    const importableManualTypes = normalized;
    const manualStatements = importableManualTypes.map((item, index) => {
      const code = 'vp_manual_' + item.service + '_' + item.type;
      const category = item.service.startsWith('bvn_') ? 'BVN' : item.service === 'cac_registration' ? 'CAC' : 'NIN';
      const optionFieldName = item.service === 'nin_modification' && item.type === 'dob_above5' ? 'age_range'
        : item.service === 'bvn_modification' ? 'enrollment_type'
        : item.service === 'bvn_licence' && item.type === 'licence' ? 'wallet_type' : '';
      const inputFields = [
        ...item.fields.map(field => ({ name: field.name, label: field.label, type: field.inputType || 'text', required: field.required,
          pattern: field.pattern || undefined, conditionalOn: field.conditionalOn,
          options: field.options?.length ? field.options : field.name === optionFieldName ? Object.keys(item.optionPrices) : undefined,
          placeholder: field.format || ('Enter ' + field.label), helpText: field.format || '', sensitive: /nin|bvn|password|account/i.test(field.name) })),
        ...item.files.map(file => ({ name: file.name, label: file.label, type: 'file', required: file.required, conditionalOn: file.conditionalOn,
          placeholder: 'Upload ' + file.label, accept: file.accept || 'image/jpeg,image/png,application/pdf', multiple: file.multiple === true || file.name.endsWith('[]'), helpText: file.accept ? 'Accepted: ' + file.accept : 'Provider file requirement' })),
      ];
      const description = item.label + '. VerifyPlatform manual order; provider currently ' +
        (item.providerAvailable ? 'available.' : 'unavailable.') +
        (item.priceKnown ? ' Provider price is confirmed.' : ' Provider price is not currently supplied; pricing review required.');
      const priceKobo = item.priceKnown ? Math.round(item.price * 100) : 0;
      return db.prepare(`
        INSERT INTO verification_services
          (code,name,category,description,provider_operation,base_cost_kobo,price_kobo,margin_percent,
           is_enabled,is_refundable,supports_status_check,input_fields_json,authorized_fields_json,sort_order)
        VALUES (?,?,?,?,?,?,?,0,0,1,1,?,'["requestStatus","trackingNote","newTrackingId","transactionId","companyName","rcNumber","registrationStatus","companyType","service","type"]',?)
        ON CONFLICT(code) DO UPDATE SET
          name=excluded.name,category=excluded.category,description=excluded.description,
          provider_operation=excluded.provider_operation,base_cost_kobo=excluded.base_cost_kobo,
          price_kobo=excluded.price_kobo,input_fields_json=excluded.input_fields_json,
          authorized_fields_json=excluded.authorized_fields_json,
          is_enabled=0,
          is_refundable=1,supports_status_check=1
      `).bind(code,item.label,category,description,'verifyplatform.manual.'+item.service+'.'+item.type,
        priceKobo,priceKobo,JSON.stringify(inputFields),500+index);
    });
    const importedCodes = importableManualTypes.map(item => 'vp_manual_' + item.service + '_' + item.type);
    if (importedCodes.length) {
      manualStatements.push(db.prepare(`UPDATE verification_services SET is_enabled = 0 WHERE code LIKE 'vp_manual_%' AND code NOT IN (${importedCodes.map(() => '?').join(',')})`)
        .bind(...importedCodes));
    } else {
      manualStatements.push(db.prepare("UPDATE verification_services SET is_enabled = 0 WHERE code LIKE 'vp_manual_%'"));
    }
    manualStatements.push(db.prepare("UPDATE provider_api_configurations SET endpoint_mappings_json = ?, updated_at = ? WHERE provider_name = 'VerifyPlatform'")
      .bind(JSON.stringify({ ...mappings, __verifyplatform_manual_catalog: { fetchedAt, services: normalized } }), fetchedAt));
    await db.batch(manualStatements);
    const providerAvailableCount = normalized.filter((item) => item.providerAvailable).length;
    const pricedCount = normalized.filter((item) => item.priceKnown || Object.keys(item.optionPrices).length > 0).length;
    const readyCount = normalized.filter((item) => item.available).length;
    return json({ cached: false, fetchedAt, services: normalized,
      providerAvailableCount, pricedCount, readyCount, inactiveCount: normalized.length - readyCount,
      priceDiagnostics: { shapes: priceShapeCounts, samples: priceShapeSamples },
      message: `Checked ${normalized.length} VerifyPlatform manual service/type entries: ${providerAvailableCount} provider-available, ${pricedCount} with confirmed prices, and ${readyCount} with complete catalogue data. Price field shapes: missing ${priceShapeCounts.missing}, numbers ${priceShapeCounts.number}, strings ${priceShapeCounts.string}, objects ${priceShapeCounts.object}, arrays ${priceShapeCounts.array}. All customer services remain disabled; this read-only sync submitted no orders.` });
  }

  // GET /api/admin/api-config (never returns raw secret keys)
  if (method === 'GET' && path === '/api/admin/api-config') {
    const auth = await requireAdminUser('api_config:manage');
    if (auth instanceof Response) return auth;

    const [row, providerRow, callsRow, errRow] = await Promise.all([
      db.prepare('SELECT * FROM api_configurations ORDER BY id DESC LIMIT 1').first<Record<string, unknown>>(),
      db.prepare("SELECT provider_name,base_url,environment,api_key_encrypted,is_enabled,endpoint_mappings_json,timeout_ms FROM provider_api_configurations WHERE provider_name = 'VerifyPlatform' LIMIT 1").first<Record<string, unknown>>(),
      db.prepare('SELECT COUNT(*) AS cnt FROM api_request_logs').first<{ cnt: number }>(),
      db.prepare('SELECT COUNT(*) AS cnt FROM api_request_logs WHERE error_code IS NOT NULL').first<{ cnt: number }>(),
    ]);

    const encConfigured = Boolean(readEncryptionKeyBuffer(env.ENCRYPTION_KEY));
    const dbPaystack = decryptSecretValue(row?.paystack_secret_key_encrypted as string | null, env.ENCRYPTION_KEY);
    const envPaystack = (env.PAYSTACK_SECRET_KEY || '').trim();
    const effectivePaystack = dbPaystack || envPaystack || null;
    const dbProviderKey = decryptSecretValue(providerRow?.api_key_encrypted as string | null, env.ENCRYPTION_KEY);
    const providerMappings = parseJsonSafe(providerRow?.endpoint_mappings_json, {});
    const origin = (env.APP_URL || '').trim().replace(/\/+$/, '') || url.origin;

    return json({
      config: {
        providerName: 'VerifyPlatform',
        baseUrl: 'https://verifyplatform.com',
        environment: String(providerRow?.environment || 'mock'),
        configuredEnvironment: String(providerRow?.environment || 'mock'),
        hasApiKey: Boolean(dbProviderKey),
        apiKeyMasked: providerRow?.api_key_encrypted && dbProviderKey ? '••••••••••••configured' : 'Not configured',
        apiKeyNeedsResave: Boolean(providerRow?.api_key_encrypted) && !dbProviderKey,
        encryptionKeyConfigured: encConfigured,
        keySource: dbProviderKey ? 'database' : 'none',
        authHeaderType: 'bearer',
        authHeaderName: 'Authorization',
        endpointMappings: providerMappings,
        timeoutMs: Number(providerRow?.timeout_ms || 15000),
        maxRetries: Number(row?.max_retries || 1),
        paymentGatewayProvider: 'paystack',
        hasPaystackKey: Boolean(effectivePaystack),
        paystackKeyMasked: row?.paystack_secret_key_last4
          ? `••••••••••••${row.paystack_secret_key_last4}`
          : envPaystack
            ? `••••••••••••${envPaystack.slice(-4)}`
            : 'Not configured',
        paystackKeyNeedsResave: Boolean(row?.paystack_secret_key_encrypted) && !dbPaystack && !envPaystack,
        paystackKeySource: dbPaystack ? 'database' : envPaystack ? 'environment' : 'none',
        paystackMode: effectivePaystack && /^(?:sk|rk)_live_/i.test(effectivePaystack) ? 'live_configured' : 'sandbox_test',
        paystackWebhookUrl: `${origin}/api/webhooks/payments`,
        isEnabled: providerRow ? Boolean(Number(providerRow.is_enabled)) : false,
        lastHealthStatus: String(row?.last_health_status || 'not_checked'),
        lastHealthMessage: String(row?.last_health_message || ''),
        lastHealthCheckedAt: row?.last_health_checked_at ? String(row.last_health_checked_at) : null,
      },
      stats: {
        totalCalls: Number(callsRow?.cnt || 0),
        errorCalls: Number(errRow?.cnt || 0),
      },
    });
  }

  // Paystack credentials are managed independently from identity-provider configuration.
  if (method === 'PUT' && path === '/api/admin/paystack-config') {
    const auth = await requireAdminUser('api_config:manage');
    if (auth instanceof Response) return auth;
    const body = await request.json().catch(() => ({})) as { paystackSecretKey?: string };
    if (body.paystackSecretKey !== undefined && typeof body.paystackSecretKey !== 'string') {
      return json({ error: 'Paystack secret key must be text.' }, 400);
    }
    const submittedKey = String(body.paystackSecretKey || '').trim();
    if (submittedKey && !/^(?:sk|rk)_(?:test|live)_[A-Za-z0-9_-]+$/.test(submittedKey)) {
      return json({ error: 'Paystack secret key format is invalid.' }, 400);
    }
    if (submittedKey && !readEncryptionKeyBuffer(env.ENCRYPTION_KEY)) {
      return json({ error: 'Set ENCRYPTION_KEY in Cloudflare Worker Secrets before saving payment credentials.', code: 'PERSISTENT_ENCRYPTION_KEY_REQUIRED' }, 503);
    }
    const existing = await db.prepare('SELECT id FROM api_configurations ORDER BY id DESC LIMIT 1').first<{ id: number }>();
    const encrypted = submittedKey ? encryptSecretValue(submittedKey, env.ENCRYPTION_KEY) : null;
    const last4 = submittedKey ? submittedKey.slice(-4) : null;
    const now = new Date().toISOString();
    if (existing?.id) {
      if (submittedKey) {
        await db.prepare('UPDATE api_configurations SET paystack_secret_key_encrypted=?, paystack_secret_key_last4=?, updated_by_admin_id=?, updated_at=? WHERE id=?')
          .bind(encrypted, last4, auth.admin!.adminId, now, Number(existing.id)).run();
      }
    } else {
      await db.prepare("INSERT INTO api_configurations (provider_name,base_url,environment,api_key_encrypted,api_key_last4,auth_header_type,auth_header_name,endpoint_mappings_json,timeout_ms,max_retries,payment_gateway_provider,paystack_secret_key_encrypted,paystack_secret_key_last4,is_enabled,updated_by_admin_id,updated_at) VALUES ('VerifyPlatform','https://verifyplatform.com','mock',NULL,NULL,'api_key_body','api_key','{}',15000,0,'paystack',?,?,0,?,?)")
        .bind(encrypted, last4, auth.admin!.adminId, now).run();
    }
    await db.prepare("INSERT INTO audit_logs (actor_user_id, actor_role, action, resource_type, resource_id, details_redacted, ip_address, created_at) VALUES (?, ?, 'payment.configuration_saved', 'payment_provider', 'Paystack', ?, ?, ?)")
      .bind(auth.id, auth.admin!.roleName, JSON.stringify({ keyChanged: Boolean(submittedKey), gateway: 'paystack' }), request.headers.get('cf-connecting-ip') || '', now).run();
    return json({ success: true, message: submittedKey ? 'Paystack credentials saved securely. Existing wallet balances, transactions and webhook processing are unchanged.' : 'No new Paystack key was supplied; the saved payment configuration was left unchanged.' });
  }

  // The combined legacy save endpoint is retired. Paystack and VerifyPlatform have separate settings endpoints.
  if (method === 'PUT' && path === '/api/admin/api-config') {
    const auth = await requireAdminUser('api_config:manage');
    if (auth instanceof Response) return auth;
    return json({ error: 'Combined legacy provider settings are retired. Save Paystack and VerifyPlatform settings in their separate configuration panels.', code: 'LEGACY_PROVIDER_SETTINGS_RETIRED' }, 410);
  }

  // POST /api/admin/api-config/health-check — read-only VerifyPlatform and Paystack configuration check.
  if (method === 'POST' && path === '/api/admin/api-config/health-check') {
    const auth = await requireAdminUser('api_config:manage');
    if (auth instanceof Response) return auth;
    const provider = await db.prepare("SELECT base_url,environment,api_key_encrypted,endpoint_mappings_json,is_enabled FROM provider_api_configurations WHERE provider_name = 'VerifyPlatform' LIMIT 1")
      .first<Record<string, unknown>>();
    const key = decryptSecretValue(provider?.api_key_encrypted as string | null, env.ENCRYPTION_KEY);
    let baseValid = false;
    try {
      const base = new URL(String(provider?.base_url || ''));
      baseValid = base.protocol === 'https:' && base.hostname.toLowerCase() === 'verifyplatform.com' &&
        base.pathname === '/' && !base.search && !base.hash && !base.username && !base.password;
    } catch { baseValid = false; }
    const mappings = parseJsonSafe<Record<string, unknown>>(provider?.endpoint_mappings_json, {});
    const catalog = parseJsonSafe<{ services?: Array<{ service?: string; available?: boolean }> }>(mappings.__verifyplatform_catalog, {});
    const availableLookups = Array.isArray(catalog.services) ? catalog.services.filter(item => item?.available === true).length : 0;
    const live = String(provider?.environment || '') === 'live';
    const enabled = Number(provider?.is_enabled) === 1;
    const status = live && enabled && baseValid && Boolean(key) ? 'docs_required' : 'error';
    const message = status === 'docs_required'
      ? `VerifyPlatform live credentials are configured. ${availableLookups} instant lookup services are marked available in the saved account catalogue. This check sends no identity request and does not certify paid endpoints.`
      : 'VerifyPlatform is not fully configured for live use. Confirm the official base URL, encrypted API key, live environment and enabled connection. No provider request was sent.';
    const paystackRow = await db.prepare('SELECT paystack_secret_key_encrypted FROM api_configurations ORDER BY id DESC LIMIT 1')
      .first<{ paystack_secret_key_encrypted: string | null }>();
    const paystackKey = decryptSecretValue(paystackRow?.paystack_secret_key_encrypted || null, env.ENCRYPTION_KEY) || (env.PAYSTACK_SECRET_KEY || '').trim();
    const checkedAt = new Date().toISOString();
    const legacyRow = await db.prepare('SELECT id FROM api_configurations ORDER BY id DESC LIMIT 1').first<{ id: number }>();
    if (legacyRow?.id) {
      await db.prepare('UPDATE api_configurations SET last_health_status=?,last_health_message=?,last_health_checked_at=?,updated_at=? WHERE id=?')
        .bind(status, message + (paystackKey ? ' Paystack key is configured.' : ' Paystack key is not configured.'), checkedAt, checkedAt, Number(legacyRow.id)).run();
    }
    return json({ health: { status, message: message + (paystackKey ? ' Paystack key is configured.' : ' Paystack key is not configured.'), environment: live ? 'live' : 'mock', providerName: 'VerifyPlatform', hasBaseUrl: baseValid, hasApiKey: Boolean(key), mappedOperationsCount: availableLookups, checkedAt } });
  }

  // Safe route discovery is retained for administrators, but it never contacts provider endpoints.
  if (method === 'POST' && path === '/api/admin/api-config/probe-routes') {
    const auth = await requireAdminUser('api_config:manage');
    if (auth instanceof Response) return auth;
    const body = (await request.json().catch(() => ({}))) as { endpointMappings?: Record<string, { path?: string; method?: string }> };
    const config = await db.prepare("SELECT endpoint_mappings_json FROM provider_api_configurations WHERE provider_name = 'VerifyPlatform' LIMIT 1")
      .first<{ endpoint_mappings_json: string | null }>();
    const configured = parseJsonSafe<Record<string, { path?: string; method?: string }>>(config?.endpoint_mappings_json, {});
    const mappings = { ...configured, ...(body.endpointMappings || {}) };
    const results: Record<string, { httpStatus: null; state: 'skipped'; note: string }> = {};
    for (const [operation, entry] of Object.entries(mappings)) {
      if (operation.startsWith('__') || !entry?.path) continue;
      results[operation] = {
        httpStatus: null,
        state: 'skipped',
        note: 'Safely skipped: VerifyPlatform verification endpoints use POST and may incur provider charges. No provider request was sent.',
      };
    }
    return json({ ok: true, checkedAt: new Date().toISOString(), results });
  }

  // POST /api/admin/finance/refund — wallet refund for an already charged verification; idempotent.
  if (method === 'POST' && path === '/api/admin/finance/refund') {
    const auth = await requireAdminUser('finance:manage');
    if (auth instanceof Response) return auth;
    const body = (await request.json().catch(() => ({}))) as { verificationReference?: string; reason?: string };
    const reference = String(body.verificationReference || '').trim();
    const reason = String(body.reason || '').trim();
    if (reference.length < 5 || reference.length > 80 || reason.length < 4 || reason.length > 200) return json({ error: 'Provide a valid verification reference and refund reason.' }, 400);
    const ver = await db.prepare("SELECT id, user_id, reference, status, amount_charged_kobo FROM verification_requests WHERE reference = ? LIMIT 1").bind(reference).first<{ id: number; user_id: number; reference: string; status: string; amount_charged_kobo: number }>();
    if (!ver) return json({ error: 'Verification reference not found.' }, 404);
    const amount = Number(ver.amount_charged_kobo || 0);
    if (ver.status !== 'succeeded' || !Number.isSafeInteger(amount) || amount <= 0) return json({ error: 'Only a completed, charged verification can be refunded.' }, 409);
    const idempotencyKey = 'admin-refund:' + ver.reference;
    const prior = await db.prepare('SELECT id FROM wallet_transactions WHERE idempotency_key IN (?, ?) LIMIT 1').bind(idempotencyKey, 'ninmod-refund:' + ver.reference).first<{ id: number }>();
    if (prior) return json({ error: 'This verification reference has already been refunded.' }, 409);
    const wallet = await db.prepare('SELECT id, balance_kobo, total_spent_kobo FROM wallets WHERE user_id = ? LIMIT 1').bind(ver.user_id).first<{ id: number; balance_kobo: number; total_spent_kobo: number }>();
    if (!wallet) return json({ error: 'Customer wallet was not found.' }, 404);
    const before = Number(wallet.balance_kobo); const after = before + amount; const now = new Date().toISOString(); const txRef = generateReference('REF');
    await db.batch([
      db.prepare("INSERT INTO wallet_transactions (wallet_id, user_id, reference, idempotency_key, type, category, amount_kobo, balance_before_kobo, balance_after_kobo, status, description, metadata_json, created_at) SELECT ?, ?, ?, ?, 'refund', 'refund', ?, ?, ?, 'completed', ?, ?, ? FROM wallets WHERE id = ? AND balance_kobo = ? AND NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key IN (?, ?))")
        .bind(wallet.id, ver.user_id, txRef, idempotencyKey, amount, before, after, 'Admin refund (' + ver.reference + '): ' + reason, JSON.stringify({ adjustedByAdminUserId: auth.id, verificationReference: ver.reference }), now, wallet.id, before, idempotencyKey, 'ninmod-refund:' + ver.reference),
      db.prepare('UPDATE wallets SET balance_kobo = ?, total_spent_kobo = MAX(0, total_spent_kobo - ?), version = version + 1, updated_at = ? WHERE id = ? AND balance_kobo = ? AND EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)').bind(after, amount, now, wallet.id, before, idempotencyKey),
      db.prepare("INSERT INTO notifications (user_id, title, message, type, is_read, created_at) SELECT ?, 'Refund Issued', ?, 'success', 0, ? WHERE EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?) AND NOT EXISTS (SELECT 1 FROM notifications WHERE user_id = ? AND title = 'Refund Issued' AND message = ?)").bind(ver.user_id, '₦' + (amount / 100).toLocaleString('en-NG', { minimumFractionDigits: 2 }) + ' has been refunded for reference ' + ver.reference + '.', now, idempotencyKey, ver.user_id, '₦' + (amount / 100).toLocaleString('en-NG', { minimumFractionDigits: 2 }) + ' has been refunded for reference ' + ver.reference + '.'),
      db.prepare("INSERT INTO audit_logs (actor_user_id, actor_role, action, resource_type, resource_id, details_redacted, ip_address, created_at) SELECT ?, ?, 'finance.refund_issued', 'verification_request', ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?) AND NOT EXISTS (SELECT 1 FROM audit_logs WHERE action = 'finance.refund_issued' AND resource_id = ?)").bind(auth.id, auth.admin!.roleName, ver.reference, JSON.stringify({ amountKobo: amount, reason }), request.headers.get('cf-connecting-ip') || '', now, idempotencyKey, ver.reference),
    ]);
    const refunded = await db.prepare('SELECT id FROM wallet_transactions WHERE idempotency_key = ? LIMIT 1').bind(idempotencyKey).first<{ id: number }>();
    if (!refunded) return json({ error: 'Refund was not applied because the wallet changed during processing. Refresh the finance record and retry.' }, 409);
    return json({ success: true, refundedKobo: amount, reference: txRef });
  }

  // GET /api/admin/finance/export.csv — bounded, formula-safe financial export.
  if (method === 'GET' && path === '/api/admin/finance/export.csv') {
    const auth = await requireAdminUser('finance:manage');
    if (auth instanceof Response) return auth;

    const rows = await db
      .prepare(
        `SELECT wt.reference, u.email AS customer_email, wt.type, wt.category,
                wt.amount_kobo, wt.status, wt.description, wt.created_at
         FROM wallet_transactions wt
         JOIN users u ON u.id = wt.user_id
         WHERE NOT EXISTS (SELECT 1 FROM audit_logs al WHERE al.action = 'admin.history_archived' AND al.resource_type = 'wallet_transaction' AND al.resource_id = wt.reference)
         ORDER BY wt.created_at DESC LIMIT 1000`,
      )
      .all<Record<string, unknown>>();

    const header = ['Reference', 'Customer Email', 'Type', 'Category', 'Amount (NGN)', 'Status', 'Description', 'Timestamp'];
    const lines = [
      header.map(csvEscape).join(','),
      ...rows.results.map((row) => [
        row.reference,
        row.customer_email,
        row.type,
        row.category,
        (Number(row.amount_kobo || 0) / 100).toFixed(2),
        row.status,
        row.description,
        row.created_at,
      ].map(csvEscape).join(',')),
    ];

    return new Response(lines.join('\\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="verify-plus-financial-report.csv"',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  // GET /api/admin/finance
  if (method === 'GET' && path === '/api/admin/finance') {
    const auth = await requireAdminUser('finance:manage');
    if (auth instanceof Response) return auth;

    const [txRows, payRows] = await Promise.all([
      db
        .prepare(
          `SELECT wt.id, wt.reference, u.email AS customer_email, wt.type, wt.category,
                  wt.amount_kobo, wt.status, wt.description, wt.created_at
           FROM wallet_transactions wt JOIN users u ON u.id = wt.user_id
           WHERE NOT EXISTS (SELECT 1 FROM audit_logs al WHERE al.action = 'admin.history_archived' AND al.resource_type = 'wallet_transaction' AND al.resource_id = wt.reference)
           ORDER BY wt.created_at DESC LIMIT 200`,
        )
        .all<Record<string, unknown>>(),
      db
        .prepare(
          `SELECT pt.id, pt.reference, u.email AS customer_email, pt.gateway, pt.amount_kobo,
                  pt.currency, pt.status, pt.webhook_verified, pt.created_at, pt.verified_at
           FROM payment_transactions pt JOIN users u ON u.id = pt.user_id
           WHERE NOT EXISTS (SELECT 1 FROM audit_logs al WHERE al.action = 'admin.history_archived' AND al.resource_type = 'payment_transaction' AND al.resource_id = pt.reference)
           ORDER BY pt.created_at DESC LIMIT 200`,
        )
        .all<Record<string, unknown>>(),
    ]);

    return json({
      transactions: txRows.results.map((t) => ({
        id: Number(t.id),
        reference: String(t.reference),
        customerEmail: String(t.customer_email),
        type: String(t.type),
        category: String(t.category),
        amountKobo: Number(t.amount_kobo),
        status: String(t.status),
        description: String(t.description),
        createdAt: String(t.created_at),
      })),
      payments: payRows.results.map((p) => ({
        id: Number(p.id),
        reference: String(p.reference),
        customerEmail: String(p.customer_email),
        gateway: String(p.gateway),
        amountKobo: Number(p.amount_kobo),
        currency: String(p.currency),
        status: String(p.status),
        webhookVerified: Boolean(Number(p.webhook_verified)),
        createdAt: String(p.created_at),
        verifiedAt: p.verified_at ? String(p.verified_at) : null,
      })),
    });
  }

  // GET /api/admin/logs
  if (method === 'GET' && path === '/api/admin/logs') {
    const auth = await requireAdminUser('audit:read');
    if (auth instanceof Response) return auth;

    const [auditRows, apiRows] = await Promise.all([
      db
        .prepare('SELECT id, actor_role, action, resource_type, resource_id, details_redacted, ip_address, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 150')
        .all<Record<string, unknown>>(),
      db
        .prepare('SELECT id, service_code, endpoint_path, http_method, http_status, duration_ms, environment, request_redacted, response_redacted, error_code, created_at FROM api_request_logs ORDER BY created_at DESC LIMIT 150')
        .all<Record<string, unknown>>(),
    ]);

    return json({
      auditLogs: auditRows.results.map((a) => ({
        id: Number(a.id),
        actorRole: String(a.actor_role),
        action: String(a.action),
        resourceType: String(a.resource_type),
        resourceId: String(a.resource_id || ''),
        detailsRedacted: String(a.details_redacted || '{}'),
        ipAddress: String(a.ip_address || ''),
        createdAt: String(a.created_at),
      })),
      apiRequestLogs: apiRows.results.map((l) => ({
        id: Number(l.id),
        serviceCode: String(l.service_code),
        endpointPath: String(l.endpoint_path),
        httpMethod: String(l.http_method),
        httpStatus: l.http_status === null ? null : Number(l.http_status),
        durationMs: Number(l.duration_ms || 0),
        environment: String(l.environment),
        requestRedacted: String(l.request_redacted || '{}'),
        responseRedacted: String(l.response_redacted || '{}'),
        errorCode: l.error_code ? String(l.error_code) : null,
        createdAt: String(l.created_at),
      })),
    });
  }

  // POST /api/admin/admins — create a new administrator or promote an existing user.
  if (method === 'POST' && path === '/api/admin/admins') {
    const auth = await requireAdminUser('admins:manage');
    if (auth instanceof Response) return auth;
    const body = (await request.json().catch(() => ({}))) as { mode?: string; userId?: number; fullName?: string; email?: string; phone?: string; password?: string; department?: string; permissions?: string[]; rolePreset?: string };
    const mode = body.mode;
    const department = String(body.department || 'Platform Operations').trim();
    const requested = Array.isArray(body.permissions) ? [...new Set(body.permissions.map(value => String(value).trim()).filter(Boolean))] : [];
    if (!['create', 'promote'].includes(String(mode)) || department.length < 2 || department.length > 80 || requested.length === 0 || requested.length > 100) return json({ error: 'Provide a valid mode, department and at least one permission.' }, 400);
    const permissionRows = await db.prepare('SELECT id, code FROM permissions').all<{ id: number; code: string }>();
    const permissionIds = new Map(permissionRows.results.map(row => [row.code, Number(row.id)]));
    const unknown = requested.find(code => !permissionIds.has(code));
    if (unknown) return json({ error: 'Unknown permission option: ' + unknown }, 400);
    const callerPermissions = new Set(auth.admin!.permissions);
    if (requested.some(code => !callerPermissions.has(code))) return json({ error: 'You cannot grant permissions that you do not hold yourself.' }, 403);
    let userId = Number(body.userId || 0);
    let targetEmail = ''; let targetName = '';
    if (mode === 'promote') {
      if (!Number.isSafeInteger(userId) || userId <= 0) return json({ error: 'Select a valid existing user.' }, 400);
      const target = await db.prepare('SELECT id, email, full_name FROM users WHERE id = ? LIMIT 1').bind(userId).first<{ id: number; email: string; full_name: string }>();
      if (!target) return json({ error: 'Selected user account was not found.' }, 404);
      const existingAdmin = await db.prepare('SELECT id FROM admins WHERE user_id = ? LIMIT 1').bind(userId).first<{ id: number }>();
      if (existingAdmin) return json({ error: 'This account is already an administrator. Use the edit action instead.' }, 409);
      targetEmail = target.email; targetName = target.full_name;
    } else {
      const fullName = String(body.fullName || '').trim(); const email = String(body.email || '').trim().toLowerCase();
      const phone = String(body.phone || '').trim(); const password = String(body.password || '');
      if (fullName.length < 2 || fullName.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160 || phone.length > 30 || password.length < 8 || password.length > 128) return json({ error: 'Enter a valid name, email, phone and temporary password of at least 8 characters.' }, 400);
      const duplicate = await db.prepare('SELECT id FROM users WHERE lower(email) = ? LIMIT 1').bind(email).first<{ id: number }>();
      if (duplicate) return json({ error: 'An account with this email already exists. Promote the existing account instead.' }, 409);
      const passwordHash = await hashScryptPassword(password);
      const inserted = await db.prepare("INSERT INTO users (email, phone, full_name, company_name, password_hash, account_role, account_status, email_verified, created_at, updated_at) VALUES (?, ?, ?, 'Verify Plus Operations', ?, 'admin', 'active', 1, ?, ?) RETURNING id").bind(email, phone, fullName, passwordHash, new Date().toISOString(), new Date().toISOString()).first<{ id: number }>();
      if (!inserted) return json({ error: 'Unable to create administrator account.' }, 500);
      userId = Number(inserted.id); targetEmail = email; targetName = fullName;
    }
    const role = await resolveD1AdminRole(db, userId, requested, permissionIds, body.rolePreset);
    const now = new Date().toISOString();
    await db.batch([
      db.prepare("UPDATE users SET account_role = 'admin', account_status = 'active', updated_at = ? WHERE id = ?").bind(now, userId),
      db.prepare('INSERT OR IGNORE INTO wallets (user_id, currency, balance_kobo) VALUES (?, \'NGN\', 0)').bind(userId),
      db.prepare('INSERT INTO admins (user_id, role_id, department, is_active, created_at) VALUES (?, ?, ?, 1, ?) ON CONFLICT(user_id) DO UPDATE SET role_id = excluded.role_id, department = excluded.department, is_active = 1').bind(userId, role.roleId, department, now),
      db.prepare("INSERT INTO audit_logs (actor_user_id, actor_role, action, resource_type, resource_id, details_redacted, ip_address, created_at) VALUES (?, ?, ?, 'admin', ?, ?, ?, ?)").bind(auth.id, auth.admin!.roleName, mode === 'promote' ? 'admin.promoted' : 'admin.created', String(userId), JSON.stringify({ email: targetEmail, department, role: role.roleName, permissions: requested }), request.headers.get('cf-connecting-ip') || '', now),
      db.prepare("INSERT INTO notifications (user_id, title, message, type, is_read, created_at) VALUES (?, 'Message from Admin: Admin Access Granted', ?, 'success', 0, ?)").bind(userId, 'Your account has been granted administrator access in ' + department + '.', now),
    ]);
    return json({ ok: true, userId, message: targetName + ' now has administrator access.' }, 201);
  }

  // GET /api/admin/admins
  if (method === 'GET' && path === '/api/admin/admins') {
    const auth = await requireAdminUser('admins:manage');
    if (auth instanceof Response) return auth;
    const [rows, permissionRows, roleRows, allPermissions] = await Promise.all([
      db.prepare('SELECT a.id AS admin_id, u.id AS user_id, u.full_name, u.email, u.phone, u.account_status, a.role_id, r.name AS role_name, r.is_system, a.department, a.is_active, a.last_login_at, a.created_at FROM admins a JOIN users u ON u.id = a.user_id JOIN roles r ON r.id = a.role_id ORDER BY a.created_at ASC').all<Record<string, unknown>>(),
      db.prepare('SELECT rp.role_id, p.code FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id ORDER BY p.code').all<Record<string, unknown>>(),
      db.prepare('SELECT r.name, r.description, p.code FROM roles r LEFT JOIN role_permissions rp ON rp.role_id = r.id LEFT JOIN permissions p ON p.id = rp.permission_id WHERE r.is_system = 1 ORDER BY r.name, p.code').all<Record<string, unknown>>(),
      db.prepare('SELECT code, description FROM permissions ORDER BY code').all<Record<string, unknown>>(),
    ]);
    const permsByRole = new Map<number, string[]>();
    for (const item of permissionRows.results) { const id = Number(item.role_id); const list = permsByRole.get(id) || []; list.push(String(item.code)); permsByRole.set(id, list); }
    const presets = new Map<string, { description: string; permissions: string[] }>();
    for (const item of roleRows.results) { const name = String(item.name); const entry = presets.get(name) || { description: String(item.description), permissions: [] }; if (item.code) entry.permissions.push(String(item.code)); presets.set(name, entry); }
    return json({
      admins: rows.results.map(row => ({ adminId: Number(row.admin_id), userId: Number(row.user_id), fullName: String(row.full_name), email: String(row.email), phone: String(row.phone || ''), accountStatus: String(row.account_status), roleName: Number(row.is_system) ? String(row.role_name) : 'Custom Role', department: String(row.department), isActive: Boolean(Number(row.is_active)), permissions: permsByRole.get(Number(row.role_id)) || [], lastLoginAt: row.last_login_at ? String(row.last_login_at) : null, createdAt: String(row.created_at) })),
      permissions: allPermissions.results,
      rolePresets: [...presets.entries()].map(([name, value]) => ({ name, description: value.description, permissions: value.permissions })),
    });
  }

  // PATCH /api/admin/admins/:userId — update department, active status and exact permissions.
  const adminUpdateMatch = method === 'PATCH' ? path.match(/^\/api\/admin\/admins\/(\d+)$/) : null;
  if (adminUpdateMatch) {
    const auth = await requireAdminUser('admins:manage');
    if (auth instanceof Response) return auth;
    const userId = Number(adminUpdateMatch[1]);
    const body = (await request.json().catch(() => ({}))) as { department?: string; isActive?: boolean; permissions?: string[]; rolePreset?: string };
    const department = String(body.department || '').trim();
    const requested = Array.isArray(body.permissions) ? [...new Set(body.permissions.map(value => String(value).trim()).filter(Boolean))] : [];
    if (department.length < 2 || department.length > 80 || typeof body.isActive !== 'boolean' || requested.length === 0 || requested.length > 100) return json({ error: 'Provide a valid department, active status and permission list.' }, 400);
    const current = await db.prepare('SELECT a.id, a.role_id, u.email, u.full_name FROM admins a JOIN users u ON u.id = a.user_id WHERE a.user_id = ? LIMIT 1').bind(userId).first<{ id: number; role_id: number; email: string; full_name: string }>();
    if (!current) return json({ error: 'Administrator record not found.' }, 404);
    const permissionRows = await db.prepare('SELECT id, code FROM permissions').all<{ id: number; code: string }>();
    const permissionIds = new Map(permissionRows.results.map(row => [row.code, Number(row.id)]));
    const unknown = requested.find(code => !permissionIds.has(code));
    if (unknown) return json({ error: 'Unknown permission option: ' + unknown }, 400);
    const callerPermissions = new Set(auth.admin!.permissions);
    if (requested.some(code => !callerPermissions.has(code))) return json({ error: 'You cannot grant permissions that you do not hold yourself.' }, 403);
    const keepsManage = body.isActive && requested.includes('admins:manage');
    if (userId === auth.id && !keepsManage) return json({ error: 'You cannot deactivate your own admin account or remove your own admin management permission.' }, 400);
    if (!keepsManage) {
      const count = await db.prepare("SELECT COUNT(DISTINCT a.user_id) AS total FROM admins a JOIN role_permissions rp ON rp.role_id = a.role_id JOIN permissions p ON p.id = rp.permission_id WHERE a.is_active = 1 AND p.code = 'admins:manage' AND a.user_id <> ?").bind(userId).first<{ total: number }>();
      if (Number(count?.total || 0) === 0) return json({ error: 'At least one active administrator must keep admin management permission.' }, 400);
    }
    const role = await resolveD1AdminRole(db, userId, requested, permissionIds, body.rolePreset);
    const now = new Date().toISOString();
    await db.batch([
      db.prepare('UPDATE admins SET role_id = ?, department = ?, is_active = ? WHERE user_id = ?').bind(role.roleId, department, body.isActive ? 1 : 0, userId),
      db.prepare("INSERT INTO audit_logs (actor_user_id, actor_role, action, resource_type, resource_id, details_redacted, ip_address, created_at) VALUES (?, ?, 'admin.permissions_updated', 'admin', ?, ?, ?, ?)").bind(auth.id, auth.admin!.roleName, String(userId), JSON.stringify({ email: current.email, department, isActive: body.isActive, role: role.roleName, permissions: requested }), request.headers.get('cf-connecting-ip') || '', now),
      db.prepare("INSERT INTO notifications (user_id, title, message, type, is_read, created_at) VALUES (?, 'Message from Admin: Admin Permissions Updated', ?, ?, 0, ?)").bind(userId, body.isActive ? 'Your administrator permissions were updated.' : 'Your administrator access has been paused.', body.isActive ? 'info' : 'warning', now),
    ]);
    return json({ ok: true, message: 'Updated administrator ' + current.full_name + '.' });
  }

  // DELETE /api/admin/admins/:userId — demote an administrator without deleting the user or wallet.
  const adminDeleteMatch = method === 'DELETE' ? path.match(/^\/api\/admin\/admins\/(\d+)$/) : null;
  if (adminDeleteMatch) {
    const auth = await requireAdminUser('admins:manage');
    if (auth instanceof Response) return auth;
    const userId = Number(adminDeleteMatch[1]);
    if (userId === auth.id) return json({ error: 'You cannot remove your own administrator access.' }, 400);
    const current = await db.prepare('SELECT a.id, a.role_id, r.name AS role_name, r.is_system, u.email, u.full_name FROM admins a JOIN roles r ON r.id = a.role_id JOIN users u ON u.id = a.user_id WHERE a.user_id = ? LIMIT 1').bind(userId).first<{ id: number; role_id: number; role_name: string; is_system: number; email: string; full_name: string }>();
    if (!current) return json({ error: 'Administrator record not found.' }, 404);
    const count = await db.prepare("SELECT COUNT(DISTINCT a.user_id) AS total FROM admins a JOIN role_permissions rp ON rp.role_id = a.role_id JOIN permissions p ON p.id = rp.permission_id WHERE a.is_active = 1 AND p.code = 'admins:manage' AND a.user_id <> ?").bind(userId).first<{ total: number }>();
    if (Number(count?.total || 0) === 0) return json({ error: 'Cannot remove the last active administrator with admin management permission.' }, 400);
    const now = new Date().toISOString();
    const statements = [
      db.prepare('DELETE FROM admins WHERE user_id = ?').bind(userId),
      db.prepare("UPDATE users SET account_role = 'customer', updated_at = ? WHERE id = ?").bind(now, userId),
      db.prepare("DELETE FROM roles WHERE id = ? AND is_system = 0 AND name = ? AND NOT EXISTS (SELECT 1 FROM admins WHERE role_id = ?)").bind(current.role_id, 'Custom Admin #' + userId, current.role_id),
      db.prepare("INSERT INTO audit_logs (actor_user_id, actor_role, action, resource_type, resource_id, details_redacted, ip_address, created_at) VALUES (?, ?, 'admin.demoted', 'admin', ?, ?, ?, ?)").bind(auth.id, auth.admin!.roleName, String(userId), JSON.stringify({ email: current.email }), request.headers.get('cf-connecting-ip') || '', now),
      db.prepare("INSERT INTO notifications (user_id, title, message, type, is_read, created_at) VALUES (?, 'Message from Admin: Admin Access Removed', 'Your administrator access was removed and your account is now a standard customer account.', 'warning', 0, ?)").bind(userId, now),
    ];
    await db.batch(statements);
    return json({ ok: true, message: current.full_name + ' has been reverted to a customer account.' });
  }

  // GET /api/admin/admins/candidates
  if (method === 'GET' && path === '/api/admin/admins/candidates') {
    const auth = await requireAdminUser('admins:manage');
    if (auth instanceof Response) return auth;
    const q = (url.searchParams.get('q') || '').trim().toLowerCase();
    const rows = await db.prepare("SELECT id, full_name AS fullName, email, phone, account_status AS accountStatus FROM users WHERE account_role <> 'admin' AND (? = '' OR lower(email) LIKE ? OR lower(full_name) LIKE ? OR lower(phone) LIKE ?) ORDER BY created_at DESC LIMIT 20").bind(q, '%' + q + '%', '%' + q + '%', '%' + q + '%').all<Record<string, unknown>>();
    return json({ candidates: rows.results });
  }

  // Admin notifications
  if (method === 'GET' && path === '/api/admin/notifications') {
    const auth = await requireAdminUser();
    if (auth instanceof Response) return auth;
    const rows = await db
      .prepare('SELECT id, user_id, title, message, type, is_read, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
      .bind(auth.id)
      .all<Record<string, unknown>>();
    return json({
      notifications: rows.results.map((n) => ({
        id: Number(n.id),
        userId: Number(n.user_id),
        title: String(n.title),
        message: String(n.message),
        type: String(n.type),
        isRead: Boolean(Number(n.is_read)),
        createdAt: String(n.created_at),
      })),
    });
  }

  if (method === 'POST' && path === '/api/admin/notifications/mark-read') {
    const auth = await requireAdminUser();
    if (auth instanceof Response) return auth;
    await db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').bind(auth.id).run();
    return json({ ok: true });
  }

  const readAdminNotif = method === 'POST' ? path.match(/^\/api\/admin\/notifications\/(\d+)\/read$/) : null;
  if (readAdminNotif) {
    const auth = await requireAdminUser();
    if (auth instanceof Response) return auth;
    await db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').bind(Number(readAdminNotif[1]), auth.id).run();
    return json({ ok: true });
  }

  // POST /api/admin/notifications/send
  if (method === 'POST' && path === '/api/admin/notifications/send') {
    const auth = await requireAdminUser('customers:manage');
    if (auth instanceof Response) return auth;
    const body = (await request.json().catch(() => ({}))) as { target?: string; userId?: number; title?: string; message?: string; type?: string };
    const titleInput = String(body.title || '').trim();
    const message = String(body.message || '').trim();
    const type = body.type || 'info';
    if (!['all', 'single'].includes(String(body.target)) || titleInput.length < 2 || titleInput.length > 100 || message.length < 4 || message.length > 600 || !['info', 'success', 'warning'].includes(String(type))) return json({ error: 'Provide a valid recipient, title, message and notification type.' }, 400);
    const title = /^message from admin/i.test(titleInput) ? titleInput : 'Message from Admin: ' + titleInput;
    const now = new Date().toISOString();
    if (body.target === 'single') {
      const userId = Number(body.userId);
      if (!Number.isSafeInteger(userId) || userId <= 0) return json({ error: 'Select a valid customer.' }, 400);
      const recipient = await db.prepare("SELECT id FROM users WHERE id = ? AND account_role = 'customer' LIMIT 1").bind(userId).first<{ id: number }>();
      if (!recipient) return json({ error: 'Customer not found.' }, 404);
      await db.prepare('INSERT INTO notifications (user_id, title, message, type, is_read, created_at) VALUES (?, ?, ?, ?, 0, ?)').bind(userId, title, message, type, now).run();
    } else {
      await db.prepare("INSERT INTO notifications (user_id, title, message, type, is_read, created_at) SELECT id, ?, ?, ?, 0, ? FROM users WHERE account_role = 'customer'").bind(title, message, type, now).run();
    }
    await db.prepare("INSERT INTO audit_logs (actor_user_id, actor_role, action, resource_type, resource_id, details_redacted, ip_address, created_at) VALUES (?, ?, 'admin.notification_sent', 'notification', ?, ?, ?, ?)").bind(auth.id, auth.admin!.roleName, body.target === 'single' ? String(body.userId) : 'all_customers', JSON.stringify({ target: body.target, title, type, messageLength: message.length }), request.headers.get('cf-connecting-ip') || '', now).run();
    return json({ ok: true, message: 'Notification sent.' });
  }

  // POST /api/admin/notifications/work-order-reviewed
  if (method === 'POST' && path === '/api/admin/notifications/work-order-reviewed') {
    const auth = await requireAdminUser();
    if (auth instanceof Response) return auth;
    const body = (await request.json().catch(() => ({}))) as { reference?: string };
    const reference = String(body.reference || '').trim();
    if (!/^(?:NT-)?VER-[A-Z0-9-]{4,76}$/i.test(reference)) return json({ error: 'Invalid request reference.' }, 400);
    const result = await db.prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ? AND lower(title) LIKE 'new work order:%' AND lower(message) LIKE ?").bind(auth.id, '%' + reference.toLowerCase() + '%').run();
    return json({ ok: true, reviewedCount: Number(result.meta.changes || 0) });
  }

  // GET / PUT /api/admin/theme
  if (method === 'GET' && path === '/api/admin/theme') {
    const auth = await requireAdminUser('api_config:manage');
    if (auth instanceof Response) return auth;
    const row = await db.prepare('SELECT endpoint_mappings_json FROM api_configurations ORDER BY id DESC LIMIT 1').first<{ endpoint_mappings_json: string | null }>();
    const mappings = parseJsonSafe<Record<string, unknown>>(row?.endpoint_mappings_json, {});
    const theme = normalizeSiteTheme(mappings[SITE_THEME_STORAGE_KEY]);
    return json({ ok: true, theme, presets: THEME_PRESETS });
  }

  if (method === 'PUT' && path === '/api/admin/theme') {
    const auth = await requireAdminUser('api_config:manage');
    if (auth instanceof Response) return auth;
    const body = await request.json().catch(() => null);
    const parsed = parseSiteThemeUpdate(body);
    if (!parsed.ok) {
      return json({ error: parsed.error }, 400);
    }
    const nextTheme = parsed.theme;
    const now = new Date().toISOString();
    const row = await db.prepare('SELECT id, endpoint_mappings_json FROM api_configurations ORDER BY id DESC LIMIT 1').first<{ id: number; endpoint_mappings_json: string | null }>();
    if (row?.id) {
      const mappings = parseJsonSafe<Record<string, unknown>>(row.endpoint_mappings_json, {});
      mappings[SITE_THEME_STORAGE_KEY] = nextTheme;
      await db
        .prepare('UPDATE api_configurations SET endpoint_mappings_json = ?, updated_by_admin_id = ?, updated_at = ? WHERE id = ?')
        .bind(JSON.stringify(mappings), auth.admin!.adminId, now, row.id)
        .run();
    } else {
      await db
        .prepare("INSERT INTO api_configurations (provider_name, environment, endpoint_mappings_json, updated_by_admin_id, updated_at) VALUES ('VerifyPlatform', 'mock', ?, ?, ?)")
        .bind(JSON.stringify({ [SITE_THEME_STORAGE_KEY]: nextTheme }), auth.admin!.adminId, now)
        .run();
    }
    await db
      .prepare("INSERT INTO audit_logs (actor_user_id, actor_role, action, resource_type, resource_id, details_redacted, ip_address, created_at) VALUES (?, ?, 'site_theme.updated', 'site_theme', 'global', ?, ?, ?)")
      .bind(
        auth.id,
        auth.admin!.roleName,
        JSON.stringify({ presetId: nextTheme.presetId, primary: nextTheme.primary, primaryDark: nextTheme.primaryDark }),
        request.headers.get('cf-connecting-ip') || '',
        now,
      )
      .run();
    return json({ ok: true, theme: nextTheme });
  }

  // Read-only Database Summary, Redacted JSON Summary & D1 SQL Backup Exports
  if (
    method === 'GET' &&
    (path === '/api/admin/database/summary' ||
      path === '/api/admin/database/export/summary.json' ||
      path === '/api/admin/database/export/d1.sql')
  ) {
    const auth = await requireAdminUser('admins:manage');
    if (auth instanceof Response) return auth;

    const D1_TABLES: Array<{
      name: string;
      category: string;
      exportPolicy: 'included' | 'included_redacted' | 'excluded';
      notes: string;
    }> = [
      { name: 'roles', category: 'Accounts & Access', exportPolicy: 'included', notes: 'RBAC role definitions' },
      { name: 'permissions', category: 'Accounts & Access', exportPolicy: 'included', notes: 'RBAC permission codes' },
      { name: 'role_permissions', category: 'Accounts & Access', exportPolicy: 'included', notes: 'Role-to-permission mappings' },
      { name: 'users', category: 'Accounts & Access', exportPolicy: 'included_redacted', notes: 'Accounts preserved; OTP & reset tokens excluded. Password/PIN hashes hidden on screen.' },
      { name: 'admins', category: 'Accounts & Access', exportPolicy: 'included', notes: 'Administrator role assignments' },
      { name: 'sessions', category: 'Logs & Security', exportPolicy: 'excluded', notes: 'Excluded for security; users sign in fresh on the new host.' },
      { name: 'wallets', category: 'Wallets & Finance', exportPolicy: 'included', notes: 'Customer wallet balances (kobo) preserved' },
      { name: 'wallet_transactions', category: 'Wallets & Finance', exportPolicy: 'included', notes: 'Complete wallet credit, debit & refund ledger' },
      { name: 'verification_services', category: 'Services & Config', exportPolicy: 'included', notes: 'Service catalog, pricing & margins' },
      { name: 'verification_requests', category: 'Verifications', exportPolicy: 'included', notes: 'Verification history (identifiers already masked/hashed)' },
      { name: 'verification_results', category: 'Verifications', exportPolicy: 'included', notes: 'Encrypted result records preserved (never displayed here)' },
      { name: 'payment_transactions', category: 'Wallets & Finance', exportPolicy: 'included', notes: 'Paystack funding & payment history preserved' },
      { name: 'notifications', category: 'Accounts & Access', exportPolicy: 'included', notes: 'Account & admin notification records' },
      { name: 'api_configurations', category: 'Services & Config', exportPolicy: 'included_redacted', notes: 'Active provider and Paystack settings; encrypted API keys & webhook secrets excluded from export.' },
      { name: 'api_request_logs', category: 'Logs & Security', exportPolicy: 'included', notes: 'Redacted provider request logs' },
      { name: 'audit_logs', category: 'Logs & Security', exportPolicy: 'included', notes: 'Administrative audit trail' },
      { name: 'customer_api_keys', category: 'Logs & Security', exportPolicy: 'included', notes: 'Key prefixes & SHA-256 hashes only (raw keys are never stored)' },
      { name: 'dedicated_virtual_accounts', category: 'Wallets & Finance', exportPolicy: 'included', notes: 'Dedicated virtual account assignments' },
    ];

    const noStoreHeaders = {
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      'X-Content-Type-Options': 'nosniff',
    };

    const existingRes = await db
      .prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`)
      .all<{ name: string }>();
    const existingSet = new Set((existingRes.results || []).map((r) => String(r.name)));

    if (path === '/api/admin/database/summary' || path === '/api/admin/database/export/summary.json') {
      const tables = [];
      let totalRows = 0;
      let presentTables = 0;

      for (const spec of D1_TABLES) {
        if (!existingSet.has(spec.name)) {
          tables.push({ ...spec, exists: false, rowCount: 0 });
          continue;
        }
        presentTables += 1;
        const cntRow = await db.prepare(`SELECT COUNT(*) AS cnt FROM "${spec.name}"`).first<{ cnt: number }>();
        const rowCount = Number(cntRow?.cnt || 0);
        totalRows += rowCount;
        tables.push({ ...spec, exists: true, rowCount });
      }

      const rowMap = new Map(tables.map((t) => [t.name, t.rowCount]));
      const uRow = existingSet.has('users')
        ? await db
            .prepare(
              `SELECT
                 SUM(CASE WHEN account_role = 'customer' THEN 1 ELSE 0 END) AS customers,
                 SUM(CASE WHEN account_role = 'admin' THEN 1 ELSE 0 END) AS admins
               FROM users`,
            )
            .first<{ customers: number | null; admins: number | null }>()
        : null;
      const wRow = existingSet.has('wallets')
        ? await db
            .prepare(
              `SELECT
                 COALESCE(SUM(balance_kobo), 0) AS balance_kobo,
                 COALESCE(SUM(total_funded_kobo), 0) AS funded_kobo,
                 COALESCE(SUM(total_spent_kobo), 0) AS spent_kobo
               FROM wallets`,
            )
            .first<{ balance_kobo: number | null; funded_kobo: number | null; spent_kobo: number | null }>()
        : null;

      const summary = {
        ok: true,
        readOnly: true,
        databaseEngine: 'Cloudflare D1 (SQLite)',
        targetDatabase: 'verify-plus-db',
        targetPlatform: 'Cloudflare D1 (SQLite)',
        inspectedAt: new Date().toISOString(),
        availableOptions: { settings: true, database: true, backup: true, exportData: true },
        secretProtection: {
          passwordsHidden: true,
          apiKeysHidden: true,
          sessionTokensExcluded: true,
          providerSecretsExcludedFromExport: true,
        },
        totals: {
          totalTables: D1_TABLES.length,
          presentTables,
          totalRows,
          customerAccounts: Number(uRow?.customers || 0),
          adminAccounts: Number(uRow?.admins || 0),
          totalWalletBalanceKobo: Number(wRow?.balance_kobo || 0),
          totalWalletFundedKobo: Number(wRow?.funded_kobo || 0),
          totalWalletSpentKobo: Number(wRow?.spent_kobo || 0),
          walletTransactions: rowMap.get('wallet_transactions') || 0,
          paymentTransactions: rowMap.get('payment_transactions') || 0,
          verificationRequests: rowMap.get('verification_requests') || 0,
        },
        tables,
      };

      if (path === '/api/admin/database/export/summary.json') {
        const stamp = new Date().toISOString().slice(0, 10);
        return new Response(JSON.stringify(summary, null, 2), {
          status: 200,
          headers: {
            ...noStoreHeaders,
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Disposition': `attachment; filename="verifyplus-database-summary-redacted-${stamp}.json"`,
          },
        });
      }

      return json(summary, 200, noStoreHeaders);
    }

    // GET /api/admin/database/export/d1.sql?mode=migration|safe
    const rawMode = (url.searchParams.get('mode') || 'migration').trim().toLowerCase();
    const mode: 'migration' | 'safe' = rawMode === 'safe' ? 'safe' : 'migration';
    const transientUserCols = new Set([
      'verification_code_hash',
      'verification_code_expires_at',
      'reset_token_hash',
      'reset_token_expires_at',
    ]);
    const apiSecretCols = new Set([
      'api_key_encrypted',
      'api_key_last4',
      'paystack_secret_key_encrypted',
      'paystack_secret_key_last4',
      'payment_webhook_secret_encrypted',
    ]);
    const safeRedactCols: Record<string, Set<string>> = {
      users: new Set(['password_hash', 'transaction_pin_hash']),
      customer_api_keys: new Set(['key_hash']),
      verification_results: new Set(['authorized_data_encrypted']),
    };

    const sqlLiteral = (val: unknown): string => {
      if (val === null || val === undefined) return 'NULL';
      if (typeof val === 'boolean') return val ? '1' : '0';
      if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
      if (typeof val === 'object') {
        return `'${JSON.stringify(val).replace(/\0/g, '').replace(/'/g, "''")}'`;
      }
      return `'${String(val).replace(/\0/g, '').replace(/'/g, "''")}'`;
    };

    const lines: string[] = [
      '-- Verify Plus read-only backup exported from Cloudflare D1 (verify-plus-db)',
      `-- Export mode: ${mode === 'safe' ? 'safe-redacted' : 'migration'}`,
      `-- Generated at: ${new Date().toISOString()}`,
      '-- Safety: READ-ONLY export. Source database was not modified, deleted, or reset.',
      '-- Excluded for security: sessions table, user OTP/reset tokens, and encrypted API/Paystack/webhook secrets.',
      'PRAGMA foreign_keys = OFF;',
      '',
    ];

    for (const spec of D1_TABLES) {
      if (spec.exportPolicy === 'excluded') {
        lines.push(`-- Skipped table (${spec.name}): ${spec.notes}`, '');
        continue;
      }
      if (!existingSet.has(spec.name)) {
        lines.push(`-- Skipped missing table: ${spec.name}`, '');
        continue;
      }
      const res = await db.prepare(`SELECT * FROM "${spec.name}" ORDER BY 1 ASC`).all<Record<string, unknown>>();
      const rows = res.results || [];
      lines.push(`-- Table: ${spec.name} (${rows.length} rows)`);
      if (rows.length === 0) {
        lines.push('');
        continue;
      }
      const cols = Object.keys(rows[0]);
      const colList = cols.map((c) => `"${c.replace(/"/g, '""')}"`).join(', ');
      const redactSet = mode === 'safe' ? safeRedactCols[spec.name] : undefined;
      for (const row of rows) {
        const vals = cols.map((col) => {
          if (spec.name === 'users' && transientUserCols.has(col)) return 'NULL';
          if ((spec.name === 'api_configurations') && apiSecretCols.has(col)) return 'NULL';
          if (redactSet?.has(col)) return 'NULL';
          return sqlLiteral(row[col]);
        });
        lines.push(`INSERT OR IGNORE INTO "${spec.name}" (${colList}) VALUES (${vals.join(', ')});`);
      }
      lines.push('');
    }
    lines.push('PRAGMA foreign_keys = ON;');

    const stamp = new Date().toISOString().slice(0, 10);
    const filename =
      mode === 'safe'
        ? `verifyplus-d1-backup-safe-${stamp}.sql`
        : `verifyplus-d1-migration-backup-${stamp}.sql`;

    return new Response(`${lines.join('\n')}\n`, {
      status: 200,
      headers: {
        ...noStoreHeaders,
        'Content-Type': 'application/sql; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  }

  return null;
}
