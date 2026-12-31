import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const submit = readFileSync(new URL('../cloudflare/d1VerificationRoutes.ts', import.meta.url), 'utf8');
const slips = readFileSync(new URL('../cloudflare/d1MegadataRoutes.ts', import.meta.url), 'utf8');

describe('Hubbu official NIN PDF retrieval', () => {
  it('extracts only the documented file token from an approved Hubbu download_url', () => {
    assert.ok(submit.includes('root.download_url ?? root.downloadUrl'));
    assert.ok(submit.includes("new URL(downloadUrl, 'https://hubbu.com.ng')"));
    assert.ok(submit.includes("parsed.searchParams.get('file')"));
    assert.ok(submit.includes('output.__providerSlipFileToken = token'));
    assert.ok(submit.includes('host !== \'hubbu.com.ng\' && !host.endsWith(\'.hubbu.com.ng\')'));
  });

  it('calls only the configured documented Hubbu GET endpoint with the extracted file token', () => {
    const start = slips.indexOf('async function fetchHubbuOfficialSlipPdf');
    const end = slips.indexOf('export async function handleD1MegadataAndDetailRoutes', start);
    const helper = slips.slice(start, end);
    assert.ok(helper.includes("endpointPath !== '/api/v1/slips/download'"));
    assert.ok(helper.includes("target.searchParams.set('file', fileToken)"));
    assert.ok(helper.includes("method: 'GET'"));
    assert.ok(helper.includes("redirect: 'error'"));
    assert.ok(helper.includes("String(config.environment) !== 'live'"));
    assert.ok(helper.includes("String(config.provider_name || '').toLowerCase() !== 'hubbu'"));
  });

  it('validates PDF content type, bounded response size, and PDF signature before serving', () => {
    const start = slips.indexOf('async function fetchHubbuOfficialSlipPdf');
    const end = slips.indexOf('export async function handleD1MegadataAndDetailRoutes', start);
    const helper = slips.slice(start, end);
    assert.ok(helper.includes("includes('application/pdf')"));
    assert.ok(helper.includes('14_000_000'));
    assert.ok(helper.includes('bytes[0] !== 0x25'));
    assert.ok(helper.includes("'X-Slip-Source': slipSource") || slips.includes("slipSource = 'hubbu-provider-pdf'"));
  });

  it('does not expose the provider slip token or raw PDF through customer or administrator detail JSON', () => {
    assert.ok(slips.includes('delete result.__providerSlipFileToken'));
    assert.ok(slips.includes('delete authorizedData.__providerSlipFileToken'));
    assert.ok(slips.includes('delete authorizedData.pdfBase64'));
    assert.ok(slips.includes('delete authorizedData.slipBase64'));
  });
});
