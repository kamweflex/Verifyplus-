import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const api=readFileSync(new URL("../cloudflare/d1Api.ts",import.meta.url),"utf8");
const verification=readFileSync(new URL("../cloudflare/d1VerificationRoutes.ts",import.meta.url),"utf8");
const developer=readFileSync(new URL("../cloudflare/d1DeveloperApiRoutes.ts",import.meta.url),"utf8");
const customerUi=readFileSync(new URL("../src/pages/CustomerPortal.tsx",import.meta.url),"utf8");

describe("BVN regulatory authorization gate",()=>{
 it("requires explicit Worker authorization before any BVN service submission",()=>{
  assert.ok(api.includes("BVN_ACCESS_AUTHORIZED?: string"));
  assert.ok(api.includes("BVN_ACCESS_AUTHORIZATION_REFERENCE?: string"));
  assert.ok(api.includes("BVN_ACCESS_AUTHORIZING_INSTITUTION?: string"));
  assert.ok(verification.includes("String(service.code).startsWith('bvn_')"));
  assert.ok(verification.includes("BVN_ACCESS_AUTHORIZATION_REFERENCE || ''"));
  assert.ok(verification.includes("BVN_ACCESS_AUTHORIZING_INSTITUTION || ''"));
  assert.ok(verification.includes("BVN_AUTHORIZATION_REQUIRED"));
 });
 it("marks BVN services not provider-ready in customer and developer catalogs until authorized",()=>{
  assert.ok(api.includes("code === 'zv_lookup_bvn_bank_verify'"));
  assert.ok(api.includes("!requiresBvnAuthorization || bvnAuthorizationDocumented"));
  assert.match(api, /operationReady &&\s+bvnAuthorized/);
  assert.ok(developer.includes("code==='zv_lookup_bvn_bank_verify'"));
  assert.ok(developer.includes("!requiresBvnAuthorization||bvnAuthorizationDocumented"));
 });
 it("does not enable BVN access by default or bypass the shared verification gate from developer API keys",()=>{
  assert.ok(verification.includes("BVN_AUTHORIZATION_REQUIRED"));
  assert.ok(developer.includes("handleD1VerificationSubmit"));
  assert.ok(!api.includes("BVN_ACCESS_AUTHORIZED: 'true'"));
 });
 it("explains the regulatory gate to customers without inviting payment attempts",()=>{
  assert.ok(customerUi.includes("CBN-authorized access through a licensed financial institution"));
  assert.ok(customerUi.includes("No charge will be made."));
 });

});
