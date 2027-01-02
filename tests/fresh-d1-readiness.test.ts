import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const api = readFileSync(new URL("../cloudflare/d1Api.ts", import.meta.url), "utf8");
const initialSchema = readFileSync(new URL("../cloudflare/migrations/0001_initial_schema.sql", import.meta.url), "utf8");
const defaults = readFileSync(new URL("../cloudflare/migrations/0002_seed_defaults.sql", import.meta.url), "utf8");

describe("fresh D1 readiness safeguards", () => {
  it("builds the public service catalog from enabled database rows instead of hardcoded service claims", () => {
    const start = api.indexOf("if (method === 'GET' && path === '/api/services')");
    const end = api.indexOf("// 4.", start);
    assert.ok(start >= 0 && end > start, "public services handler should exist");
    const handler = api.slice(start, end);
    assert.ok(handler.includes("FROM verification_services"));
    assert.ok(handler.includes("WHERE is_enabled = 1"));
    assert.ok(handler.includes("rows.results.map"));
    assert.ok(handler.includes("operationReady"));
  });

  it("defines the tables referenced by native API handlers", () => {
    for (const table of [
      "verification_services",
      "verification_requests",
      "verification_results",
      "api_configurations",
      "payment_transactions",
      "wallet_transactions",
      "wallets",
      "users",
      "admins",
      "sessions",
    ]) {
      assert.ok(new RegExp("CREATE TABLE IF NOT EXISTS\\s+" + table + "\\b", "i").test(initialSchema),
        "initial schema should define " + table);
    }
  });

  it("does not advertise provider readiness before native verification submission exists", () => {
    assert.ok(api.includes("const supportedVerifyPlatformServices = new Set(["));
    assert.ok(api.includes("safeProviderOrigin"));
    assert.ok(api.includes("base.hostname.toLowerCase() === 'verifyplatform.com'"));
    assert.ok(api.includes("isProviderReady: (code === 'nin_validation' && env.VERIFICATION_SUBMISSIONS_ENABLED === 'true' && env.VERIFICATION_SUBMISSIONS_RELEASE_GATE === 'true' && env.NIN_VALIDATION_MANUAL_ENABLED === 'true')"));
    assert.ok(api.includes("(hasConfiguredCredentials && operationReady)"));
    assert.ok(api.includes("const isDynamicLookup = code.startsWith('vp_lookup_')"));
    assert.ok(api.includes("'ipe_modification_clearance'"));
    assert.ok(api.includes("'cac_verify'"));
    assert.ok(api.includes("isDynamicLookup && instantAvailable.has(lookupService)"));
    assert.ok(api.includes("'nin_verify', 'bvn_verify', 'ipe_clearance'"));
    assert.ok(api.includes("env.VERIFICATION_SUBMISSIONS_ENABLED === 'true'"));
    assert.ok(api.includes("env.VERIFICATION_SUBMISSIONS_RELEASE_GATE === 'true'"));
    assert.ok(!api.includes("isProviderReady: nativeVerificationSubmitImplemented && hasConfiguredCredentials && operationReady"));
  });

  it("reports healthy only when every core D1 table is present", () => {
    const start = api.indexOf("// 1. Health check");
    const end = api.indexOf("// 2. Public theme", start);
    assert.ok(start >= 0 && end > start);
    const health = api.slice(start, end);
    for (const table of ["roles", "permissions", "role_permissions", "users", "admins", "sessions", "wallets", "wallet_transactions", "verification_services", "verification_requests", "verification_results", "payment_transactions", "notifications", "api_configurations", "api_request_logs", "audit_logs", "customer_api_keys", "dedicated_virtual_accounts", "auth_rate_limits"]) {
      assert.ok(health.includes("'" + table + "'"), "health check should require table " + table);
    }
    assert.ok(health.includes("Number(check?.cnt || 0) === 19"));
    assert.ok(health.includes("super_admin_role_seeded"));
        assert.ok(health.includes("const schemaPresent = Number(check?.cnt || 0) === 19"));
        assert.ok(health.includes("const seedCheck = schemaPresent"));
        assert.ok(health.indexOf("const seedCheck = schemaPresent") > health.indexOf("const schemaPresent"));
        assert.ok(health.includes("Only query seed tables after confirming they exist"));
    assert.ok(health.includes("Number(seedCheck?.permission_count || 0) > 0"));
    assert.ok(health.includes("enabled_service_count"), "health query should check the enabled service catalog");
    assert.ok(health.includes("Number(seedCheck?.enabled_service_count || 0) > 0"), "empty service catalog must not report ready");
    assert.ok(health.includes("serviceCatalogReady"), "health response should expose catalog readiness");
  });


  it("seeds the exact existing application verification catalog idempotently without configuring a provider", () => {
    const catalog = readFileSync(new URL("../cloudflare/migrations/0004_seed_default_verification_services.sql", import.meta.url), "utf8");
    for (const code of ["nin_verify", "nin_info_match", "bvn_verify", "bvn_info_match", "cac_verify", "nin_modification", "bvn_modification", "nin_validation", "nin_personalisation", "ipe_clearance", "bvn_retrieval"]) {
      assert.ok(catalog.includes("'" + code + "'"), "catalog migration should include " + code);
    }
    assert.equal((catalog.match(/\n\('/g) || []).length, 11, "catalog should contain exactly 11 approved default services");
    assert.ok(catalog.includes("INSERT OR IGNORE INTO verification_services"));
    assert.ok(!/INSERT\s+INTO\s+api_configurations/i.test(catalog), "catalog seed must not invent provider credentials/configuration");
    assert.ok(catalog.includes("'nin_personalisation'") && catalog.includes("'ipe_clearance'"));
  });

  it("does not silently seed invented verification services or provider configuration", () => {
    assert.ok(defaults.includes("INSERT INTO roles") || defaults.includes("INSERT OR IGNORE INTO roles"));
    assert.ok(!/INSERT\\s+INTO\\s+verification_services/i.test(defaults));
    assert.ok(!/INSERT\\s+INTO\\s+api_configurations/i.test(defaults));
    assert.ok(!/INSERT\\s+INTO\\s+admins/i.test(defaults));
  });
});
