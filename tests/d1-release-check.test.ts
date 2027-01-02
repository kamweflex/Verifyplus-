import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const admin=readFileSync(new URL("../cloudflare/d1AdminRoutes.ts",import.meta.url),"utf8");
const api=readFileSync(new URL("../cloudflare/d1Api.ts",import.meta.url),"utf8");
const migration=readFileSync(new URL("../cloudflare/migrations/0015_restore_multi_provider_identity_configuration.sql",import.meta.url),"utf8");
const ninMod=readFileSync(new URL("../cloudflare/d1NinModRoutes.ts",import.meta.url),"utf8");
const adminUi=readFileSync(new URL("../src/pages/AdminConsole.tsx",import.meta.url),"utf8");
const panel=readFileSync(new URL("../src/components/ReleaseReadinessPanel.tsx",import.meta.url),"utf8");
const wrangler=readFileSync(new URL("../wrangler.jsonc",import.meta.url),"utf8");
const workflow=readFileSync(new URL("../.github/workflows/deploy-cloudflare.yml",import.meta.url),"utf8");
const migrationWorkflow=readFileSync(new URL("../.github/workflows/apply-pending-d1-migrations.yml",import.meta.url),"utf8");

describe("VerifyPlatform manual catalogue safety",()=>{
 it("loads the free manual catalogue with server-side credentials and never submits an order",()=>{
  assert.ok(admin.includes("/api/admin/api-config/verifyplatform-manual-service-list"));
  assert.ok(admin.includes("services.php"));
  assert.ok(admin.includes("method: 'POST'"));
  assert.ok(admin.includes("'Content-Type': 'application/json'"));
  assert.ok(admin.includes("JSON.stringify({ api_key: apiKey })"));
  assert.ok(!admin.includes("Authorization: 'Bearer ' + apiKey"));
  assert.ok(admin.includes("__verifyplatform_manual_catalog"));
  assert.ok(admin.includes("item.available === true"));
  assert.ok(admin.includes("Array.isArray(dataValue) ? dataValue"));
  assert.ok(admin.includes("const types = serviceItem.types"));
  assert.ok(admin.includes("scalarValue: typeof typeValue === 'string'"));
  assert.ok(admin.includes("for (const [typeKey, typeValue] of Object.entries(types as Record<string, unknown>))"));
  assert.ok(admin.includes("type: typeKey.trim().toLowerCase()"));
  assert.ok(admin.includes("price, available: item.available === true") || admin.includes("available: item.available === true"));
  assert.ok(admin.includes("No catalogue entries were changed."));
  assert.ok(admin.includes("data.catalogue"));
  assert.ok(admin.includes("const responseKeys = Object.keys(body).slice(0, 20)"));
  assert.ok(admin.includes("recognized manual entries:"));
  assert.ok(admin.includes("No catalogue entries were changed."));
  assert.ok(admin.includes("const entries: unknown[] = Array.isArray(value)"));
  assert.ok(admin.includes("const children = entry.entries.map((child) =>"));
  assert.ok(admin.includes("Object.entries(childValue as Record<string, unknown>).slice(0, 12)"));
  assert.ok(admin.includes("key: /^[A-Za-z0-9_. -]{1,64}$/.test(typeKey) ? typeKey : '[redacted-key]'"));
  assert.ok(admin.includes("children.length ? ' {' + children.join('; ') + '}' : ''"));
  assert.ok(admin.includes("const grandchildren = child.entries.map((nested) =>"));
  assert.ok(admin.includes("grandchildren.length ? ' {' + grandchildren.join('; ') + '}' : ''"));
  assert.ok(admin.includes("read-only; it never submits an order"));
  assert.ok(adminUi.includes("Sync Manual Services"));
  assert.ok(adminUi.includes("VerifyPlatform manual services"));
  assert.ok(adminUi.includes("All manual customer services remain disabled"));
 });
});

describe("read-only production release gate",()=>{
 it("is an administrator-only read-only endpoint",()=>{
  const start=admin.indexOf("GET /api/admin/release-check");
  const end=admin.indexOf("GET /api/admin/overview",start);
  const block=admin.slice(start,end);
  assert.ok(block.includes("requireAdminUser('api_config:manage')"));
  assert.ok(block.includes("releaseReady"));
  assert.ok(block.includes("productionSiteChanged: false"));
  assert.ok(block.includes("deploymentPerformed: false"));
  assert.ok(!block.includes("UPDATE "));
  assert.ok(!block.includes("INSERT "));
  assert.ok(!block.includes("DELETE "));
 });
 it("checks D1 migrations, encryption, first admin and exact live provider endpoint mappings",()=>{
  assert.ok(admin.includes("0001_initial_schema.sql"));
  assert.ok(admin.includes("0002_seed_defaults.sql"));
  assert.ok(admin.includes("0003_auth_rate_limits.sql"));
  assert.ok(admin.includes("0004_seed_default_verification_services.sql"));
  assert.ok(admin.includes("0005_disable_unauthorized_bvn_services.sql"));
  assert.ok(admin.includes("0006_disable_unconfigured_cac_verification.sql"));
  assert.ok(admin.includes("0007_reassert_identity_service_safety.sql"));
  assert.ok(admin.includes("migrationNames.has('0015_restore_multi_provider_identity_configuration')"));
  assert.ok(admin.includes("migrationNames.has('0016_complete_verifyplatform_cutover')"));
  assert.ok(admin.includes("migrationNames.has('0017_verification_reconciliation_claims')"));
  assert.ok(admin.includes("key: 'd1_migration_0015'"));
  assert.ok(admin.includes("key: 'd1_migration_0016'"));
  assert.ok(admin.includes("key: 'd1_migration_0017'"));
  assert.ok(admin.includes("readEncryptionKeyBuffer(env.ENCRYPTION_KEY)"));
  assert.ok(admin.includes("FROM admins WHERE is_active=1"));
  assert.ok(admin.includes("missingProviderOperations"));
  assert.ok(admin.includes("instantAvailable.has(code.slice('vp_lookup_'.length)"));
  assert.ok(admin.includes("verifyPlatformBaseUrlValid"));
 });
 it("requires both independent paid-submission gates before reporting provider submissions as approved",()=>{
  assert.ok(admin.includes("const submissionsGateReady = !externalVerificationEnabled || (env.VERIFICATION_SUBMISSIONS_ENABLED === 'true' && env.VERIFICATION_SUBMISSIONS_RELEASE_GATE === 'true')"));
  assert.ok(admin.includes("BOTH VERIFICATION_SUBMISSIONS_ENABLED and VERIFICATION_SUBMISSIONS_RELEASE_GATE"));
 });

 it("blocks release when successful verifications or verified payments lack matching wallet ledger entries",()=>{
  assert.ok(admin.includes("verification_wallet_ledger"));
  assert.ok(admin.includes("payment_wallet_ledger"));
  assert.ok(admin.includes("vr.wallet_transaction_id IS NULL"));
  assert.ok(admin.includes("'debit:' || vr.idempotency_key"));
  assert.ok(admin.includes("'ninmod:' || vr.user_id || ':' || vr.idempotency_key"));
  assert.ok(admin.includes("wt.amount_kobo = vr.amount_charged_kobo"));
  assert.ok(admin.includes("wt.balance_before_kobo - wt.amount_kobo = wt.balance_after_kobo"));
  assert.ok(admin.includes("'credit:' || pt.reference"));
  assert.ok(admin.includes("pt.webhook_verified = 1"));
  assert.ok(admin.includes("wt.amount_kobo = pt.amount_kobo"));
  assert.ok(admin.includes("wt.balance_before_kobo + wt.amount_kobo = wt.balance_after_kobo"));
  assert.ok(admin.includes("wallet_balance_ledger"));
  assert.ok(admin.includes("w.balance_kobo <> last_tx.balance_after_kobo"));
  assert.ok(admin.includes("MAX(id) AS latest_id FROM wallet_transactions GROUP BY wallet_id"));
  assert.ok(admin.includes("wallet_balance_mismatches"));
  assert.ok(admin.includes("verification_reconciliation_queue"));
  assert.ok(admin.includes("payment_reconciliation_queue"));
  assert.ok(admin.includes("status = 'needs_reconciliation'"));
  assert.ok(admin.includes("Could not verify the identity-verification wallet ledger"));
 });

 it("checks Paystack, Megadata4u and provider readiness without exposing credentials",()=>{
  assert.ok(admin.includes("paystack_live"));
  assert.ok(admin.includes("megadata4u_vtu"));
  assert.ok(admin.includes("megadata4u_connection_tested"));
  assert.ok(!admin.includes("email_delivery"));
  assert.ok(admin.includes("details.connected === true"));
  assert.ok(admin.includes("ORDER BY created_at DESC LIMIT 20"));
  assert.ok(admin.includes("vtuTests.results || []"));
  assert.ok(admin.includes("age <= 30*24*60*60*1000"));
  assert.ok(admin.includes("30*24*60*60*1000"));
  assert.ok(admin.includes("key: 'identity_provider'"));
  assert.ok(admin.includes("missingProviderOperations"));
  assert.ok(!admin.includes("paystackSecret,"));
  assert.ok(!admin.includes("providerKey,"));
 });
 it("blocks uncertified slip and exam PIN products only when they are enabled",()=>{
  assert.ok(admin.includes("official_identity_slips"));
  assert.ok(admin.includes("vtu_exam_pins"));
  assert.ok(admin.includes("officialSlipServiceEnabled"));
  assert.ok(admin.includes("examPinServiceEnabled"));
  assert.ok(admin.includes("Disable it until the integration is approved"));
  assert.ok(admin.includes("platform receipts are not official slips"));
  assert.ok(admin.includes("purchases must remain unavailable"));
 });
  it("accepts the optional Worker-disabled admin optimizer while documenting the limitation",()=>{
    assert.ok(admin.includes("admin_asset_optimizer"));
    assert.ok(admin.includes("passed: true, detail: 'Optional admin in-place optimization is intentionally disabled on Workers"));
    assert.ok(admin.includes("Use build-time image optimization"));
  });

 it("requires an enabled service catalogue but does not require a provider when only manual NIN Modification is enabled",()=>{
  assert.ok(admin.includes("key: 'service_catalog'"));
  assert.ok(admin.includes("const documentedServices = serviceRows.results.filter"));
  assert.ok(admin.includes("documentedServices.length === 0 ||"));
  assert.ok(admin.includes("identityProviderReady"));
  assert.ok(admin.includes("every enabled supported service has a documented route and account availability"));
 });

 it("allows catalogue activation while preserving separate provider and regulatory transaction gates",()=>{
   assert.ok(admin.includes("Catalogue activation is separate from transaction authorization."));
   assert.ok(!admin.includes("isEnabled === true"));
   assert.ok(admin.includes("identityProviderReady"));
   assert.ok(admin.includes("missingProviderOperations"));

  });

 it("uses VerifyPlatform as the external provider and keeps the legacy NIN Validation queue separate",()=>{
  const workerSubmit=readFileSync(new URL("../cloudflare/d1VerificationRoutes.ts",import.meta.url),"utf8");
  const adapter=readFileSync(new URL("../cloudflare/verifyplatformAdapter.ts",import.meta.url),"utf8");
  assert.ok(api.includes("supportedVerifyPlatformServices"));
  assert.ok(admin.includes("provider_api_configurations WHERE provider_name = 'VerifyPlatform'"));
  assert.ok(migration.includes("CREATE TABLE IF NOT EXISTS provider_api_configurations"));
  assert.ok(adminUi.includes("VerifyPlatform API Configuration"));
  assert.ok(adapter.includes("api_key: apiKey"));
  assert.ok(adapter.includes("export function buildVerifyPlatformRequest"));
  const manualStart=workerSubmit.indexOf("if (url.pathname === '/api/customer/nin-validation')");
  const providerStart=workerSubmit.indexOf("const config = await db.prepare(",manualStart);
  assert.ok(manualStart >= 0 && providerStart > manualStart);
  const manualBlock=workerSubmit.slice(manualStart,providerStart);
  assert.ok(manualBlock.includes("manual_admin"));
  assert.ok(!manualBlock.includes("fetch("));
  assert.ok(workerSubmit.includes("if (url.pathname === '/api/customer/nin-validation')"));
 });

 it("keeps NIN Modification in its separate admin work-order flow rather than exposing it as a ready provider API",()=>{
  assert.ok(api.includes("isProviderReady: (code === 'nin_validation' && env.VERIFICATION_SUBMISSIONS_ENABLED === 'true' && env.VERIFICATION_SUBMISSIONS_RELEASE_GATE === 'true' && env.NIN_VALIDATION_MANUAL_ENABLED === 'true')"));
  assert.ok(ninMod.includes("nin_modification"));
  const workerSubmit = readFileSync(new URL("../cloudflare/d1VerificationRoutes.ts",import.meta.url),"utf8");
  assert.ok(workerSubmit.includes("!supportedVerifyPlatformServices.has(providerManualServiceCode) && !isVerifyPlatformLookup"));
 });

 it("exposes the read-only release checklist in the admin console",()=>{
  assert.ok(adminUi.includes("ReleaseReadinessPanel"));
  assert.ok(adminUi.includes("label: 'Release Check'"));
  assert.ok(panel.includes("'/api/admin/release-check'"));
  assert.ok(panel.includes("does not apply migrations"));
  assert.ok(panel.includes("report.blockers.length"));
 });

  it("requires the BVN manual request migration to be recorded before release",()=>{
    assert.ok(admin.includes("migrationNames.has('0001_initial_schema')"));
    assert.ok(admin.includes("migrationNames.has('0002_seed_defaults')"));
    assert.ok(admin.includes("migrationNames.has('0003_auth_rate_limits')"));
    assert.ok(admin.includes("migrationNames.has('0004_seed_default_verification_services')"));
    assert.ok(admin.includes("migrationNames.has('0005_disable_unauthorized_bvn_services')"));
    assert.ok(admin.includes("migrationNames.has('0006_disable_unconfigured_cac_verification')"));
    assert.ok(admin.includes("migrationNames.has('0007_reassert_identity_service_safety')"));
    assert.ok(admin.includes("migrationNames.has('0008_enable_full_service_catalogue')"));
    assert.ok(admin.includes("migrationNames.has('0013_bvn_manual_requests')"));
     assert.ok(admin.includes("migrationNames.has('0014_bvn_manual_wallet_billing')"));
  });

  it("requires explicit confirmation of the production custom-domain route before release",()=>{
    assert.ok(api.includes("PRODUCTION_CUSTOM_DOMAIN_ROUTE_CONFIRMED?: string"));
    assert.ok(admin.includes("key: 'custom_domain_route'"));
    assert.ok(admin.includes("Confirm the production domain is routed to this Worker"));
    assert.ok(!wrangler.includes('"PRODUCTION_CUSTOM_DOMAIN_ROUTE_CONFIRMED": "true"'));
    assert.ok(wrangler.includes('"keep_vars": true'));
    assert.ok(wrangler.includes('"workers_dev": false'));
    assert.ok(!wrangler.includes('"routes"'));
  });

  it("requires explicit full-release gates while permitting an approved controlled soft launch",()=>{
    assert.ok(workflow.includes("workflow_dispatch:"));
    assert.ok(workflow.includes("\n  push:\n    branches: [main]"));
    assert.ok(workflow.includes("CONTROLLED_SOFT_LAUNCH"));
    assert.ok(workflow.includes("FULL_RELEASE"));
    assert.ok(workflow.includes("vars.VERIFY_PLUS_RELEASE_READY"));
    assert.ok(workflow.includes("vars.PRODUCTION_CUSTOM_DOMAIN_ROUTE_CONFIRMED"));
    assert.ok(workflow.includes("ALL_RELEASE_CHECKS_PASSED"));
    assert.ok(workflow.indexOf("Enforce explicit full-release or controlled soft-launch approval") < workflow.indexOf("Check out repository"));
  });

  it("never sends live verification requests during route probes",()=>{
    assert.ok(admin.includes("Safely skipped: VerifyPlatform verification endpoints use POST and may incur provider charges."));
    assert.ok(!admin.includes("fetch(target"));
    assert.ok(admin.includes("state: 'skipped'"));
  });

  it("gates D1 migrations separately and applies only pending remote migrations after tests",()=>{
    assert.ok(migrationWorkflow.includes("workflow_dispatch:"));
    assert.ok(!migrationWorkflow.includes("\n  push:"));
    assert.ok(migrationWorkflow.includes("APPLY_PENDING_VERIFY_PLUS_MIGRATIONS"));
    assert.ok(migrationWorkflow.includes("MIGRATIONS_REVIEWED_AND_APPROVED"));
    assert.ok(!migrationWorkflow.includes("VERIFY_PLUS_MIGRATIONS_APPROVED"));
    assert.ok(migrationWorkflow.includes("including 0013 for encrypted BVN manual requests, 0014 for BVN wallet billing, 0015 for separate VerifyPlatform configuration, and 0016 for retiring the previous provider configuration without changing Paystack or customer financial/history records"));
    assert.ok(migrationWorkflow.includes("wrangler d1 migrations list verify-plus-db --remote"));
    assert.ok(migrationWorkflow.includes("wrangler d1 migrations apply verify-plus-db --remote"));
    assert.ok(migrationWorkflow.includes("0001_initial_schema|0002_seed_defaults"));
    assert.ok(migrationWorkflow.includes("Do not rerun 0001 or 0002"));
    assert.ok(migrationWorkflow.indexOf("Regression tests") < migrationWorkflow.indexOf("Apply only unapplied migrations"));
    assert.ok(!migrationWorkflow.includes("wrangler deploy"));
  });

});
