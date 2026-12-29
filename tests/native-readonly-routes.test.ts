import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../cloudflare/d1MegadataRoutes.ts", import.meta.url), "utf8");

describe("native read-only Megadata admin settings routes", () => {
  it("ports the existing pricing read endpoint", () => {
    assert.ok(source.includes("method === 'GET' && path === '/api/admin/megadata4u/pricing'"));
    assert.ok(source.includes("requireAdminPermission('pricing:manage')"));
    assert.ok(source.includes("__virtual_purchase_pricing__"));
  });

  it("ports the existing low-balance alert read endpoint", () => {
    assert.ok(source.includes("method === 'GET' && path === '/api/admin/megadata4u/low-balance-alert'"));
    assert.ok(source.includes("requireAdminPermission('api_config:manage')"));
    assert.ok(source.includes("__low_balance_alert__"));
  });

  it("accepts numeric plan IDs in pricing override keys", () => {
    assert.ok(source.includes("/^(MTN|AIRTEL|GLO|9MOBILE):\\d{1,12}$/"));
    assert.ok(source.includes("/^(GOTV|DSTV|STARTIME|STARTIMES):\\d{1,12}$/"));
    assert.ok(!source.includes(":\\\\d{1,12}"), "regex must not match a literal backslash-d sequence");
  });

  it("does not write settings in either read handler", () => {
    const pricingStart = source.indexOf("if (method === 'GET' && path === '/api/admin/megadata4u/pricing')");
    const alertStart = source.indexOf("if (method === 'GET' && path === '/api/admin/megadata4u/low-balance-alert')");
    const providerStart = source.indexOf("// Megadata4u Admin Status & Test Connection");
    assert.ok(pricingStart >= 0 && alertStart > pricingStart && providerStart > alertStart);
    const readHandlers = source.slice(pricingStart, providerStart);
    assert.ok(!readHandlers.includes(".run()"));
    assert.ok(!readHandlers.includes("db.batch("));
    assert.ok(!readHandlers.includes("fetch("));
  });
});


describe("native NIN modification catalog access control", () => {
  it("requires an authenticated customer before reading the catalog", () => {
    const routeStart = source.indexOf("if (method === 'GET' && path === '/api/customer/nin-modification/catalog')");
    assert.ok(routeStart >= 0);
    const route = source.slice(routeStart, routeStart + 700);
    const auth = route.indexOf("getAuthenticatedUser(request, db)");
    const reject = route.indexOf("if (!user) return json({ error: 'Authentication required.' }, 401)");
    const read = route.indexOf("SELECT endpoint_mappings_json FROM api_configurations");
    assert.ok(auth >= 0 && reject > auth && read > reject, "authentication must precede the D1 catalog read");
  });
});

describe("native verification result retention", () => {
  it("does not decrypt or report results after expiry or when expiry is missing", () => {
    const start = source.indexOf("// Single verification receipt detail");
    const end = source.indexOf("// Read-only admin settings", start);
    assert.ok(start >= 0 && end > start);
    const route = source.slice(start, end);
    assert.ok(route.includes("Date.parse(String(row.retention_expires_at))"));
    assert.ok(route.includes("Number.isFinite(retentionExpiry) && retentionExpiry > Date.now()"));
    assert.ok(route.includes("if (row.authorized_data_encrypted && resultWithinRetention)"));
    assert.ok(route.includes("hasResult: authorizedData !== null"));
  });
});
