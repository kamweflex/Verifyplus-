import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const api = read("../cloudflare/d1Api.ts");
const extended = read("../cloudflare/d1ExtendedRoutes.ts");
const admin = read("../cloudflare/d1AdminRoutes.ts");
const megadata = read("../cloudflare/d1MegadataRoutes.ts");
const verification = read("../cloudflare/d1VerificationRoutes.ts");
const vtu = read("../cloudflare/d1VtuRoutes.ts");
const ninMod = read("../cloudflare/d1NinModRoutes.ts");
const developer = read("../cloudflare/d1DeveloperApiRoutes.ts");

function includesRoute(source: string, path: string) {
  assert.ok(source.includes(path), `Expected native Worker route ${path}`);
}

describe("Cloudflare Worker native route coverage", () => {
  it("handles health, public catalog, authentication, wallet funding and signed webhooks natively", () => {
    for (const path of [
      "/api/health", "/api/theme", "/api/services", "/api/auth/bootstrap-status",
      "/api/auth/me", "/api/auth/login", "/api/auth/logout",
      "/api/customer/wallet", "/api/customer/wallet/initialize-funding",
      "/api/customer/wallet/verify-paystack", "/api/customer/wallet/reconcile-pending",
      "/api/webhooks/payments",
    ]) includesRoute(api, path);
  });

  it("handles registration, email recovery, PIN, customer dashboard and API-key lifecycle natively", () => {
    for (const path of [
      "/api/auth/claim-admin", "/api/auth/request-verification-code", "/api/auth/verify-code",
      "/api/auth/verify-email", "/api/auth/forgot-password", "/api/auth/reset-password",
      "/api/auth/register", "/api/auth/profile", "/api/auth/change-password", "/api/auth/pin",
      "/api/customer/notifications", "/api/customer/dashboard", "/api/customer/verifications",
      "/api/customer/api-keys",
    ]) includesRoute(extended, path);
  });

  it("handles verification submission and developer API operations in dedicated Worker modules", () => {
    includesRoute(verification, "/api/customer/verifications");
    includesRoute(verification, "/api/v1/verify");
    for (const path of ["/api/v1/services", "/api/v1/wallet/balance", "/api/v1/verify"]) {
      includesRoute(developer, path);
    }
    assert.ok(developer.includes("const slipMatch"));
    assert.ok(developer.includes("const detailMatch"));
  });

  it("handles VTU and NIN Modification customer workflows natively", () => {
    for (const path of [
      "/api/customer/vtu/catalog", "/api/customer/vtu/validate-iuc",
      "/api/customer/vtu/validate-meter", "/api/customer/vtu/history",
      "/api/customer/vtu/purchase",
    ]) includesRoute(vtu, path);
    for (const path of [
      "/api/customer/nin-modification/catalog", "/api/customer/nin-modification/submit",
      "/api/customer/nin-modification/history",
    ]) {
      includesRoute(ninMod + megadata, path);
    }
    assert.ok(ninMod.includes("const fileMatch"));
  });

  it("handles admin release checks, provider operations, finance, service pricing and audit workflows natively", () => {
    for (const path of [
      "/api/admin/release-check", "/api/admin/overview", "/api/admin/customers",
      "/api/admin/nin-modifications", "/api/admin/verifications",
      "/api/admin/megadata4u/", "/api/admin/services", "/api/admin/api-config",
      "/api/admin/hubbu/balance", "/api/admin/api-config/health-check",
      "/api/admin/api-config/probe-routes", "/api/admin/finance/refund",
      "/api/admin/finance/export.csv", "/api/admin/finance", "/api/admin/logs",
      "/api/admin/admins", "/api/admin/notifications", "/api/admin/theme",
    ]) includesRoute(admin, path);
    for (const path of [
      "/api/admin/megadata4u/pricing", "/api/admin/megadata4u/catalog",
      "/api/admin/megadata4u/history", "/api/admin/megadata4u/status",
      "/api/admin/megadata4u/test-connection",
    ]) includesRoute(megadata, path);
  });

  it("keeps unsupported legacy API requests fail-closed rather than reporting false success", () => {
    const worker = read("../cloudflare/worker.ts");
    assert.ok(worker.includes("is not yet ported to native Cloudflare D1"));
    assert.ok(worker.includes("return jsonError("));
    assert.ok(worker.includes("        501,"));
  });
});
