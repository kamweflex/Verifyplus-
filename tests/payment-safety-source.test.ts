import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../cloudflare/d1Api.ts", import.meta.url), "utf8");

describe("native Paystack settlement safety guards", () => {
  it("requires live Paystack credentials before pending-deposit reconciliation", () => {
    const start = source.indexOf("if (method === 'POST' && path === '/api/customer/wallet/reconcile-pending')");
    const end = source.indexOf("// 12. Signed Paystack webhook", start);
    assert.ok(start >= 0 && end > start, "reconcile handler should exist before webhook handler");
    const handler = source.slice(start, end);
    assert.ok(handler.includes("paystack.mode !== 'live_configured' || !paystack.secretKey"));
    assert.ok(handler.includes("LIVE_PAYMENT_GATEWAY_REQUIRED"));
    assert.ok(handler.includes("}, 503);"));
    assert.ok(!handler.includes("if (!paystack.secretKey)"), "must not accept a merely present sandbox key");
  });

  it("validates webhook signature before parsing and settlement", () => {
    const start = source.indexOf("// 12. Signed Paystack webhook");
    const end = source.indexOf("const extended = await handleD1ExtendedRoutes", start);
    assert.ok(start >= 0 && end > start);
    const handler = source.slice(start, end);
    const signatureCheck = handler.indexOf("verifyPaystackSignatureHex(rawBody, signature, paystack.webhookSecret)");
    const parsePayload = handler.indexOf("parseJsonSafe<Record<string, unknown>>(rawBody, {})");
    const settlement = handler.indexOf("settlePaymentD1({");
    assert.ok(signatureCheck >= 0 && parsePayload > signatureCheck && settlement > parsePayload);
    assert.ok(handler.includes("eventName === 'charge.success'"));
    assert.ok(handler.includes("currency === 'NGN' && amountKobo > 0"));
  });
});
