import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { encryptSecretValue } from '../cloudflare/d1Crypto.ts';
import { fetchHubbuOfficialSlipPdf, joinHubbuEndpoint } from '../cloudflare/d1MegadataRoutes.ts';
import { extractAuthorizedData } from '../cloudflare/d1VerificationRoutes.ts';
import type { D1Database, WorkerApiEnv } from '../cloudflare/d1Api.ts';

const submit = readFileSync(new URL('../cloudflare/d1VerificationRoutes.ts', import.meta.url), 'utf8');
const slips = readFileSync(new URL('../cloudflare/d1MegadataRoutes.ts', import.meta.url), 'utf8');
const receiptModal = readFileSync(new URL('../src/components/ReceiptModal.tsx', import.meta.url), 'utf8');
const customerPortal = readFileSync(new URL('../src/pages/CustomerPortal.tsx', import.meta.url), 'utf8');

describe('Hubbu official NIN PDF retrieval', () => {
  it('joins the reference API base prefix with relative Hubbu service paths without duplicating /api/v1', () => {
    assert.equal(joinHubbuEndpoint('https://hubbu.com.ng/api/v1', '/slips/download'), 'https://hubbu.com.ng/api/v1/slips/download');
    assert.equal(joinHubbuEndpoint('https://hubbu.com.ng/api/v1', '/api/v1/slips/download'), 'https://hubbu.com.ng/api/v1/slips/download');
    assert.equal(joinHubbuEndpoint('https://hubbu.com.ng', '/api/v1/slips/download'), 'https://hubbu.com.ng/api/v1/slips/download');
  });
  it('extracts only the documented file token from an approved Hubbu download_url', () => {
    assert.ok(submit.includes("key === 'download_url' || key === 'downloadUrl'"));
    assert.ok(submit.includes('current.depth > 8'));
    assert.ok(submit.includes('nodesVisited < 500'));
    assert.ok(submit.includes('if (Array.isArray(value))'), 'Nested arrays must be searched for Hubbu download links.');
    assert.ok(submit.includes("new URL(value, 'https://hubbu.com.ng')"));
    assert.ok(submit.includes("parsed.searchParams.get('file')"));
    assert.ok(submit.includes('A-Za-z0-9_._~+'), 'Hubbu Base64url tokens may contain underscores.');
    assert.ok(submit.includes('output.__providerSlipFileToken = token'));
    assert.ok(submit.includes('output.__providerSlipDownloadUrl = parsed.href'));
    assert.ok(submit.includes("parsed.protocol === 'https:'"));
    assert.ok(submit.includes('delete customerAuthorizedData.__providerSlipFileToken'));
    assert.ok(submit.includes('delete customerAuthorizedData.__providerSlipDownloadUrl'));
    assert.ok(submit.includes('authorizedData: customerAuthorizedData'));
  });

  it('calls only the configured documented Hubbu GET endpoint with the extracted file token', () => {
    const start = slips.indexOf('async function fetchHubbuOfficialSlipPdf');
    const end = slips.indexOf('export async function handleD1MegadataAndDetailRoutes', start);
    const helper = slips.slice(start, end);
    assert.ok(helper.includes("endpointPath !== '/api/v1/slips/download'"));
    assert.ok(helper.includes("target.searchParams.set('file', fileToken)"));
    assert.ok(helper.includes("const isFullUrl = /^https:\\/\\//i.test(downloadReference)"));
    assert.ok(helper.includes("suppliedUrl.searchParams.get('file')"));
    assert.ok(helper.includes("method: 'GET'"));
    assert.ok(helper.includes("redirect: 'manual'"));
    assert.ok(helper.includes("[301, 302, 303, 307, 308].includes(response.status)"));
    assert.ok(helper.includes("safeHubbuDiagnosticCode"));
    assert.ok(!helper.includes("redirectPath"));
    assert.ok(helper.includes("safeHubbuDiagnosticCode"));
    assert.ok(helper.includes("provider redirect"));
    assert.ok(helper.includes("provider rejected request"));
    assert.ok(helper.includes("String(config.environment) !== 'live'"));
    assert.ok(helper.includes("WHERE LOWER(provider_name) = 'hubbu' AND LOWER(environment) = 'live' AND is_enabled = 1"));
    assert.ok(helper.includes('This does not prove the PDF is unavailable in your Hubbu account'));
    assert.ok(helper.includes("String(config.provider_name || '').toLowerCase() !== 'hubbu'"));
  });

  it('validates PDF content type, bounded response size, and PDF signature before serving', () => {
    const start = slips.indexOf('async function fetchHubbuOfficialSlipPdf');
    const end = slips.indexOf('export async function handleD1MegadataAndDetailRoutes', start);
    const helper = slips.slice(start, end);
    assert.ok(helper.includes("includes('application/pdf')"));
    assert.ok(helper.includes('14_000_000'));
    assert.ok(helper.includes('bytes[0] !== 0x25'));
    assert.ok(helper.includes("'X-Slip-Source': slipSource") || slips.includes("slipSource = 'provider_pdf_hubbu'"));
  });

  it('supports a clearly labelled generated verification summary when the provider PDF is unavailable', () => {
    assert.ok(slips.includes("url.searchParams.get('source') === 'generated'"));
    assert.ok(slips.includes("createVerificationSummaryPdf"));
    assert.ok(slips.includes("'X-Slip-Source': 'verify-plus-generated-summary'"));
    assert.ok(slips.includes("Platform-generated summary — not an official NIN/NIMC or provider-issued slip"));
  });

  it('uses the frontend-recognized provider_pdf prefix for official PDFs only', () => {
    assert.ok(slips.includes("let slipSource = 'provider_pdf_stored'"));
    assert.ok(slips.includes("slipSource = 'provider_pdf_hubbu'"));
  });

  it('does not expose the provider slip token or raw PDF through customer or administrator detail JSON', () => {
    assert.ok(slips.includes('delete result.__providerSlipFileToken'));
    assert.ok(slips.includes('delete result.__providerSlipDownloadUrl'));
    assert.ok(slips.includes('delete authorizedData.__providerSlipFileToken'));
    assert.ok(slips.includes('delete authorizedData.__providerSlipDownloadUrl'));
    assert.ok(slips.includes('delete authorizedData.pdfBase64'));
    assert.ok(slips.includes('delete authorizedData.slipBase64'));
  });
  it('includes full stored NIN identity details and an embedded provider photo in the generated summary when available', () => {
    const start = slips.indexOf('async function createVerificationSummaryPdf');
    const end = slips.indexOf('async function fetchHubbuOfficialSlipPdf', start);
    const helper = slips.slice(start, end);
    assert.ok(helper.includes("['Full name', safe(fullName)"));
    assert.ok(helper.includes("['Date of birth', safe(dateOfBirth)"));
    assert.ok(helper.includes("['NIN (full number)'"));
    assert.ok(helper.includes("['Phone number', safe(phone)"));
    assert.ok(helper.includes("pdf.embedJpg(photoBytes)"));
    assert.ok(helper.includes("pdf.embedPng(photoBytes)"));
    assert.ok(helper.includes('Provider-supplied photo'));
    assert.ok(helper.includes('Full NIN not present in stored provider result'));
    assert.ok(helper.includes('not an identity document'));
  });

  it('never substitutes a generated summary when the customer asks to view or download the official PDF', () => {
    assert.ok(!receiptModal.includes('/slip?source=generated&inline=1'));
    assert.ok(!receiptModal.includes('Download Verify Plus Slip (PDF)'));
    assert.ok(receiptModal.includes('Never substitute a generated summary for a requested official provider PDF.'));
    assert.ok(customerPortal.includes('PDF Not Confirmed'));
    assert.ok(customerPortal.includes('Attempting to retrieve the official provider PDF.'));
  });

  it('fixes Content-Disposition filename regex so filenames containing n are preserved', () => {
    assert.ok(!receiptModal.includes('filename="?([^";\\\\n]+)"?'));
    const match = 'attachment; filename="verify-plus-nin-NT-VER.pdf"'.match(/filename="?([^";\n]+)"?/i);
    assert.equal(match?.[1], 'verify-plus-nin-NT-VER.pdf');
  });

  it('accepts Hubbu documented Base64url download_url values when the response supplies the token directly', () => {
    const direct = extractAuthorizedData(
      { status: 'success', data: { download_url: 'AbCdEfGhIjKlMnOp_Q-1234567890' } },
      [],
      '12345678901',
    );
    assert.equal(direct.__providerSlipFileToken, 'AbCdEfGhIjKlMnOp_Q-1234567890');
    assert.equal(direct.__providerSlipDownloadUrl, undefined);

    const padded = extractAuthorizedData(
      { data: { download_url: 'AbCdEfGhIjKlMnOpQ-1234567890==' } },
      [],
      '12345678901',
    );
    assert.equal(padded.__providerSlipFileToken, 'AbCdEfGhIjKlMnOpQ-1234567890==');

    const invalid = extractAuthorizedData(
      { data: { download_url: 'not a base64url token' } },
      [],
      '12345678901',
    );
    assert.equal(invalid.__providerSlipFileToken, undefined);
  });

  it('extracts Hubbu slip tokens from nested arrays, preserves unencoded +, and ignores unrelated paths or hosts', () => {
    const nested = extractAuthorizedData(
      {
        status: 'success',
        data: {
          documents: [
            { download_url: 'https://evil.example/api/v1/slips/download?file=evil_token_123456' },
            { download_url: 'https://hubbu.com.ng/api/v1/receipts/download?file=receipt_token_123456' },
            { download_url: 'http://hubbu.com.ng/api/v1/slips/download?file=insecure_token_123456' },
            { download_url: 'https://hubbu.com.ng/api/v1/slips/download?file=valid_base64url-token_1234' },
          ],
        },
      },
      ['fullName'],
      '12345678901',
    );
    assert.equal(nested.__providerSlipFileToken, 'valid_base64url-token_1234');

    const withPlus = extractAuthorizedData(
      { download_url: '/api/v1/slips/download?file=abc+def_1234==' },
      [],
      '12345678901',
    );
    assert.equal(withPlus.__providerSlipFileToken, 'abc+def_1234==');
  });

  it('remaps default Authorization header name to X-API-KEY/api-key and validates Hubbu PDF responses at runtime', async () => {
    const encryptionKey = 'a'.repeat(64);
    const encryptedApiKey = encryptSecretValue('hubbu_test_secret_value', encryptionKey);
    assert.ok(encryptedApiKey);

    const makeFakeDb = (authHeaderType: string, authHeaderName: string) =>
      ({
        prepare: () => ({
          first: async () => ({
            provider_name: 'Hubbu',
            base_url: 'https://hubbu.com.ng/api/v1',
            environment: 'live',
            api_key_encrypted: encryptedApiKey,
            auth_header_type: authHeaderType,
            auth_header_name: authHeaderName,
            endpoint_mappings_json: JSON.stringify({
              'slips.download': { path: '/api/v1/slips/download', method: 'GET' },
            }),
            is_enabled: 1,
          }),
        }),
      }) as unknown as D1Database;

    const env = { ENCRYPTION_KEY: encryptionKey } as WorkerApiEnv;
    const pdfBytes = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF');
    const originalFetch = globalThis.fetch;

    try {
      const captured: Array<{ url: string; method: string; headers: Headers }> = [];
      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        captured.push({
          url: String(input),
          method: init?.method || 'GET',
          headers: new Headers(init?.headers),
        });
        return new Response(pdfBytes, {
          status: 200,
          headers: { 'content-type': 'application/pdf' },
        });
      }) as typeof fetch;

      const xApiRes = await fetchHubbuOfficialSlipPdf(makeFakeDb('x-api-key', 'Authorization'), env, 'tok_base64-url_1234');
      assert.equal(xApiRes.ok, true);
      assert.equal(captured[0].url, 'https://hubbu.com.ng/api/v1/slips/download?file=tok_base64-url_1234');

      const signedUrl = 'https://hubbu.com.ng/api/v1/slips/download?file=tok_signed_123456&signature=provider-signature&expires=1999999999';
      const signedRes = await fetchHubbuOfficialSlipPdf(makeFakeDb('x-api-key', 'Authorization'), env, signedUrl);
      assert.equal(signedRes.ok, true);
      assert.equal(captured[1].url, 'https://hubbu.com.ng/api/v1/slips/download?file=tok_signed_123456', 'Only the documented file token is sent; unrelated URL parameters are not forwarded.');
      assert.equal(captured[1].headers.get('X-API-KEY'), 'hubbu_test_secret_value');

      const beforeUnsafeUrl = captured.length;
      const unsafeUrlRes = await fetchHubbuOfficialSlipPdf(makeFakeDb('x-api-key', 'Authorization'), env, 'https://evil.example/api/v1/slips/download?file=tok_signed_123456');
      assert.equal(unsafeUrlRes.ok, false);
      if (!unsafeUrlRes.ok) assert.equal(unsafeUrlRes.status, 400);
      assert.equal(captured.length, beforeUnsafeUrl, 'Credentials must never be sent to an unapproved host.');
      assert.equal(captured[0].method, 'GET');
      assert.equal(captured[0].headers.get('X-API-KEY'), 'hubbu_test_secret_value');
      assert.equal(captured[0].headers.get('Authorization'), null);

      const apiKeyRes = await fetchHubbuOfficialSlipPdf(makeFakeDb('api-key', 'Authorization'), env, 'tok_base64-url_1234');
      assert.equal(apiKeyRes.ok, true);
      assert.equal(captured[2].headers.get('api-key'), 'hubbu_test_secret_value');
      assert.equal(captured[1].headers.get('Authorization'), null);

      const bearerRes = await fetchHubbuOfficialSlipPdf(makeFakeDb('bearer', 'Authorization'), env, 'tok_base64-url_1234');
      assert.equal(bearerRes.ok, true);
      assert.equal(captured[3].headers.get('Authorization'), 'Bearer hubbu_test_secret_value');

      const customRes = await fetchHubbuOfficialSlipPdf(makeFakeDb('custom', 'X-Hubbu-Key'), env, 'tok_base64-url_1234');
      assert.equal(customRes.ok, true);
      assert.equal(captured[4].headers.get('X-Hubbu-Key'), 'hubbu_test_secret_value');

      // A provider diagnostic code may be shown, but provider message/token contents remain hidden.
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ status: 'error', code: 'UNAUTHORIZED', message: 'Missing API key.' }), {
          status: 404,
          headers: { 'content-type': 'application/json' },
        })) as typeof fetch;
      const codedNotFoundRes = await fetchHubbuOfficialSlipPdf(makeFakeDb('x-api-key', 'Authorization'), env, 'tok_base64-url_1234');
      assert.equal(codedNotFoundRes.ok, false);
      if (!codedNotFoundRes.ok) {
        assert.equal(codedNotFoundRes.status, 404);
        assert.ok(codedNotFoundRes.error.includes('UNAUTHORIZED'));
        assert.ok(!codedNotFoundRes.error.includes('Missing API key'));
      }

      // Accept application/octet-stream only when genuine PDF magic bytes are present
      globalThis.fetch = (async () =>
        new Response(pdfBytes, {
          status: 200,
          headers: { 'content-type': 'application/octet-stream' },
        })) as typeof fetch;
      const octetRes = await fetchHubbuOfficialSlipPdf(makeFakeDb('x-api-key', 'Authorization'), env, 'tok_base64-url_1234');
      assert.equal(octetRes.ok, true);

      // Return honest 404 without substituting a generated summary
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ error: 'Not found' }), {
          status: 404,
          headers: { 'content-type': 'application/json' },
        })) as typeof fetch;
      const notFoundRes = await fetchHubbuOfficialSlipPdf(makeFakeDb('x-api-key', 'Authorization'), env, 'tok_base64-url_1234');
      assert.equal(notFoundRes.ok, false);
      if (!notFoundRes.ok) {
        assert.equal(notFoundRes.status, 404);
        assert.ok(notFoundRes.error.includes('HTTP 404'));
      }

      // Reject non-PDF content-type even on HTTP 200
      globalThis.fetch = (async () =>
        new Response('<html>not a pdf</html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        })) as typeof fetch;
      const htmlRes = await fetchHubbuOfficialSlipPdf(makeFakeDb('x-api-key', 'Authorization'), env, 'tok_base64-url_1234');
      assert.equal(htmlRes.ok, false);
      if (!htmlRes.ok) assert.equal(htmlRes.status, 502);

      // Reject spoofed PDF content-type with non-PDF bytes
      globalThis.fetch = (async () =>
        new Response('NOT-A-PDF-HEADER', {
          status: 200,
          headers: { 'content-type': 'application/pdf' },
        })) as typeof fetch;
      const badMagicRes = await fetchHubbuOfficialSlipPdf(makeFakeDb('x-api-key', 'Authorization'), env, 'tok_base64-url_1234');
      assert.equal(badMagicRes.ok, false);
      if (!badMagicRes.ok) assert.equal(badMagicRes.status, 502);

      // Retry once with literal '=' padding when Hubbu returns 404 INVALID_FILE for '%3D'
      const retryUrls: string[] = [];
      globalThis.fetch = (async (input: RequestInfo | URL) => {
        const reqUrl = String(input);
        retryUrls.push(reqUrl);
        if (reqUrl.includes('%3D')) {
          return new Response(JSON.stringify({ code: 'INVALID_FILE', message: 'Invalid file token.' }), {
            status: 404,
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response(pdfBytes, {
          status: 200,
          headers: { 'content-type': 'application/pdf' },
        });
      }) as typeof fetch;
      const paddingRetryRes = await fetchHubbuOfficialSlipPdf(makeFakeDb('x-api-key', 'Authorization'), env, 'tok_padded_1234==');
      assert.equal(paddingRetryRes.ok, true);
      assert.deepEqual(retryUrls, [
        'https://hubbu.com.ng/api/v1/slips/download?file=tok_padded_1234%3D%3D',
        'https://hubbu.com.ng/api/v1/slips/download?file=tok_padded_1234==',
      ]);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('captures bounded valid inline PDF base64 from provider responses and strips it from submit JSON', () => {
    const validPdfB64 = btoa('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF');
    const extracted = extractAuthorizedData({ status: 'success', data: { pdf_base64: validPdfB64 } }, [], '12345678901');
    assert.equal(extracted.pdfBase64, validPdfB64);

    const fakePdfB64 = btoa('NOT-A-REAL-PDF-CONTENT');
    const rejected = extractAuthorizedData({ status: 'success', data: { pdf_base64: fakePdfB64 } }, [], '12345678901');
    assert.equal(rejected.pdfBase64, undefined);

    assert.ok(submit.includes('delete customerAuthorizedData.pdfBase64'));
    assert.ok(submit.includes('delete customerAuthorizedData.slipBase64'));
    assert.ok(submit.includes("status = 'succeeded', provider_status = 'VERIFIED'"));
  });

  it('reports download-url kind accurately when both URL and extracted token are stored', () => {
    const urlCheck = slips.indexOf('if (storedUrl) {');
    const tokenCheck = slips.indexOf('} else if (storedToken) {');
    assert.ok(urlCheck > 0 && tokenCheck > urlCheck);
  });

});
