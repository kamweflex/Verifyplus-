import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { extractAuthorizedData } from '../cloudflare/d1VerificationRoutes.ts';
import { buildVerifyPlatformRequest, verifyPlatformMapping } from '../cloudflare/verifyplatformAdapter.ts';

const route = readFileSync(new URL('../cloudflare/d1VerificationRoutes.ts', import.meta.url), 'utf8');
const downloads = readFileSync(new URL('../cloudflare/d1MegadataRoutes.ts', import.meta.url), 'utf8');

describe('VerifyPlatform BVN official PDF handoff', () => {
  test.each([
    ['standard', '/api/verification/bvn_full_details_slip.php'],
    ['premium', '/api/verification/bvn_premium_slip.php'],
  ])('maps %s BVN slip to the documented endpoint', (slipType, endpoint) => {
    expect(verifyPlatformMapping('bvn_verify', slipType)?.path).toBe(endpoint);
    expect(buildVerifyPlatformRequest({
      serviceCode: 'bvn_verify', fields: { bvn: '12345678901' }, slipType, apiKey: 'fixture-key',
    })?.body).toEqual({ api_key: 'fixture-key', bvn: '12345678901' });
  });

  test('uses the VerifyPlatform provider readiness for BVN services without extra Worker variables', () => {
    const api = readFileSync(new URL('../cloudflare/d1Api.ts', import.meta.url), 'utf8');
    const verification = readFileSync(new URL('../cloudflare/d1VerificationRoutes.ts', import.meta.url), 'utf8');
    const developer = readFileSync(new URL('../cloudflare/d1DeveloperApiRoutes.ts', import.meta.url), 'utf8');
    expect(api).toContain("'nin_verify', 'bvn_verify', 'ipe_clearance'");
    expect(api).toContain('hasConfiguredCredentials && operationReady');
    expect(verification).toContain('buildVerifyPlatformRequest({ serviceCode');
    expect(verification).not.toContain('BVN_AUTHORIZATION_REQUIRED');
    expect(verification).not.toContain('BVN_ACCESS_AUTHORIZED');
    expect(developer).toContain('isProviderReady:hasCredentials&&Boolean(route)&&accountAvailable');
  });

  test('extracts the provider PDF and BVN identity fields from the documented response shape', () => {
    const pdf = Buffer.from('%PDF-1.4\\nVerifyPlus BVN fixture\\n', 'ascii').toString('base64');
    const result = extractAuthorizedData({
      status: 'success',
      response_code: '00',
      user_data: {
        bvn: '12345678901',
        first_name: 'Ada',
        last_name: 'Example',
        date_of_birth: '14-05-1990',
        gender: 'FEMALE',
      },
      pdf_base64: pdf,
    }, ['fullName', 'dateOfBirth', 'gender'], '12345678901');
    expect(result.pdfBase64).toBe(pdf);
    expect(result.fullName).toBe('Example Ada');
    expect(result.dateOfBirth).toBe('14-05-1990');
    expect(result.gender).toBe('FEMALE');
  });

  test('requires the official PDF for both NIN and BVN before wallet settlement', () => {
    expect(route).toContain("['nin_verify', 'bvn_verify'].includes(serviceCode)");
    const gate = route.indexOf("['nin_verify', 'bvn_verify'].includes(serviceCode)");
    const missingSlip = route.slice(gate, route.indexOf('const encrypted = encryptSecretValue(JSON.stringify({ ...authorizedData', gate));
    expect(missingSlip).toContain("status = 'needs_reconciliation'");
    expect(missingSlip).toContain('PROVIDER_SLIP_MISSING');
    expect(missingSlip).toContain('charged: false');
    expect(missingSlip).toContain('Your wallet has not been charged');
  });

  test('keeps customer/admin official slip access behind completed-request checks', () => {
    expect(downloads).toContain('WHERE vr.reference = ? AND vr.user_id = ? LIMIT 1');
    expect(downloads).toContain("user.admin.permissions.includes('verifications:read')");
    expect(downloads).toContain("if (String(row.status) !== 'succeeded')");
    expect(downloads).toContain("'Content-Type': 'application/pdf'");
  });
});
