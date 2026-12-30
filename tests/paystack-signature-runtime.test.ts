import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  verifyPaystackSignatureHex,
  verifyPaystackWebhookSignature,
} from "../cloudflare/d1Crypto.ts";
import { readBoundedUtf8Body } from "../cloudflare/d1Api.ts";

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


describe("bounded webhook request body reader", () => {
  it("rejects chunked bodies that exceed the byte limit without a Content-Length header", async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("1234"));
        controller.enqueue(new TextEncoder().encode("5678"));
        controller.close();
      },
    });
    const request = new Request("https://example.test/webhook", { method: "POST", body: stream, duplex: "half" } as RequestInit & { duplex: "half" });
    const result = await readBoundedUtf8Body(request, 7);
    assert.deepEqual(result, { ok: false, reason: "too_large" });
  });

  it("counts UTF-8 bytes rather than JavaScript characters", async () => {
    const request = new Request("https://example.test/webhook", { method: "POST", body: "éé" });
    const result = await readBoundedUtf8Body(request, 3);
    assert.deepEqual(result, { ok: false, reason: "too_large" });
  });

  it("preserves valid multibyte UTF-8 text exactly", async () => {
    const body = JSON.stringify({ event: "charge.success", note: "₦ café" });
    const request = new Request("https://example.test/webhook", { method: "POST", body });
    const result = await readBoundedUtf8Body(request, 1024);
    assert.deepEqual(result, { ok: true, body });
  });

  it("preserves a UTF-8 byte-order mark so the raw body remains byte-for-byte stable", async () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, 0x7b, 0x7d]);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes);
        controller.close();
      },
    });
    const request = new Request("https://example.test/webhook", { method: "POST", body: stream, duplex: "half" } as RequestInit & { duplex: "half" });
    const result = await readBoundedUtf8Body(request, 1024);
    assert.deepEqual(result, { ok: true, body: "\uFEFF{}" });
    if (result.ok) {
      assert.deepEqual(new TextEncoder().encode(result.body), bytes);
    }
  });

  it("rejects invalid UTF-8 instead of silently replacing bytes", async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([0x7b, 0x22, 0x78, 0x22, 0x3a, 0xff, 0x7d]));
        controller.close();
      },
    });
    const request = new Request("https://example.test/webhook", { method: "POST", body: stream, duplex: "half" } as RequestInit & { duplex: "half" });
    const result = await readBoundedUtf8Body(request, 1024);
    assert.deepEqual(result, { ok: false, reason: "invalid_utf8" });
  });
});
