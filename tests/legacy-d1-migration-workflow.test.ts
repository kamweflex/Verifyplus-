import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const legacy = readFileSync(new URL("../.github/workflows/apply-d1-schema.yml", import.meta.url), "utf8");
const guarded = readFileSync(new URL("../.github/workflows/apply-pending-d1-migrations.yml", import.meta.url), "utf8");

describe("legacy D1 migration workflow retirement", () => {
  it("refuses to run the former unreviewed production schema command", () => {
    assert.ok(legacy.includes("This legacy migration workflow is retired."));
    assert.ok(legacy.includes("apply-pending-d1-migrations.yml"));
    assert.ok(legacy.includes("exit 1"));
    assert.ok(!legacy.includes("wrangler d1 migrations apply verify-plus-db --remote"));
  });

  it("retains the separately gated migration workflow with explicit approval and SQL review", () => {
    assert.ok(guarded.includes("APPLY_PENDING_VERIFY_PLUS_MIGRATIONS"));
    assert.ok(guarded.includes("MIGRATIONS_REVIEWED_AND_APPROVED"));
    assert.ok(guarded.includes("test \"$APPROVAL\" = \"MIGRATIONS_REVIEWED_AND_APPROVED\""));
    assert.ok(!guarded.includes("VERIFY_PLUS_MIGRATIONS_APPROVED"));
    assert.ok(guarded.includes("Apply only unapplied migrations"));
    assert.ok(!guarded.includes("wrangler deploy"));
  });
});
