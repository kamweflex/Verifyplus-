import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handleD1VerificationSubmit } from "../cloudflare/d1VerificationRoutes.ts";
import { handleD1NinModificationRoutes } from "../cloudflare/d1NinModRoutes.ts";
import type { D1Database, SessionUser, WorkerApiEnv } from "../cloudflare/d1Api.ts";

const d1Verification = readFileSync(new URL("../cloudflare/d1VerificationRoutes.ts", import.meta.url), "utf8");
const d1AdminRoutes = readFileSync(new URL("../cloudflare/d1AdminRoutes.ts", import.meta.url), "utf8");
const enableCatalogueMigration = readFileSync(new URL("../cloudflare/migrations/0008_enable_full_service_catalogue.sql", import.meta.url), "utf8");

const d1NinMod = readFileSync(new URL("../cloudflare/d1NinModRoutes.ts", import.meta.url), "utf8");
const d1Api = readFileSync(new URL("../cloudflare/d1Api.ts", import.meta.url), "utf8");
const expressCustomer = readFileSync(new URL("../src/server/routes/customerRoutes.ts", import.meta.url), "utf8");
const customerPortal = readFileSync(new URL("../src/pages/CustomerPortal.tsx", import.meta.url), "utf8");
const landingPage = readFileSync(new URL("../src/pages/LandingPage.tsx", import.meta.url), "utf8");

function makeJson(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}

const mockUser: SessionUser = {
  id: 42,
  email: "customer@example.com",
  phone: "08012345678",
  fullName: "Test Customer",
  companyName: "",
  profilePictureDataUrl: null,
  accountRole: "customer",
  accountStatus: "active",
  emailVerified: true,
  hasTransactionPin: true,
  wallet: {
    id: 7,
    currency: "NGN",
    balanceKobo: 500_000,
    totalFundedKobo: 500_000,
    totalSpentKobo: 0,
  },
  admin: null,
};

describe("disabled service enforcement (frontend + backend)", () => {
  it("checks service availability before PIN verification, wallet lookup, and provider calls in D1 routes", () => {
    const submitRouteAt = d1Verification.indexOf("if ((url.pathname !== '/api/customer/verifications'");
    const verServiceAt = d1Verification.indexOf("is_enabled = 1", submitRouteAt);
    const verPinAt = d1Verification.indexOf("verifyScryptPassword(", submitRouteAt);
    const verWalletAt = d1Verification.indexOf("FROM wallets WHERE user_id", submitRouteAt);
    const verFetchAt = d1Verification.indexOf("response = await (deps.providerFetch ?? fetch)", submitRouteAt);
    assert.ok(verServiceAt > 0 && verPinAt > verServiceAt && verWalletAt > verServiceAt && verFetchAt > verServiceAt);
    assert.ok(d1Verification.includes("code: 'SERVICE_DISABLED'"));

    const ninModServiceAt = d1NinMod.indexOf("code='nin_modification' AND is_enabled=1");
    const ninModPinLimitAt = d1NinMod.indexOf("ninmod-pin:user:");
    const ninModPinVerifyAt = d1NinMod.indexOf("verifyScryptPassword(");
    const ninModDebitAt = d1NinMod.indexOf("UPDATE wallets SET balance_kobo=?");
    assert.ok(ninModServiceAt > 0 && ninModPinLimitAt > ninModServiceAt && ninModPinVerifyAt > ninModServiceAt && ninModDebitAt > ninModServiceAt);
    assert.ok(d1NinMod.includes("code:'SERVICE_DISABLED'"));

    const expServiceAt = expressCustomer.indexOf("eq(verificationServices.isEnabled, true)");
    const expPinAt = expressCustomer.indexOf("verifyPassword(transactionPin, userRow.transactionPinHash)");
    assert.ok(expServiceAt > 0 && expPinAt > expServiceAt);
    assert.ok(expressCustomer.includes("code: 'SERVICE_DISABLED'"));
  });

  it("rejects disabled verification services at runtime without checking PIN, debiting wallets, or calling fetch", async () => {
    const queries: string[] = [];
    const originalFetch = globalThis.fetch;
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      throw new Error("Provider fetch must not be called for disabled services");
    }) as typeof fetch;

    const fakeDb = {
      prepare(sql: string) {
        queries.push(sql);
        return {
          bind() {
            return {
              async first() {
                if (sql.includes("INSERT INTO auth_rate_limits")) return { request_count: 1 };
                if (sql.includes("FROM verification_requests WHERE user_id")) return null;
                if (sql.includes("FROM verification_services WHERE code = ? AND is_enabled = 1")) return null;
                if (sql.includes("SELECT code, name FROM verification_services WHERE code = ?")) {
                  return { code: "nin_verify", name: "NIN Verification" };
                }
                throw new Error(`Unexpected query for disabled service: ${sql}`);
              },
              async all() {
                return { results: [] };
              },
              async run() {
                return { meta: { changes: 0 } };
              },
            };
          },
        };
      },
      async batch() {
        throw new Error("Wallet batch must not run for disabled services");
      },
    } as unknown as D1Database;

    try {
      const req = new Request("https://verifyplus.com.ng/api/customer/verifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceCode: "nin_verify",
          fields: { nin: "12345678901" },
          consentAccepted: true,
          consentPurpose: "Test",
          slipType: "regular",
          verificationMethod: "nin",
          transactionPin: "1234",
          idempotencyKey: "disabled-test-0001",
        }),
      });
      const res = await handleD1VerificationSubmit(
        req,
        { VERIFICATION_SUBMISSIONS_ENABLED: "true", ENCRYPTION_KEY: "test-key" } as WorkerApiEnv,
        fakeDb,
        { json: makeJson, getAuthenticatedUser: async () => mockUser },
      );
      assert.ok(res);
      assert.equal(res.status, 403);
      const body = (await res.json()) as { code?: string; error?: string };
      assert.equal(body.code, "SERVICE_DISABLED");
      assert.match(body.error || "", /disabled/i);
      assert.equal(fetchCalled, false);
      assert.ok(!queries.some((q) => q.includes("transaction_pin_hash")), "PIN hash must not be queried");
      assert.ok(!queries.some((q) => q.includes("wallets")), "wallet must not be touched");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("rejects disabled NIN Modification at runtime before rate-limiting PIN, parsing files, or debiting wallet", async () => {
    const queries: string[] = [];
    const fakeDb = {
      prepare(sql: string) {
        queries.push(sql);
        const exec = {
          async first() {
            if (sql.includes("code='nin_modification' AND is_enabled=1")) return null;
            throw new Error(`Unexpected query for disabled nin_modification: ${sql}`);
          },
          async all() {
            return { results: [] };
          },
          async run() {
            return { meta: { changes: 0 } };
          },
        };
        return { ...exec, bind: () => exec };
      },
      async batch() {
        throw new Error("Wallet batch must not run for disabled nin_modification");
      },
    } as unknown as D1Database;

    const req = new Request("https://verifyplus.com.ng/api/customer/nin-modification/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad-json",
    });
    const res = await handleD1NinModificationRoutes(
      req,
      { VERIFICATION_SUBMISSIONS_ENABLED: "true", ENCRYPTION_KEY: "test-key" } as WorkerApiEnv,
      fakeDb,
      { json: makeJson, getAuthenticatedUser: async () => mockUser },
    );
    assert.ok(res);
    assert.equal(res.status, 503);
    const body = (await res.json()) as { code?: string };
    assert.equal(body.code, "SERVICE_DISABLED");
    assert.ok(!queries.some((q) => q.includes("auth_rate_limits")), "must not consume PIN/submit limits when disabled");
    assert.ok(!queries.some((q) => q.includes("transaction_pin_hash")), "PIN hash must not be queried");
    assert.ok(!queries.some((q) => q.includes("wallets")), "wallet must not be touched");
  });

  it("guards frontend tiles, service form tabs, and executeServiceSubmission against disabled services", () => {
    assert.ok(customerPortal.includes("const getServiceAvailability = useCallback("));
    assert.ok(customerPortal.includes("const renderServiceUnavailableCard = (code: string, title: string) =>"));
    assert.ok(customerPortal.includes("if (!ensureServiceAvailable(payload.serviceCode))"));
    assert.ok(customerPortal.includes("unavailable={!getServiceAvailability('nin_verify').available}"));
    assert.ok(customerPortal.includes("unavailable={!getServiceAvailability('bvn_verify').available}"));
    assert.ok(!customerPortal.includes("unavailable={!getServiceAvailability('cac_verify').available}"));
    assert.ok(!customerPortal.includes("Advanced Verification"));
    assert.ok(customerPortal.includes("renderServiceUnavailableCard('nin_verify', 'NIN Verification')"));
    assert.ok(customerPortal.includes("renderServiceUnavailableCard('nin_validation', 'NIN Validation')"));
    assert.ok(customerPortal.includes("renderServiceUnavailableCard('nin_personalisation', 'NIN Personalization')"));
    assert.ok(customerPortal.includes("renderServiceUnavailableCard('ipe_clearance', 'IPE Clearance')"));
    assert.ok(customerPortal.includes("renderServiceUnavailableCard('nin_modification', 'NIN Modification')"));
    assert.ok(customerPortal.includes("renderServiceUnavailableCard(selectedService.code, selectedService.name)"));
    assert.ok(customerPortal.includes("['bvn_info_match', 'ipe_modification_clearance'].includes(code)"));
    assert.ok(!customerPortal.includes('label="BVN Information Match"'));
    assert.ok(!customerPortal.includes('label="IPE Modification Clearance"'));
    assert.ok(landingPage.includes("!['bvn_info_match', 'ipe_modification_clearance'].includes(s.code)"));
    assert.ok(landingPage.includes("{publicServices.map((svc) => ("));
  });

  it("accepts only the official VerifyPlatform HTTPS origin for customer readiness", () => {
    assert.ok(d1Api.includes("base.hostname.toLowerCase() === 'verifyplatform.com'"));
    assert.ok(d1Api.includes("(base.pathname === '/' || base.pathname === '')"));
    assert.ok(d1Api.includes("env.VERIFICATION_SUBMISSIONS_ENABLED === 'true'"));
  });

  it("exposes only imported and available VerifyPlatform manual service types while keeping them disabled by default", () => {
    assert.ok(d1Api.includes("supportedVerifyPlatformServices"));
    assert.ok(d1Api.includes("'nin_verify', 'bvn_verify', 'ipe_clearance'"));
    assert.ok(d1Api.includes("'ipe_modification_clearance', 'nin_personalisation'"));
    assert.ok(d1Verification.includes("buildVerifyPlatformRequest({ serviceCode"));
    assert.ok(d1Verification.includes("...VERIFYPLATFORM_MANUAL_SERVICES"));
    assert.ok(d1Verification.includes("resolveVerifyPlatformManualCode(serviceCode)"));
    assert.ok(d1Verification.includes("selectedManual.available !== true"));
    assert.ok(d1Verification.includes("new FormData()"));
    assert.ok(d1Api.includes("manualAvailable.has(code)"));
    assert.ok(d1Api.includes("const isDynamicLookup = code.startsWith('vp_lookup_')"));
    assert.ok(d1Api.includes("'ipe_modification_clearance'"));
    assert.ok(d1Api.includes("'cac_verify'"));
    assert.ok(d1Api.includes("isDynamicLookup && instantAvailable.has(lookupService)"));
  });

  it("allows full catalogue activation while keeping paid submissions restricted by server-side readiness gates", () => {
    assert.ok(enableCatalogueMigration.includes("UPDATE verification_services"));
    assert.ok(enableCatalogueMigration.includes("SET is_enabled = 1"));
    assert.ok(d1AdminRoutes.includes("Catalogue activation is separate from transaction authorization."));
    assert.ok(!d1AdminRoutes.includes("if (body.isEnabled === true && String(current.code) !== 'nin_modification')"));
    assert.ok(d1Verification.includes("if (!supportedVerifyPlatformServices.has(providerManualServiceCode) && !isVerifyPlatformLookup)"));
    assert.ok(d1Verification.includes("serviceCode.startsWith('vp_lookup_')"));
    assert.ok(d1Verification.includes("manualProviderPriceKobo"));
    assert.ok(d1Verification.includes("providerAmountNaira"));
    assert.ok(!d1Verification.includes("BVN_AUTHORIZATION_REQUIRED"));
    assert.ok(d1Verification.includes("buildVerifyPlatformRequest({ serviceCode"));
    assert.ok(d1Verification.includes("PROVIDER_NOT_READY"));
    assert.ok(d1NinMod.includes("PAID_TRIAL_SERVICE_RESTRICTED"));
  });

  it("does not contain double-escaped regex literals in NIN Modification or /api/services SSRF checks", () => {
    assert.ok(!d1NinMod.includes(String.raw`/^\\d{10,14}$/`));
    assert.ok(!d1NinMod.includes(String.raw`replace(/\\D/g,''`));
    assert.ok(!d1NinMod.includes(String.raw`/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/`));
    assert.ok(d1NinMod.includes(String.raw`stored?.nin ? maskNin(String(stored.nin)) : row.masked_identifier`));
    assert.ok(!d1Api.includes(String.raw`^(10\\.|127\\.`));
  });
});
