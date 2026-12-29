import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const authRoutes = readFileSync(new URL("../src/server/routes/authRoutes.ts", import.meta.url), "utf8");
const lowBalanceAlert = readFileSync(new URL("../src/server/lowBalanceAlert.ts", import.meta.url), "utf8");

describe("Verify Plus customer-facing branding", () => {
  it("uses Verify Plus for first-admin organization metadata and welcome notifications", () => {
    assert.ok(authRoutes.includes("Verify Plus Operations"));
    assert.ok(authRoutes.includes("Welcome to Verify Plus"));
  });

  it("does not reintroduce retired SmartVarfy branding in auth or provider alert copy", () => {
    assert.ok(!/SmartVarfy/i.test(authRoutes));
    assert.ok(!/SmartVarfy/i.test(lowBalanceAlert));
  });
});
