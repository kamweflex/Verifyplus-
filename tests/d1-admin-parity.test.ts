import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../cloudflare/d1AdminRoutes.ts", import.meta.url), "utf8");
const megadataRoute = readFileSync(new URL("../cloudflare/d1MegadataRoutes.ts", import.meta.url), "utf8");
const verificationRoute = readFileSync(new URL("../cloudflare/d1VerificationRoutes.ts", import.meta.url), "utf8");

describe("separate Paystack configuration", () => {
  it("saves only encrypted Paystack fields and leaves identity-provider routing untouched", () => {
    const start = route.indexOf("path === '/api/admin/paystack-config'");
    const end = route.indexOf("// The combined legacy save endpoint is retired.", start);
    const block = route.slice(start, end);
    assert.ok(start >= 0 && end > start);
    assert.ok(block.includes("encryptSecretValue(submittedKey"));
    assert.ok(block.includes("paystack_secret_key_encrypted"));
    assert.ok(block.includes("payment.configuration_saved"));
    assert.ok(!block.includes("SET api_key_encrypted"));
    assert.ok(!block.includes("SET provider_name"));
    assert.ok(!block.includes("provider_api_configurations"));
    assert.ok(!block.includes("provider_api_configurations"));
    assert.ok(!block.includes("DELETE"));
  });

  it("uses the independent Paystack endpoint from the payment settings form", () => {
    assert.ok(route.includes("path === '/api/admin/paystack-config'"));
    assert.ok(readFileSync(new URL("../src/pages/AdminConsole.tsx", import.meta.url), "utf8").includes("'/api/admin/paystack-config'"));
    assert.ok(readFileSync(new URL("../src/pages/AdminConsole.tsx", import.meta.url), "utf8").includes("Save Paystack Settings"));
  });
});

describe("native D1 admin workflow parity safeguards", () => {
  it("requires customer-management permission before sending admin messages", () => {
    const start = route.indexOf("path === '/api/admin/notifications/send'");
    const end = route.indexOf("// POST /api/admin/notifications/work-order-reviewed", start);
    const block = route.slice(start, end);
    assert.ok(block.includes("requireAdminUser('customers:manage')"));
    assert.ok(block.includes("account_role = 'customer'"));
    assert.ok(block.includes("messageLength"));
    assert.ok(block.includes("admin.notification_sent"));
  });

  it("supports only bounded notification payloads and known notification types", () => {
    const start = route.indexOf("path === '/api/admin/notifications/send'");
    const end = route.indexOf("// POST /api/admin/notifications/work-order-reviewed", start);
    const block = route.slice(start, end);
    assert.ok(block.includes("titleInput.length < 2"));
    assert.ok(block.includes("titleInput.length > 100"));
    assert.ok(block.includes("message.length > 600"));
    assert.ok(block.includes("['info', 'success', 'warning']"));
  });

  it("restricts work-order notification clearing to the authenticated administrator", () => {
    const start = route.indexOf("path === '/api/admin/notifications/work-order-reviewed'");
    const end = route.indexOf("// GET / PUT /api/admin/theme", start);
    const block = route.slice(start, end);
    assert.ok(block.includes("requireAdminUser()"));
    assert.ok(block.includes("WHERE user_id = ?"));
    assert.ok(block.includes("VER-[A-Z0-9-]"));
  });

  it("exposes administrator directory and candidates only to admins:manage", () => {
    const start = route.indexOf("path === '/api/admin/admins'");
    const end = route.indexOf("// Admin notifications", start);
    const block = route.slice(start, end);
    assert.ok(block.includes("requireAdminUser('admins:manage')"));
    assert.ok(block.includes("role_permissions"));
    assert.ok(block.includes("path === '/api/admin/admins/candidates'"));
    assert.ok(block.includes("account_role <> 'admin'"));
  });

  it("protects administrator creation and promotion with caller-held permissions and password hashing", () => {
    assert.ok(route.includes("hashScryptPassword(password)"));
    assert.ok(route.includes("You cannot grant permissions that you do not hold yourself."));
    assert.ok(route.includes("ON CONFLICT(user_id) DO UPDATE"));
    assert.ok(route.includes("account_role = 'admin'"));
  });

  it("prevents self-demotion and removal of the last administrator manager", () => {
    assert.ok(route.includes("You cannot deactivate your own admin account"));
    assert.ok(route.includes("You cannot remove your own administrator access."));
    assert.ok(route.includes("At least one active administrator must keep admin management permission."));
    assert.ok(route.includes("Cannot remove the last active administrator with admin management permission."));
  });

  it("keeps administrator demotion from deleting the customer's account or wallet", () => {
    const start = route.indexOf("DELETE /api/admin/admins/:userId");
    const end = route.indexOf("// GET /api/admin/admins/candidates", start);
    const block = route.slice(start, end);
    assert.ok(block.includes("DELETE FROM admins"));
    assert.ok(block.includes("UPDATE users SET account_role = 'customer'"));
    assert.ok(!block.includes("DELETE FROM users"));
    assert.ok(!block.includes("DELETE FROM wallets"));
  });

  it("limits finance refunds to succeeded charged requests and uses an idempotency key", () => {
    const start = route.indexOf("path === '/api/admin/finance/refund'");
    const end = route.indexOf("// GET /api/admin/finance/export.csv", start);
    const block = route.slice(start, end);
    assert.ok(block.includes("ver.status !== 'succeeded'"));
    assert.ok(block.includes("amount <= 0"));
    assert.ok(block.includes("admin-refund:"));
    assert.ok(block.includes("NOT EXISTS (SELECT 1 FROM wallet_transactions"));
    assert.ok(block.includes("balance_kobo = ?"));
  });

  it("keeps every needs-reconciliation request visible in the admin queue, including archived records, ahead of ordinary history", () => {
    const start = route.indexOf("path === '/api/admin/verifications'");
    const end = route.indexOf("// Megadata4u Virtual Purchases administration", start);
    const block = route.slice(start, end);
    assert.ok(block.includes("WHERE vr.status = 'needs_reconciliation'"));
    assert.ok(block.includes("OR NOT EXISTS (SELECT 1 FROM audit_logs"));
    assert.ok(block.includes("ORDER BY CASE WHEN vr.status = 'needs_reconciliation' THEN 0 ELSE 1 END"));
  });

  it("permanently deletes verification history while preserving a redacted audit tombstone and financial ledgers", () => {
    const start = route.indexOf("path === '/api/admin/history/archive'");
    const end = route.indexOf("// Dedicated manual NIN Validation queue", start);
    const block = route.slice(start, end);
    assert.ok(block.includes("admin.history_permanently_deleted"));
    assert.ok(block.includes("DELETE FROM verification_requests WHERE id = ? AND reference = ?"));
    assert.ok(block.includes("financialLedgerPreserved: true"));
    assert.ok(block.includes("providerRefundOrCancellationClaimed: false"));
    assert.ok(!block.includes("DELETE FROM wallet_transactions"));
    assert.ok(!block.includes("DELETE FROM payment_transactions"));
    const ui = readFileSync(new URL("../src/pages/AdminConsole.tsx", import.meta.url), "utf8");
    assert.ok(ui.includes("PERMANENT DELETION WARNING"));
    assert.ok(ui.includes("This cannot be undone."));
    assert.ok(ui.includes("does NOT refund a customer"));
  });

  it("does not allow admin approval to fabricate a successful verification result", () => {
    assert.ok(!route.includes("path === '/api/admin/verifications/resolve'"));
  });


  it("offers admin settlement only when an encrypted provider-confirmed result is awaiting settlement", () => {
    const start = route.indexOf("path.match(/^\\/api\\/admin\\/verifications");
    const end = route.indexOf("// GET /api/admin/verifications", start);
    const block = route.slice(start, end);
    assert.ok(block.includes("VERIFIED_AWAITING_SETTLEMENT"));
    assert.ok(block.includes("decryptSecretValue"));
    assert.ok(block.includes("__settlementAmountKobo"));
    assert.ok(block.includes("verificationStatus !== 'VERIFIED'"));
    assert.ok(block.includes("debit:"));
    assert.ok(block.includes("wallet_transaction_id IS NULL"));
    assert.ok(block.includes("Manual failure is disabled"));
  });

  it("provides provider health and safe route-probe responses without provider requests", () => {
    assert.ok(route.includes("path === '/api/admin/api-config/health-check'"));
    assert.ok(route.includes("path === '/api/admin/api-config/probe-routes'"));
    const start = route.indexOf("path === '/api/admin/api-config/probe-routes'");
    const end = route.indexOf("// POST /api/admin/finance/refund", start);
    const block = route.slice(start, end);
    assert.ok(block.includes("Safely skipped: VerifyPlatform verification endpoints use POST and may incur provider charges."));
    assert.ok(!block.includes("fetch("));
  });

  it("blocks private and local provider base URLs to reduce server-side request forgery risk", () => {
    assert.ok(route.includes("host.endsWith('.local')"));
    assert.ok(route.includes("host.endsWith('.internal')"));
    assert.ok(route.includes("127\\."));
    assert.ok(route.includes("192\\.168\\."));
  });

  it("matches AdminConsole's audit-log property names", () => {
    assert.ok(route.includes("auditLogs: auditRows.results.map"));
    assert.ok(route.includes("apiRequestLogs: apiRows.results.map"));
  });


  it("restricts customer status changes to customer accounts and audits the change", () => {
    const start = route.indexOf("const statusMatch");
    const end = route.indexOf("// GET /api/admin/customers/:id/transactions", start);
    const block = route.slice(start, end);
    assert.ok(block.includes("account_role = 'customer'"));
    assert.ok(block.includes("customer.' + body.status"));
    assert.ok(block.includes("RETURNING id, email, full_name, account_status"));
  });

  it("creates missing wallets and records admin wallet adjustments only after a successful balance compare-and-set", () => {
    const start = route.indexOf("const adjustMatch");
    const end = route.indexOf("// POST /api/admin/nin-modifications", start);
    const block = route.slice(start, end);
    assert.ok(block.includes("INSERT OR IGNORE INTO wallets"));
    assert.ok(block.includes("WHERE id = ? AND balance_kobo = ?"));
    assert.ok(block.includes("WHERE changes() > 0"));
    assert.ok(block.includes("wallet.admin_adjusted"));
    assert.ok(block.includes("INSERT INTO notifications"));
    assert.ok(block.includes("if (!committed)"));
  });


  it("uses the canonical NIN modification pricing key and retains all source defaults", () => {
    assert.ok(route.includes("mappings.__nin_mod_pricing__"));
    assert.ok(route.includes("affidavitAssistanceFeeKobo"));
    assert.ok(route.includes("dob_gap_31_35: 15500000"));
    assert.ok(route.includes("delink_email: 700000"));
    assert.ok(route.includes("nin_modification.pricing_updated"));
  });


  it("provides D1-backed NIN modification admin queue, counts and pricing routes", () => {
    assert.ok(route.includes("path === '/api/admin/nin-modifications/counts'"));
    assert.ok(route.includes("path === '/api/admin/nin-modifications'"));
    assert.ok(route.includes("path === '/api/admin/nin-modifications/pricing'"));
    assert.ok(route.includes("vs.code = 'nin_modification'"));
    assert.ok(route.includes("maskedNin: String(row.masked_identifier)"));
    assert.ok(route.includes("mappings.__nin_mod_pricing__"));
  });

  it("stores VerifyPlatform credentials separately and enforces the official HTTPS provider origin", () => {
    assert.ok(route.includes("path === '/api/admin/api-config/verifyplatform'"));
    assert.ok(route.includes("parsedBase.hostname.toLowerCase() !== 'verifyplatform.com'"));
    assert.ok(route.includes("provider_api_configurations"));
    assert.ok(route.includes("timeoutMs < 1000 || timeoutMs > 30000"));
    assert.ok(verificationRoute.includes("headers: verifyPlatformRequest.headers"));
    assert.ok(verificationRoute.includes("buildVerifyPlatformRequest"));
    assert.ok(!verificationRoute.includes("Authorization: Bearer"));
  });

  it("ports Megadata4u admin pricing and low-balance settings to D1 without exposing provider secrets", () => {
    for (const path of [
      "/api/admin/megadata4u/status",
      "/api/admin/megadata4u/pricing",
      "/api/admin/megadata4u/low-balance-alert",
      "/api/admin/megadata4u/low-balance-alert/test",
      "/api/admin/megadata4u/test-connection",
      "/api/admin/megadata4u/catalog",
      "/api/admin/megadata4u/history",
    ]) assert.ok(route.includes(path));
    assert.ok(route.includes("__virtual_purchase_pricing__"));
    assert.ok(route.includes("__low_balance_alert__"));
    assert.ok(!route.includes("RESEND_API_KEY"));
    assert.ok(route.includes("testD1MegadataAccount(env)"));
    assert.ok(route.includes("Virtual Purchases account connected and verified live."));
    assert.ok(route.includes("keyLast4"));
    assert.ok(!route.includes("return json({ ok: true, apiToken: env.MEGADATA4U_API_TOKEN"));
  });

  it("loads Megadata4u admin catalogue and history through bounded shared Worker provider helpers", () => {
    assert.ok(route.includes("getD1MegadataAdminCatalog"));
    assert.ok(route.includes("getD1MegadataAdminHistory"));
    assert.ok(route.includes("result.transactions"));
    assert.ok(route.includes("result.dataPlans"));
    assert.ok(!route.includes("Admin live catalogue view is not yet ported"));
    assert.ok(!route.includes("Admin provider history view is not yet ported"));
  });

  it("rejects provider URL paths, query strings and additional non-public address ranges", () => {
    assert.ok(route.includes("Provider API base URL may include a safe path prefix"));
    assert.ok(route.includes("100\\.(6[4-9]|[7-9]\\d|1[01]\\d|12[0-7])"));
    assert.ok(route.includes("198\\.(18|19)"));
    assert.ok(route.includes("details_redacted,created_at"));
  });

  it("does not configure an email provider for low-balance alerts", () => {
    assert.ok(!route.includes("RESEND_API_KEY"));
    assert.ok(!route.includes("SMTP_FROM"));
  });

  it("rate-limits admin-triggered Megadata4u provider calls", () => {
    assert.ok(route.includes("admin-provider:"));
    assert.ok(route.includes("consumeAdminProviderLimit(db,auth.admin!.adminId,'catalog',6)"));
    assert.ok(route.includes("consumeAdminProviderLimit(db,auth.admin!.adminId,'history',10)"));
    assert.ok(route.includes("consumeAdminProviderLimit(db,auth.admin!.adminId,'connection',3)"));
  });


  it("evaluates provider balance after an admin catalogue refresh and triggers the shared low-balance alert", () => {
    assert.ok(route.includes("result.account?.balanceAvailable===true&&typeof result.account.accountBalance==='number')await notifyLowProviderBalance(db,result.account.accountBalance,false)"));
  });

  it("caps encrypted admin result documents to a D1-safe size", () => {
    assert.ok(route.includes("bytes.byteLength > 900 * 1024"));
    assert.ok(route.includes("encoded.length > 1300000"));
  });

  it("caps the combined supporting attachments and admin result document size", () => {
    assert.ok(route.includes("existingAttachmentBytes + bytes.byteLength > 900 * 1024"));
    assert.ok(route.includes("cannot exceed 900 KB combined in D1"));
  });

  it("does not send billable requests during provider route discovery", () => {
    const start = route.indexOf("path === '/api/admin/api-config/probe-routes'");
    const end = route.indexOf("// POST /api/admin/finance/refund", start);
    const block = route.slice(start, end);
    assert.ok(block.includes("state: 'skipped'"));
    assert.ok(!block.includes("fetch("));
  });



  it("records successful Megadata4u connection tests for release readiness", () => {
    const start = megadataRoute.indexOf("if (method === 'POST' && path === '/api/admin/megadata4u/test-connection')");
    const end = megadataRoute.indexOf("// Customer VTU order history", start);
    const block = megadataRoute.slice(start, end);
    assert.ok(block.includes("megadata4u_connection_tested"));
    assert.ok(block.includes("connected: true"));
    assert.ok(block.includes("await db.prepare("));
  });

  it("accepts the production domain only when this Worker receives an HTTPS request for it", () => {
    assert.ok(route.includes("url.protocol === 'https:'"));
    assert.ok(route.includes("'verifyplus.com.ng', 'www.verifyplus.com.ng'"));
    assert.ok(route.includes("productionDomainConfirmed"));
  });

});
