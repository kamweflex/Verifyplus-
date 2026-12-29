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

  it("validates webhook signature before parsing and settlement", () => {
    const start = source.indexOf("// 12. Signed Paystack webhook");
    const end = source.indexOf("const extended = await handleD1ExtendedRoutes", start);
    assert.ok(start >= 0 && end > start);
    const handler = source.slice(start, end);
    const signatureCheck = handler.indexOf("verifyPaystackSignatureHex(rawBody, signature, paystack.webhookSecret)");
    const parsePayload = handler.indexOf("parseJsonSafe<Record<string, unknown>>(rawBody, {})");
    const settlement = handler.indexOf("settlePaymentD1({");
    assert.ok(signatureCheck >= 0 && parsePayload > signatureCheck && settlement > parsePayload);
    assert.ok(handler.includes("eventName === 'charge.success'"));
    assert.ok(handler.includes("currency === 'NGN' && amountKobo > 0"));
  });
});

describe("atomic wallet funding settlement", () => {
  it("batches payment claim, wallet credit, ledger insert and notification together", () => {
    const start = source.indexOf("async function settlePaymentD1");
    const end = source.indexOf("async function verifyWithPaystackApi", start);
    assert.ok(start >= 0 && end > start);
    const settlement = source.slice(start, end);
    assert.ok(settlement.includes("const settlement = await params.db.batch(["));
    assert.ok(settlement.includes("UPDATE payment_transactions"));
    assert.ok(settlement.includes("UPDATE wallets"));
    assert.ok(settlement.includes("INSERT INTO wallet_transactions"));
    assert.ok(settlement.includes("INSERT INTO notifications"));
    assert.ok(settlement.includes("changes() > 0"));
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
