import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../cloudflare/d1MegadataRoutes.ts", import.meta.url), "utf8");

describe("native D1 Megadata4u admin configuration", () => {
  it("loads the live catalog and sanitizes provider history", () => {
    assert.ok(route.includes("path === '/api/admin/megadata4u/catalog'"));
    assert.ok(route.includes("path === '/api/admin/megadata4u/history'"));
    assert.ok(route.includes("safeMegadataRows"));
    assert.ok(route.includes("redirect:'manual'"));
  });

  it("persists virtual pricing overrides in the reserved D1 configuration key", () => {
    assert.ok(route.includes("path === '/api/admin/megadata4u/pricing'"));
    assert.ok(route.includes("mappings.__virtual_purchase_pricing__=pricing"));
    assert.ok(route.includes("virtual_purchases_pricing_updated"));
    assert.ok(route.includes("dataPlanOverrides"));
  });

  it("persists low-balance alert configuration without exposing provider credentials", () => {
    assert.ok(route.includes("path === '/api/admin/megadata4u/low-balance-alert'"));
    assert.ok(route.includes("mappings.__low_balance_alert__=config"));
    assert.ok(route.includes("provider_low_balance_alert_updated"));
    assert.ok(!route.includes("MEGADATA4U_API_TOKEN +"));
  });

  it("fails closed when the provider token is absent or its base URL is not the approved host", () => {
    assert.ok(route.includes("Megadata4u API token is not configured"));
    assert.ok(route.includes("host.endsWith('.megadata4u.com')"));
    assert.ok(route.includes("redirect:'manual'"));
  });

  it("exposes a read-only account connection test without enabling purchases", () => {
    const start = route.indexOf("if (method === 'POST' && path === '/api/admin/megadata4u/test-connection')");
    const end = route.indexOf("// Customer VTU order history directly from D1", start);
    const handler = route.slice(start, end);
    assert.ok(handler.includes("method: 'GET'"));
    assert.ok(handler.includes("accountPath"));
    assert.ok(!handler.includes("ALLOW_PROVIDER_PROBES"));
    assert.ok(handler.includes("Provider connection check"));
  });

  it("creates a test notification and sends email only through configured Resend credentials", () => {
    assert.ok(route.includes("path === '/api/admin/megadata4u/low-balance-alert/test'"));
    assert.ok(route.includes("https://api.resend.com/emails"));
    assert.ok(route.includes("redirect:'manual'"));
    assert.ok(route.includes("Virtual Purchases Alert Test"));
    assert.ok(route.includes("provider_low_balance_alert_tested"));
  });


  it("redacts long numeric identifiers in provider history diagnostics", () => {
    assert.ok(route.includes("[redacted-number]"));
    assert.ok(route.includes("slice(0,180)"));
  });

});
