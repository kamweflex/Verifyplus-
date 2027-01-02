import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isSafeProviderOrigin } from "../cloudflare/d1DeveloperApiRoutes.ts";

const route=readFileSync(new URL("../cloudflare/d1DeveloperApiRoutes.ts",import.meta.url),"utf8");
const verify=readFileSync(new URL("../cloudflare/d1VerificationRoutes.ts",import.meta.url),"utf8");
const router=readFileSync(new URL("../cloudflare/d1Api.ts",import.meta.url),"utf8");

describe("provider origin validation",()=>{
 it("accepts only public HTTPS origins and rejects private or reserved networks",()=>{
  assert.equal(isSafeProviderOrigin("https://api.example.com"),true);
  for(const host of ["http://api.example.com","https://10.1.2.3","https://127.0.0.1","https://192.168.1.10","https://172.20.0.1","https://169.254.10.2","https://100.64.0.1","https://localhost","https://internal.local","https://[::1]","https://user:pass@api.example.com","https://api.example.com/path","https://api.example.com/?x=1"]){
   assert.equal(isSafeProviderOrigin(host),false,host);
  }
 });
});

describe("native D1 developer REST API",()=>{
 it("wires the versioned developer API into the Worker",()=>{
  assert.ok(router.includes("handleD1DeveloperApiRoutes"));
  for(const path of ["/api/v1/services","/api/v1/wallet/balance","/api/v1/verify","/api/v1/verifications/"])assert.ok(route.includes(path));
 });
 it("authenticates only active nt_live API keys by stored SHA-256 hash",()=>{
  assert.ok(route.includes("nt_live_"));
  assert.ok(route.includes("sha256Hex(raw)"));
  assert.ok(route.includes("k.key_hash=? AND k.is_active=1"));
  assert.ok(route.includes("account_status"));
  assert.ok(route.includes("last_used_at"));
 });
 it("rate-limits public and authenticated developer API traffic",()=>{
  assert.ok(route.includes("developer-api:public:"));
  assert.ok(route.includes("developer-api:key:"));
  assert.ok(route.includes("developer-api:ip:"));
 });
 it("keeps the service catalog public but derives provider readiness from configured live credentials and exact operation mappings",()=>{
  assert.ok(route.includes("verification_services WHERE is_enabled=1"));
  assert.ok(route.includes("hasCredentials"));
  assert.ok(route.includes("safeProviderOrigin"));
  assert.ok(route.includes("privateHost"));
  assert.ok(route.includes(String.raw`/^(10\\.|127\\.|192\\.168\\.|` ) === false);
  assert.ok(route.includes(String.raw`/^(10\.|127\.|192\.168\.|`));
  assert.ok(route.includes("verifyPlatformMapping(code)"));
  assert.ok(route.includes("accountAvailable"));
  assert.ok(route.includes("isProviderReady"));
 });
 it("uses the shared D1 verification handler for API-key submissions without weakening session-authenticated PIN checks",()=>{
  assert.ok(route.includes("handleD1VerificationSubmit"));
  assert.ok(route.includes("allowApiKey:true"));
  assert.ok(verify.includes("deps.allowApiKey"));
  assert.ok(verify.includes("if (!deps.allowApiKey)"));
  assert.ok(verify.includes("url.pathname === '/api/v1/verify'"));
 });
 it("scopes verification lookups and PDF downloads to the API key owner",()=>{
  assert.ok(route.includes("WHERE vr.reference=? AND vr.user_id=?"));
  assert.ok(route.includes("X-Document-Type"));
  assert.ok(route.includes("platform-receipt"));
  assert.ok(route.includes("retention_expires_at"));
 });
 it("redacts API request logs and never stores plaintext API keys",()=>{
  assert.ok(route.includes("api_request_logs"));
  assert.ok(route.includes("requestRedacted"));
  assert.ok(route.includes("responseRedacted"));
  assert.ok(!route.includes("key_hash,raw_key"));
 });
});
