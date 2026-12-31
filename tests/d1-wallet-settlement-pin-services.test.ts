import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const verification = readFileSync(new URL("../cloudflare/d1VerificationRoutes.ts", import.meta.url), "utf8");
const reconciliation = readFileSync(new URL("../cloudflare/d1MegadataRoutes.ts", import.meta.url), "utf8");
const ninModification = readFileSync(new URL("../cloudflare/d1NinModRoutes.ts", import.meta.url), "utf8");
const vtu = readFileSync(new URL("../cloudflare/d1VtuRoutes.ts", import.meta.url), "utf8");
const customerPortal = readFileSync(new URL("../src/pages/CustomerPortal.tsx", import.meta.url), "utf8");

describe("four-digit PIN protected service wallet settlement", () => {
  it("blocks paid NIN Modification work orders while the production soft-launch gate is off", () => {
    const gate = ninModification.indexOf("VERIFICATION_SOFT_LAUNCH_PAUSED");
    const parseBody = ninModification.indexOf("const body=parse<Record<string,unknown>>");
    const walletDebit = ninModification.indexOf("UPDATE wallets SET balance_kobo=?");
    assert.ok(gate >= 0 && parseBody > gate && walletDebit > gate);
    assert.ok(ninModification.includes("env.VERIFICATION_SUBMISSIONS_ENABLED !== 'true'"));
  });

  it("blocks customer navigation into disabled dedicated verification services", () => {
    assert.ok(customerPortal.includes("const ensureServiceAvailable = (code: string) =>"));
    assert.ok(customerPortal.includes("This service is currently disabled by the administrator"));
    assert.ok(customerPortal.includes("openDedicatedService('nin_verify', 'nin-verify')"));
    assert.ok(customerPortal.includes("openDedicatedService('nin_validation', 'nin-validation')"));
    assert.ok(customerPortal.includes("openNinModification('attestation')"));
  });
  it("uses only Hubbu v1 documented routes and overrides stale mappings for documented operations", () => {
    for (const mapping of [
      "'nin.verify': { path: '/api/v1/nin/verify', method: 'POST' }",
      "'nin.modification': { path: '/api/v1/nin/modification', method: 'POST' }",
      "'nin.personalisation': { path: '/api/v1/nin/personalization', method: 'POST' }",
      "'ipe.clearance': { path: '/api/v1/ipe/clearance', method: 'POST' }",
      "'bvn.verify': { path: '/api/v1/bvn/verify', method: 'POST' }",
      "'bvn.retrieval': { path: '/api/v1/bvn/retrieval', method: 'POST' }",
      "'bvn.modification': { path: '/api/v1/bvn/modification', method: 'POST' }",
      "'slips.download': { path: '/api/v1/slips/download', method: 'GET' }",
    ]) assert.ok(verification.includes(mapping), mapping);
    assert.ok(verification.includes("const approvedHubbuMapping = HUBBU_DOCUMENTED_MAPPINGS[operation]"));
    assert.ok(verification.includes("mapping?.path === approved.path"));
    assert.ok(verification.includes("String(mapping?.method || '').trim().toUpperCase() === approved.method"));
    assert.ok(verification.includes("payload.method = mode"));
    assert.ok(verification.includes("payload.tracking_id = fields.trackingId || ''"));
    assert.ok(verification.includes("payload.slip_type = slipType"));
    assert.ok(!verification.includes("'cac.verify':"));
    assert.ok(!verification.includes("'nin.validation':"));
    assert.ok(!verification.includes("'nin.info_match':"));
  });

  it("permits only NIN Verification and documented BVN operations with secured authorization", () => {
    assert.ok(verification.includes("const BVN_DOCUMENTED_SERVICE_CODES = new Set(["));
    assert.ok(verification.includes("'bvn_verify'"));
    assert.ok(verification.includes("'bvn_retrieval'"));
    assert.ok(verification.includes("'bvn_modification'"));
    assert.ok(verification.includes("function hasBvnAccessAuthorization(env: WorkerApiEnv): boolean"));
    assert.ok(verification.includes("env.BVN_ACCESS_AUTHORIZED === 'true'"));
    assert.ok(verification.includes("BVN_ACCESS_AUTHORIZATION_REFERENCE"));
    assert.ok(verification.includes("BVN_ACCESS_AUTHORIZING_INSTITUTION"));
    assert.ok(verification.includes("function isPaidTrialService(code: string, env: WorkerApiEnv): boolean"));
    assert.ok(verification.includes("BVN_AUTHORIZATION_REQUIRED"));
    assert.ok(verification.includes("PAID_TRIAL_SERVICE_RESTRICTED"));
    assert.ok(verification.includes("function isDocumentedHubbuMapping"));
    assert.ok(!verification.includes("'cac.verify':"));
    assert.ok(!verification.includes("'bvn.info_match':"));
    assert.ok(ninModification.includes("NIN Modification is not included in the limited paid NIN Verification trial"));
  });

  it("requires a four-digit PIN verified against the stored scrypt hash for identity verification", () => {
    assert.ok(verification.includes(String.raw`!/^\d{4}$/.test(transactionPin)`));
    assert.ok(verification.includes("verifyScryptPassword(transactionPin, pinRow.transaction_pin_hash)"));
  });

  it("charges identity verification only after explicit provider success and secure result storage", () => {
    const settlementAt = verification.indexOf("const settlement = await db.batch([");
    const successAt = verification.indexOf("status: 'succeeded', environment: 'live'", settlementAt);
    const settlement = verification.slice(settlementAt, successAt);
    assert.ok(settlementAt >= 0 && successAt > settlementAt);
    assert.ok(settlement.includes("UPDATE wallets SET balance_kobo = balance_kobo - ?"));
    assert.ok(settlement.includes("INSERT INTO wallet_transactions"));
    assert.ok(settlement.includes("NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?)"));
    assert.ok(settlement.includes("wallet_transaction_id = (SELECT id FROM wallet_transactions"));
    assert.ok(settlement.includes("status = 'succeeded'"));
    assert.ok(verification.includes("if (!walletChanged || !ledgerAdded || !requestSettled)"));
  });

  it("reconciles provider-confirmed identity jobs against the saved price and the same idempotent wallet ledger", () => {
    assert.ok(reconciliation.includes("const amountKobo = Number(resultData.__settlementAmountKobo)"));
    assert.ok(reconciliation.includes("wallet_transaction_id IS NULL"));
    assert.ok(reconciliation.includes("UPDATE wallets SET balance_kobo = balance_kobo - ?"));
    assert.ok(reconciliation.includes("INSERT INTO wallet_transactions"));
    assert.ok(reconciliation.includes("status = 'succeeded'"));
    assert.ok(reconciliation.includes("if (current?.status === 'succeeded' && current.wallet_transaction_id)"));
  });

  it("accepts exactly four decimal digits for NIN Modification and verifies the scrypt PIN", () => {
    assert.ok(ninModification.includes("!/^[0-9]{4}$/.test(transactionPin)"));
    assert.ok(ninModification.includes("verifyScryptPassword(transactionPin,pinRow.transaction_pin_hash)"));
    assert.ok(!ninModification.includes(String.raw`!/^\\d{4}$/.test(transactionPin)`));
  });

  it("debits NIN Modification once and creates its request only when the matching ledger debit exists", () => {
    const start = ninModification.indexOf("const result=await db.batch([");
    const end = ninModification.indexOf("const tx=await db.prepare", start);
    const batch = ninModification.slice(start, end);
    assert.ok(batch.includes("UPDATE wallets SET balance_kobo=?"));
    assert.ok(batch.includes("INSERT INTO wallet_transactions"));
    assert.ok(batch.includes("INSERT INTO verification_requests"));
    assert.ok(batch.includes("WHERE EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key=?)"));
    assert.ok(ninModification.includes("const walletKey='ninmod:'+user.id+':'+idem"));
  });

  it("requires a four-digit PIN for airtime, data, cable and electricity purchases", () => {
    assert.ok(vtu.includes("if(!/^\\d{4}$/.test(pin)||idem.length<8"));
    assert.ok(vtu.includes("verifyScryptPassword(pin,pinRow.transaction_pin_hash)"));
  });

  it("reserves VTU wallet funds with an idempotent debit before provider submission", () => {
    assert.ok(vtu.includes("const debitKey='vtu:'+user.id+':'+idem"));
    assert.ok(vtu.includes("UPDATE wallets SET balance_kobo=?,total_spent_kobo=total_spent_kobo+?"));
    assert.ok(vtu.includes("INSERT INTO wallet_transactions"));
    assert.ok(vtu.includes("if(outcome.state==='succeeded')"));
    assert.ok(vtu.includes("if(outcome.state==='failed')"));
    assert.ok(vtu.includes("vtu-refund:'+user.id+':'+idem"));
  });

  it("refreshes the wallet balance and wallet transaction ledger after verification submission", () => {
    assert.ok(customerPortal.includes("'/api/customer/wallet'"));
    assert.ok(customerPortal.includes("await Promise.all([loadDashboard(), loadHistory(), loadWallet()])"));
  });
});
