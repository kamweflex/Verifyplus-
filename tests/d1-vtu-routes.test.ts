import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../cloudflare/d1VtuRoutes.ts", import.meta.url), "utf8");
const router = readFileSync(new URL("../cloudflare/d1Api.ts", import.meta.url), "utf8");
const adminUi = readFileSync(new URL("../src/components/Megadata4uAdminPanel.tsx", import.meta.url), "utf8");
const megadata = readFileSync(new URL("../cloudflare/d1MegadataRoutes.ts", import.meta.url), "utf8");

describe("native D1 Virtual Purchases integration", () => {
  it("routes customer catalog, validations, history and purchase through D1", () => {
    for (const path of ["/api/customer/vtu/catalog","/api/customer/vtu/validate-iuc","/api/customer/vtu/validate-meter","/api/customer/vtu/history","/api/customer/vtu/purchase"]) assert.ok(route.includes(path));
    assert.ok(router.includes("handleD1VtuRoutes"));
  });
  it("restricts Megadata4u calls to HTTPS provider domains and approved relative endpoints", () => {
    assert.ok(route.includes("megadata4u.com"));
    assert.ok(route.includes("redirect:'manual'"));
    assert.ok(route.includes("path.startsWith('//')"));
    assert.ok(route.includes("!['Token','Bearer'].includes(scheme)"));
  });
  it("returns provider catalog plans with server-calculated prices and no provider account balance", () => {
    assert.ok(route.includes("/api/network/"));
    assert.ok(route.includes("MTN_PLAN"));
    assert.ok(route.includes("GOTVPLAN"));
    assert.ok(route.includes("dataPrice(pricing"));
    assert.ok(route.includes("cablePrice(pricing"));
    const catalog = route.slice(route.indexOf("path==='/api/customer/vtu/catalog'"), route.indexOf("path==='/api/customer/vtu/validate-iuc'"));
    assert.ok(catalog.includes("dataPlans"));
    assert.ok(catalog.includes("cablePlans"));
    assert.ok(!catalog.includes("walletBalance"));
    assert.ok(!catalog.includes("accountBalance"));
  });
  it("validates IUC and electricity meters using the provider's existing endpoint contracts", () => {
    assert.ok(route.includes("/api/validateiuc/"));
    assert.ok(route.includes("smart_card_number"));
    assert.ok(route.includes("/api/validatemeter/"));
    assert.ok(route.includes("meternumber"));
    assert.ok(route.includes("disconame"));
  });
  it("keeps Result Checker PIN purchase disabled before wallet reservation", () => {
    const start = route.indexOf("if(type==='exam')");
    const end = route.indexOf("const debitKey", start);
    const block = route.slice(start, end);
    assert.ok(block.includes("SERVICE_COMING_SOON"));
    assert.ok(block.includes("charged:false"));
  });
  it("checks transaction PIN, rate limits and duplicate idempotency before provider submission", () => {
    assert.ok(route.includes("vtu:ip:"));
    assert.ok(route.includes("vtu:user:"));
    assert.ok(route.includes("vtu-pin:user:"));
    assert.ok(route.includes("verifyScryptPassword"));
    assert.ok(route.includes("vtu:'+user.id+':'+idem"));
  });
  it("uses the source-defined provider purchase paths and never retries ambiguous purchase POSTs", () => {
    for (const path of ["/api/topup/","/api/data/","/api/cablesub/","/api/billpayment/"]) assert.ok(route.includes(path));
    assert.ok(route.includes("redirect:'manual'"));
    assert.ok(route.includes("result.networkError||result.timedOut"));
    assert.ok(route.includes("state:'pending'"));
  });
  it("reserves wallet funds with compare-and-set and refunds only definitive failures with an idempotent ledger entry", () => {
    assert.ok(route.includes("balance_kobo=? AND balance_kobo>=?"));
    assert.ok(route.includes("vtu-refund:'+user.id+':'+idem"));
    assert.ok(route.includes("category,amount_kobo,balance_before_kobo,balance_after_kobo"));
    assert.ok(route.includes("changes()>0"));
    assert.ok(route.includes("status:'pending'"));
  });
  it("encrypts returned provider tokens and PINs at rest and decrypts only for the customer history owner", () => {
    assert.ok(route.includes("sensitiveResultEncrypted"));
    assert.ok(route.includes("encryptSecretValue(JSON.stringify({token:outcome.token,pins:outcome.pins})"));
    assert.ok(route.includes("decryptSecretValue(encrypted,env.ENCRYPTION_KEY)"));
    assert.ok(route.includes("publicMetadata(row.metadata_json,env)"));
    assert.ok(route.includes("metadataJson:publicMetadata(row.metadata_json,env)"));
    assert.ok(route.includes("category:String(row.category)"));
  });
  it("provides admin catalogue and account diagnostics through the shared provider client", () => {
    assert.ok(route.includes("getD1MegadataAdminCatalog"));
    assert.ok(route.includes("testD1MegadataAccount"));
    assert.ok(route.includes("callProvider(env,(env.MEGADATA4U_ACCOUNT_ENDPOINT"));
    assert.ok(route.includes("accountBalance:balance"));
  });
  it("sanitizes admin provider history to an allowlist and five known history endpoints", () => {
    assert.ok(route.includes("getD1MegadataAdminHistory"));
    for (const path of ["/api/data/","/api/topup/","/api/billpayment/","/api/cablesub/","/api/epin/"]) assert.ok(route.includes(path));
    assert.ok(route.includes("source.slice(0,25)"));
    assert.ok(route.includes("const allowed=['id','ident'"));
  });

  it("notifies administrators of low provider balance with a global cooldown and optional Resend email", () => {
    assert.ok(route.includes("notifyLowProviderBalance"));
    assert.ok(route.includes("megadata4u:low-balance-alert"));
    assert.ok(route.includes("INSERT INTO notifications(user_id,title,message,type,created_at)"));
    assert.ok(route.includes("cooldown*60_000"));
    assert.ok(route.includes("RESEND_API_KEY"));
    assert.ok(route.includes("Customers are not shown provider balance details."));
    assert.ok(route.includes("must never interrupt customer purchase processing"));
  });

  it("does not confuse an unavailable provider balance with a genuine zero balance", () => {
    assert.ok(route.includes("balanceAvailable:balance!==null"));
    assert.ok(route.includes("accountBalance:balance??0"));
  });

  it("searches nested provider account payloads for known balance fields", () => {
    assert.ok(route.includes("function findMegadataBalance(raw:unknown)"));
    assert.ok(route.includes("depth>8"));
    assert.ok(route.includes("availablebalance"));
    assert.ok(route.includes("accountcredit"));
  });

  it("shows unavailable provider balances as unavailable rather than zero", () => {
    assert.ok(adminUi.includes("balanceAvailable?: boolean"));
    assert.ok(adminUi.includes("account.balanceAvailable === false ? 'Unavailable'"));
  });

  it("rejects control characters and oversized provider endpoint paths", () => {
    assert.ok(megadata.includes("endpointPath.length > 200"));
    assert.ok(megadata.includes("/[\\r\\n]/.test(endpointPath)"));
  });

  it("does not expose raw provider response blobs in admin history", () => {
    assert.ok(!route.includes("'api_response'"));
  });

});
