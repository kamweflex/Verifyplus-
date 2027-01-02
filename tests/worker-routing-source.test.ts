import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const worker = readFileSync(new URL("../cloudflare/worker.ts", import.meta.url), "utf8");

describe("Cloudflare Worker API routing safety", () => {
  it("serves non-API requests from the configured static asset binding", () => {
    assert.ok(worker.includes("if (!isApiRequest)"));
    assert.ok(worker.includes("return env.ASSETS.fetch(request)"));
  });

  it("dispatches native D1 routes and never proxies to a legacy backend", () => {
    assert.ok(worker.includes("const d1Response = await handleD1ApiRequest(request, env)"));
    assert.ok(worker.includes("if (d1Response) return d1Response"));
    assert.ok(worker.includes("Legacy backend proxying is disabled"));
    assert.ok(!worker.includes("env.BACKEND_ORIGIN"));
    assert.ok(!worker.includes("fetch(targetUrl"));
  });

  it("fails closed with an explicit 501 when a route is not ported and no fallback is configured", () => {
    assert.ok(worker.includes("is not yet ported to native Cloudflare D1."));
    assert.ok(worker.includes("501,"));
    assert.ok(worker.includes("'X-VerifyPlus-Config-Error': '1'"));
  });

  it("has no legacy backend origin validation because proxying is disabled", () => {
    assert.ok(!worker.includes("validateBackendOrigin"));
    assert.ok(!worker.includes("BACKEND_ORIGIN"));
  });

  it("schedules bounded throttle cleanup and opt-in VerifyPlatform reconciliation", () => {
    assert.ok(worker.includes("async scheduled("));
    assert.ok(worker.includes("DELETE FROM auth_rate_limits WHERE updated_at < ?"));
    assert.ok(worker.includes("48 * 60 * 60 * 1000"));
    assert.ok(wrangler.includes('"crons": ["*/10 * * * *"]'));
    assert.ok(worker.includes("if (env.VERIFYPLATFORM_RECONCILIATION_ENABLED === 'true')"));
    assert.ok(worker.includes("runScheduledVerifyPlatformReconciliation(env.DB, env, 20)"));
    assert.ok(!worker.includes("DELETE FROM sessions"));
    assert.ok(!worker.includes("DELETE FROM payment_transactions"));
  });

  it("does not make upstream fetch requests for unported routes", () => {
    assert.ok(!worker.includes("redirect: 'manual'"));
    assert.ok(!worker.includes("fetch(targetUrl"));
  });
});

const alertSource = readFileSync(new URL("../src/server/lowBalanceAlert.ts", import.meta.url), "utf8");

describe("Verify Plus low provider balance notifications", () => {
  it("keeps provider balance alerts in-app and removes email delivery", () => {
    assert.ok(alertSource.includes("Low Provider Balance Warning"));
    assert.ok(alertSource.includes("notifyAdminsInApp"));
    assert.ok(!alertSource.includes("sendEmail"));
    assert.ok(!alertSource.includes("alertEmail"));
    assert.ok(!alertSource.includes("SmartVarfy"), "retired brand must not appear in provider alert copy");
  });
});

const wrangler = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");

describe("Cloudflare-native production routing configuration", () => {
  it("omits the legacy backend fallback and keeps the fresh D1 binding explicit", () => {
    assert.ok(!wrangler.includes("BACKEND_ORIGIN"));
    assert.ok(wrangler.includes('"ALLOW_PROVIDER_PROBES": "false"'));
    assert.ok(wrangler.includes('"database_name": "verify-plus-db"'));
    assert.ok(wrangler.includes('"database_id": "d9434604-b7ae-40d2-9f77-3464fd250f95"'));
    assert.ok(!wrangler.includes("smartvarfy.ai.studio"));
    assert.ok(!wrangler.includes("smartvarfy.com.ng"));
  });
});
