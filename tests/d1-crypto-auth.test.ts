import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { generateNumericOtp, generateSecureToken, hashToken, hmacIdentifier, safeTimingEqual } from "../cloudflare/d1Crypto.ts";
import { readFileSync } from "node:fs";

describe("native authentication token primitives", () => {
  it("hashes one-time tokens with the SHA-256 hex format used by the legacy service", () => {
    assert.equal(hashToken("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("generates numeric OTPs with leading zeroes and bounded digit counts", () => {
    for (let i = 0; i < 50; i++) assert.match(generateNumericOtp(6), /^\d{6}$/);
    assert.throws(() => generateNumericOtp(3));
    assert.throws(() => generateNumericOtp(11));
  });

  it("rate-limits native login by hashed IP and account before password verification", () => {
    const api = readFileSync(new URL("../cloudflare/d1Api.ts", import.meta.url), "utf8");
    assert.ok(api.includes("login:ip:${sha256Hex(loginIp)}"));
    assert.ok(api.includes("login:account:${sha256Hex(email)}"));
    assert.ok(api.includes("25, 60_000"));
    assert.ok(api.includes("10, 15 * 60_000"));
    assert.ok(api.indexOf("if (!ipAllowed || !accountAllowed)") < api.indexOf("SELECT id, password_hash, account_status"));
  });

  it("generates URL-safe reset tokens and requires a persistent signing key", () => {
    const token = generateSecureToken(20);
    assert.match(token, /^[A-Za-z0-9_-]{27}$/);
    assert.equal(hmacIdentifier("email_verify:payload", undefined), null);
    const signature = hmacIdentifier("email_verify:payload", "a".repeat(64));
    assert.ok(signature);
    assert.equal(signature, hmacIdentifier("email_verify:payload", "a".repeat(64)));
    assert.equal(safeTimingEqual(signature!, hmacIdentifier("email_verify:payload", "b".repeat(64))!), false);
  });
});
