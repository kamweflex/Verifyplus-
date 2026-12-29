import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const config = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");

describe("Cloudflare production target configuration", () => {
  it("targets the intended Verify Plus Worker and production domain", () => {
    assert.match(config, /"name"\s*:\s*"verify-plus"/);
    assert.match(config, /"APP_URL"\s*:\s*"https:\/\/verifyplus\.com\.ng"/);
    assert.match(config, /"NODE_ENV"\s*:\s*"production"/);
  });

  it("uses the specifically authorized fresh D1 database binding", () => {
    assert.match(config, /"database_name"\s*:\s*"verify-plus-db"/);
    assert.match(config, /"database_id"\s*:\s*"d9434604-b7ae-40d2-9f77-3464fd250f95"/);
    assert.match(config, /"binding"\s*:\s*"DB"/);
  });

  it("does not configure a legacy backend fallback in the checked-in production config", () => {
    assert.match(config, /"BACKEND_ORIGIN"\s*:\s*""/);
  });

  it("does not embed provider or payment secret values in the checked-in config", () => {
    assert.doesNotMatch(config, /(?:sk_live_|sk_test_|MEGADATA4U_API_TOKEN\s*[:=]\s*["'][^"']+|RESEND_API_KEY\s*[:=]\s*["'][^"']+)/i);
  });
});
