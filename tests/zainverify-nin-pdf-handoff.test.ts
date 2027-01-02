import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { extractAuthorizedData } from '../cloudflare/d1VerificationRoutes.ts';

const route = readFileSync(new URL('../cloudflare/d1VerificationRoutes.ts', import.meta.url), 'utf8');
const downloads = readFileSync(new URL('../cloudflare/d1MegadataRoutes.ts', import.meta.url), 'utf8');
const pdf = 'JVBERi0xLjQKJXRlc3QK';

describe('VerifyPlatform NIN result and official PDF handoff', () => {
  test.each(['regular', 'premium', 'standard', 'vnin', 'basic'])('%s response extracts the official PDF and nested identity result', (slipType) => {
    const response = {
      status: 'success',
      response_code: '00',
      message: 'Verification successful',
      data: {
        user_data: {
          full_name: 'Ada Example',
          date_of_birth: '1990-05-14',
          gender: 'FEMALE',
        },
        pdf_base64: pdf,
        slip_type: slipType,
      },
    };
    const result = extractAuthorizedData(response, ['fullName', 'dateOfBirth', 'gender'], '12345678901');
    expect(result.fullName).toBe('Ada Example');
    expect(result.dateOfBirth).toBe('1990-05-14');
    expect(result.gender).toBe('FEMALE');
    expect(result.pdfBase64).toBe(pdf);
    expect(result.verificationStatus).toBe('VERIFIED');
  });

  test('finds PDF when provider nests it under result.user_data', () => {
    const result = extractAuthorizedData({
      response_code: '00',
      data: { result: { user_data: { full_name: 'Ada Example', pdf_base64: pdf } } },
    }, ['fullName'], '12345678901');
    expect(result.pdfBase64).toBe(pdf);
    expect(result.fullName).toBe('Ada Example');
  });

  test('normalizes a PDF data URI before encrypted storage', () => {
    const result = extractAuthorizedData({
      response_code: '00',
      data: { pdf_base64: 'data:application/pdf;base64,' + pdf },
    }, [], '12345678901');
    expect(result.pdfBase64).toBe(pdf);
  });

  test('rejects invalid or non-PDF base64 candidates', () => {
    const result = extractAuthorizedData({
      response_code: '00',
      data: { pdf_base64: 'SGVsbG8gV29ybGQh' },
    }, [], '12345678901');
    expect(result.pdfBase64).toBeUndefined();
  });

  test('requires a captured PDF before encrypted result settlement and wallet debit', () => {
    const pdfGate = route.indexOf("typeof authorizedData.pdfBase64 !== 'string'");
    const secureStore = route.indexOf('const encrypted = encryptSecretValue(JSON.stringify({ ...authorizedData', pdfGate);
    const walletDebit = route.indexOf('UPDATE wallets SET balance_kobo = balance_kobo - ?', secureStore);
    expect(pdfGate).toBeGreaterThan(-1);
    expect(secureStore).toBeGreaterThan(pdfGate);
    expect(walletDebit).toBeGreaterThan(secureStore);
    const missingPdfBranch = route.slice(pdfGate, secureStore);
    expect(missingPdfBranch).toContain("status = 'needs_reconciliation'");
    expect(missingPdfBranch).toContain('PROVIDER_SLIP_MISSING');
    expect(missingPdfBranch).toContain('charged: false');
  });

  test('keeps the original PDF encrypted and removes PDF bytes from browser JSON', () => {
    expect(route).toContain('encryptSecretValue(JSON.stringify({ ...authorizedData, __settlementAmountKobo: priceKobo })');
    expect(route).toContain('delete customerAuthorizedData.pdfBase64');
    expect(route).toContain('delete customerAuthorizedData.slipBase64');
    expect(route).toContain('delete safeData.pdfBase64');
  });

  test('customer PDF route is owner-scoped and admin PDF route requires verification permission', () => {
    expect(downloads).toContain('WHERE vr.reference = ? AND vr.user_id = ? LIMIT 1');
    expect(downloads).toContain("user.admin.permissions.includes('verifications:read')");
    expect(downloads).toContain("if (String(row.status) !== 'succeeded')");
    expect(downloads).toContain('decryptSecretValue(encrypted, env.ENCRYPTION_KEY)');
    expect(downloads).toContain("'Content-Type': 'application/pdf'");
    expect(downloads).toContain("'Cache-Control': 'no-store, private'");
    expect(downloads).toContain('binary[4] !== 0x2d');
  });

  test('official slip route never substitutes a generated summary for a missing provider PDF', () => {
    const slipStart = downloads.indexOf('const slipMatch = method === \'GET\'');
    const slipEnd = downloads.indexOf('return null;', slipStart);
    const handler = downloads.slice(slipStart, slipEnd);
    expect(handler).toContain("source') === 'generated'");
    expect(handler).toContain('VerifyPlatform did not return a valid Base64 PDF');
    expect(handler).toContain('No substitute document was generated');
  });
});
