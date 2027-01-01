import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildZainverifyPayload,
  buildZainverifyStatusPayload,
  getZainverifyMapping,
  isZainverifyProvider,
  requiresBvnAccessAuthorization,
  zainverifyStatusPath,
  ZAINVERIFY_INSTANT_LOOKUP_SERVICES,
} from '../cloudflare/zainverifyAdapter.ts';

describe('Zainverify adapter', () => {
  test('recognizes provider without case sensitivity', () => {
    expect(isZainverifyProvider('Zainverify')).toBe(true);
    expect(isZainverifyProvider('RetiredProvider')).toBe(false);
  });

  test('keeps the BVN bank-account instant lookup behind the BVN authorization gate', () => {
    expect(requiresBvnAccessAuthorization('bvn_verify')).toBe(true);
    expect(requiresBvnAccessAuthorization('zv_lookup_bvn_bank_verify')).toBe(true);
    expect(requiresBvnAccessAuthorization('zv_lookup_bank_account')).toBe(false);
  });

  test('keeps manual NIN Validation entirely outside the Zainverify adapter', () => {
    expect(getZainverifyMapping('nin_validation')).toBeNull();
    expect(buildZainverifyPayload({
      serviceCode: 'nin_validation', operation: 'nin.validation', fields: { nin: '00000000000' }, apiKey: 'test-key',
    })).toBeNull();
    expect(zainverifyStatusPath('nin_validation')).toBeNull();
  });

  test('selects NIN slip endpoint by slip type', () => {
    expect(getZainverifyMapping('nin_verify', 'regular', 'nin')?.path).toBe('/api/verification/nin_regular_slip.php');
    expect(getZainverifyMapping('nin_verify', 'premium', 'nin')?.path).toBe('/api/verification/nin_by_nin.php');
  });

  test('maps every supported NIN slip type and applies the common submission response window', () => {
    const slipEndpoints = {
      regular: '/api/verification/nin_regular_slip.php',
      premium: '/api/verification/nin_by_nin.php',
      standard: '/api/verification/nin_standard_slip.php',
      vnin: '/api/verification/vnin_slip.php',
      basic: '/api/verification/nin_basic_slip.php',
    } as const;
    for (const [slipType, endpoint] of Object.entries(slipEndpoints)) {
      expect(getZainverifyMapping('nin_verify', slipType, 'nin')?.path).toBe(endpoint);
    }
    const phoneSlipEndpoints = {
      regular: '/api/verification/nin_by_phone_regular.php',
      premium: '/api/verification/nin_by_phone_premium.php',
      standard: '/api/verification/nin_by_phone_standard.php',
    } as const;
    for (const [slipType, endpoint] of Object.entries(phoneSlipEndpoints)) {
      expect(getZainverifyMapping('nin_verify', slipType, 'phone')?.path).toBe(endpoint);
    }
    const routePath = fileURLToPath(new URL('../cloudflare/d1VerificationRoutes.ts', import.meta.url));
    const route = readFileSync(routePath, 'utf8');
    expect(route).toContain('const timeoutMs = Math.max(3000, Math.min(90000, Number(config.timeout_ms) || 90000))');
    expect(route).toContain('const zainMapping = getZainverifyMapping(serviceCode, slipType || \'regular\', verificationMethod || \'nin\')');
  });

  test('selects phone and BVN slip endpoints', () => {
    expect(getZainverifyMapping('nin_verify', 'standard', 'phone')?.path).toBe('/api/verification/nin_by_phone_standard.php');
    expect(getZainverifyMapping('bvn_verify', 'premium')?.path).toBe('/api/verification/bvn_premium_slip.php');
    expect(getZainverifyMapping('bvn_verify', 'regular')?.path).toBe('/api/verification/bvn_full_details_slip.php');
    expect(getZainverifyMapping('bvn_verify')?.path).toBe('/api/verification/bvn_full_details_slip.php');
    expect(buildZainverifyPayload({
      serviceCode: 'bvn_verify', operation: 'bvn.verify', fields: { bvn: '12345678901' },
      slipType: 'premium', apiKey: 'test-key',
    })).toEqual({ api_key: 'test-key', bvn: '12345678901' });
  });

  test('sends phone lookup number in the documented nin field', () => {
    expect(buildZainverifyPayload({
      serviceCode: 'nin_verify', operation: 'nin.verify', fields: { phone: '08012345678' },
      verificationMethod: 'phone', apiKey: 'test-key',
    })).toEqual({ api_key: 'test-key', nin: '08012345678' });
  });

  test('formats demographic lookup names and date as DD-MM-YYYY', () => {
    expect(buildZainverifyPayload({
      serviceCode: 'nin_verify', operation: 'nin.verify',
      fields: { firstName: 'Ada', lastName: 'Okafor', dateOfBirth: '1990-05-14', gender: 'FEMALE' },
      verificationMethod: 'demographic', apiKey: 'test-key',
    })).toEqual({ api_key: 'test-key', firstname: 'Ada', lastname: 'Okafor', dob: '14-05-1990', gender: 'FEMALE' });
  });

  test('uses tracking_id for personalisation and trackingID for IPE', () => {
    expect(buildZainverifyPayload({
      serviceCode: 'nin_personalisation', operation: 'nin.personalisation',
      fields: { trackingId: 'ABC123456789XYZ' }, apiKey: 'test-key',
    })).toEqual({ api_key: 'test-key', tracking_id: 'ABC123456789XYZ' });
    expect(buildZainverifyPayload({
      serviceCode: 'ipe_clearance', operation: 'ipe.clearance',
      fields: { trackingId: 'IPE123456' }, apiKey: 'test-key',
    })).toEqual({ api_key: 'test-key', trackingID: 'IPE123456' });
    expect(buildZainverifyPayload({
      serviceCode: 'ipe_modification_clearance', operation: 'ipe.modification',
      fields: { trackingId: 'IPEMOD123456' }, apiKey: 'test-key',
    })).toEqual({ api_key: 'test-key', trackingID: 'IPEMOD123456' });
  });

  test('maps existing CAC Basic through lookup.php', () => {
    expect(getZainverifyMapping('cac_verify')?.path).toBe('/api/verification/lookup.php');
    expect(buildZainverifyPayload({
      serviceCode: 'cac_verify', operation: 'cac.verify',
      fields: { rcNumber: 'RC1234567', companyType: 'bn' }, apiKey: 'test-key',
    })).toEqual({ api_key: 'test-key', service: 'cac_basic', rc_number: '1234567', company_type: 'BN' });
  });

  test('formats dynamically imported lookup services', () => {
    expect(getZainverifyMapping('zv_lookup_tin')?.path).toBe('/api/verification/lookup.php');
    expect(buildZainverifyPayload({
      serviceCode: 'zv_lookup_tin', operation: 'zainverify.lookup.tin',
      fields: { number: '12345678-0001' }, apiKey: 'test-key',
    })).toEqual({ api_key: 'test-key', service: 'tin', number: '12345678-0001' });
  });

  test('maps every one of the 20 published instant lookup services and filters unknown fields', () => {
    expect(ZAINVERIFY_INSTANT_LOOKUP_SERVICES).toHaveLength(20);
    const cases: Array<{ code: string; fields: Record<string, string> }> = [
      { code: 'tin', fields: { number: '12345678-0001' } },
      { code: 'tin_by_nin', fields: { number: '12345678901' } },
      { code: 'tin_by_phone', fields: { number: '08012345678' } },
      { code: 'tin_by_cac', fields: { number: '1234567' } },
      { code: 'tcc', fields: { tcc_number: '12345678', tin_or_firs_id: 'TIN-12345' } },
      { code: 'business_tax', fields: { tax_number: '1234567890' } },
      { code: 'cac_basic', fields: { rcNumber: 'RC1234567', companyType: 'rc' } },
      { code: 'cac_advance', fields: { rc_number: '1234567', company_type: 'RC' } },
      { code: 'cac_premium', fields: { rc_number: '1234567', company_type: 'BN' } },
      { code: 'scuml', fields: { company_number: 'SCUML123' } },
      { code: 'voters_card', fields: { number: '90F5B1E5D5295522847', first_name: 'Ada', last_name: 'Okafor', dob: '1990-05-14', state: 'FCT - Abuja', lga: 'AMAC' } },
      { code: 'drivers_license', fields: { number: 'ABC12345AA11', first_name: 'Ada', last_name: 'Okafor' } },
      { code: 'passport', fields: { number: 'A12345678', nin: '12345678901', dob: '1990-05-14' } },
      { code: 'plate_number', fields: { vehicle_number: 'ABC123DE' } },
      { code: 'plate_advance', fields: { vehicle_number: 'ABC123DE' } },
      { code: 'vin_chassis', fields: { vin: '1HGCM82633A004352' } },
      { code: 'bank_account', fields: { number: '0123456789', bank_code: '058' } },
      { code: 'bank_account_match', fields: { number: '0123456789', bank_code: '058', customer_name: 'Ada Okafor' } },
      { code: 'bvn_bank_verify', fields: { bvn: '22123456789', bankCode: '000013', bankAccount: '0123456789' } },
      { code: 'meter_address', fields: { meter_number: '123456789012', electricity_company: 'AEDC' } },
    ];
    expect(cases.map((item) => item.code)).toEqual([...ZAINVERIFY_INSTANT_LOOKUP_SERVICES]);
    for (const item of cases) {
      const serviceCode = item.code === 'cac_basic' ? 'cac_verify' : `zv_lookup_${item.code}`;
      expect(getZainverifyMapping(serviceCode)?.path).toBe('/api/verification/lookup.php');
      const payload = buildZainverifyPayload({
        serviceCode, operation: `zainverify.lookup.${item.code}`,
        fields: { ...item.fields, internalSecret: 'must-not-be-forwarded' }, apiKey: 'test-key',
      });
      expect(payload).toEqual({ api_key: 'test-key', service: item.code, ...(
        item.code === 'cac_basic'
          ? { rc_number: '1234567', company_type: 'RC' }
          : item.fields
      ) });
      expect(payload).not.toHaveProperty('internalSecret');
    }
  });

  test('keeps the 20-service provider lookup catalogue out of the public homepage', () => {
    const landingPath = fileURLToPath(new URL('../src/pages/LandingPage.tsx', import.meta.url));
    const landing = readFileSync(landingPath, 'utf8');
    expect(landing).not.toContain('Advanced Verification');
    expect(landing).not.toContain('advanced-verification');
    expect(landing).not.toContain('All 20 instant lookup services');
    expect(landing).not.toContain('INSTANT_LOOKUP_GROUPS');
    expect(landing).not.toContain('TIN & Tax');
    expect(landing).not.toContain('CAC Company Checks');
    // Provider mappings and Admin API Management metadata remain available internally;
    // this customer-facing removal must not delete the provider adapter itself.
    expect(ZAINVERIFY_INSTANT_LOOKUP_SERVICES).toHaveLength(20);
  });

  test('restores the saved provider catalogue in Admin API Management and displays field metadata', () => {
    const adminPath = fileURLToPath(new URL('../src/pages/AdminConsole.tsx', import.meta.url));
    const admin = readFileSync(adminPath, 'utf8');
    expect(admin).toContain('__zainverify_catalog');
    for (const code of ZAINVERIFY_INSTANT_LOOKUP_SERVICES) {
      expect(admin).toContain(`service: '${code}'`);
    }
    expect(admin).toContain('setZainverifyCatalog(Array.isArray(savedCatalog?.services) ? savedCatalog.services : [])');
    expect(admin).toContain('item.fields.map((field)');
    expect(admin).toContain('field.options?.length');
    expect(admin).toContain('Provider available');
    expect(admin).toContain('Provider unavailable');
  });

  test('rejects unknown instant lookup codes and incomplete required fields', () => {
    expect(getZainverifyMapping('zv_lookup_fake_service')).toBeNull();
    expect(buildZainverifyPayload({
      serviceCode: 'zv_lookup_meter_address', operation: 'zainverify.lookup.meter_address',
      fields: { meter_number: '123456' }, apiKey: 'test-key',
    })).toBeNull();
  });

  test('builds service-specific async status payloads', () => {
    expect(buildZainverifyStatusPayload('ipe_clearance', 'test-key', 'IPE123456'))
      .toEqual({ api_key: 'test-key', trackingID: 'IPE123456' });
    expect(buildZainverifyStatusPayload('nin_personalisation', 'test-key', 'pzn123'))
      .toEqual({ api_key: 'test-key', transaction_id: 'pzn123' });
  });

  test('keeps async status endpoints mapped to their service', () => {
    expect(zainverifyStatusPath('ipe_clearance')).toBe('/api/verification/ipe_status.php');
    expect(zainverifyStatusPath('ipe_modification_clearance')).toBe('/api/verification/ipe_modification_status.php');
    expect(zainverifyStatusPath('nin_personalisation')).toBe('/api/verification/personalization_status.php');
  });
  test('keeps retired-provider references out of every active source and Worker module', () => {
    const collect = (directory: string): string[] => readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) return collect(path);
      return /\.(?:ts|tsx|js|jsx|sql)$/i.test(entry.name) ? [path] : [];
    });
    for (const root of ['../src', '../cloudflare']) {
      const directory = fileURLToPath(new URL(root, import.meta.url));
      for (const path of collect(directory)) {
        if (readFileSync(path, 'utf8').toLowerCase().includes(['hub', 'bu'].join(''))) throw new Error('Retired provider reference remains in active source: ' + path);
      }
    }
  });

});
