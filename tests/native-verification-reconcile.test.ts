import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../cloudflare/d1MegadataRoutes.ts", import.meta.url), "utf8");

describe("native confirmed-verification settlement reconciliation", () => {
  it("only reconciles an owner-scoped, confirmed live provider result", () => {
    const start = source.indexOf("// Settle a provider-confirmed live verification without repeating the provider request.");
    const end = source.indexOf("// Owner-scoped official PDF slip download", start);
    assert.ok(start >= 0 && end > start);
    const handler = source.slice(start, end);
    assert.ok(handler.includes("WHERE vr.reference = ? AND vr.user_id = ? LIMIT 1"));
    assert.ok(handler.includes("String(row.provider_status) !== 'VERIFIED_AWAITING_SETTLEMENT'"));
    assert.ok(handler.includes("String(row.environment) !== 'live'"));
    assert.ok(handler.includes("String(row.status) !== 'needs_reconciliation'"));
  });

  it("uses the encrypted stored settlement amount and never resubmits the provider request", () => {
    const start = source.indexOf("// Settle a provider-confirmed live verification without repeating the provider request.");
    const end = source.indexOf("// Owner-scoped official PDF slip download", start);
    const handler = source.slice(start, end);
    assert.ok(handler.includes("decryptSecretValue(encrypted, env.ENCRYPTION_KEY)"));
    assert.ok(handler.includes("resultData.__settlementAmountKobo"));
    assert.ok(handler.includes("await db.batch(["));
    assert.ok(!handler.includes("fetch("));
    assert.ok(!handler.includes("executeVerificationRequest"));
  });

  it("guards against duplicate debits and insufficient wallet balance", () => {
    const start = source.indexOf("// Settle a provider-confirmed live verification without repeating the provider request.");
    const end = source.indexOf("// Owner-scoped official PDF slip download", start);
    const handler = source.slice(start, end);
    assert.ok(handler.includes("'debit:' + String(row.idempotency_key)"));
    assert.ok(handler.includes("NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)"));
    assert.ok(handler.includes("balance_kobo >= ?"));
    assert.ok(handler.includes("INSUFFICIENT_BALANCE"));
    assert.ok(handler.includes("SET status = 'succeeded', provider_status = 'VERIFIED', wallet_transaction_id"));
  });
});
