import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const api=readFileSync(new URL("../cloudflare/d1Api.ts",import.meta.url),"utf8");
const customerPortal=readFileSync(new URL("../src/pages/CustomerPortal.tsx",import.meta.url),"utf8");

describe("D1 Paystack wallet funding safety",()=>{
 it("uses only configured live Paystack secret keys for production checkout",()=>{
  assert.ok(api.includes("mode !== 'live_configured'"));
  assert.ok(api.includes("sk_live_"));
  assert.ok(api.includes("rk_live_"));
  assert.ok(api.includes("PAYSTACK_SECRET_KEY"));
 });
 it("persists a server-generated payment reference before checkout and sends that reference to Paystack",()=>{
  const start=api.indexOf("Paystack initialize wallet funding");
  const end=api.indexOf("Paystack verify single deposit",start);
  const block=api.slice(start,end);
  assert.ok(block.includes("generateReference('PAY')"));
  assert.ok(block.indexOf("INSERT INTO payment_transactions")<block.indexOf("fetch('https://api.paystack.co/transaction/initialize'"));
  assert.ok(block.includes("reference,"));
  assert.ok(block.includes("initData.data.reference"));
 });
 it("rate-limits funding, verification and reconciliation endpoints",()=>{
  assert.ok(api.includes("paystack:init:user:"));
  assert.ok(api.includes("paystack:init:ip:"));
  assert.ok(api.includes("paystack:verify:user:"));
  assert.ok(api.includes("paystack:reconcile:user:"));
 });
 it("bounds Paystack network requests and rejects redirects",()=>{
  assert.ok(api.includes("Paystack verification timed out."));
  assert.ok(api.includes("Paystack checkout initialization timed out."));
  assert.ok(api.includes("redirect: 'error'"));
  assert.ok(api.includes("12000"));
 });
 it("verifies Paystack reference, status, NGN currency and exact kobo amount server-side",()=>{
  assert.ok(api.includes("Paystack verification reference mismatch."));
  assert.ok(api.includes("verify.currency !== 'NGN'"));
  assert.ok(api.includes("verify.requestedAmountKobo !== payment.amount_kobo"));
  assert.ok(api.includes("verify.amountKobo < verify.requestedAmountKobo"));
  assert.ok(api.includes("requested_amount?: number | string | null"));
  assert.ok(api.includes("expectedAmountKobo: verify.requestedAmountKobo"));
 });
 it("settles only signed charge.success events with NGN amount and one-time ledger idempotency",()=>{
  assert.ok(api.includes("verifyPaystackWebhookSignature(rawBody, timestampedSignature, paystack.webhookSecret)"));
  assert.ok(api.includes("verifyPaystackSignatureHex(rawBody, legacySignature, paystack.secretKey || '')"));
  assert.ok(api.includes("eventName === 'charge.success'"));
  assert.ok(api.includes("currency === 'NGN' &&"));
  assert.ok(api.includes("expectedAmountKobo: requestedAmountKobo"));
  assert.ok(api.includes("amountKobo >= requestedAmountKobo"));
  assert.ok(api.includes("credit:"));
  assert.ok(api.includes("status != 'verified' AND webhook_verified = 0"));
 });
 it("reconciles ambiguous initialization attempts without reinitializing or double-crediting",()=>{
  assert.ok(api.includes("status IN ('pending', 'needs_reconciliation')"));
  assert.ok(api.includes("verify.requestedAmountKobo !== pay.amount_kobo"));
  assert.ok(api.includes("reconcile-pending"));
  assert.ok(api.includes("PAYMENT_RECONCILIATION_REQUIRED"));
 });
 it("caps Paystack verification and webhook payloads before parsing",()=>{
  assert.ok(api.includes("Paystack verification response exceeded the allowed size."));
  assert.ok(api.includes("readBoundedResponseBody(res, 1024 * 1024)"), "verification response bytes must be capped before buffering");
  assert.ok(api.includes("readBoundedResponseBody(initRes, 1024 * 1024)"), "initialization response bytes must be capped before buffering");
  assert.ok(api.includes("const raw = responseRead.body"));
  assert.ok(api.includes("Webhook payload is too large."));
  assert.ok(api.includes("readBoundedUtf8Body(request, 1024 * 1024)"));
  assert.ok(api.includes("bodyRead.reason === 'too_large'"));
  assert.ok(api.includes("new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })"));
  assert.ok(api.includes("totalBytes > maxBytes"));
 });

});


describe("Paystack restricted-key readiness",()=>{
 it("recognizes live restricted keys as live while requiring a separate webhook signing secret",()=>{
  assert.ok(api.includes("/^rk_(test|live)_/i"));
  assert.ok(api.includes("restrictedKey ? null : secretKey"));
  assert.ok(api.includes("PAYSTACK_WEBHOOK_SECRET"));
 });
 it("supports the timestamped Paystack-Signature webhook header",()=>{
  const crypto=readFileSync(new URL("../cloudflare/d1Crypto.ts",import.meta.url),"utf8");
  assert.ok(crypto.includes("verifyPaystackWebhookSignature"));
  assert.ok(crypto.includes("Math.abs(nowSeconds - timestamp) > 300"));
  assert.ok(crypto.includes("timestamp) + '.' + rawBody"));
 });
});

describe("Paystack initialization timeout feedback",()=>{
 it("aborts a stalled funding request and always clears the loading state",()=>{
  assert.ok(customerPortal.includes("const timeoutId = window.setTimeout(() => controller.abort(), 20000)"));
  assert.ok(customerPortal.includes("signal: controller.signal"));
  assert.ok(customerPortal.includes("Paystack initialization timed out."));
  assert.ok(customerPortal.includes("window.clearTimeout(timeoutId)"));
  assert.ok(customerPortal.includes("setFundingLoading(false)"));
 });
});

describe("Paystack failed-initialization recovery in the customer portal",()=>{
 it("preserves the server-created payment reference when checkout initialization returns an error",()=>{
  const start=customerPortal.indexOf("const handleInitFunding");
  const end=customerPortal.indexOf("const handleVerifyPaystack",start);
  const handler=customerPortal.slice(start,end);
  assert.ok(handler.includes("failureData?.reference"));
  assert.ok(handler.includes("setPendingPaymentRef(failedReference)"));
  assert.ok(handler.includes("verifyplus_pending_paystack_ref"));
  assert.ok(handler.includes("void Promise.all([loadWallet(), loadDashboard()]).catch(() => undefined)"));
  assert.ok(handler.includes("Check Funding History before trying again."));
 });

 it("prevents duplicate funding requests from rapid clicks and recovers from failed gateway status checks",()=>{
  const start=customerPortal.indexOf("const handleInitFunding");
  const end=customerPortal.indexOf("const handleVerifyPaystack",start);
  const handler=customerPortal.slice(start,end);
  assert.ok(handler.includes("if (fundingLockRef.current)"));
  assert.ok(handler.includes("fundingLockRef.current = true"));
  assert.ok(handler.includes("fundingLockRef.current = false"));
  assert.ok(customerPortal.includes("gatewayStatusError"));
  assert.ok(customerPortal.includes("Retry Status Check"));
  assert.ok(customerPortal.includes("Paystack Status Unavailable"));
 });

 it("handles malformed JSON and ambiguous Paystack initialization failures without auto-retrying",()=>{
  const client=readFileSync(new URL("../src/lib/api.ts",import.meta.url),"utf8");
  assert.ok(client.includes("await res.json().catch(() => ({}))"));
  assert.ok(client.includes("PAYSTACK_INIT_OUTCOME_UNKNOWN"));
  assert.ok(client.includes("PAYSTACK_NETWORK_OUTCOME_UNKNOWN"));
  assert.ok(client.includes("isPaystackInit"));
  assert.ok(client.includes("const retryEligible = !isMutation || (isVerificationPost && hasVerificationIdempotencyKey)"));
  assert.ok(api.includes("[paystack:init] failed to persist pending payment reference"));
 });
});

describe("Cloudflare Paystack outbound fetch compatibility",()=>{
  it("enables redirect:error support for the configured compatibility date and sends a browser-like user agent",()=>{
    const wrangler=readFileSync(new URL("../wrangler.jsonc",import.meta.url),"utf8");
    assert.ok(wrangler.includes('"fetch_redirect_error"'));
    assert.ok(api.includes("'User-Agent': 'Mozilla/5.0"));
    assert.ok(api.includes("fetch('https://api.paystack.co/transaction/initialize'"));
    assert.ok(api.includes("https://api.paystack.co/transaction/verify/"));
  });
  it("marks initialization network failures for reconciliation instead of leaving false pending records",()=>{
    assert.ok(api.includes("SET status='needs_reconciliation' WHERE reference=? AND status='pending'"));
    assert.ok(api.includes("status: 'needs_reconciliation'"));
    assert.ok(api.includes("errorMessage,"));
  });
});

describe("Paystack deposit review and explicit checkout confirmation",()=>{
 it("does not navigate to Paystack during initialization and requires a separate customer click",()=>{
  const start=customerPortal.indexOf("const handleInitFunding");
  const end=customerPortal.indexOf("const handleVerifyPaystack",start);
  const handler=customerPortal.slice(start,end);
  assert.ok(!handler.includes("window.open("), "initializing a deposit must not open a checkout tab");
  assert.ok(!handler.includes("window.location.assign("), "initializing a deposit must not navigate away");
  assert.ok(!handler.includes("checkoutWindow.location.replace("), "checkout launch must wait for the confirmation click");
  assert.ok(handler.includes("setPendingPaymentAmount(amount)"));
  assert.ok(customerPortal.includes("Review Your Deposit Before Continuing"));
  assert.ok(customerPortal.includes("Please recheck the amount carefully before paying"));
  assert.ok(customerPortal.includes("Copy exact amount"));
  assert.ok(customerPortal.includes("navigator.clipboard.writeText(exactAmount)"));
  assert.ok(customerPortal.includes("Click to Continue with Paystack"));
  assert.ok(customerPortal.includes("{pendingPaymentRef}"));
 });
});
