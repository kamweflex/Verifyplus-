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
    const pricingWriteStart = source.indexOf("if (method === 'PUT' && path === '/api/admin/megadata4u/pricing')");
    const alertWriteStart = source.indexOf("if (method === 'PUT' && path === '/api/admin/megadata4u/low-balance-alert')");
    assert.ok(pricingStart >= 0 && alertStart > pricingStart && pricingWriteStart > alertStart && alertWriteStart > pricingWriteStart);
    const pricingRead = source.slice(pricingStart, alertStart);
    const alertRead = source.slice(alertStart, pricingWriteStart);
    for (const readHandler of [pricingRead, alertRead]) {
      assert.ok(!readHandler.includes(".run()"));
      assert.ok(!readHandler.includes("db.batch("));
      assert.ok(!readHandler.includes("fetch("));
    }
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
const extendedSource = readFileSync(new URL("../cloudflare/d1ExtendedRoutes.ts", import.meta.url), "utf8");

describe("native customer notification parity and ownership", () => {
  it("implements the Express notification endpoints with bounded user-scoped reads", () => {
    assert.ok(extendedSource.includes("method === 'GET' && path === '/api/customer/notifications'"));
    assert.ok(extendedSource.includes("WHERE user_id = ?"));
    assert.ok(extendedSource.includes("ORDER BY created_at DESC"));
    assert.ok(extendedSource.includes("LIMIT 50"));
    assert.ok(extendedSource.includes("isRead: Boolean(Number(row.is_read))"));
  });

  it("requires authentication and scopes single/all mark-read writes to the current user", () => {
    const singleStart = extendedSource.indexOf("const notificationReadMatch");
    const allStart = extendedSource.indexOf("path === '/api/customer/notifications/mark-read'");
    const dashboardStart = extendedSource.indexOf("// GET /api/customer/dashboard");
    assert.ok(singleStart >= 0 && allStart > singleStart && dashboardStart > allStart);
    const routes = extendedSource.slice(singleStart, dashboardStart);
    assert.ok(routes.includes("if (!user) return json({ error: 'Authentication required.' }, 401)"));
    assert.ok(routes.includes("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?"));
    assert.ok(routes.includes("UPDATE notifications SET is_read = 1 WHERE user_id = ?"));
    assert.ok(routes.includes("Notification not found."));
  });
});
describe("native provider probe safety", () => {
  it("allows only an authenticated admin read-only Megadata4u account check", () => {
    const start = source.indexOf("if (method === 'POST' && path === '/api/admin/megadata4u/test-connection')");
    const end = source.indexOf("// Customer VTU order history", start);
    assert.ok(start >= 0 && end > start);
    const route = source.slice(start, end);
    assert.ok(route.includes("if (!user) return json({ error: 'Authentication required.' }, 401)"));
    assert.ok(route.includes("if (!user.admin) return json({ error: 'Administrator permission required.' }, 403)"));
    assert.ok(route.includes("method: 'GET'"));
    assert.ok(route.includes("accountPath.startsWith('//')"));
    assert.ok(route.includes("accountPath.includes('..')"));
    assert.ok(route.includes("['Token', 'Bearer'].includes(authScheme)"));
    assert.ok(!route.includes("ALLOW_PROVIDER_PROBES"));
    assert.ok(!route.includes("/api/topup/") && !route.includes("/api/data/"));
  });
});

describe("native VTU purchase readiness", () => {
  it("does not enable purchases based only on provider credentials", () => {
    const start = source.indexOf("path === '/api/admin/megadata4u/status'");
    const end = source.indexOf("path === '/api/admin/megadata4u/test-connection'", start);
    assert.ok(start >= 0 && end > start);
    const route = source.slice(start, end);
    assert.ok(route.includes("purchasesEnabled: false"));
    assert.ok(route.includes("native VTU purchase, idempotency and reconciliation routes are not yet ported"));
  });
});
