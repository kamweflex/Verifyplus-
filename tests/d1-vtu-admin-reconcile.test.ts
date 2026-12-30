import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const admin=readFileSync(new URL("../cloudflare/d1AdminRoutes.ts",import.meta.url),"utf8");
const vtu=readFileSync(new URL("../cloudflare/d1VtuRoutes.ts",import.meta.url),"utf8");
const ui=readFileSync(new URL("../src/components/Megadata4uOrdersPanel.tsx",import.meta.url),"utf8");
const consoleSource=readFileSync(new URL("../src/pages/AdminConsole.tsx",import.meta.url),"utf8");

describe("native D1 pending Virtual Purchase reconciliation",()=>{
  it("protects order history and resolution with finance permission",()=>{
    assert.ok(admin.includes("const isVtuOrders = path === '/api/admin/megadata4u/orders'"));
    assert.ok(admin.includes("isVtuOrders ? 'finance:manage'"));
    assert.ok(admin.includes("path==='\/api\/admin\/megadata4u\/orders'"));
  });
  it("lists only bounded order metadata and never exposes encrypted purchase results",()=>{
    const start=admin.indexOf("if(method==='GET'&&path==='/api/admin/megadata4u/orders')");
    const end=admin.indexOf("const vtuResolveMatch",start);
    const block=admin.slice(start,end);
    assert.ok(block.includes("LIMIT 100"));
    assert.ok(block.includes("for(const key of ['provider'"));
    assert.ok(!block.includes("sensitiveResultEncrypted"));
    assert.ok(block.includes("(?='all' OR wt.status=?)"));
  });
  it("resolves only pending orders with a documented provider check and no provider resubmission",()=>{
    const start=admin.indexOf("const vtuResolveMatch");
    const end=admin.indexOf("if(method==='GET'&&path==='/api/admin/megadata4u/history')",start);
    const block=admin.slice(start,end);
    assert.ok(block.includes("reason.length<8||reason.length>200"));
    assert.ok(block.includes("Only pending Virtual Purchase orders can be resolved"));
    assert.ok(block.includes("status='completed'"));
    assert.ok(block.includes("No additional wallet debit was made"));
    assert.ok(!block.includes("callProvider("));
  });
  it("refunds a confirmed failed pending order once using the original purchase idempotency key",()=>{
    const start=admin.indexOf("const vtuResolveMatch");
    const end=admin.indexOf("if(method==='GET'&&path==='/api/admin/megadata4u/history')",start);
    const block=admin.slice(start,end);
    assert.ok(block.includes("vtu-refund:'+debitKey.slice"));
    assert.ok(block.includes("AND balance_kobo=?"));
    assert.ok(block.includes("NOT EXISTS(SELECT 1 FROM wallet_transactions WHERE idempotency_key=?)"));
    assert.ok(block.includes("'refund','vtu_refund'"));
    assert.ok(block.includes("vtu_order.manually_refunded"));
  });
  it("exposes the pending-order workflow only to finance administrators",()=>{
    assert.ok(consoleSource.includes("label: 'VTU Orders', permission: 'finance:manage'"));
    assert.ok(ui.includes("Confirm delivered"));
    assert.ok(ui.includes("Refund failed order"));
    assert.ok(ui.includes("Check the order in the Megadata4u account"));
    assert.ok(ui.includes("provider account"));
  });
  it("encrypts prepaid electricity tokens before storing them and exposes them only through the owner's customer history",()=>{
    assert.ok(admin.includes("prepaidElectricity"));
    assert.ok(admin.includes("A provider-issued electricity token is required"));
    assert.ok(admin.includes("encryptSecretValue(JSON.stringify({token:providerToken})"));
    assert.ok(admin.includes("sensitiveResultEncrypted:encryptedToken"));
    assert.ok(vtu.includes("function publicMetadata"));
    assert.ok(vtu.includes("decryptSecretValue(encrypted,env.ENCRYPTION_KEY)"));
    assert.ok(ui.includes("Provider-issued electricity token"));
  });

  it("rate-limits administrator resolution attempts",()=>{
    assert.ok(admin.includes("vtu-order-resolution',10"));
    assert.ok(admin.includes("Too many Virtual Purchase order resolutions"));
  });

  it("bounds the administrator resolution request body before parsing",()=>{
    assert.ok(admin.includes("rawBody.length>16_384"));
    assert.ok(admin.includes("Virtual Purchase resolution payload is too large."));
  });

});
