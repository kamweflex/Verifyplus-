import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const submit = readFileSync(new URL('../cloudflare/d1VerificationRoutes.ts', import.meta.url), 'utf8');
const slips = readFileSync(new URL('../cloudflare/d1MegadataRoutes.ts', import.meta.url), 'utf8');
const receiptModal = readFileSync(new URL('../src/components/ReceiptModal.tsx', import.meta.url), 'utf8');
const customerPortal = readFileSync(new URL('../src/pages/CustomerPortal.tsx', import.meta.url), 'utf8');

describe('Hubbu official NIN PDF retrieval', () => {
  it('extracts only the documented file token from an approved Hubbu download_url', () => {
    assert.ok(submit.includes("key === 'download_url' || key === 'downloadUrl'"));
    assert.ok(submit.includes('current.depth > 8'));
    assert.ok(submit.includes('nodesVisited < 500'));
    assert.ok(submit.includes('if (Array.isArray(value))'), 'Nested arrays must be searched for Hubbu download links.');
    assert.ok(submit.includes("new URL(value, 'https://hubbu.com.ng')"));
    assert.ok(submit.includes("parsed.searchParams.get('file')"));
    assert.ok(submit.includes('A-Za-z0-9_._~+'), 'Hubbu Base64url tokens may contain underscores.');
    assert.ok(submit.includes('output.__providerSlipFileToken = token'));
    assert.ok(submit.includes("parsed.protocol === 'https:'"));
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
    assert.ok(slips.includes('delete authorizedData.__providerSlipFileToken'));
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

});
