import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const api=readFileSync(new URL("../cloudflare/d1Api.ts",import.meta.url),"utf8");
const verification=readFileSync(new URL("../cloudflare/d1VerificationRoutes.ts",import.meta.url),"utf8");
const developer=readFileSync(new URL("../cloudflare/d1DeveloperApiRoutes.ts",import.meta.url),"utf8");
const customerUi=readFileSync(new URL("../src/pages/CustomerPortal.tsx",import.meta.url),"utf8");

describe("VerifyPlatform BVN provider configuration",()=>{
 it("does not require additional BVN authorization Worker variables",()=>{
  assert.ok(!api.includes("BVN_ACCESS_AUTHORIZED"));
  assert.ok(!verification.includes("BVN_ACCESS_AUTHORIZED"));
  assert.ok(!verification.includes("BVN_AUTHORIZATION_REQUIRED"));
  assert.ok(!developer.includes("BVN_ACCESS_AUTHORIZED"));
 });
 it("requires the configured live VerifyPlatform provider and supported BVN operation mapping",()=>{
  assert.ok(api.includes("hasConfiguredCredentials && operationReady"));
  assert.ok(api.includes("'nin_verify', 'bvn_verify', 'ipe_clearance'"));
  assert.ok(developer.includes("hasCredentials&&Boolean(route)&&accountAvailable"));
  assert.ok(verification.includes("buildVerifyPlatformRequest({ serviceCode"));
 });
 it("keeps customer service-unavailable messaging generic and charge-safe",()=>{
  assert.ok(customerUi.includes("No charge has been made."));
  assert.ok(!customerUi.includes("CBN-authorized access through a licensed financial institution"));
 });
});
