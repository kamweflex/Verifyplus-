import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const routes = readFileSync(new URL("../cloudflare/d1ExtendedRoutes.ts", import.meta.url), "utf8");

describe("Cloudflare authentication email delivery safety", () => {
  it("uses one fixed Resend endpoint with an eight-second timeout and no redirect following", () => {
    assert.equal((routes.match(/fetch\('https:\/\/api\.resend\.com\/emails'/g) || []).length, 1);
    assert.ok(routes.includes("signal: AbortSignal.timeout(8_000)"));
    assert.ok(routes.includes("redirect: 'error'"));
    assert.ok(routes.includes("await response.body?.cancel()"));
  });

  it("uses the bounded mail helper for both verification codes and password-reset messages", () => {
    assert.ok(routes.includes("sendResendEmail(resendKey, {"));
    assert.ok(routes.includes("Your Verify Plus verification code"));
    assert.ok(routes.includes("Reset your Verify Plus password"));
    assert.ok(!routes.includes("}).catch(() => null);"));
  });

  it("consumes email OTPs with an atomic hash-and-expiry compare-and-swap", () => {
    assert.ok(routes.includes("AND verification_code_hash = ? AND verification_code_expires_at > ?"));
    assert.ok(routes.includes("if (!(verified.meta.changes || 0))"));
    assert.ok(routes.includes("invalid, expired, or already used"));
  });

  it("fails closed and clears the one-time code or reset token when delivery fails", () => {
    assert.ok(routes.includes("if (!sent)"));
    assert.ok(routes.includes("verification_code_hash = NULL"));
    assert.ok(routes.includes("reset_token_hash = NULL"));
  });
});
