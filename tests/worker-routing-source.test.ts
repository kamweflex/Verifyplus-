import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const worker = readFileSync(new URL("../cloudflare/worker.ts", import.meta.url), "utf8");

describe("Cloudflare Worker API routing safety", () => {
  it("serves non-API requests from the configured static asset binding", () => {
    assert.ok(worker.includes("if (!isApiRequest)"));
    assert.ok(worker.includes("return env.ASSETS.fetch(request)"));
  });

  it("dispatches native D1 routes before considering the legacy fallback", () => {
    const nativeDispatch = worker.indexOf("const d1Response = await handleD1ApiRequest(request, env)");
    const fallback = worker.indexOf("if (!(env.BACKEND_ORIGIN || '').trim())");
    assert.ok(nativeDispatch >= 0 && fallback > nativeDispatch);
    assert.ok(worker.includes("return d1Response"));
  });

  it("fails closed with an explicit 501 when a route is not ported and no fallback is configured", () => {
    assert.ok(worker.includes("is not yet ported to native Cloudflare D1."));
    assert.ok(worker.includes("        501,"));
    assert.ok(worker.includes("'X-VerifyPlus-Config-Error': '1'"));
  });

  it("rejects unsafe or same-host fallback origins", () => {
    assert.ok(worker.includes("parsed.protocol !== 'https:'"));
    assert.ok(worker.includes("parsed.username || parsed.password || parsed.search || parsed.hash"));
    assert.ok(worker.includes("parsed.hostname.toLowerCase() === requestUrl.hostname.toLowerCase()"));
  });

  it("schedules bounded cleanup of expired authentication throttle keys only", () => {
    assert.ok(worker.includes("async scheduled("));
    assert.ok(worker.includes("DELETE FROM auth_rate_limits WHERE updated_at < ?"));
    assert.ok(worker.includes("48 * 60 * 60 * 1000"));
    assert.ok(wrangler.includes('"crons": ["17 */6 * * *"]'));
    assert.ok(!worker.includes("DELETE FROM sessions"));
    assert.ok(!worker.includes("DELETE FROM payment_transactions"));
  });

  it("does not follow upstream redirects automatically", () => {
    assert.ok(worker.includes("redirect: 'manual'"));
  });
});

const alertSource = readFileSync(new URL("../src/server/lowBalanceAlert.ts", import.meta.url), "utf8");

describe("Verify Plus customer-facing provider alert branding", () => {
  it("uses Verify Plus branding in test and production email subjects and signature", () => {
    assert.ok(alertSource.includes("[Verify Plus Test]"));
    assert.ok(alertSource.includes("Verify Plus Alert:"));
    assert.ok(alertSource.includes("— Verify Plus"));
    assert.ok(!alertSource.includes("SmartVarfy"), "retired brand must not appear in provider alert email copy");
  });
});

const wrangler = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");

describe("Cloudflare-native production routing configuration", () => {
  it("keeps the legacy backend fallback empty and the fresh D1 binding explicit", () => {
    assert.ok(wrangler.includes('"BACKEND_ORIGIN": ""'));
    assert.ok(wrangler.includes('"ALLOW_PROVIDER_PROBES": "false"'));
    assert.ok(wrangler.includes('"database_name": "verify-plus-db"'));
    assert.ok(wrangler.includes('"database_id": "d9434604-b7ae-40d2-9f77-3464fd250f95"'));
    assert.ok(!wrangler.includes("smartvarfy.ai.studio"));
    assert.ok(!wrangler.includes("smartvarfy.com.ng"));
  });
});
