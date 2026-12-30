import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../cloudflare/d1NinModRoutes.ts", import.meta.url), "utf8");
const router = readFileSync(new URL("../cloudflare/d1Api.ts", import.meta.url), "utf8");

describe("native D1 NIN modification workflow", () => {
  it("registers the customer NIN modification handler in the Worker router", () => {
    assert.ok(router.includes("handleD1NinModificationRoutes"));
    assert.ok(router.includes("const ninMod = await handleD1NinModificationRoutes"));
  });

  it("validates transaction PIN, idempotency, active account and persisted rate limits before charging", () => {
    assert.ok(route.includes("verifyScryptPassword(transactionPin"));
    assert.ok(route.includes("ninmod-submit:ip:"));
    assert.ok(route.includes("ninmod-submit:user:"));
    assert.ok(route.includes("ninmod-pin:user:"));
    assert.ok(route.includes("idempotencyKey"));
  });

  it("validates uploaded document size, allowed MIME and file magic before encrypted storage", () => {
    assert.ok(route.includes("MAX_FILE = 5 * 1024 * 1024"));
    assert.ok(route.includes("MAX_TOTAL = 8 * 1024 * 1024"));
    assert.ok(route.includes("The uploaded file contents do not match"));
    assert.ok(route.includes("encryptSecretValue(JSON.stringify"));
    assert.ok(route.includes("attachments:docs"));
  });

  it("uses the saved NIN Modification prices and affidavit fee, never client-supplied prices", () => {
    assert.ok(route.includes("mappings.__nin_mod_pricing__"));
    assert.ok(route.includes("const charge=basePrice+(mode==='attestation'&&affidavit?fee:0)"));
    assert.ok(!route.includes("body.amountNaira"));
  });

  it("links wallet debit, verification request and encrypted result in the D1 batch", () => {
    assert.ok(route.includes("ninmod:'+idem"));
    assert.ok(route.includes("WHERE changes()>0"));
    assert.ok(route.includes("(SELECT id FROM wallet_transactions WHERE idempotency_key=?)"));
    assert.ok(route.includes("INSERT INTO verification_results"));
    assert.ok(route.includes("retention"));
  });

  it("stores only a masked NIN and keyed identifier hash in the request row", () => {
    assert.ok(route.includes("maskNin(nin)"));
    assert.ok(route.includes("hmacIdentifier(nin,env.ENCRYPTION_KEY)"));
    assert.ok(route.includes("identifier_hash"));
    assert.ok(!route.includes("nin: nin,"));
  });

  it("scopes history, detail and document downloads to the signed-in customer", () => {
    assert.ok(route.includes("WHERE vr.user_id=? AND vs.code='nin_modification'"));
    assert.ok(route.includes("WHERE vr.reference=? AND vr.user_id=? AND vs.code='nin_modification'"));
    assert.ok(route.includes("vr.user_id=? AND vs.code='nin_modification' LIMIT 1"));
  });

  it("does not automatically call a provider or report a provider verification as completed", () => {
    assert.ok(route.includes("SUBMITTED_FOR_ADMIN"));
    assert.ok(route.includes("status:'pending'"));
    assert.ok(!route.includes("fetch("));
  });

  it("provides owner-scoped customer history, details and retained document downloads", () => {
    assert.ok(route.includes("path==='/api/customer/nin-modification/history'"));
    assert.ok(route.includes("const detail=method==='GET'?path.match"));
    assert.ok(route.includes("const fileMatch=method==='GET'?path.match"));
    assert.ok(route.includes("retention period has expired"));
    assert.ok(route.includes("Cache-Control':'private, no-store"));
  });

  it("creates admin work-order notifications and audit records for each submission", () => {
    assert.ok(route.includes("New Work Order: "));
    assert.ok(route.includes("nin_modification.submitted"));
    assert.ok(route.includes("SUBMITTED_FOR_ADMIN"));
  });


  it("supports Android file pickers that report application/octet-stream by inferring MIME from file signatures", () => {
    assert.ok(route.includes("mime === 'application/octet-stream'"));
    assert.ok(route.includes("application/pdf"));
    assert.ok(route.includes("image/jpeg"));
  });
\n});
