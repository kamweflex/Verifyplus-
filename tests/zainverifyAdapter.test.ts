import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildZainverifyPayload,
  buildZainverifyStatusPayload,
  getZainverifyMapping,
  isZainverifyProvider,
  zainverifyStatusPath,
} from '../cloudflare/zainverifyAdapter.ts';

describe('Zainverify adapter', () => {
  test('recognizes provider without case sensitivity', () => {
    expect(isZainverifyProvider('Zainverify')).toBe(true);
    expect(isZainverifyProvider('RetiredProvider')).toBe(false);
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
