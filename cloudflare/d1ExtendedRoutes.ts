import crypto from 'node:crypto';
import type { D1Database, SessionUser, WorkerApiEnv } from './d1Api.ts';
import {
  generateSessionToken,
  hashScryptPassword,
  safeTimingEqual,
  sha256Hex,
  verifyScryptPassword,
} from './d1Crypto.ts';

interface ExtendedRouteDeps {
  json: (data: unknown, status?: number, extraHeaders?: Record<string, string>) => Response;
  buildSessionCookie: (token: string, clear?: boolean) => string;
  getAuthenticatedUser: (request: Request, db: D1Database) => Promise<SessionUser | null>;
}

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 14;

export async function handleD1ExtendedRoutes(
  request: Request,
  env: WorkerApiEnv,
  db: D1Database,
  deps: ExtendedRouteDeps,
): Promise<Response | null> {
  const { json, buildSessionCookie, getAuthenticatedUser } = deps;
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  // POST /api/auth/claim-admin (one-time initial Super Admin bootstrap; locked once any admin exists)
  if (method === 'POST' && path === '/api/auth/claim-admin') {
    const body = (await request.json().catch(() => ({}))) as {
      fullName?: string;
      email?: string;
      password?: string;
      setupPasscode?: string;
    };
    const envPasscode = (env.ADMIN_SETUP_PASSWORD || '').trim();
    if (!envPasscode) {
      return json(
        {
          error: 'Initial administrator setup is disabled until ADMIN_SETUP_PASSWORD is configured as a Worker secret.',
          code: 'ADMIN_BOOTSTRAP_NOT_CONFIGURED',
        },
        503,
      );
    }
    if (!safeTimingEqual(body.setupPasscode || '', envPasscode)) {
      return json({ error: 'Invalid admin setup passcode.' }, 403);
    }

    const fullName = (body.fullName || '').trim();
    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';
    if (fullName.length < 2 || fullName.length > 120) return json({ error: 'Full name is required.' }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'Valid email address is required.' }, 400);
    if (password.length < 10 || password.length > 128) {
      return json({ error: 'Admin password must be at least 10 characters.' }, 400);
    }

    const adminCountRow = await db.prepare('SELECT COUNT(*) AS cnt FROM admins').first<{ cnt: number }>();
    if (Number(adminCountRow?.cnt || 0) > 0) {
      return json({ error: 'Administrator account has already been configured. Please sign in.' }, 409);
    }

    const superRole = await db
      .prepare("SELECT id FROM roles WHERE name = 'Super Admin' LIMIT 1")
      .first<{ id: number }>();
    if (!superRole?.id) {
      return json({ error: 'Default Super Admin role is missing. Run D1 migrations first.' }, 500);
    }

    const passwordHash = await hashScryptPassword(password);
    const nowIso = new Date().toISOString();
    const existingUser = await db
      .prepare('SELECT id FROM users WHERE lower(email) = ? LIMIT 1')
      .bind(email)
      .first<{ id: number }>();

    let userId = existingUser ? Number(existingUser.id) : 0;
    if (userId) {
      await db
        .prepare(
          `UPDATE users SET full_name = ?, password_hash = ?, account_role = 'admin', account_status = 'active', updated_at = ? WHERE id = ?`,
        )
        .bind(fullName, passwordHash, nowIso, userId)
        .run();
    } else {
      const inserted = await db
        .prepare(
          `INSERT INTO users (email, phone, full_name, company_name, password_hash, account_role, account_status, email_verified, phone_verified, created_at, updated_at)
           VALUES (?, '', ?, 'Verify Plus Operations', ?, 'admin', 'active', 1, 0, ?, ?)`,
        )
        .bind(email, fullName, passwordHash, nowIso, nowIso)
        .run();
      userId = Number(inserted.meta.last_row_id || 0);
      if (!userId) return json({ error: 'Unable to create administrator account.' }, 500);
      await db
        .prepare(
          `INSERT OR IGNORE INTO wallets (user_id, currency, balance_kobo, total_funded_kobo, total_spent_kobo, version, updated_at)
           VALUES (?, 'NGN', 0, 0, 0, 1, ?)`,
        )
        .bind(userId, nowIso)
        .run();
    }

    const token = generateSessionToken();
    const tokenHash = sha256Hex(token);
    const expiresIso = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000).toISOString();
    const ip = request.headers.get('cf-connecting-ip') || '';
    const ua = (request.headers.get('user-agent') || '').slice(0, 250);

    // Guard against concurrent first-admin creation with conditional INSERT SELECT.
    const adminInsert = await db
      .prepare(
        `INSERT INTO admins (user_id, role_id, department, is_active, created_at)
         SELECT ?, ?, 'Platform Operations', 1, ?
         WHERE (SELECT COUNT(*) FROM admins) = 0`,
      )
      .bind(userId, superRole.id, nowIso)
      .run();

    if ((adminInsert.meta.changes || 0) === 0) {
      return json({ error: 'Administrator account has already been configured. Please sign in.' }, 409);
    }

    await db
      .prepare('INSERT INTO sessions (user_id, token_hash, user_agent, ip_address, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(userId, tokenHash, ua, ip, expiresIso, nowIso)
      .run();

    const fakeAuthReq = new Request(request.url, { headers: { Authorization: `Bearer ${token}` } });
    const user = await getAuthenticatedUser(fakeAuthReq, db);
    return json({ user, token, message: 'Initial Super Admin account configured successfully.' }, 201, {
      'Set-Cookie': buildSessionCookie(token),
    });
  }

  // POST /api/auth/recover-imported-admin (one-time recovery for a redacted database import)
  // The importer must set password_hash to the exact sentinel 'RESET_REQUIRED'.
  // Recovery is possible only for the existing active Super Admin, with the
  // ADMIN_SETUP_PASSWORD Worker secret, and only while the sentinel is present.
  if (method === 'POST' && path === '/api/auth/recover-imported-admin') {
    const body = (await request.json().catch(() => ({}))) as {
      email?: string;
      password?: string;
      setupPasscode?: string;
    };
    const envPasscode = (env.ADMIN_SETUP_PASSWORD || '').trim();
    if (envPasscode.length < 32) {
      return json({ error: 'Admin recovery requires ADMIN_SETUP_PASSWORD to be configured as a strong secret of at least 32 characters.', code: 'ADMIN_RECOVERY_NOT_CONFIGURED' }, 503);
    }
    if (!safeTimingEqual(body.setupPasscode || '', envPasscode)) {
      return json({ error: 'Invalid admin recovery passcode.' }, 403);
    }

    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
      return json({ error: 'Valid administrator email address is required.' }, 400);
    }
    if (password.length < 10 || password.length > 128) {
      return json({ error: 'New administrator password must be at least 10 characters.' }, 400);
    }

    const adminCount = await db.prepare('SELECT COUNT(*) AS cnt FROM admins').first<{ cnt: number }>();
    if (Number(adminCount?.cnt || 0) !== 1) {
      return json({ error: 'Recovery is allowed only when exactly one administrator account exists.' }, 409);
    }
    const admin = await db.prepare(
      `SELECT u.id, u.full_name
       FROM users u
       INNER JOIN admins a ON a.user_id = u.id
       INNER JOIN roles r ON r.id = a.role_id
       WHERE lower(u.email) = ?
         AND u.password_hash = 'RESET_REQUIRED'
         AND u.account_status = 'active'
         AND a.is_active = 1
         AND r.name = 'Super Admin'
       LIMIT 1`,
    ).bind(email).first<{ id: number; full_name: string }>();
    if (!admin) {
      return json({ error: 'No matching imported administrator is awaiting password recovery.' }, 404);
    }

    const nowIso = new Date().toISOString();
    const passwordHash = await hashScryptPassword(password);
    const updated = await db.prepare(
      "UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ? AND password_hash = 'RESET_REQUIRED'",
    ).bind(passwordHash, nowIso, admin.id).run();
    if (Number(updated.meta.changes || 0) !== 1) {
      return json({ error: 'Administrator recovery has already been completed. Please sign in.' }, 409);
    }

    const token = generateSessionToken();
    const tokenHash = sha256Hex(token);
    const expiresIso = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000).toISOString();
    await db.batch([
      db.prepare('INSERT INTO sessions (user_id, token_hash, user_agent, ip_address, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(admin.id, tokenHash, (request.headers.get('user-agent') || '').slice(0, 250), request.headers.get('cf-connecting-ip') || '', expiresIso, nowIso),
      db.prepare("INSERT INTO audit_logs (actor_user_id, actor_role, action, resource_type, resource_id, details_redacted, ip_address, created_at) VALUES (?, 'Super Admin', 'auth.imported_admin_recovered', 'user', ?, ?, ?, ?)")
        .bind(admin.id, String(admin.id), JSON.stringify({ method: 'one_time_setup_passcode' }), request.headers.get('cf-connecting-ip') || '', nowIso),
    ]);

    const fakeAuthReq = new Request(request.url, { headers: { Authorization: `Bearer ${token}` } });
    const user = await getAuthenticatedUser(fakeAuthReq, db);
    return json({ user, token, message: 'Imported administrator password set successfully. Save your new password securely.' }, 200, {
      'Set-Cookie': buildSessionCookie(token),
    });
  }

  // POST /api/auth/register
  if (method === 'POST' && path === '/api/auth/register') {
    const body = (await request.json().catch(() => ({}))) as {
      fullName?: string;
      email?: string;
      phone?: string;
      companyName?: string;
      password?: string;
    };
    const fullName = (body.fullName || '').trim();
    const email = (body.email || '').trim().toLowerCase();
    const phone = (body.phone || '').trim();
    const companyName = (body.companyName || '').trim();
    const password = body.password || '';

    if (fullName.length < 2 || fullName.length > 120) return json({ error: 'Full name is required.' }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'Valid email address is required.' }, 400);
    if (phone.length < 7 || phone.length > 25) return json({ error: 'Valid phone number is required.' }, 400);
    if (password.length < 8 || password.length > 128) return json({ error: 'Password must be at least 8 characters.' }, 400);

    const existing = await db.prepare('SELECT id FROM users WHERE lower(email) = ? LIMIT 1').bind(email).first<{ id: number }>();
    if (existing) {
      return json({ error: 'An account with this email already exists. Please sign in.' }, 409);
    }

    const passwordHash = await hashScryptPassword(password);
    const nowIso = new Date().toISOString();

    const insertUser = await db
      .prepare(
        `INSERT INTO users (email, phone, full_name, company_name, password_hash, account_role, account_status, email_verified, phone_verified, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'customer', 'active', 0, 0, ?, ?)`,
      )
      .bind(email, phone, fullName, companyName, passwordHash, nowIso, nowIso)
      .run();

    const userId = Number(insertUser.meta.last_row_id || 0);
    if (!userId) return json({ error: 'Unable to create account.' }, 500);

    const token = generateSessionToken();
    const tokenHash = sha256Hex(token);
    const expiresIso = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000).toISOString();
    const ip = request.headers.get('cf-connecting-ip') || '';
    const ua = (request.headers.get('user-agent') || '').slice(0, 250);

    await db.batch([
      db
        .prepare(
          `INSERT INTO wallets (user_id, currency, balance_kobo, total_funded_kobo, total_spent_kobo, version, updated_at)
           VALUES (?, 'NGN', 0, 0, 0, 1, ?)`,
        )
        .bind(userId, nowIso),
      db
        .prepare(
          `INSERT INTO sessions (user_id, token_hash, user_agent, ip_address, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(userId, tokenHash, ua, ip, expiresIso, nowIso),
      db
        .prepare(
          `INSERT INTO notifications (user_id, title, message, type, is_read, created_at)
           VALUES (?, 'Welcome to Verify Plus', 'Your account and NGN wallet are ready.', 'success', 0, ?)`,
        )
        .bind(userId, nowIso),
    ]);

    const fakeAuthReq = new Request(request.url, { headers: { Authorization: `Bearer ${token}` } });
    const user = await getAuthenticatedUser(fakeAuthReq, db);
    return json({ user, token, message: 'Account created successfully.' }, 201, {
      'Set-Cookie': buildSessionCookie(token),
    });
  }

  // PATCH /api/auth/profile
  if (method === 'PATCH' && path === '/api/auth/profile') {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);

    const body = (await request.json().catch(() => ({}))) as {
      fullName?: string;
      phone?: string;
      companyName?: string;
      profilePictureDataUrl?: string | null;
    };

    const fullName = body.fullName !== undefined ? body.fullName.trim() : user.fullName;
    const phone = body.phone !== undefined ? body.phone.trim() : user.phone;
    const companyName = body.companyName !== undefined ? body.companyName.trim() : user.companyName;
    let profilePicture = user.profilePictureDataUrl;

    if (body.profilePictureDataUrl === null || body.profilePictureDataUrl === '') {
      profilePicture = null;
    } else if (typeof body.profilePictureDataUrl === 'string') {
      const pic = body.profilePictureDataUrl.trim();
      if (pic.length > 400_000 || !/^data:image\/(png|jpe?g|webp);base64,/i.test(pic)) {
        return json({ error: 'Profile picture must be a valid PNG, JPEG, or WebP image under 300 KB.' }, 400);
      }
      profilePicture = pic;
    }

    if (fullName.length < 2 || fullName.length > 120) return json({ error: 'Full name must be 2–120 characters.' }, 400);

    await db
      .prepare(
        `UPDATE users SET full_name = ?, phone = ?, company_name = ?, profile_picture_data_url = ?, updated_at = ? WHERE id = ?`,
      )
      .bind(fullName, phone, companyName, profilePicture, new Date().toISOString(), user.id)
      .run();

    const updated = await getAuthenticatedUser(request, db);
    return json({ user: updated, message: 'Profile updated successfully.' });
  }

  // POST /api/auth/change-password
  if (method === 'POST' && path === '/api/auth/change-password') {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);

    const body = (await request.json().catch(() => ({}))) as { currentPassword?: string; newPassword?: string };
    const currentPassword = body.currentPassword || '';
    const newPassword = body.newPassword || '';
    if (!currentPassword || newPassword.length < 8 || newPassword.length > 128) {
      return json({ error: 'Enter your current password and a new password of at least 8 characters.' }, 400);
    }

    const row = await db
      .prepare('SELECT password_hash FROM users WHERE id = ? LIMIT 1')
      .bind(user.id)
      .first<{ password_hash: string }>();
    if (!row || !(await verifyScryptPassword(currentPassword, row.password_hash))) {
      return json({ error: 'Current password is incorrect.' }, 400);
    }

    const newHash = await hashScryptPassword(newPassword);
    await db
      .prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?')
      .bind(newHash, new Date().toISOString(), user.id)
      .run();

    return json({ ok: true, message: 'Password updated successfully.' });
  }

  // POST /api/auth/pin
  if (method === 'POST' && path === '/api/auth/pin') {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);

    const body = (await request.json().catch(() => ({}))) as {
      pin?: string;
      currentPin?: string;
      password?: string;
    };
    const pin = (body.pin || '').trim();
    if (!/^\d{4}$/.test(pin)) return json({ error: 'Transaction PIN must be exactly 4 digits.' }, 400);

    if (user.hasTransactionPin) {
      const row = await db
        .prepare('SELECT password_hash, transaction_pin_hash FROM users WHERE id = ? LIMIT 1')
        .bind(user.id)
        .first<{ password_hash: string; transaction_pin_hash: string | null }>();
      const validCurrentPin = body.currentPin && row?.transaction_pin_hash
        ? await verifyScryptPassword(body.currentPin.trim(), row.transaction_pin_hash)
        : false;
      const validPassword = body.password && row?.password_hash
        ? await verifyScryptPassword(body.password, row.password_hash)
        : false;
      if (!validCurrentPin && !validPassword) {
        return json({ error: 'Enter your current PIN or account password to change your transaction PIN.' }, 400);
      }
    }

    const pinHash = await hashScryptPassword(pin);
    await db
      .prepare('UPDATE users SET transaction_pin_hash = ?, updated_at = ? WHERE id = ?')
      .bind(pinHash, new Date().toISOString(), user.id)
      .run();

    return json({ ok: true, message: 'Transaction PIN saved securely.' });
  }

  // GET /api/customer/dashboard
  if (method === 'GET' && path === '/api/customer/dashboard') {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);

    const [statsRow, recentVerRes, recentTxRes, notifRes, cfgRow] = await Promise.all([
      db
        .prepare(
          `SELECT
             COUNT(*) AS total,
             SUM(CASE WHEN status = 'succeeded' THEN 1 ELSE 0 END) AS succeeded,
             SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed,
             SUM(CASE WHEN status IN ('pending','processing','needs_reconciliation') THEN 1 ELSE 0 END) AS pending
           FROM verification_requests WHERE user_id = ?`,
        )
        .bind(user.id)
        .first<{ total: number; succeeded: number | null; failed: number | null; pending: number | null }>(),
      db
        .prepare(
          `SELECT vr.id, vr.reference, vs.name AS service_name, vs.code AS service_code,
                  vs.category AS service_category, vr.masked_identifier, vr.slip_type,
                  vr.verification_method, vr.is_refundable, vr.status, vr.environment,
                  vr.amount_charged_kobo, vr.provider_status, res.retention_expires_at,
                  CASE WHEN res.id IS NOT NULL THEN 1 ELSE 0 END AS has_result, vr.created_at
           FROM verification_requests vr
           JOIN verification_services vs ON vs.id = vr.service_id
           LEFT JOIN verification_results res ON res.request_id = vr.id
           WHERE vr.user_id = ?
           ORDER BY vr.created_at DESC LIMIT 10`,
        )
        .bind(user.id)
        .all<Record<string, unknown>>(),
      db
        .prepare(
          `SELECT id, reference, type, category, amount_kobo, status, description, created_at
           FROM wallet_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 6`,
        )
        .bind(user.id)
        .all<Record<string, unknown>>(),
      db
        .prepare(
          `SELECT id, user_id, title, message, type, is_read, created_at
           FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 8`,
        )
        .bind(user.id)
        .all<Record<string, unknown>>(),
      db.prepare('SELECT environment FROM api_configurations ORDER BY id DESC LIMIT 1').first<{ environment: string }>(),
    ]);

    const environment = cfgRow?.environment || 'mock';
    return json({
      wallet: user.wallet,
      stats: {
        total: Number(statsRow?.total || 0),
        succeeded: Number(statsRow?.succeeded || 0),
        failed: Number(statsRow?.failed || 0),
        pending: Number(statsRow?.pending || 0),
      },
      recentVerifications: recentVerRes.results.map((r) => ({
        id: Number(r.id),
        reference: String(r.reference),
        serviceName: String(r.service_name),
        serviceCode: String(r.service_code),
        serviceCategory: String(r.service_category),
        maskedIdentifier: String(r.masked_identifier),
        slipType: r.slip_type ? String(r.slip_type) : null,
        verificationMethod: r.verification_method ? String(r.verification_method) : null,
        isRefundable: Boolean(Number(r.is_refundable)),
        status: String(r.status),
        environment: String(r.environment),
        amountChargedKobo: Number(r.amount_charged_kobo),
        providerStatus: r.provider_status ? String(r.provider_status) : null,
        retentionExpiresAt: r.retention_expires_at ? String(r.retention_expires_at) : null,
        hasResult: Boolean(Number(r.has_result)),
        createdAt: String(r.created_at),
      })),
      recentTransactions: recentTxRes.results.map((t) => ({
        id: Number(t.id),
        reference: String(t.reference),
        type: String(t.type),
        category: String(t.category),
        amountKobo: Number(t.amount_kobo),
        status: String(t.status),
        description: String(t.description),
        createdAt: String(t.created_at),
      })),
      notifications: notifRes.results.map((n) => ({
        id: Number(n.id),
        userId: Number(n.user_id),
        title: String(n.title),
        message: String(n.message),
        type: String(n.type),
        isRead: Boolean(Number(n.is_read)),
        createdAt: String(n.created_at),
      })),
      environment,
      isMockMode: environment === 'mock',
    });
  }

  // GET /api/customer/verifications
  if (method === 'GET' && path === '/api/customer/verifications') {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);

    const rows = await db
      .prepare(
        `SELECT vr.id, vr.reference, vs.name AS service_name, vs.code AS service_code,
                vs.category AS service_category, vr.masked_identifier, vr.consent_purpose,
                vr.slip_type, vr.verification_method, vr.is_refundable, vr.status,
                vr.environment, vr.amount_charged_kobo, vr.provider_status, vr.error_message,
                res.retention_expires_at,
                CASE WHEN res.id IS NOT NULL THEN 1 ELSE 0 END AS has_result,
                vr.created_at, vr.completed_at
         FROM verification_requests vr
         JOIN verification_services vs ON vs.id = vr.service_id
         LEFT JOIN verification_results res ON res.request_id = vr.id
         WHERE vr.user_id = ?
         ORDER BY vr.created_at DESC LIMIT 100`,
      )
      .bind(user.id)
      .all<Record<string, unknown>>();

    return json({
      verifications: rows.results.map((r) => ({
        id: Number(r.id),
        reference: String(r.reference),
        serviceName: String(r.service_name),
        serviceCode: String(r.service_code),
        serviceCategory: String(r.service_category),
        maskedIdentifier: String(r.masked_identifier),
        consentPurpose: String(r.consent_purpose),
        slipType: r.slip_type ? String(r.slip_type) : null,
        verificationMethod: r.verification_method ? String(r.verification_method) : null,
        isRefundable: Boolean(Number(r.is_refundable)),
        status: String(r.status),
        environment: String(r.environment),
        amountChargedKobo: Number(r.amount_charged_kobo),
        providerStatus: r.provider_status ? String(r.provider_status) : null,
        errorMessage: r.error_message ? String(r.error_message) : null,
        retentionExpiresAt: r.retention_expires_at ? String(r.retention_expires_at) : null,
        hasResult: Boolean(Number(r.has_result)),
        createdAt: String(r.created_at),
        completedAt: r.completed_at ? String(r.completed_at) : null,
      })),
    });
  }

  // Notifications
  if (method === 'GET' && path === '/api/customer/notifications') {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);
    const rows = await db
      .prepare('SELECT id, user_id, title, message, type, is_read, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
      .bind(user.id)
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

  if (method === 'POST' && path === '/api/customer/notifications/mark-read') {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);
    await db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').bind(user.id).run();
    return json({ ok: true });
  }

  const readNotifMatch = method === 'POST' ? path.match(/^\/api\/customer\/notifications\/(\d+)\/read$/) : null;
  if (readNotifMatch) {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);
    await db
      .prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?')
      .bind(Number(readNotifMatch[1]), user.id)
      .run();
    return json({ ok: true });
  }

  // Developer API Keys
  if (method === 'GET' && path === '/api/customer/api-keys') {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);
    const rows = await db
      .prepare(
        'SELECT id, name, key_prefix, is_active, last_used_at, created_at FROM customer_api_keys WHERE user_id = ? ORDER BY created_at DESC',
      )
      .bind(user.id)
      .all<Record<string, unknown>>();
    return json({
      keys: rows.results.map((k) => ({
        id: Number(k.id),
        name: String(k.name),
        keyPrefix: String(k.key_prefix),
        isActive: Boolean(Number(k.is_active)),
        lastUsedAt: k.last_used_at ? String(k.last_used_at) : null,
        createdAt: String(k.created_at),
      })),
    });
  }

  if (method === 'POST' && path === '/api/customer/api-keys') {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);
    const body = (await request.json().catch(() => ({}))) as { name?: string };
    const name = (body.name || '').trim();
    if (name.length < 2 || name.length > 80) return json({ error: 'API key name must be 2–80 characters.' }, 400);

    const rawKey = `nt_live_${crypto.randomBytes(24).toString('hex')}`;
    const keyPrefix = rawKey.slice(0, 14);
    const keyHash = sha256Hex(rawKey);
    const nowIso = new Date().toISOString();

    const inserted = await db
      .prepare(
        `INSERT INTO customer_api_keys (user_id, name, key_prefix, key_hash, is_active, created_at)
         VALUES (?, ?, ?, ?, 1, ?)`,
      )
      .bind(user.id, name, keyPrefix, keyHash, nowIso)
      .run();

    return json(
      {
        key: {
          id: Number(inserted.meta.last_row_id || 0),
          name,
          keyPrefix,
          isActive: true,
          lastUsedAt: null,
          createdAt: nowIso,
        },
        secretKey: rawKey,
        message: 'API key created. Copy it now—you will not be able to view it again.',
      },
      201,
    );
  }

  const delKeyMatch = method === 'DELETE' ? path.match(/^\/api\/customer\/api-keys\/(\d+)$/) : null;
  if (delKeyMatch) {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);
    await db
      .prepare('DELETE FROM customer_api_keys WHERE id = ? AND user_id = ?')
      .bind(Number(delKeyMatch[1]), user.id)
      .run();
    return json({ ok: true, message: 'API key revoked.' });
  }

  // Silence unused env warning while keeping signature uniform
  void env;
  return null;
}
