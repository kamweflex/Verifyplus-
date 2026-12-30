import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../cloudflare/d1AdminRoutes.ts", import.meta.url), "utf8");

describe("native D1 financial CSV export", () => {
  it("matches the existing admin export route and finance permission", () => {
    assert.ok(source.includes("method === 'GET' && path === '/api/admin/finance/export.csv'"));
    assert.ok(source.includes("requireAdminUser('finance:manage')"));
    assert.ok(source.includes('filename="verify-plus-financial-report.csv"'));
  });

  it("bounds export size and neutralizes spreadsheet formula injection", () => {
    assert.ok(source.includes("ORDER BY wt.created_at DESC LIMIT 1000"));
    assert.ok(source.includes("/^[=+\\-@\\t\\r]/.test(text)"));
    assert.ok(source.includes("neutralized.replace(/\"/g, '\"\"')"));
  });

  it("returns CSV with no-store and nosniff headers without modifying data", () => {
    assert.ok(source.includes("'Content-Type': 'text/csv; charset=utf-8'"));
    assert.ok(source.includes("'Cache-Control': 'no-store'"));
    assert.ok(source.includes("'X-Content-Type-Options': 'nosniff'"));
    const start = source.indexOf("path === '/api/admin/finance/export.csv'");
    const end = source.indexOf("// GET /api/admin/finance", start);
    const handler = source.slice(start, end);
    assert.ok(!handler.includes(".run()"));
    assert.ok(!handler.includes("db.batch("));
    assert.ok(!handler.includes("UPDATE "));
    assert.ok(!handler.includes("INSERT "));
    assert.ok(!handler.includes("DELETE "));
  });
});
