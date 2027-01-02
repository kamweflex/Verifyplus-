import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../cloudflare/d1VerificationRoutes.ts", import.meta.url), "utf8");

describe("provider duplicate-submission reconciliation guard", () => {
  it("fingerprints the service identity and checks unresolved requests before provider configuration or fetch", () => {
    const guard = source.indexOf("const identifierHash = env.ENCRYPTION_KEY");
    const query = source.indexOf("FROM verification_requests", guard);
    const providerConfig = source.indexOf("SELECT provider_name, base_url", guard);
    const providerFetch = source.indexOf("response = await (deps.providerFetch ?? fetch)", guard);
    assert.ok(guard >= 0);
    assert.ok(query > guard && providerConfig > query && providerFetch > providerConfig);
    assert.ok(source.includes("hmacIdentifier(`${serviceCode}:${rawIdentifier}`, env.ENCRYPTION_KEY)"));
    assert.ok(source.includes("WHERE user_id = ? AND service_id = ? AND identifier_hash = ?"));
    assert.ok(source.includes("status IN ('processing', 'needs_reconciliation')"));
  });

  it("returns the original reference and blocks resubmission without contacting or charging the provider", () => {
    const guardStart = source.indexOf("// A provider timeout or missing slip can happen after VerifyPlatform has already charged.");
    const guardEnd = source.indexOf("if (env.VERIFICATION_SUBMISSIONS_ENABLED !== 'true' || env.VERIFICATION_SUBMISSIONS_RELEASE_GATE !== 'true')", guardStart);
    assert.ok(guardStart >= 0 && guardEnd > guardStart);
    const guard = source.slice(guardStart, guardEnd);
    assert.ok(guard.includes("VERIFICATION_RECONCILIATION_REQUIRED"));
    assert.ok(guard.includes("reference: unresolved.reference"));
    assert.ok(guard.includes("providerRequestSent: false"));
    assert.ok(guard.includes("walletCharged: false"));
    assert.ok(guard.includes("Do not submit again"));
  });

  it("stores the same HMAC fingerprint used by the unresolved-request lookup", () => {
    assert.ok(source.includes(").bind(user.id, Number(service.id), identifierHash)"));
    assert.ok(source.includes("      identifierHash,\n      consentPurpose"));
  });
});
