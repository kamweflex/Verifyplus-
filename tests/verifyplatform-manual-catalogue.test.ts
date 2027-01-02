import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

describe('VerifyPlatform manual catalogue sync contract', () => {
  test('uses the documented free services.php POST JSON api_key contract', () => {
    const source = readFileSync(new URL('../cloudflare/d1AdminRoutes.ts', import.meta.url), 'utf8');
    const start = source.indexOf("path === '/api/admin/api-config/verifyplatform-manual-service-list'");
    const end = source.indexOf('// GET /api/admin/api-config', start);
    const handler = source.slice(start, end);
    expect(handler).toContain("https://verifyplatform.com/api/verification/services.php");
    expect(handler).toContain("method: 'POST'");
    expect(handler).toContain("'Content-Type': 'application/json'");
    expect(handler).toContain('JSON.stringify({ api_key: apiKey })');
    expect(handler).not.toContain("Authorization: 'Bearer ' + apiKey");
  });

  test('normalizes object, JSON-string, numeric-string and label-only service types without inventing prices', () => {
    const source = readFileSync(new URL('../cloudflare/d1AdminRoutes.ts', import.meta.url), 'utf8');
    expect(source).toContain('typeItem.price = scalar');
    expect(source).toContain('parseJsonSafe<Record<string, unknown>>(scalar, {})');
    expect(source).toContain('price: typeItem.price ?? priceMap[typeKey] ?? serviceItem.price');
    expect(source).toContain('available: typeof typeItem.available === \'boolean\' ? typeItem.available : serviceItem.available === true');
    expect(source).toContain("nested.scalarValue !== undefined ? '=' + nested.scalarValue : ''");
  });
});
