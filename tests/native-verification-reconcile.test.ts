import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../cloudflare/d1MegadataRoutes.ts", import.meta.url), "utf8");
const start = source.indexOf("// Settle a provider-confirmed live verification without repeating the provider request.");
const end = source.indexOf("// Owner-scoped official PDF slip download", start);
const handler = source.slice(start, end);

describe("native D1 verification status and settlement reconciliation", () => {
  it("scopes status checks and settlement to the authenticated request owner", () => {
    assert.ok(start >= 0 && end > start);
    assert.ok(handler.includes("WHERE vr.reference = ? AND vr.user_id = ? LIMIT 1"));
    assert.ok(handler.includes("getAuthenticatedUser(request, db)"));
    assert.ok(handler.includes("String(row.environment) !== 'live'"));
  });

  it("requires an explicit provider status endpoint and never repeats the original verification", () => {
    assert.ok(handler.includes("mappings['verification.status']"));
    assert.ok(handler.includes("mappings['nin.status']"));
    assert.ok(handler.includes("statusPath.startsWith('/')"));
    assert.ok(handler.includes("const statusReference = String(row.provider_reference || reference)"));
    assert.ok(handler.includes("redirect: 'error'"));
    assert.ok(!handler.includes("executeVerificationRequest"));
  });

  it("keeps pending or unavailable provider outcomes uncharged and retryable", () => {
    assert.ok(handler.includes("PROVIDER_STATUS_PENDING"));
    assert.ok(handler.includes("PROVIDER_STATUS_UNAVAILABLE"));
    assert.ok(handler.includes("status: 'needs_reconciliation', charged: false"));
    assert.ok(handler.includes("Retry the status check later"));
  });

  it("marks provider-confirmed failures as failed without charging new-flow requests", () => {
    assert.ok(handler.includes("PROVIDER_CONFIRMED_FAILURE"));
    assert.ok(handler.includes("status: 'failed', charged: false"));
    assert.ok(handler.includes("Automatic refund is disabled until the original ledger is reviewed."));
  });

  it("encrypts provider-confirmed status results and uses the original saved amount", () => {
    assert.ok(handler.includes("const amountDue = Number(row.amount_due_kobo)"));
    assert.ok(handler.includes("encryptSecretValue(JSON.stringify({ ...authorized, __settlementAmountKobo: amountDue })"));
    assert.ok(handler.includes("INSERT INTO verification_results"));
    assert.ok(handler.includes("VERIFIED_AWAITING_SETTLEMENT"));
  });

  it("settles the encrypted confirmed result once, using the stored settlement amount", () => {
    const settleStart = handler.indexOf("const expiry = row.retention_expires_at");
    const settle = handler.slice(settleStart);
    assert.ok(settle.includes("decryptSecretValue(encrypted, env.ENCRYPTION_KEY)"));
    assert.ok(settle.includes("resultData.__settlementAmountKobo"));
    assert.ok(settle.includes("await db.batch(["));
    assert.ok(settle.includes("'debit:' + String(row.idempotency_key)"));
    assert.ok(settle.includes("NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)"));
    assert.ok(settle.includes("balance_kobo >= ?"));
    assert.ok(settle.includes("INSUFFICIENT_BALANCE"));
    assert.ok(settle.includes("SET status = 'succeeded', provider_status = 'VERIFIED', wallet_transaction_id"));
  });
});
