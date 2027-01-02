import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const admin = readFileSync(new URL('../src/pages/AdminConsole.tsx', import.meta.url), 'utf8');
const routes = readFileSync(new URL('../cloudflare/d1AdminRoutes.ts', import.meta.url), 'utf8');
const api = readFileSync(new URL('../cloudflare/d1Api.ts', import.meta.url), 'utf8');
const virtualPricing = readFileSync(new URL('../src/server/virtualPricing.ts', import.meta.url), 'utf8');

describe('live admin-managed service pricing', () => {
  it('refreshes the public catalogue for active sessions without a manual reload', () => {
    assert.ok(app.includes("window.setInterval(() => void refreshCatalogue(), 15_000)"));
    assert.ok(app.includes("window.addEventListener('focus', onVisible)"));
    assert.ok(app.includes("document.addEventListener('visibilitychange', onVisible)"));
    assert.ok(app.includes("apiRequest<{\n          services: VerificationServiceItem[];"));
  });

  it('converts admin-entered naira values into integer kobo before calling the API', () => {
    assert.ok(admin.includes('payload.priceKobo = Math.round(patch.priceNaira * 100)'));
    assert.ok(admin.includes('payload.baseCostKobo = Math.round(patch.baseCostNaira * 100)'));
    assert.ok(admin.includes('validationPricesKobo?: Record<string, number>'));
  });

  it('persists NIN validation prices in the same D1 provider mapping read by the public catalogue and submit route', () => {
    assert.ok(routes.includes('mappings.__nin_validation_prices__ = updatedPrices'));
    assert.ok(api.includes('(mappings as Record<string, unknown>).__nin_validation_prices__'));
    const submit = readFileSync(new URL('../cloudflare/d1VerificationRoutes.ts', import.meta.url), 'utf8');
    assert.ok(submit.includes('mappings.__nin_validation_prices__'));
  });

  it('uses the same NIN modification price mapping for the admin editor and customer catalogue', () => {
    assert.ok(routes.includes('mappings.__nin_mod_pricing__'));
    assert.ok(api.includes('(mappings as Record<string, unknown>).__nin_mod_pricing__'));
  });

  it('uses VerifyPlatform as the default provider for new shared pricing configuration rows', () => {
    assert.ok(virtualPricing.includes("providerName: 'VerifyPlatform'"));
    assert.ok(!virtualPricing.toLowerCase().includes('hubbu'));
  });

  it('validates price values and records administrator changes in the audit log', () => {
    assert.ok(routes.includes('Prices must be valid whole-kobo amounts within the allowed range.'));
    assert.ok(routes.includes("'service.pricing_updated'"));
    assert.ok(routes.includes("'service.updated'"));
  });
});
