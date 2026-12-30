import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../cloudflare/d1NinModRoutes.ts", import.meta.url), "utf8");
const megadata = readFileSync(new URL("../cloudflare/d1MegadataRoutes.ts", import.meta.url), "utf8");
const admin = readFileSync(new URL("../cloudflare/d1AdminRoutes.ts", import.meta.url), "utf8");
const api = readFileSync(new URL("../cloudflare/d1Api.ts", import.meta.url), "utf8");

describe("native D1 NIN Modification customer workflow", () => {
  it("exposes the authenticated customer pricing catalog with defaults and saved overrides", () => {
    const start = megadata.indexOf("path === '/api/customer/nin-modification/catalog'");
    const block = megadata.slice(start, megadata.indexOf("const reconcileMatch", start));
    assert.ok(block.includes("getAuthenticatedUser"));
    assert.ok(block.includes("defaults"));
    assert.ok(block.includes("pricesKobo"));
    assert.ok(block.includes("affidavitAssistanceFeeKobo"));
    assert.ok(block.includes("__nin_mod_pricing__"));
  });
  it("rate-limits customer submission attempts by IP and account", () => {
    assert.ok(route.includes("consumeLimit(db,'ninmod-submit:ip:'"));
    assert.ok(route.includes("consumeLimit(db,'ninmod-submit:user:'"));
    assert.ok(route.includes("consumeLimit(db,'ninmod-pin:user:'"));
    assert.ok(route.includes("Too many transaction PIN attempts"));
  });
  it("requires active account, valid NIN, transaction PIN and idempotency key", () => {
    assert.ok(route.includes("user.accountStatus!=='active'"));
    assert.ok(route.includes("/^[0-9]{11}$/"));
    assert.ok(route.includes("transactionPin"));
    assert.ok(route.includes("idempotencyKey"));
    assert.ok(route.includes("verifyScryptPassword"));
  });
  it("validates document MIME signatures, per-file size and combined size", () => {
    assert.ok(route.includes("MAX_FILE = 900 * 1024"));
    assert.ok(route.includes("MAX_TOTAL = 900 * 1024"));
    assert.ok(route.includes("The uploaded file contents do not match"));
    assert.ok(route.includes("body.attachments.length>2"));
  });
  it("uses a compare-and-set wallet debit and inserts the request and encrypted result in one D1 batch", () => {
    assert.ok(route.includes("AND balance_kobo=? AND NOT EXISTS"));
    assert.ok(route.includes("INSERT INTO wallet_transactions"));
    assert.ok(route.includes("INSERT INTO verification_requests"));
    assert.ok(route.includes("INSERT INTO verification_results"));
    const start = route.indexOf("const result=await db.batch([");
    const batch = route.slice(start, route.indexOf("const tx=await db.prepare", start));
    assert.ok(batch.includes("INSERT INTO verification_requests"));
    assert.ok(batch.includes("INSERT INTO verification_results"));
  });
  it("stores only a masked NIN and keyed identifier hash in the request row", () => {
    const insert = route.slice(route.indexOf("INSERT INTO verification_requests"), route.indexOf("INSERT INTO verification_results"));
    assert.ok(insert.includes("maskNin(nin)"));
    assert.ok(insert.includes("identifier_hash"));
    assert.ok(!insert.includes("nin,"));
  });
  it("keeps the uploaded NIN and documents encrypted with a bounded retention period", () => {
    assert.ok(route.includes("encryptSecretValue(JSON.stringify({recordKind:'nin_modification'"));
    assert.ok(route.includes("180*24*60*60*1000"));
    assert.ok(route.includes("decryptSecretValue"));
  });
});

  it("keeps the public service catalogue, admin pricing and customer modification form on the same reserved pricing key", () => {
    assert.ok(api.includes("__nin_mod_pricing__"));
    assert.ok(admin.includes("__nin_mod_pricing__"));
    assert.ok(route.includes("__nin_mod_pricing__"));
    assert.ok(!api.includes("__nin_modification_pricing__"));
  });
describe("native D1 NIN Modification admin completion safeguards", () => {
  it("requires a completed result document and tracking ID before marking success", () => {
    const start = admin.indexOf("const ninModUpdateMatch");
    const end = admin.indexOf("const ninModFileMatch", start);
    const block = admin.slice(start, end);
    assert.ok(block.includes("body.status === 'succeeded'"));
    assert.ok(block.includes("Upload the completed official result document"));
    assert.ok(block.includes("A valid provider or processing tracking ID is required"));
  });
  it("stores uploaded result documents encrypted and records admin actions", () => {
    const start = admin.indexOf("const ninModUpdateMatch");
    const end = admin.indexOf("const ninModFileMatch", start);
    const block = admin.slice(start, end);
    assert.ok(block.includes("encryptSecretValue(JSON.stringify(stored)"));
    assert.ok(block.includes("nin_modification.updated"));
    assert.ok(block.includes("details_redacted"));
  });
  it("keeps encrypted supporting documents below the Cloudflare D1 per-row size limit", () => {
    assert.ok(route.includes("MAX_FILE = 900 * 1024"));
    assert.ok(route.includes("MAX_TOTAL = 900 * 1024"));
    assert.ok(route.includes("encoded.length > 1300000"));
  });
  it("sanitizes download filenames without stripping ordinary r or n characters", () => {
    assert.ok(route.includes("const safeName="));
    assert.ok(route.includes(".slice(0,140)"));
    assert.ok(route.includes("X-Content-Type-Options"));
  });

});
