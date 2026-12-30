import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../cloudflare/d1ExtendedRoutes.ts", import.meta.url), "utf8");
const start = source.indexOf("if (method === 'POST' && path === '/api/auth/pin')");
const end = source.indexOf("// Customer notifications:", start);
const route = source.slice(start, end);

describe("transaction PIN request compatibility", () => {
  it("accepts the field names sent by the customer PIN form", () => {
    assert.ok(start >= 0 && end > start, "transaction PIN route should exist");
    assert.ok(route.includes("body.newPin ?? body.pin"));
    assert.ok(route.includes("body.currentPassword ?? body.password"));
    assert.ok(route.includes("hashScryptPassword(pin)"));
  });

  it("continues enforcing an exactly four-digit PIN", () => {
    assert.ok(route.includes("/^\\d{4}$/"));
  });
});
