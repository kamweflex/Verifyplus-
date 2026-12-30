import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  verifyPaystackSignatureHex,
  verifyPaystackWebhookSignature,
} from "../cloudflare/d1Crypto.ts";

describe("Paystack webhook signature verification", () => {
  const secret = "whsec_test_signing_secret_0123456789";
  const now = 1_800_000_000;
  const body = JSON.stringify({
    event: "charge.success",
    data: { reference: "NT-PAY-TEST-0001", amount: 250000, currency: "NGN", status: "success" },
  });

  it("accepts a valid timestamped restricted-key signature over the exact raw body", () => {
    const digest = createHmac("sha512", secret).update(String(now) + "." + body).digest("hex");
    assert.equal(verifyPaystackWebhookSignature(body, `t=${now},v1=whk_testkey:${digest}`, secret, now), true);
  });

  it("rejects a timestamp outside the five-minute replay window", () => {
    const timestamp = now - 301;
    const digest = createHmac("sha512", secret).update(String(timestamp) + "." + body).digest("hex");
    assert.equal(verifyPaystackWebhookSignature(body, `t=${timestamp},v1=whk_testkey:${digest}`, secret, now), false);
  });

  it("rejects tampered payloads and malformed signatures", () => {
    const digest = createHmac("sha512", secret).update(String(now) + "." + body).digest("hex");
    assert.equal(verifyPaystackWebhookSignature(body + " ", `t=${now},v1=whk_testkey:${digest}`, secret, now), false);
    assert.equal(verifyPaystackWebhookSignature(body, `t=${now},v1=not-a-digest`, secret, now), false);
  });

  it("rejects duplicated timestamps and a missing signing secret", () => {
    const digest = createHmac("sha512", secret).update(String(now) + "." + body).digest("hex");
    assert.equal(verifyPaystackWebhookSignature(body, `t=${now},t=${now},v1=whk_testkey:${digest}`, secret, now), false);
    assert.equal(verifyPaystackWebhookSignature(body, `t=${now},v1=whk_testkey:${digest}`, "", now), false);
  });

  it("continues to validate the legacy HMAC-SHA512 header for standard secret keys", () => {
    const standardSecret = "sk_live_example_only_not_a_real_key";
    const digest = createHmac("sha512", standardSecret).update(body).digest("hex");
    assert.equal(verifyPaystackSignatureHex(body, digest, standardSecret), true);
    assert.equal(verifyPaystackSignatureHex(body + "x", digest, standardSecret), false);
  });
});
