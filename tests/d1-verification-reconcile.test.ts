import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../cloudflare/d1MegadataRoutes.ts", import.meta.url), "utf8");
const submitRoute = readFileSync(new URL("../cloudflare/d1VerificationRoutes.ts", import.meta.url), "utf8");
const adapter = readFileSync(new URL("../cloudflare/verifyplatformAdapter.ts", import.meta.url), "utf8");
const start = route.indexOf("const reconcileMatch");
const end = route.indexOf("// Owner-scoped official PDF slip download", start);
const processorStart = route.indexOf("async function processOwnedVerificationReconciliation");
const processorEnd = route.indexOf("async function callMegadata4u", processorStart);
const reconcile = route.slice(start, end) + route.slice(processorStart, processorEnd);

describe("native D1 VerifyPlatform status reconciliation safeguards", () => {
  it("generates a platform receipt PDF without misrepresenting it as an official identity slip", () => {
    assert.ok(route.includes("createVerificationReceiptPdf"));
    assert.ok(route.includes("VERIFICATION TRANSACTION RECEIPT"));
    assert.ok(route.includes("not an official identity slip"));
    assert.ok(route.includes("X-Receipt-Source"));
    assert.ok(route.includes("amountChargedKobo"));
    assert.ok(route.includes("maskedIdentifier"));
  });

  it("scopes status checks to an authenticated owner and rate-limits them", () => {
    assert.ok(reconcile.includes("getAuthenticatedUser(request, db)"));
    assert.ok(reconcile.includes("provider-status:user"));
    assert.ok(reconcile.includes("vr.user_id = ?"));
  });

  it("uses only documented service-specific VerifyPlatform status endpoints and never resubmits the original request", () => {
    assert.ok(reconcile.includes("const serviceCode = String(row.service_code || '')"));
    assert.ok(reconcile.includes("verifyPlatformStatusMapping(serviceCode)?.path"));
    assert.ok(reconcile.includes("buildVerifyPlatformStatusPayload(serviceCode, providerKey, statusReference)"));
    assert.ok(reconcile.includes("redirect: 'error'"));
    assert.ok(!reconcile.includes("INSERT INTO verification_requests"));
    assert.ok(!reconcile.includes("verificationSubmit"));
    assert.ok(adapter.includes("ipe_status.php"));
    assert.ok(adapter.includes("personalization_status.php"));
  });

  it("uses Bearer authentication for manual VerifyPlatform order-status checks", () => {
    assert.ok(route.includes("resolveVerifyPlatformManualCode(serviceCode) ? { Authorization: 'Bearer ' + providerKey }"));
    assert.ok(adapter.includes("if (resolveVerifyPlatformManualCode(serviceCode))"));
    assert.ok(adapter.includes("return { reference: providerReference }"));
  });

  it("does not treat API acceptance as completion while the provider status is pending", () => {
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

  it("refunds an async failure only when VerifyPlatform confirms the refund or the service is refundable", () => {
    assert.ok(reconcile.includes("providerRefunded"));
    assert.ok(reconcile.includes("shouldRefundCustomer"));
    assert.ok(reconcile.includes("provider-refund:"));
    assert.ok(submitRoute.includes("shouldRefund"));
    assert.ok(submitRoute.includes("providerRefunded"));
    assert.ok(submitRoute.includes("PROVIDER_FAILED_REFUNDED"));
    assert.ok(submitRoute.includes("NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)"));
  });

  it("bounds reconciliation responses and pins status requests to the official HTTPS host", () => {
    assert.ok(reconcile.includes("VerifyPlatform status response exceeded the allowed size."));
    assert.ok(reconcile.includes("candidate.hostname.toLowerCase() === 'verifyplatform.com'"));
    assert.ok(reconcile.includes("candidate.protocol === 'https:'"));
    assert.ok(reconcile.includes("Accept: 'application/json'") && reconcile.includes("'Content-Type': 'application/json'"));
    assert.ok(reconcile.includes("redirect: 'error'"));
    assert.ok(route.includes("Megadata4u response exceeded the allowed size."));
  });

  it("retrieves manual result files through owner-scoped authenticated VerifyPlatform proxy downloads", () => {
    assert.ok(submitRoute.includes("request_file.php"));
    assert.ok(submitRoute.includes("Authorization: 'Bearer ' + apiKey"));
    assert.ok(submitRoute.includes("vr.user_id = ? AND vs.code LIKE 'vp_manual_%' AND vr.status = 'succeeded'"));
    assert.ok(submitRoute.includes("providerManualFilesJson"));
    assert.ok(submitRoute.includes("fileResponse.headers.get('content-type')"));
    assert.ok(!submitRoute.includes("dataBase64"));
  });

  it("does not include raw provider response blobs in Megadata history allowlists", () => {
    assert.ok(!route.includes("'api_response'"));
  });
});
