import { describe, expect, test } from 'bun:test';
import {
  buildZainverifyPayload,
  getZainverifyMapping,
  isZainverifyProvider,
  zainverifyStatusPath,
} from '../cloudflare/zainverifyAdapter.ts';

describe('Zainverify adapter', () => {
  test('recognizes provider without case sensitivity', () => {
    expect(isZainverifyProvider('Zainverify')).toBe(true);
    expect(isZainverifyProvider('Hubbu')).toBe(false);
  });

  test('selects NIN slip endpoint by slip type', () => {
    expect(getZainverifyMapping('nin_verify', 'regular', 'nin')?.path)
      .toBe('/api/verification/nin_regular_slip.php');
    expect(getZainverifyMapping('nin_verify', 'premium', 'nin')?.path)
      .toBe('/api/verification/nin_by_nin.php');
  });

  test('selects phone and BVN slip endpoints', () => {
    expect(getZainverifyMapping('nin_verify', 'standard', 'phone')?.path)
      .toBe('/api/verification/nin_by_phone_standard.php');
    expect(getZainverifyMapping('bvn_verify', 'premium')?.path)
      .toBe('/api/verification/bvn_premium_slip.php');
  });

  test('sends phone lookup number in the documented nin field', () => {
    expect(buildZainverifyPayload({
      serviceCode: 'nin_verify',
      operation: 'nin.verify',
      fields: { phone: '08012345678' },
      verificationMethod: 'phone',
      apiKey: 'test-key',
    })).toEqual({ api_key: 'test-key', nin: '08012345678' });
  });

  test('uses tracking_id for personalisation and trackingID for IPE', () => {
    expect(buildZainverifyPayload({
      serviceCode: 'nin_personalisation',
      operation: 'nin.personalisation',
      fields: { trackingId: 'ABC123456789XYZ' },
      apiKey: 'test-key',
    })).toEqual({ api_key: 'test-key', tracking_id: 'ABC123456789XYZ' });
    expect(buildZainverifyPayload({
      serviceCode: 'ipe_clearance',
      operation: 'ipe.clearance',
      fields: { trackingId: 'IPE123456' },
      apiKey: 'test-key',
    })).toEqual({ api_key: 'test-key', trackingID: 'IPE123456' });
  });

  test('keeps async status endpoints mapped to their service', () => {
    expect(zainverifyStatusPath('ipe_clearance')).toBe('/api/verification/ipe_status.php');
    expect(zainverifyStatusPath('nin_personalisation')).toBe('/api/verification/personalization_status.php');
  });
});
