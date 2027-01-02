import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const config = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");

describe("Cloudflare production target configuration", () => {
  it("targets the existing VerifyPlus production Worker and production domain", () => {
    assert.match(config, /"name"\s*:\s*"verifyplus"/);
    assert.match(config, /"APP_URL"\s*:\s*"https:\/\/verifyplus\.com\.ng"/);
    assert.match(config, /"NODE_ENV"\s*:\s*"production"/);
    assert.match(config, /"VERIFICATION_SUBMISSIONS_ENABLED"\s*:\s*"false"/);
    assert.match(config, /"VERIFICATION_SUBMISSIONS_RELEASE_GATE"\s*:\s*"false"/);
    assert.match(config, /"NIN_VALIDATION_MANUAL_ENABLED"\s*:\s*"false"/);
    assert.match(config, /"preview_urls"\s*:\s*false/);
    assert.match(config, /"workers_dev"\s*:\s*false/);
    assert.doesNotMatch(config, /"routes"\s*:/);
  });

  it("uses the specifically authorized fresh D1 database binding", () => {
    assert.match(config, /"database_name"\s*:\s*"verify-plus-db"/);
    assert.match(config, /"database_id"\s*:\s*"d9434604-b7ae-40d2-9f77-3464fd250f95"/);
    assert.match(config, /"binding"\s*:\s*"DB"/);
  });

  it("does not configure a legacy backend fallback in the checked-in production config", () => {
    assert.doesNotMatch(config, /BACKEND_ORIGIN/);
  });

  it("does not embed provider or payment secret values in the checked-in config", () => {
    assert.doesNotMatch(config, /(?:sk_live_|sk_test_|MEGADATA4U_API_TOKEN\s*[:=]\s*["'][^"']+|RESEND_API_KEY\s*[:=]\s*["'][^"']+)/i);
  });

  it("deploys main directly to production while retaining an explicitly gated full release", () => {
    const workflow = readFileSync(new URL("../.github/workflows/deploy-cloudflare.yml", import.meta.url), "utf8");
    assert.match(workflow, /workflow_dispatch:/);
    assert.match(workflow, /confirm == 'DEPLOY_VERIFY_PLUS'/);
    assert.match(workflow, /^  push:\n    branches: \[main\]/m);
    assert.match(workflow, /github.event_name == 'push'/);
    assert.match(workflow, /CONTROLLED_SOFT_LAUNCH/);
    for (const step of ["bun run lint", "bun run test", "bun run build", "wrangler deploy --dry-run", "wrangler deploy --config wrangler.jsonc"]) {
      assert.ok(workflow.includes(step), "deployment workflow must include " + step);
    }
  });
});
