import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const client = readFileSync(new URL("../src/lib/api.ts", import.meta.url), "utf8");

describe("frontend API routing and mutation retry safety", () => {
  it("keeps production Verify Plus API requests same-origin", () => {
    assert.ok(client.includes("/^(?:www\\.)?verifyplus\\.com\\.ng$/i.test(window.location.hostname)"));
    assert.ok(client.includes("return normalizedPath"));
    assert.ok(client.includes("VITE_API_BASE_URL"));
  });

  it("does not automatically retry non-idempotent mutations", () => {
    assert.ok(client.includes("const retryEligible = !isMutation || (isVerificationPost && hasVerificationIdempotencyKey)"));
    assert.ok(client.includes("body.idempotencyKey"));
    assert.ok(client.includes("length >= 8"));
  });

  it("does not retry an ambiguous VTU purchase outcome", () => {
    assert.ok(client.includes("VTU_NETWORK_OUTCOME_UNKNOWN"));
    assert.ok(client.includes("Check Virtual Purchases history before trying again"));
    assert.ok(client.includes("const isVtuPurchase = method === 'POST'"));
  });

  it("does not log request bodies, authentication tokens, or PINs on network failures", () => {
    const marker = "console.error('[Verify Plus API] Network request failed before receiving an HTTP response'";
    const start = client.indexOf(marker);
    assert.ok(start >= 0, "safe network diagnostics should exist");
    const diagnostic = client.slice(start, client.indexOf("if (isVtuPurchase)", start));
    assert.ok(diagnostic.includes("endpoint: path.split('?')[0]"));
    assert.ok(diagnostic.includes("method,"));
    assert.ok(!diagnostic.includes("options.body"));
    assert.ok(!diagnostic.includes("memoryToken"));
    assert.ok(!diagnostic.includes("PIN"));
  });

  it("does not automatically retry API-key creation or revocation mutations", () => {
    assert.ok(client.includes("const isMutation = method !== 'GET' && method !== 'HEAD'"));
    assert.ok(client.includes("const retryEligible = !isMutation || (isVerificationPost && hasVerificationIdempotencyKey)"));
    assert.ok(!client.includes("path.includes('/api/customer/api-keys') && retryEligible"));
  });
});