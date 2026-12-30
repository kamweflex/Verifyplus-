import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const brandedSources = [
  "../src/server/routes/authRoutes.ts",
  "../src/server/routes/adminRoutes.ts",
  "../src/server/routes/customerRoutes.ts",
  "../src/server/routes/ninModificationRoutes.ts",
  "../src/server/lowBalanceAlert.ts",
].map((path) => readFileSync(new URL(path, import.meta.url), "utf8"));

describe("Verify Plus customer-facing branding", () => {
  it("uses Verify Plus in first-admin metadata and welcome notifications", () => {
    assert.ok(brandedSources[0].includes("Verify Plus Operations"));
    assert.ok(brandedSources[0].includes("Welcome to Verify Plus"));
  });

  it("does not reintroduce retired SmartVarfy branding in core customer/admin communications", () => {
    for (const source of brandedSources) {
      assert.ok(!/SmartVarfy/i.test(source), "retired SmartVarfy branding found in a customer-facing source");
    }
  });

  it("uses the Verify Plus name for financial report downloads", () => {
    assert.ok(brandedSources[1].includes('filename="verify-plus-financial-report.csv"'));
  });
});
