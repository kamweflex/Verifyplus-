import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../cloudflare/d1ExtendedRoutes.ts", import.meta.url), "utf8");
const start = source.indexOf("// Run all account/admin mutations in one D1 batch");
const end = source.indexOf("const token = generateSessionToken();", start);
const claim = source.slice(start, end);

describe("initial administrator bootstrap safeguards", () => {
  test("performs account/admin mutations through one D1 batch", () => {
    expect(start).toBeGreaterThanOrEqual(0);
    expect(claim).toContain("await db.batch(statements)");
    expect(claim).not.toContain(".run();");
  });

  test("conditions existing-user role changes on no existing administrator", () => {
    expect(claim).toContain("WHERE id = ? AND (SELECT COUNT(*) FROM admins) = 0");
  });

  test("conditions new-user creation on no administrator and no duplicate email", () => {
    expect(claim).toContain("AND NOT EXISTS (SELECT 1 FROM users WHERE lower(email) = ?)");
  });

  test("checks the admin insert result before issuing a session", () => {
    expect(claim).toContain("if ((adminResult.meta.changes || 0) === 0)");
    expect(end).toBeGreaterThan(start);
  });
});
