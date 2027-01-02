import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../cloudflare/d1Api.ts", import.meta.url), "utf8");

describe("native Paystack settlement safety guards", () => {
  it("requires live Paystack credentials before pending-deposit reconciliation", () => {
    const start = source.indexOf("if (method === 'POST' && path === '/api/customer/wallet/reconcile-pending')");
    const end = source.indexOf("// 12. Signed Paystack webhook", start);
    assert.ok(start >= 0 && end > start, "reconcile handler should exist before webhook handler");
    const handler = source.slice(start, end);
    assert.ok(handler.includes("paystack.mode !== 'live_configured' || !paystack.secretKey"));
    assert.ok(handler.includes("LIVE_PAYMENT_GATEWAY_REQUIRED"));
    assert.ok(handler.includes("}, 503);"));
    assert.ok(!handler.includes("if (!paystack.secretKey)"), "must not accept a merely present sandbox key");
  });

  it("rejects malformed or non-object signed JSON before attempting settlement", () => {
    const start = source.indexOf("// 12. Signed Paystack webhook");
    const end = source.indexOf("const extended = await handleD1ExtendedRoutes", start);
    const handler = source.slice(start, end);
    const parse = handler.indexOf("JSON.parse(rawBody)");
    const shapeCheck = handler.indexOf("Paystack webhook payload must be a JSON object.");
    const settlement = handler.indexOf("settlePaymentD1({");
    assert.ok(parse >= 0 && shapeCheck > parse && settlement > shapeCheck);
    assert.ok(handler.includes("Malformed Paystack webhook JSON."));
    assert.ok(handler.includes("Invalid payment data in Paystack webhook payload."));
  });

  it("validates webhook signature before parsing and settlement", () => {
    const start = source.indexOf("// 12. Signed Paystack webhook");
    const end = source.indexOf("const extended = await handleD1ExtendedRoutes", start);
    assert.ok(start >= 0 && end > start);
    const handler = source.slice(start, end);
    const signatureCheck = handler.indexOf("verifyPaystackWebhookSignature(rawBody, timestampedSignature, paystack.webhookSecret)");
    const parsePayload = handler.indexOf("JSON.parse(rawBody)");
    const settlement = handler.indexOf("settlePaymentD1({");
    assert.ok(signatureCheck >= 0 && parsePayload > signatureCheck && settlement > parsePayload);
    assert.ok(handler.includes("verifyPaystackSignatureHex(rawBody, legacySignature, paystack.secretKey || '')"));
    assert.ok(handler.includes("eventName === 'charge.success'"));
    assert.ok(handler.includes("currency === 'NGN' &&"));
    assert.ok(handler.includes("amountKobo >= requestedAmountKobo"));
  });
});

describe("atomic wallet funding settlement", () => {
  it("batches the payment claim, wallet credit and ledger insert without coupling notifications", () => {
    const start = source.indexOf("async function settlePaymentD1");
    const end = source.indexOf("async function verifyWithPaystackApi", start);
    assert.ok(start >= 0 && end > start);
    const settlement = source.slice(start, end);
    const batchStart = settlement.indexOf("const settlement = await params.db.batch([");
    const batchEnd = settlement.indexOf("\n  ]);", batchStart);
    const financialBatch = settlement.slice(batchStart, batchEnd);
    assert.ok(batchStart >= 0 && batchEnd > batchStart);
    assert.ok(financialBatch.includes("UPDATE payment_transactions"));
    assert.ok(financialBatch.includes("UPDATE wallets"));
    assert.ok(financialBatch.includes("INSERT INTO wallet_transactions"));
    assert.ok(!financialBatch.includes("INSERT INTO notifications"), "notification failure must not roll back financial settlement");
    assert.ok(settlement.includes("Notifications are secondary: never let their failure roll back or block a committed wallet credit."));
    assert.ok(settlement.includes("notification delivery is best-effort."));
    assert.ok(financialBatch.includes("changes() > 0"));
    assert.ok(!settlement.includes(".prepare('UPDATE payment_transactions"));
  });

  it("does not report a verified payment as settled without its idempotent ledger credit", () => {
    const start = source.indexOf("async function settlePaymentD1");
    const end = source.indexOf("async function verifyWithPaystackApi", start);
    const settlement = source.slice(start, end);
    assert.ok(settlement.includes("Payment is marked verified but its wallet credit is missing; reconciliation is required."));
    assert.ok(settlement.includes("credit:${params.reference}"));
  });
});

describe("verified payment duplicate response guard", () => {
  it("checks for the idempotent wallet ledger entry before reporting duplicate success", () => {
    const start = source.indexOf("if (method === 'POST' && path === '/api/customer/wallet/verify-paystack')");
    const end = source.indexOf("// 11. Paystack reconcile pending deposits", start);
    assert.ok(start >= 0 && end > start);
    const handler = source.slice(start, end);
    const statusCheck = handler.indexOf("if (payment.status === 'verified')");
    const ledgerCheck = handler.indexOf("SELECT id FROM wallet_transactions WHERE idempotency_key = ? LIMIT 1", statusCheck);
    const success = handler.indexOf("Payment was already verified and credited.", statusCheck);
    const missingLedger = handler.indexOf("PAYMENT_RECONCILIATION_REQUIRED", statusCheck);
    assert.ok(statusCheck >= 0 && ledgerCheck > statusCheck && success > ledgerCheck && missingLedger > ledgerCheck);
  });
});

const extendedAuthSource = readFileSync(new URL("../cloudflare/d1ExtendedRoutes.ts", import.meta.url), "utf8");

describe("native customer registration atomicity", () => {
  it("creates the user, wallet, session and welcome notification in one D1 batch", () => {
    const start = extendedAuthSource.indexOf("// POST /api/auth/register");
    const end = extendedAuthSource.indexOf("// PATCH /api/auth/profile", start);
    assert.ok(start >= 0 && end > start, "registration handler should exist");
    const registration = extendedAuthSource.slice(start, end);
    assert.ok(registration.includes("await db.batch(["));
    assert.ok(registration.includes("INSERT INTO users"));
    assert.ok(registration.includes("INSERT INTO wallets"));
    assert.ok(registration.includes("INSERT INTO sessions"));
    assert.ok(registration.includes("INSERT INTO notifications"));
    assert.ok(!registration.includes("const insertUser = await db"), "user must not be committed separately before dependent records");
    assert.ok(registration.includes("Unable to create the account and wallet safely."));
  });
});


describe("native notification route uniqueness", () => {
  it("defines each customer notification route only once to avoid shadowed handlers", () => {
    const count = (needle: string) => extendedAuthSource.split(needle).length - 1;
    assert.equal(count("path === '/api/customer/notifications'"), 1);
    assert.equal(count("path === '/api/customer/notifications/mark-read'"), 1);
    assert.equal(count("const notificationReadMatch = method === 'POST'"), 1);
  });
});


describe("native email verification safety", () => {
  it("requires an authenticated session to issue an email verification code", () => {
    const start = extendedAuthSource.indexOf("if (method === 'POST' && path === '/api/auth/request-verification-code')");
    const end = extendedAuthSource.indexOf("if (method === 'POST' && path === '/api/auth/verify-code')", start);
    assert.ok(start >= 0 && end > start);
    const handler = extendedAuthSource.slice(start, end);
    assert.ok(handler.includes("getAuthenticatedUser(request, db)"));
    assert.ok(handler.includes("if (!user) return json({ error: 'Authentication required.' }, 401)"));
    assert.ok(handler.includes("verification_code_expires_at"));
    assert.ok(handler.includes("verify-code:request:user"));
    assert.ok(handler.includes("consumeAuthRateLimit(db"));
    assert.ok(handler.includes("sha256Hex(code)"));
    assert.ok(handler.includes("if (!sent)"));
    assert.ok(!handler.includes("previewVerificationCode"));
    assert.ok(!handler.includes("return json({ code"));
  });

  it("checks verification-code format, expiry and hash before marking email verified", () => {
    const start = extendedAuthSource.indexOf("if (method === 'POST' && path === '/api/auth/verify-code')");
    const end = extendedAuthSource.indexOf("if (method === 'GET' && path === '/api/auth/verify-email')", start);
    assert.ok(start >= 0 && end > start);
    const handler = extendedAuthSource.slice(start, end);
    assert.ok(handler.includes("/^\\d{6}$/"));
    assert.ok(handler.includes("verify-code:attempt:user"));
    assert.ok(handler.includes("consumeAuthRateLimit(db"));
    assert.ok(handler.includes("Date.parse(row.verification_code_expires_at) <= Date.now()"));
    assert.ok(handler.includes("safeTimingEqual(sha256Hex(code), row.verification_code_hash)"));
    assert.ok(handler.includes("verification_code_hash = NULL"));
  });

  it("validates signed email links with the configured persistent encryption key and matching account email", () => {
    const start = extendedAuthSource.indexOf("if (method === 'GET' && path === '/api/auth/verify-email')");
    const end = extendedAuthSource.indexOf("// POST /api/auth/register", start);
    assert.ok(start >= 0 && end > start);
    const handler = extendedAuthSource.slice(start, end);
    assert.ok(handler.includes("env.ENCRYPTION_KEY"));
    assert.ok(handler.includes("email_verify:${payload}"));
    assert.ok(handler.includes("lower(email) = ?"));
    assert.ok(handler.includes("tokenData.exp <= Date.now()"));
  });
});


describe("native password recovery safety", () => {
  it("uses persistent rate limiting and a non-enumerating response for recovery requests", () => {
    const start = extendedAuthSource.indexOf("if (method === 'POST' && path === '/api/auth/forgot-password')");
    const end = extendedAuthSource.indexOf("if (method === 'POST' && path === '/api/auth/reset-password')", start);
    assert.ok(start >= 0 && end > start);
    const handler = extendedAuthSource.slice(start, end);
    assert.ok(handler.includes("consumeAuthRateLimit(db, ipKey, 10)"));
    assert.ok(handler.includes("forgot:email:"));
    assert.ok(handler.includes("If an account matches that email, recovery instructions will be sent."));
    assert.ok(handler.includes("reset_token_expires_at"));
    assert.ok(handler.includes("RESEND_API_KEY"));
    assert.ok(!handler.includes("previewToken"));
  });

  it("requires a valid unexpired hashed reset token and revokes sessions after password reset", () => {
    const start = extendedAuthSource.indexOf("if (method === 'POST' && path === '/api/auth/reset-password')");
    const end = extendedAuthSource.indexOf("// POST /api/auth/register", start);
    assert.ok(start >= 0 && end > start);
    const handler = extendedAuthSource.slice(start, end);
    assert.ok(handler.includes("consumeAuthRateLimit(db, `reset:ip:"));
    assert.ok(handler.includes("reset_token_hash = ? AND reset_token_expires_at > ?"));
    assert.ok(handler.includes("sha256Hex(token)"));
    assert.ok(handler.includes("DELETE FROM sessions WHERE user_id = ?"));
    assert.ok(handler.includes("newPassword.length < 8 || newPassword.length > 128"));
  });

  it("defines persistent rate-limit storage without executing a migration", () => {
    const migration = readFileSync(new URL("../cloudflare/migrations/0003_auth_rate_limits.sql", import.meta.url), "utf8");
    assert.ok(migration.includes("CREATE TABLE IF NOT EXISTS auth_rate_limits"));
    assert.ok(migration.includes("rate_key TEXT PRIMARY KEY"));
    assert.ok(migration.includes("request_count INTEGER NOT NULL DEFAULT 0"));
  });
});


const appSource = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const authPageSource = readFileSync(new URL("../src/pages/AuthPage.tsx", import.meta.url), "utf8");
const extendedAuthSourceForResetLink = readFileSync(new URL("../cloudflare/d1ExtendedRoutes.ts", import.meta.url), "utf8");

describe("password recovery frontend/backend link contract", () => {
  it("sends reset links to the app reset route and reads the token from the query string", () => {
    assert.ok(extendedAuthSourceForResetLink.includes("${appUrl}/reset-password?token=${encodeURIComponent(rawToken)}"));
    assert.ok(appSource.includes("window.location.pathname === '/reset-password'"));
    assert.ok(appSource.includes("params.get('token')"));
    assert.ok(authPageSource.includes("new URLSearchParams(window.location.search).get('token') || ''"));
  });

  it("keeps the reset route selected during app session bootstrap", () => {
    assert.ok(appSource.includes("const hasPasswordResetToken = window.location.pathname === '/reset-password' && Boolean(params.get('token'))"));
    assert.ok(appSource.includes("if (hasPasswordResetToken) {"));
    assert.ok(appSource.includes("targetView = 'auth';"));
    assert.ok(appSource.includes("window.location.pathname === '/reset-password' && new URLSearchParams(window.location.search).has('token')"));
    assert.ok(appSource.includes("const isPasswordResetRoute = window.location.pathname === '/reset-password'"));
    assert.ok(appSource.includes("if (!isPasswordResetRoute)"));
  });
});
