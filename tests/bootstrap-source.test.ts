import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../cloudflare/d1ExtendedRoutes.ts", import.meta.url), "utf8");
const start = source.indexOf("// Run all account/admin mutations in one D1 batch");
const end = source.indexOf("const token = generateSessionToken();", start);
const claim = source.slice(start, end);

describe("initial administrator bootstrap safeguards", () => {
  it("performs account/admin mutations through one D1 batch", () => {
    assert.ok(start >= 0, "bootstrap mutation block should exist");
    assert.ok(claim.includes("await db.batch(statements)"));
    assert.ok(!claim.includes(".run();"), "individual writes should not bypass the batch");
  });

  it("conditions existing-user role changes on no existing administrator", () => {
    assert.ok(claim.includes("WHERE id = ? AND (SELECT COUNT(*) FROM admins) = 0"));
  });

  it("conditions new-user creation on no administrator and no duplicate email", () => {
    assert.ok(claim.includes("AND NOT EXISTS (SELECT 1 FROM users WHERE lower(email) = ?)"));
  });

  it("checks the admin insert result before issuing a session", () => {
    assert.ok(claim.includes("if ((adminResult.meta.changes || 0) === 0)"));
    assert.ok(end > start);
  });

  it("rate-limits first-admin setup attempts by client IP before checking the passcode", () => {
    const routeStart = source.indexOf("if (method === 'POST' && path === '/api/auth/claim-admin')");
    const routeEnd = source.indexOf("// Native email verification routes", routeStart);
    const route = source.slice(routeStart, routeEnd);
    assert.ok(route.includes("consumeAuthRateLimit(db, `claim-admin:ip:${sha256Hex(bootstrapIp)}`, 5)"));
    assert.ok(route.indexOf("consumeAuthRateLimit") < route.indexOf("body.setupPasscode"));
  });

});
