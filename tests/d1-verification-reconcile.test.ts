import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../cloudflare/d1MegadataRoutes.ts", import.meta.url), "utf8");

describe("native D1 provider status reconciliation safeguards", () => {
  const start = route.indexOf("const reconcileMatch");
  const end = route.indexOf("// Owner-scoped official PDF slip download", start);
  const reconcile = route.slice(start, end);

  it("generates a platform receipt PDF without misrepresenting it as an official identity slip", () => {
    assert.ok(route.includes("createVerificationReceiptPdf"));
    assert.ok(route.includes("VERIFICATION TRANSACTION RECEIPT"));
    assert.ok(route.includes("not an official identity slip"));
    assert.ok(route.includes("X-Receipt-Source"));
    assert.ok(route.includes("format') === 'receipt'"));
    assert.ok(route.includes("amountChargedKobo"));
    assert.ok(route.includes("maskedIdentifier"));
  });

  it("scopes status checks to an authenticated owner and rate-limits them", () => {
    assert.ok(reconcile.includes("getAuthenticatedUser(request, db)"));
    assert.ok(reconcile.includes("provider-status:user"));
    assert.ok(reconcile.includes("vr.user_id = ?"));
  });

  it("never resubmits an interrupted verification; uses a configured status-only endpoint", () => {
    assert.ok(reconcile.includes("UNKNOWN_AFTER_WORKER_INTERRUPTION"));
    assert.ok(reconcile.includes("statusMapping?.path"));
    assert.ok(reconcile.includes("statusReference"));
    assert.ok(reconcile.includes("redirect: 'error'"));
    assert.ok(!reconcile.includes("INSERT INTO verification_requests"));
    assert.ok(!reconcile.includes("verificationSubmit"));
  });

  it("prefers service-operation-specific status mapping and identifies the operation", () => {
    assert.ok(reconcile.includes("operationStatusKey"));
    assert.ok(reconcile.includes("operation: String(row.provider_operation || '')"));
  });

  it("does not treat API-level success as transaction success while provider status is pending", () => {
    assert.ok(reconcile.includes("hasPendingStatus"));
    assert.ok(reconcile.includes("!hasPendingStatus"));
    assert.ok(reconcile.indexOf("if (failed)") < reconcile.indexOf("if (!successful)"));
  });

  it("settles only against the original saved price and a verified encrypted result", () => {
    assert.ok(reconcile.includes("amount_due_kobo"));
    assert.ok(reconcile.includes("encryptSecretValue"));
    assert.ok(reconcile.includes("VERIFIED_AWAITING_SETTLEMENT"));
    assert.ok(reconcile.includes("wallet_transaction_id IS NULL"));
    assert.ok(reconcile.includes("debit:"));
  });

  it("keeps pending, unknown and failed outcomes uncharged", () => {
    assert.ok(reconcile.includes("PROVIDER_STATUS_PENDING"));
    assert.ok(reconcile.includes("PROVIDER_STATUS_UNAVAILABLE"));
    assert.ok(reconcile.includes("PROVIDER_CONFIRMED_FAILURE"));
    assert.ok(reconcile.includes("charged: false"));
  });
  it("bounds reconciliation responses and rejects unsafe provider base URLs, paths and headers", () => {
    assert.ok(reconcile.includes("Provider status response exceeded the allowed size."));
    assert.ok(reconcile.includes("statusPath.length > 200"));
    assert.ok(reconcile.includes("configured provider authentication header is invalid"));
    assert.ok(reconcile.includes("!candidate.pathname.includes('\\\\')"));
    assert.ok(reconcile.includes("100\\.(6[4-9]|[7-9]\\d|1[01]\\d|12[0-7])"));
    assert.ok(route.includes("Megadata4u response exceeded the allowed size."));
  });

  it("does not include raw provider response blobs in Megadata history allowlists", () => {
    assert.ok(!route.includes("'api_response'"));
  });

});
