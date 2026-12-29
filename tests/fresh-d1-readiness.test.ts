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
    assert.ok(api.includes("const nativeVerificationSubmitImplemented = false"));
    assert.ok(api.includes("isProviderReady: nativeVerificationSubmitImplemented && hasConfiguredCredentials && operationReady"));
  });

  it("does not silently seed invented verification services or provider configuration", () => {
    assert.ok(defaults.includes("INSERT INTO roles") || defaults.includes("INSERT OR IGNORE INTO roles"));
    assert.ok(!/INSERT\\s+INTO\\s+verification_services/i.test(defaults));
    assert.ok(!/INSERT\\s+INTO\\s+api_configurations/i.test(defaults));
    assert.ok(!/INSERT\\s+INTO\\s+admins/i.test(defaults));
  });
});
