import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const submit = readFileSync(new URL("../cloudflare/d1VerificationRoutes.ts", import.meta.url), "utf8");
const admin = readFileSync(new URL("../cloudflare/d1AdminRoutes.ts", import.meta.url), "utf8");
const api = readFileSync(new URL("../cloudflare/d1Api.ts", import.meta.url), "utf8");
const customer = readFileSync(new URL("../src/pages/CustomerPortal.tsx", import.meta.url), "utf8");
const adminUi = readFileSync(new URL("../src/pages/AdminConsole.tsx", import.meta.url), "utf8");

describe("manual VerifyPlus NIN Validation", () => {
  it("uses a dedicated route that exits before external-provider request handling", () => {
    const start = submit.indexOf("NIN Validation is a VerifyPlus-admin-managed service");
    const end = submit.indexOf("const idempotencyKey = `verification:${user.id}:${idempotencyInput}`", start);
    const block = submit.slice(start, end);
    assert.ok(start >= 0 && end > start);
    assert.ok(block.includes("NIN_VALIDATION_MANUAL_ENABLED"));
    assert.ok(block.includes("verifyScryptPassword"));
    assert.ok(block.includes("encryptSecretValue"));
    assert.ok(block.includes("hmacIdentifier"));
    assert.ok(!block.includes("fetch("));
    assert.ok(!block.includes("providerHeaders"));
    assert.ok(block.includes("wallet_transactions"));
  });

  it("validates all seven service types and snapshots the selected price", () => {
    for (const label of ["No Record Found", "SIM Validation", "vNIN Validation", "Update Records Validation", "Bank Validation", "Modification Validation", "Photographic Error"]) {
      assert.ok(submit.includes(label));
    }
    assert.ok(submit.includes("amount_due_kobo"));
    assert.ok(submit.includes("priceSnapshotKobo"));
  });

  it("has admin-only queue and encrypted manual result management with an idempotent refund key", () => {
    assert.ok(admin.includes("path === '/api/admin/nin-validation'"));
    assert.ok(admin.includes("path.startsWith('/api/admin/nin-validation/')"));
    assert.ok(admin.includes("decryptSecretValue"));
    assert.ok(admin.includes("encryptSecretValue"));
    assert.ok(admin.includes("nin-validation-refund:"));
    assert.ok(admin.includes("nin_validation.admin_updated"));
  });

  it("provides owner-scoped customer result access and never returns the raw NIN", () => {
    const start = submit.indexOf("const manualCustomerMatch");
    const end = submit.indexOf("if ((url.pathname !== '/api/customer/verifications'", start);
    const block = submit.slice(start, end);
    assert.ok(block.includes("vr.user_id = ?"));
    assert.ok(block.includes("customerResult"));
    assert.ok(!block.includes("nin: String(data.nin"));
  });

  it("keeps customer submissions and admin queue connected to the dedicated manual endpoints", () => {
    assert.ok(customer.includes("payload.serviceCode === 'nin_validation' ? '/api/customer/nin-validation'"));
    assert.ok(customer.includes("/api/customer/nin-validation/${encodeURIComponent(reference)}"));
    assert.ok(adminUi.includes("/api/admin/nin-validation"));
    assert.ok(adminUi.includes("Reject & refund"));
    assert.ok(api.includes("code === 'nin_validation' && env.VERIFICATION_SUBMISSIONS_ENABLED === 'true' && env.VERIFICATION_SUBMISSIONS_RELEASE_GATE === 'true' && env.NIN_VALIDATION_MANUAL_ENABLED === 'true'"));
  });
});
