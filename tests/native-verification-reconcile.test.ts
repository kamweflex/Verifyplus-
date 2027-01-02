import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../cloudflare/d1MegadataRoutes.ts", import.meta.url), "utf8");
const customerSource = readFileSync(new URL("../cloudflare/d1VerificationRoutes.ts", import.meta.url), "utf8");
const adapter = readFileSync(new URL("../cloudflare/verifyplatformAdapter.ts", import.meta.url), "utf8");
const start = source.indexOf("const reconcileMatch");
const end = source.indexOf("// Owner-scoped official PDF slip download", start);
const processorStart = source.indexOf("async function processOwnedVerificationReconciliation");
const processorEnd = source.indexOf("async function callMegadata4u", processorStart);
const handler = source.slice(start, end) + source.slice(processorStart, processorEnd);

describe("native D1 VerifyPlatform status and settlement reconciliation", () => {
  it("scopes status checks and settlement to the authenticated request owner", () => {
    assert.ok(start >= 0 && end > start);
    assert.ok(handler.includes("WHERE vr.reference = ? AND vr.user_id = ? LIMIT 1"));
    assert.ok(handler.includes("getAuthenticatedUser(request, db)"));
  });

  it("uses service-specific documented status paths and never repeats the original verification", () => {
    assert.ok(handler.includes("verifyPlatformStatusMapping(serviceCode)?.path"));
    assert.ok(handler.includes("buildVerifyPlatformStatusPayload(serviceCode, providerKey, statusReference)"));
    assert.ok(handler.includes("redirect: 'error'"));
    assert.ok(!handler.includes("executeVerificationRequest"));
    assert.ok(adapter.includes("ipe_status.php"));
    assert.ok(adapter.includes("personalization_status.php"));
  });

  it("keeps pending and unavailable status checks retryable without resubmitting or charging", () => {
    assert.ok(handler.includes("needs_reconciliation"));
    assert.ok(handler.includes("original request was not resubmitted"));
    assert.ok(customerSource.includes("status: String(row.status)"));
    assert.ok(customerSource.includes("STATUS_CHECK_UNAVAILABLE"));
  });

  it("refunds an accepted request only when the provider confirms refund or the service is refundable", () => {
    assert.ok(handler.includes("providerRefunded"));
    assert.ok(handler.includes("shouldRefundCustomer"));
    assert.ok(handler.includes("provider-refund:"));
    assert.ok(customerSource.includes("shouldRefund"));
    assert.ok(customerSource.includes("PROVIDER_FAILED_REFUNDED"));
    assert.ok(customerSource.includes("NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)"));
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
