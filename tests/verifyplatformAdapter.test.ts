import { describe, expect, test } from 'bun:test';
import {
  buildVerifyPlatformRequest,
  buildVerifyPlatformStatusPayload,
  isVerifyPlatformProvider,
  verifyPlatformMapping,
  verifyPlatformStatusMapping,
  VERIFYPLATFORM_LOOKUP_SERVICES,
} from '../cloudflare/verifyplatformAdapter.ts';

describe('VerifyPlatform adapter foundation', () => {
  test('recognizes only VerifyPlatform as the selected provider', () => {
    expect(isVerifyPlatformProvider('VerifyPlatform')).toBe(true);
    expect(isVerifyPlatformProvider('verifyplatform')).toBe(true);
    expect(isVerifyPlatformProvider('LegacyProvider')).toBe(false);
  });

  test('maps the documented NIN slip variants and phone endpoints', () => {
    expect(verifyPlatformMapping('nin_verify', 'premium', 'nin')?.path).toBe('/api/verification/nin_by_nin.php');
    expect(verifyPlatformMapping('nin_verify', 'standard', 'nin')?.path).toBe('/api/verification/nin_standard_slip.php');
    expect(verifyPlatformMapping('nin_verify', 'regular', 'nin')?.path).toBe('/api/verification/nin_regular_slip.php');
    expect(verifyPlatformMapping('nin_verify', 'basic', 'nin')?.path).toBe('/api/verification/nin_basic_slip.php');
    expect(verifyPlatformMapping('nin_verify', 'vnin', 'nin')?.path).toBe('/api/verification/vnin_slip.php');
    expect(verifyPlatformMapping('nin_verify', 'premium', 'phone')?.path).toBe('/api/verification/nin_by_phone_premium.php');
    expect(verifyPlatformMapping('nin_verify', 'standard', 'phone')?.path).toBe('/api/verification/nin_by_phone_standard.php');
    expect(verifyPlatformMapping('nin_verify', 'regular', 'phone')?.path).toBe('/api/verification/nin_by_phone_regular.php');
    expect(verifyPlatformMapping('nin_verify', 'basic', 'phone')).toBeNull();
  });

  test('builds body-key authentication for NIN and BVN slip lookups', () => {
    expect(buildVerifyPlatformRequest({
      serviceCode: 'nin_verify', fields: { nin: '12345678901' }, apiKey: 'secret',
      slipType: 'premium', verificationMethod: 'nin',
    })).toMatchObject({ path: '/api/verification/nin_by_nin.php', body: { api_key: 'secret', nin: '12345678901' }, contentType: 'json' });
    expect(buildVerifyPlatformRequest({
      serviceCode: 'bvn_verify', fields: { bvn: '12345678901' }, apiKey: 'secret', slipType: 'standard',
    })).toMatchObject({ path: '/api/verification/bvn_full_details_slip.php', body: { api_key: 'secret', bvn: '12345678901' } });
  });

  test('builds phone and demographic NIN payloads in provider field formats', () => {
    expect(buildVerifyPlatformRequest({
      serviceCode: 'nin_verify', fields: { phone: '08012345678' }, apiKey: 'secret', slipType: 'premium', verificationMethod: 'phone',
    })?.body).toEqual({ api_key: 'secret', nin: '08012345678' });
    expect(buildVerifyPlatformRequest({
      serviceCode: 'nin_verify', fields: { firstName: 'Ada', lastName: 'Okafor', dateOfBirth: '1990-05-14', gender: 'female' },
      apiKey: 'secret', slipType: 'premium', verificationMethod: 'demographic',
    })?.body).toEqual({ api_key: 'secret', firstname: 'Ada', lastname: 'Okafor', dob: '14-05-1990', gender: 'FEMALE' });
  });

  test('maps asynchronous services and status request identifiers', () => {
    expect(verifyPlatformMapping('ipe_clearance')?.path).toBe('/api/verification/ipe.php');
    expect(verifyPlatformMapping('ipe_modification_clearance')?.path).toBe('/api/verification/ipe_modification.php');
    expect(verifyPlatformMapping('nin_validation')?.path).toBe('/api/verification/validation.php');
    expect(verifyPlatformMapping('nin_personalisation')?.path).toBe('/api/verification/personalization.php');
    expect(verifyPlatformMapping('bvn_retrieval')?.path).toBe('/api/verification/bvn_retrieval.php');
    expect(verifyPlatformStatusMapping('ipe_clearance')?.referenceField).toBe('trackingID');
    expect(buildVerifyPlatformStatusPayload('nin_personalisation', 'secret', 'pzn-1')).toEqual({ api_key: 'secret', transaction_id: 'pzn-1' });
    expect(buildVerifyPlatformStatusPayload('ipe_clearance', 'secret', 'IPE-1')).toEqual({ api_key: 'secret', trackingID: 'IPE-1' });
  });

  test('manual NIN and BVN modification use bearer form-data contract', () => {
    const nin = buildVerifyPlatformRequest({
      serviceCode: 'nin_modification', fields: { modificationType: 'name', nin: '12345678901', first_name: 'Ada' },
      apiKey: 'secret', reference: 'VP-ORDER-1',
    });
    expect(nin).toMatchObject({
      path: '/api/verification/nin_modification.php', contentType: 'form',
      headers: { Authorization: 'Bearer secret' },
      body: { type: 'name', nin: '12345678901', first_name: 'Ada', reference: 'VP-ORDER-1' },
    });
    expect(buildVerifyPlatformRequest({
      serviceCode: 'bvn_modification', fields: { modificationType: 'phone', bvn: '12345678901', enrollment_type: 'AGENCY' },
      apiKey: 'secret', reference: 'VP-ORDER-2',
    })?.headers.Authorization).toBe('Bearer secret');
  });

  test('only allows the published instant lookup service identifiers', () => {
    expect(VERIFYPLATFORM_LOOKUP_SERVICES).toHaveLength(20);
    expect(verifyPlatformMapping('vp_lookup_cac_basic')?.path).toBe('/api/verification/lookup.php');
    expect(verifyPlatformMapping('vp_lookup_unknown')).toBeNull();
    expect(buildVerifyPlatformRequest({
      serviceCode: 'vp_lookup_cac_basic', fields: { rc_number: '1234567', company_type: 'RC', injected: 'secret' },
      apiKey: 'secret',
    })?.body).toEqual({ api_key: 'secret', service: 'cac_basic', rc_number: '1234567', company_type: 'RC' });
  });
  test('maps all eight manual work-order services and their Bearer-authenticated status checks', () => {
    const services = ['nin_modification','bvn_modification','cac_registration','nin_attestation','bvn_licence','self_service_modification','modification_after_delinking','bvn_crm'];
    for (const service of services) {
      expect(verifyPlatformMapping(service)?.path).toBe('/api/verification/' + service + '.php');
      expect(verifyPlatformStatusMapping(service)).toEqual({ path: '/api/verification/request_status.php', referenceField: 'reference' });
      expect(buildVerifyPlatformStatusPayload(service, 'secret', 'VP-ORDER-123')).toEqual({ reference: 'VP-ORDER-123' });
    }
    expect(services).toHaveLength(8);
  });

  test('resolves imported service-type codes to the exact provider endpoint and status route', () => {
    expect(verifyPlatformMapping('vp_manual_nin_modification_dob')?.path).toBe('/api/verification/nin_modification.php');
    expect(verifyPlatformMapping('vp_manual_cac_registration_business')?.path).toBe('/api/verification/cac_registration.php');
    expect(verifyPlatformStatusMapping('vp_manual_bvn_crm_crm')?.path).toBe('/api/verification/request_status.php');
    expect(buildVerifyPlatformStatusPayload('vp_manual_bvn_crm_crm', 'secret', 'VP-ORDER-TYPE')).toEqual({ reference: 'VP-ORDER-TYPE' });
    const request = buildVerifyPlatformRequest({
      serviceCode: 'vp_manual_nin_modification_dob',
      fields: { nin: '12345678901', old_dob: '1990-01-01', new_dob: '1991-01-01' },
      apiKey: 'secret', reference: 'VP-ORDER-TYPE',
    });
    expect(request?.body).toMatchObject({ type: 'dob', reference: 'VP-ORDER-TYPE', nin: '12345678901' });
  });

  test('preserves blank manual form fields and sends unique references as multipart form data', () => {
    const request = buildVerifyPlatformRequest({
      serviceCode: 'bvn_modification',
      fields: { type: 'name', bvn: '12345678901', nin: '', enrollment_type: 'AGENCY', first_name: 'Ada' },
      apiKey: 'secret',
      reference: 'VP-ORDER-9',
    });
    expect(request).toMatchObject({
      contentType: 'form',
      headers: { Authorization: 'Bearer secret' },
      body: { type: 'name', bvn: '12345678901', nin: '', enrollment_type: 'AGENCY', first_name: 'Ada', reference: 'VP-ORDER-9' },
    });
  });

});
