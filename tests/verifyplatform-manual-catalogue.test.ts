import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

describe('VerifyPlatform manual catalogue sync contract', () => {
  test('allows the admin Sync Manual Services action to bypass the 24-hour cache', () => {
    const backend = readFileSync(new URL('../cloudflare/d1AdminRoutes.ts', import.meta.url), 'utf8');
    const ui = readFileSync(new URL('../src/pages/AdminConsole.tsx', import.meta.url), 'utf8');
    expect(backend).toContain("const forceRefresh = new URL(request.url).searchParams.get('refresh') === '1';");
    expect(backend).toContain('if (!forceRefresh && cached?.fetchedAt');
    expect(ui).toContain('/api/admin/api-config/verifyplatform-manual-service-list?refresh=1');
  });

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

  test('creates one disabled customer catalogue row per verified provider service type', () => {
    const admin = readFileSync(new URL('../cloudflare/d1AdminRoutes.ts', import.meta.url), 'utf8');
    const api = readFileSync(new URL('../cloudflare/d1Api.ts', import.meta.url), 'utf8');
    const submit = readFileSync(new URL('../cloudflare/d1VerificationRoutes.ts', import.meta.url), 'utf8');
    expect(admin).toContain("'vp_manual_' + item.service + '_' + item.type");
    expect(admin).toContain("is_enabled = 0");
    expect(admin).toContain("is_refundable=1,supports_status_check=1");
    expect(admin).toContain("UPDATE verification_services SET is_enabled = 0 WHERE code LIKE 'vp_manual_%'");
    expect(api).toContain("manualAvailable.has(code)");
    expect(submit).toContain("resolveVerifyPlatformManualCode(serviceCode)");
    expect(submit).toContain("selectedManual.available !== true");
  });

  test('preserves multi-file fields such as CAC director document arrays', () => {
    const source = readFileSync(new URL('../cloudflare/d1AdminRoutes.ts', import.meta.url), 'utf8');
    expect(source).toContain("multiple: field.multiple === true || name.endsWith('[]')");
    expect(source).toContain("files: conditionalFiles.map(({ name, required, label, accept, multiple, conditionalOn }) => ({");
  });

  test('normalizes object, JSON-string, numeric-string and label-only service types without inventing prices', () => {
    const source = readFileSync(new URL('../cloudflare/d1AdminRoutes.ts', import.meta.url), 'utf8');
    expect(source).toContain('typeItem.price = scalar');
    expect(source).toContain('parseJsonSafe<Record<string, unknown>>(scalar, {})');
    expect(source).toContain('price: typeItem.price ?? priceMap[typeKey] ?? parentPriceMap[typeKey] ?? parentPrice');
    expect(source).toContain("available: typeof typeItem.available === 'boolean' ? typeItem.available");
    expect(source).toContain("typeof availabilityMap[typeKey] === 'boolean' ? availabilityMap[typeKey] : serviceItem.available === true");
    expect(source).toContain("nested.scalarValue !== undefined ? '=' + nested.scalarValue : ''");
    expect(source).toContain(String.raw`/^\d+(?:\.\d{1,2})?$/.test(scalar)`);
    expect(source).toContain('manual type metadata:');
    expect(source).toContain("safeMeta('price')");
  });
  test('keeps every provider manual type visible while separating provider availability from activation readiness', () => {
    const source = readFileSync(new URL('../cloudflare/d1AdminRoutes.ts', import.meta.url), 'utf8');
    expect(source).toContain('const importableManualTypes = normalized;');
    expect(source).toContain('priceKnown');
    expect(source).toContain('providerAvailable');
    expect(source).toContain('is_enabled=0');
    expect(source).toContain("available: providerAvailable && (priceKnown || Object.keys(optionPrices).length > 0) &&");
    expect(source).toContain("!requiresConditionalAttestationFee || hasConditionalAttestationFee");
    expect(source).toContain("const providerAvailableCount = normalized.filter((item) => item.providerAvailable).length;");
    expect(source).toContain("const pricedCount = normalized.filter((item) => item.priceKnown || Object.keys(item.optionPrices).length > 0).length;");
    expect(source).toContain("const readyCount = normalized.filter((item) => item.available).length;");
    expect(source).toContain("${providerAvailableCount} provider-available");
    expect(source).toContain("${pricedCount} with confirmed prices");
    expect(source).toContain("${readyCount} with complete catalogue data");
  });

  test('renders safe VerifyPlatform price object property names in the admin sync result', () => {
    const ui = readFileSync(new URL('../src/pages/AdminConsole.tsx', import.meta.url), 'utf8');
    expect(ui).toContain('priceDiagnostics?:');
    expect(ui).toContain("sample.shape === 'object'");
    expect(ui).toContain('sample.keys?.join');
    expect(ui).toContain('renderProperties(sample.properties)');
    expect(ui).toContain('property.shape');
    expect(ui).toContain('property.childKeys?.join');
    expect(ui).toContain('nested ? ` {${nested}}` :');
    expect(ui).toContain('Price object properties (names only):');
    expect(ui).not.toContain('sample.price');
  });

  test('reports safe price-field shapes on successful catalogue syncs', () => {
    const source = readFileSync(new URL('../cloudflare/d1AdminRoutes.ts', import.meta.url), 'utf8');
    expect(source).toContain('const priceShapeCounts = { missing: 0, number: 0, string: 0, object: 0, array: 0, boolean: 0, other: 0 };');
    expect(source).toContain('priceShapeCounts[priceShape as keyof typeof priceShapeCounts]++');
    expect(source).toContain('priceDiagnostics: { shapes: priceShapeCounts, samples: priceShapeSamples }');
    expect(source).toContain('Price field shapes: missing');
    expect(source).toContain("Object.keys(objectValue).slice(0, 20).map(safeKey)");
    expect(source).toContain('const describeShape = (value: unknown, depth: number)');
    expect(source).toContain('describeShape(objectValue, 3)');
    expect(source).toContain('Object.keys(child as Record<string, unknown>).slice(0, 20).map(safeKey)');
    expect(source).toContain("shape: Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value");
  });

  test('accepts safe numeric and formatted NGN price strings without inventing missing prices', () => {
    const source = readFileSync(new URL('../cloudflare/d1AdminRoutes.ts', import.meta.url), 'utf8');
    expect(source).toContain("const parseProviderPrice = (value: unknown): number | null =>");
    expect(source).toContain("const parsed = typeof text === 'number' ? text");
    expect(source).toContain('const normalizedPrice = priceKnown ? Number(price) : 0;');
    expect(source).toContain('Provider price is not currently supplied; pricing review required.');
  });

  test('retains numeric option-price maps and refuses ambiguous or missing option selections', () => {
    const admin = readFileSync(new URL('../cloudflare/d1AdminRoutes.ts', import.meta.url), 'utf8');
    const submit = readFileSync(new URL('../cloudflare/d1VerificationRoutes.ts', import.meta.url), 'utf8');
    const ui = readFileSync(new URL('../src/pages/AdminConsole.tsx', import.meta.url), 'utf8');
    expect(admin).toContain('const optionPrices: Record<string, number> = {};');
    expect(admin).toContain('const nestedOptions = priceObject?.options && typeof priceObject.options === \'object\'');
    expect(admin).toContain('const rawOptionPrices = nestedOptions');
    expect(admin).toContain('const price = parseProviderPrice(priceObject ? nestedAmount : rawPrice);');
    expect(admin).toContain('item.options && typeof item.options === \'object\'');
    expect(admin).toContain('price: normalizedPrice, priceKnown, optionPrices, conditionalPrices');
    expect(submit).toContain('optionPrices?: Record<string, number>');
    expect(submit).toContain('normalizeOptionKey(value)');
    expect(submit).toContain('matches.length === 1');
    expect(submit).toContain('MANUAL_OPTION_PRICE_REQUIRED');
    expect(ui).toContain('Provider option prices:');
    expect(ui).toContain('item.optionPrices');
  });

});

describe('VerifyPlatform manual customer form safety', () => {
  test('exposes provider-priced choices as dropdown options and exact kobo tariffs', () => {
    const admin = readFileSync(new URL('../cloudflare/d1AdminRoutes.ts', import.meta.url), 'utf8');
    const api = readFileSync(new URL('../cloudflare/d1Api.ts', import.meta.url), 'utf8');
    const types = readFileSync(new URL('../src/lib/types.ts', import.meta.url), 'utf8');
    const portal = readFileSync(new URL('../src/pages/CustomerPortal.tsx', import.meta.url), 'utf8');
    expect(admin).toContain("item.service === 'nin_modification' && item.type === 'dob_above5' ? 'age_range'");
    expect(admin).toContain("item.service === 'bvn_modification' ? 'enrollment_type'");
    expect(admin).toContain("item.service === 'bvn_licence' && item.type === 'licence' ? 'wallet_type'");
    expect(admin).toContain("field.name === optionFieldName ? Object.keys(item.optionPrices)");
    expect(api).toContain('optionPricesKobo');
    expect(api).toContain('Math.round(Number(price) * 100)');
    expect(types).toContain('optionPricesKobo?: Record<string, number>');
    expect(portal).toContain('selectedServicePriceKobo');
    expect(portal).toContain("'Select a priced option'");
  });

  test('prices and validates conditional attestation workflows for both DOB services', () => {
    const admin = readFileSync(new URL('../cloudflare/d1AdminRoutes.ts', import.meta.url), 'utf8');
    const api = readFileSync(new URL('../cloudflare/d1Api.ts', import.meta.url), 'utf8');
    const portal = readFileSync(new URL('../src/pages/CustomerPortal.tsx', import.meta.url), 'utf8');
    const submit = readFileSync(new URL('../cloudflare/d1VerificationRoutes.ts', import.meta.url), 'utf8');
    const adminUi = readFileSync(new URL('../src/pages/AdminConsole.tsx', import.meta.url), 'utf8');
    expect(admin).toContain("const extraObject = (priceObject?.extra ?? item.extra)");
    expect(admin).toContain("service === 'nin_modification' || service === 'modification_after_delinking'");
    expect(admin).toContain("conditionalPrices: Record<string, Record<string, number>>");
    expect(admin).toContain('requiresConditionalAttestationFee');
    expect(admin).toContain('!requiresConditionalAttestationFee || hasConditionalAttestationFee');
    expect(admin).toContain("conditionalOn: { field: 'has_attestation', value: 'NO' }");
    expect(admin).toContain("value: 'YES' }");
    expect(api).toContain('conditionalPricesKobo');
    expect(portal).toContain('selectedService.conditionalPricesKobo');
    expect(portal).toContain('field.conditionalOn');
    expect(submit).toContain('manualConditionActive(field.conditionalOn)');
    expect(submit).toContain('conditionalSurchargeNaira');
    expect(adminUi).toContain('Conditional provider fees:');
  });

  test('rejects missing required manual fields and files before making a provider request', () => {
    const source = readFileSync(new URL('../cloudflare/d1VerificationRoutes.ts', import.meta.url), 'utf8');
    const guard = source.indexOf('const missingFields = (selectedManual.fields || [])');
    const request = source.indexOf('response = await (deps.providerFetch ?? fetch)', guard);
    expect(guard).toBeGreaterThan(0);
    expect(request).toBeGreaterThan(guard);
    expect(source).toContain('MANUAL_REQUIRED_FIELDS_MISSING');
    expect(source).toContain('MANUAL_REQUIRED_FILES_MISSING');
    expect(source).toContain('fileSpec && value.trim() && dataUrls.length === 0');
    expect(source).toContain('A document field must contain a valid file upload, not text.');
  });
});
