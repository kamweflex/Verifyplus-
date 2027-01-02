import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const schedulerSource = readFileSync(new URL("../cloudflare/d1MegadataRoutes.ts", import.meta.url), "utf8");
const workerSource = readFileSync(new URL("../cloudflare/worker.ts", import.meta.url), "utf8");
const envSource = readFileSync(new URL("../cloudflare/d1Api.ts", import.meta.url), "utf8");
const wranglerSource = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
const start = schedulerSource.indexOf("export async function runScheduledVerifyPlatformReconciliation");
const end = schedulerSource.indexOf("/** Shared reconciliation processor.", start);
const scheduler = schedulerSource.slice(start, end);

describe("VerifyPlatform scheduled reconciliation safety", () => {
  it("is disabled unless explicitly enabled and encryption is configured", () => {
    assert.ok(scheduler.includes("env.VERIFYPLATFORM_RECONCILIATION_ENABLED !== 'true'"));
    assert.ok(scheduler.includes("!env.ENCRYPTION_KEY"));
    assert.ok(scheduler.includes("d1_migrations"));
    assert.ok(scheduler.includes("0017_verification_reconciliation_claims"));
    assert.ok(envSource.includes("VERIFYPLATFORM_RECONCILIATION_ENABLED?: string"));
  });

  it("uses bounded batches and expiring atomic claims to prevent concurrent processing", () => {
    assert.ok(scheduler.includes("Math.min(20"));
    assert.ok(scheduler.includes("crypto.randomUUID()"));
    assert.ok(scheduler.includes("reconciliation_claim_token"));
    assert.ok(scheduler.includes("reconciliation_claimed_at"));
    assert.ok(scheduler.includes("RETURNING id"));
    assert.ok(scheduler.includes("LIMIT ?)"));
    assert.ok(scheduler.includes("reconciliation_claimed_at = NULL"));
  });

  it("only polls stale live requests with a documented VerifyPlatform status mapping", () => {
    assert.ok(scheduler.includes("environment = 'live'"));
    assert.ok(scheduler.includes("status = 'processing'"));
    assert.ok(scheduler.includes("created_at <= ?"));
    assert.ok(scheduler.includes("verifyPlatformStatusMapping(serviceCode)"));
    assert.ok(scheduler.includes("processOwnedVerificationReconciliation"));
  });

  it("does not create or resubmit verification orders and reuses the existing settlement processor", () => {
    assert.ok(!scheduler.includes("INSERT INTO verification_requests"));
    assert.ok(!scheduler.includes("executeVerificationRequest"));
    assert.ok(scheduler.includes("processOwnedVerificationReconciliation"));
    assert.ok(schedulerSource.includes("original request was not resubmitted"));
  });

  it("runs from the Worker cron only behind the explicit opt-in flag", () => {
    assert.ok(workerSource.includes("runScheduledVerifyPlatformReconciliation"));
    assert.ok(workerSource.includes("if (env.VERIFYPLATFORM_RECONCILIATION_ENABLED === 'true')"));
    assert.ok(wranglerSource.includes('"crons": ["*/10 * * * *"]'));
    assert.ok(wranglerSource.includes('"VERIFYPLATFORM_RECONCILIATION_ENABLED": "false"'));
  });
});
