import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const production = JSON.parse(readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8"));
const preview = JSON.parse(readFileSync(new URL("../wrangler.preview.jsonc", import.meta.url), "utf8"));
const previewWorkflow = readFileSync(new URL("../.github/workflows/deploy-preview.yml", import.meta.url), "utf8");
const ci = readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");

describe("Cloudflare Preview/Production isolation", () => {
  it("uses a dedicated Preview Worker and the Preview D1 database", () => {
    assert.equal(preview.name, "verify-plus-preview");
    assert.equal(preview.d1_databases[0].database_name, "verify-plus-preview-db");
    assert.equal(preview.d1_databases[0].database_id, "19acd173-be3f-4d74-87c6-e31ae3a3c507");
    assert.equal(preview.workers_dev, true);
    assert.equal(preview.vars.NODE_ENV, "preview");
    assert.equal(preview.vars.APP_URL, "");
    assert.equal(preview.vars.BACKEND_ORIGIN, "");
    assert.equal(preview.vars.PRODUCTION_CUSTOM_DOMAIN_ROUTE_CONFIRMED, "false");
    assert.equal("routes" in preview, false);
  });

  it("keeps Preview isolated from the existing VerifyPlus Production Worker and database", () => {
    assert.notEqual(preview.name, production.name);
    assert.notEqual(preview.d1_databases[0].database_id, production.d1_databases[0].database_id);
    assert.equal(production.name, "verifyplus");
    assert.equal(production.d1_databases[0].database_id, "d9434604-b7ae-40d2-9f77-3464fd250f95");
    assert.equal(production.workers_dev, false);
    assert.equal("routes" in production, false);
  });

  it("deploys Preview only through an explicit manual confirmation", () => {
    assert.ok(previewWorkflow.includes("workflow_dispatch:"));
    assert.ok(previewWorkflow.includes("DEPLOY_VERIFY_PLUS_PREVIEW"));
    assert.ok(previewWorkflow.includes("wrangler.preview.jsonc"));
    assert.ok(!previewWorkflow.includes("wrangler.jsonc"));
    assert.ok(!previewWorkflow.includes("wrangler d1"));
    assert.ok(!previewWorkflow.includes("routes"));
    assert.ok(!previewWorkflow.includes("verifyplus.com.ng"));
  });

  it("runs a non-publishing Wrangler dry-run for both isolated configs in CI", () => {
    assert.ok(ci.includes("--dry-run --outdir .wrangler-dry-run --config wrangler.jsonc"));
    assert.ok(ci.includes("--dry-run --outdir .wrangler-preview-dry-run --config wrangler.preview.jsonc"));
  });
});
