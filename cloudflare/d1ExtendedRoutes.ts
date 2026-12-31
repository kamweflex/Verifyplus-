import crypto from 'node:crypto';
import type { D1Database, D1Result, SessionUser, WorkerApiEnv } from './d1Api.ts';
import {
  generateSessionToken,
  generateSecureToken,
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
const AUTH_RATE_WINDOW_MS = 15 * 60 * 1000;
async function consumeAuthRateLimit(db: D1Database, key: string, limit: number): Promise<boolean> {
  const now = Date.now();
  const windowStart = now - AUTH_RATE_WINDOW_MS;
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


async function sendResendEmail(apiKey: string, payload: Record<string, unknown>): Promise<boolean> {
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      redirect: 'error',
      signal: AbortSignal.timeout(8_000),
    });
    await response.body?.cancel().catch(() => undefined);
    return response.ok;
  } catch {
    return false;
  }
}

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
    const bootstrapIp = request.headers.get('cf-connecting-ip') || 'unknown';
    if (!(await consumeAuthRateLimit(db, `claim-admin:ip:${sha256Hex(bootstrapIp)}`, 5))) {
      return json({ error: 'Too many administrator setup attempts. Please try again later.' }, 429);
    }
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

    // Run all account/admin mutations in one D1 batch (transaction). Every user
    // mutation is conditional on no administrator existing, so a competing
    // bootstrap cannot modify a customer after the first claim commits.
    const statements = existingUser
      ? [
          db.prepare(
            `UPDATE users SET full_name = ?, password_hash = ?, account_role = 'admin', account_status = 'active', updated_at = ?
             WHERE id = ? AND (SELECT COUNT(*) FROM admins) = 0`,
          ).bind(fullName, passwordHash, nowIso, Number(existingUser.id)),
          db.prepare(
            `INSERT INTO admins (user_id, role_id, department, is_active, created_at)
             SELECT id, ?, 'Platform Operations', 1, ? FROM users
             WHERE lower(email) = ? AND (SELECT COUNT(*) FROM admins) = 0
             LIMIT 1`,
          ).bind(superRole.id, nowIso, email),
        ]
      : [
          db.prepare(
            `INSERT INTO users (email, phone, full_name, company_name, password_hash, account_role, account_status, email_verified, phone_verified, created_at, updated_at)
             SELECT ?, '', ?, 'Verify Plus Operations', ?, 'admin', 'active', 1, 0, ?, ?
             WHERE (SELECT COUNT(*) FROM admins) = 0
               AND NOT EXISTS (SELECT 1 FROM users WHERE lower(email) = ?)`,
          ).bind(email, fullName, passwordHash, nowIso, nowIso, email),
          db.prepare(
            `INSERT OR IGNORE INTO wallets (user_id, currency, balance_kobo, total_funded_kobo, total_spent_kobo, version, updated_at)
             SELECT id, 'NGN', 0, 0, 0, 1, ? FROM users
             WHERE lower(email) = ? AND (SELECT COUNT(*) FROM admins) = 0`,
          ).bind(nowIso, email),
          db.prepare(
            `INSERT INTO admins (user_id, role_id, department, is_active, created_at)
             SELECT id, ?, 'Platform Operations', 1, ? FROM users
             WHERE lower(email) = ? AND (SELECT COUNT(*) FROM admins) = 0
             LIMIT 1`,
          ).bind(superRole.id, nowIso, email),
        ];

    let batchResults: D1Result[];
    try {
      batchResults = await db.batch(statements);
    } catch {
      return json({ error: 'Unable to configure the initial administrator. No bootstrap changes were committed.' }, 409);
    }

    const adminResult = batchResults[batchResults.length - 1];
    if ((adminResult.meta.changes || 0) === 0) {
      return json({ error: 'Administrator account has already been configured or the account could not be claimed.' }, 409);
    }

    const claimedUser = await db
      .prepare('SELECT id FROM users WHERE lower(email) = ? LIMIT 1')
      .bind(email)
      .first<{ id: number }>();
    const userId = Number(claimedUser?.id || 0);
    if (!userId) {
      return json({ error: 'Administrator account was not found after setup.' }, 500);
    }

    const token = generateSessionToken();
    const tokenHash = sha256Hex(token);
    const expiresIso = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000).toISOString();
    const ip = request.headers.get('cf-connecting-ip') || '';
    const ua = (request.headers.get('user-agent') || '').slice(0, 250);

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

  // Native email verification routes. Delivery fails closed: no codes or tokens are returned to clients.
  if (method === 'POST' && path === '/api/auth/request-verification-code') {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);
    if (user.emailVerified) return json({ ok: true, message: 'Email address is already verified.' });
    const requestIp = request.headers.get('cf-connecting-ip') || 'unknown';
    if (!(await consumeAuthRateLimit(db, `verify-code:request:user:${user.id}`, 5)) ||
        !(await consumeAuthRateLimit(db, `verify-code:request:ip:${sha256Hex(requestIp)}`, 10))) {
      return json({ error: 'Too many verification-code requests. Please try again later.' }, 429);
    }
    const key = env.ENCRYPTION_KEY;
    const from = (env.SMTP_FROM || '').trim();
    const resendKey = (env.RESEND_API_KEY || '').trim();
    if (!key || !from || !resendKey) {
      return json({ error: 'Email verification is temporarily unavailable. Please contact support.' }, 503);
    }
    const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
    const expires = new Date(Date.now() + 20 * 60 * 1000).toISOString();
    const stored = await db.prepare('UPDATE users SET verification_code_hash = ?, verification_code_expires_at = ?, updated_at = ? WHERE id = ? AND email_verified = 0')
      .bind(sha256Hex(code), expires, new Date().toISOString(), user.id).run();
    if (!(stored.meta.changes || 0)) return json({ error: 'Unable to issue a verification code. Please try again.' }, 503);
    const safeName = user.fullName.replace(/[&<>"']/g, '');
    const sent = await sendResendEmail(resendKey, {
      from, to: [user.email], subject: 'Your Verify Plus verification code',
      text: `Hello ${safeName}, your Verify Plus verification code is ${code}. It expires in 20 minutes.`,
      html: `<p>Hello ${safeName},</p><p>Your Verify Plus verification code is:</p><p style="font-size:28px;font-weight:bold;letter-spacing:6px">${code}</p><p>This code expires in 20 minutes. If you did not request it, ignore this email.</p>`,
    });
    if (!sent) {
      await db.prepare('UPDATE users SET verification_code_hash = NULL, verification_code_expires_at = NULL WHERE id = ? AND verification_code_hash = ?')
        .bind(user.id, sha256Hex(code)).run().catch(() => undefined);
      return json({ error: 'Could not send the verification email. Please try again later.' }, 502);
    }
    return json({ ok: true, message: 'Verification code sent if delivery is available.' });
  }

  if (method === 'POST' && path === '/api/auth/verify-code') {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);
    const body = (await request.json().catch(() => ({}))) as { code?: string; channel?: string };
    if (body.channel && body.channel !== 'email') return json({ error: 'Only email verification is available.' }, 400);
    const code = body.code || '';
    const attemptIp = request.headers.get('cf-connecting-ip') || 'unknown';
    if (!(await consumeAuthRateLimit(db, `verify-code:attempt:user:${user.id}`, 12)) ||
        !(await consumeAuthRateLimit(db, `verify-code:attempt:ip:${sha256Hex(attemptIp)}`, 30))) {
      return json({ error: 'Too many verification attempts. Please request a new code later.' }, 429);
    }
    if (!/^\d{6}$/.test(code)) return json({ error: 'Enter the 6-digit verification code.' }, 400);
    const row = await db.prepare('SELECT verification_code_hash, verification_code_expires_at FROM users WHERE id = ? LIMIT 1')
      .bind(user.id).first<{ verification_code_hash: string | null; verification_code_expires_at: string | null }>();
    if (!row?.verification_code_hash || !row.verification_code_expires_at || Date.parse(row.verification_code_expires_at) <= Date.now()) {
      return json({ error: 'Verification code is invalid or expired. Request a new code.' }, 400);
    }
    if (!safeTimingEqual(sha256Hex(code), row.verification_code_hash)) return json({ error: 'Verification code is invalid or expired.' }, 400);
    const verified = await db.prepare('UPDATE users SET email_verified = 1, verification_code_hash = NULL, verification_code_expires_at = NULL, updated_at = ? WHERE id = ? AND email_verified = 0 AND verification_code_hash = ? AND verification_code_expires_at > ?')
      .bind(new Date().toISOString(), user.id, sha256Hex(code), new Date().toISOString()).run();
    if (!(verified.meta.changes || 0)) {
      return json({ error: 'Verification code is invalid, expired, or already used. Request a new code.' }, 400);
    }
    return json({ ok: true, message: 'Email address verified successfully.' });
  }

  if (method === 'GET' && path === '/api/auth/verify-email') {
    const rawToken = url.searchParams.get('token') || '';
    const parts = rawToken.split('.');
    if (parts.length !== 2 || !env.ENCRYPTION_KEY) return json({ error: 'Verification link is invalid or expired.' }, 400);
    const [payload, signature] = parts;
    const normalizedKey = env.ENCRYPTION_KEY.trim().replace(/^["']|["']$/g, '').trim();
    if (normalizedKey.length < 32) return json({ error: 'Email verification is temporarily unavailable.' }, 503);
    const signingKey = /^[0-9a-fA-F]{64}$/.test(normalizedKey)
      ? Buffer.from(normalizedKey, 'hex')
      : crypto.createHash('sha256').update(normalizedKey).digest();
    const expected = crypto.createHmac('sha256', signingKey).update(`email_verify:${payload}`).digest('hex');
    if (!safeTimingEqual(signature, expected)) return json({ error: 'Verification link is invalid or expired.' }, 400);
    let tokenData: { uid?: unknown; email?: unknown; exp?: unknown };
    try { tokenData = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')); }
    catch { return json({ error: 'Verification link is invalid or expired.' }, 400); }
    if (!Number.isSafeInteger(tokenData.uid) || typeof tokenData.email !== 'string' || typeof tokenData.exp !== 'number' || tokenData.exp <= Date.now()) {
      return json({ error: 'Verification link is invalid or expired.' }, 400);
    }
    const result = await db.prepare('UPDATE users SET email_verified = 1, verification_code_hash = NULL, verification_code_expires_at = NULL, updated_at = ? WHERE id = ? AND lower(email) = ? AND email_verified = 0')
      .bind(new Date().toISOString(), tokenData.uid, tokenData.email.toLowerCase()).run();
    if (!(result.meta.changes || 0)) {
      const existing = await db.prepare('SELECT email_verified FROM users WHERE id = ? AND lower(email) = ? LIMIT 1')
        .bind(tokenData.uid, tokenData.email.toLowerCase()).first<{ email_verified: number }>();
      if (!existing || Number(existing.email_verified) !== 1) return json({ error: 'Verification link is invalid or expired.' }, 400);
    }
    return json({ ok: true, message: 'Email address verified successfully.' });
  }


  // Public password recovery uses persistent D1 throttling and a non-enumerating response.
  if (method === 'POST' && path === '/api/auth/forgot-password') {
    const body = (await request.json().catch(() => ({}))) as { email?: string };
    const email = (body.email || '').trim().toLowerCase();
    const ip = request.headers.get('cf-connecting-ip') || 'unknown';
    const ipKey = `forgot:ip:${sha256Hex(ip)}`;
    if (!(await consumeAuthRateLimit(db, ipKey, 10))) {
      return json({ error: 'Too many requests. Please try again later.' }, 429);
    }
    if (email && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      if (!(await consumeAuthRateLimit(db, `forgot:email:${sha256Hex(email)}`, 4))) {
        return json({ ok: true, message: 'If an account matches that email, recovery instructions will be sent.' });
      }
      const user = await db.prepare('SELECT id, email, full_name FROM users WHERE lower(email) = ? LIMIT 1')
        .bind(email).first<{ id: number; email: string; full_name: string }>();
      if (user) {
        const resendKey = (env.RESEND_API_KEY || '').trim();
        const from = (env.SMTP_FROM || '').trim();
        const appUrl = (env.APP_URL || '').trim().replace(/\/$/, '');
        if (resendKey && from && /^https:\/\//i.test(appUrl)) {
          const rawToken = generateSecureToken(20);
          const tokenHash = sha256Hex(rawToken);
          const expiry = new Date(Date.now() + 30 * 60 * 1000).toISOString();
          const saved = await db.prepare('UPDATE users SET reset_token_hash = ?, reset_token_expires_at = ?, updated_at = ? WHERE id = ?')
            .bind(tokenHash, expiry, new Date().toISOString(), user.id).run();
          if (saved.meta.changes) {
            const resetUrl = `${appUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
            const name = user.full_name.replace(/[&<>"']/g, '');
            const sent = await sendResendEmail(resendKey, {
              from, to: [user.email], subject: 'Reset your Verify Plus password',
              text: `Hello ${name}, use this link to reset your Verify Plus password within 30 minutes: ${resetUrl} If you did not request this, ignore this email.`,
              html: `<p>Hello ${name},</p><p><a href="${resetUrl}">Reset your Verify Plus password</a></p><p>This link expires in 30 minutes. If you did not request this, ignore this email.</p>`,
            });
            if (!sent) {
              await db.prepare('UPDATE users SET reset_token_hash = NULL, reset_token_expires_at = NULL WHERE id = ? AND reset_token_hash = ?')
                .bind(user.id, tokenHash).run().catch(() => undefined);
            }
          }
        }
      }
    }
    return json({ ok: true, message: 'If an account matches that email, recovery instructions will be sent.' });
  }

  if (method === 'POST' && path === '/api/auth/reset-password') {
    const ip = request.headers.get('cf-connecting-ip') || 'unknown';
    if (!(await consumeAuthRateLimit(db, `reset:ip:${sha256Hex(ip)}`, 12))) {
      return json({ error: 'Too many attempts. Please try again later.' }, 429);
    }
    const body = (await request.json().catch(() => ({}))) as { token?: string; newPassword?: string };
    const token = body.token || '';
    const newPassword = body.newPassword || '';
    if (token.length < 10 || token.length > 256 || newPassword.length < 8 || newPassword.length > 128) {
      return json({ error: 'The reset link is invalid or expired, or the password does not meet requirements.' }, 400);
    }
    const now = new Date().toISOString();
    const user = await db.prepare('SELECT id FROM users WHERE reset_token_hash = ? AND reset_token_expires_at > ? LIMIT 1')
      .bind(sha256Hex(token), now).first<{ id: number }>();
    if (!user) return json({ error: 'The reset link is invalid or expired, or the password does not meet requirements.' }, 400);
    const passwordHash = await hashScryptPassword(newPassword);
    const cleared = await db.batch([
      db.prepare('UPDATE users SET password_hash = ?, reset_token_hash = NULL, reset_token_expires_at = NULL, updated_at = ? WHERE id = ? AND reset_token_hash = ? AND reset_token_expires_at > ?')
        .bind(passwordHash, now, user.id, sha256Hex(token), now),
      db.prepare('DELETE FROM sessions WHERE user_id = ? AND EXISTS (SELECT 1 FROM users WHERE id = ? AND password_hash = ? AND reset_token_hash IS NULL)')
        .bind(user.id, user.id, passwordHash)
    ]);
    if (!(cleared[0]?.meta?.changes || 0)) return json({ error: 'The reset link is invalid or expired, or the password does not meet requirements.' }, 400);
    return json({ ok: true, message: 'Password reset successfully. Please sign in again.' });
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

    const token = generateSessionToken();
    const tokenHash = sha256Hex(token);
    const expiresIso = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000).toISOString();
    const ip = request.headers.get('cf-connecting-ip') || '';
    const ua = (request.headers.get('user-agent') || '').slice(0, 250);

    // Create the user and all dependent records in one D1 batch transaction.
    // A wallet/session/notification constraint failure must not leave a partial account.
    try {
      await db.batch([
        db
          .prepare(
            `INSERT INTO users (email, phone, full_name, company_name, password_hash, account_role, account_status, email_verified, phone_verified, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, 'customer', 'active', 0, 0, ?, ?)`,
          )
          .bind(email, phone, fullName, companyName, passwordHash, nowIso, nowIso),
        db
          .prepare(
            `INSERT INTO wallets (user_id, currency, balance_kobo, total_funded_kobo, total_spent_kobo, version, updated_at)
             SELECT id, 'NGN', 0, 0, 0, 1, ? FROM users WHERE lower(email) = ? LIMIT 1`,
          )
          .bind(nowIso, email),
        db
          .prepare(
            `INSERT INTO sessions (user_id, token_hash, user_agent, ip_address, expires_at, created_at)
             SELECT id, ?, ?, ?, ?, ? FROM users WHERE lower(email) = ? LIMIT 1`,
          )
          .bind(tokenHash, ua, ip, expiresIso, nowIso, email),
        db
          .prepare(
            `INSERT INTO notifications (user_id, title, message, type, is_read, created_at)
             SELECT id, 'Welcome to Verify Plus', 'Your account and NGN wallet are ready.', 'success', 0, ?
             FROM users WHERE lower(email) = ? LIMIT 1`,
          )
          .bind(nowIso, email),
      ]);
    } catch {
      // Do not disclose SQL details or return success for a partially-created account.
      const duplicate = await db.prepare('SELECT id FROM users WHERE lower(email) = ? LIMIT 1').bind(email).first<{ id: number }>().catch(() => null);
      if (duplicate) return json({ error: 'An account with this email already exists. Please sign in.' }, 409);
      return json({ error: 'Unable to create the account and wallet safely. Please try again.' }, 500);
    }

    const createdUser = await db.prepare('SELECT id FROM users WHERE lower(email) = ? LIMIT 1').bind(email).first<{ id: number }>();
    if (!createdUser?.id) return json({ error: 'Unable to confirm account creation.' }, 500);
    const userId = Number(createdUser.id);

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
      newPin?: string;
      currentPin?: string;
      password?: string;
      currentPassword?: string;
    };
    // Accept both the customer form's field names and the legacy API names.
    const pin = (body.newPin ?? body.pin ?? '').trim();
    if (!/^\d{4}$/.test(pin)) return json({ error: 'Transaction PIN must be exactly 4 digits.' }, 400);

    if (user.hasTransactionPin) {
      const row = await db
        .prepare('SELECT password_hash, transaction_pin_hash FROM users WHERE id = ? LIMIT 1')
        .bind(user.id)
        .first<{ password_hash: string; transaction_pin_hash: string | null }>();
      const validCurrentPin = body.currentPin && row?.transaction_pin_hash
        ? await verifyScryptPassword(body.currentPin.trim(), row.transaction_pin_hash)
        : false;
      const suppliedPassword = body.currentPassword ?? body.password;
      const validPassword = suppliedPassword && row?.password_hash
        ? await verifyScryptPassword(suppliedPassword, row.password_hash)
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

  // Customer notifications: every read/write is scoped to the authenticated user's own rows.
  if (method === 'GET' && path === '/api/customer/notifications') {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);
    const rows = await db
      .prepare(
        `SELECT id, user_id, title, message, type, is_read, created_at
         FROM notifications
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT 50`,
      )
      .bind(user.id)
      .all<Record<string, unknown>>();
    return json({
      notifications: rows.results.map((row) => ({
        id: Number(row.id),
        userId: Number(row.user_id),
        title: String(row.title),
        message: String(row.message),
        type: String(row.type),
        isRead: Boolean(Number(row.is_read)),
        createdAt: String(row.created_at),
      })),
    });
  }

  const notificationReadMatch = method === 'POST'
    ? path.match(/^\/api\/customer\/notifications\/(\d+)\/read$/)
    : null;
  if (notificationReadMatch) {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);
    const id = Number(notificationReadMatch[1]);
    if (!Number.isSafeInteger(id) || id <= 0) return json({ error: 'Invalid notification ID.' }, 400);
    const result = await db
      .prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?')
      .bind(id, user.id)
      .run();
    if ((result.meta.changes || 0) === 0) return json({ error: 'Notification not found.' }, 404);
    return json({ success: true, id });
  }

  if (method === 'POST' && path === '/api/customer/notifications/mark-read') {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Authentication required.' }, 401);
    await db
      .prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?')
      .bind(user.id)
      .run();
    return json({ success: true });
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
           AND NOT EXISTS (SELECT 1 FROM audit_logs al WHERE al.action = 'admin.history_archived' AND al.resource_type = 'verification_request' AND al.resource_id = vr.reference)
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
