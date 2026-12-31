import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const portal = readFileSync(new URL('../src/pages/CustomerPortal.tsx', import.meta.url), 'utf8');
const receipt = readFileSync(new URL('../src/components/PaymentReceipt.tsx', import.meta.url), 'utf8');
const api = readFileSync(new URL('../cloudflare/d1Api.ts', import.meta.url), 'utf8');

describe('Wallet transaction reference and shareable receipt', () => {
  it('shows the actual pending payment reference in Funding History rather than hiding it', () => {
    assert.ok(portal.includes("{pay.reference || 'Reference unavailable'}"));
    assert.ok(!portal.includes('Reference in Notification Bell'));
    assert.ok(portal.includes('Copy reference'));
  });

  it('persists a server-generated reference before contacting Paystack', () => {
    const start = api.indexOf('Paystack initialize wallet funding');
    const end = api.indexOf('Paystack verify single deposit', start);
    const handler = api.slice(start, end);
    assert.ok(handler.includes("const reference = generateReference('PAY')"));
    assert.ok(handler.indexOf('INSERT INTO payment_transactions') < handler.indexOf("fetch('https://api.paystack.co/transaction/initialize'"));
    assert.ok(handler.includes('reference,'));
    assert.ok(handler.includes('initData.data.reference'));
  });

  it('offers PDF, PNG, JPG, and native sharing for the transaction record', () => {
    assert.ok(portal.includes('View / Share'));
    assert.ok(portal.includes('<PaymentReceipt'));
    assert.ok(receipt.includes("exportReceipt('pdf')"));
    assert.ok(receipt.includes("exportReceipt('png')"));
    assert.ok(receipt.includes("exportReceipt('jpg')"));
    assert.ok(receipt.includes('navigator.share'));
    assert.ok(receipt.includes("shareReceipt('pdf')"));
    assert.ok(receipt.includes("shareReceipt('png')"));
    assert.ok(receipt.includes("shareReceipt('jpg')"));
    assert.ok(receipt.includes('PDFDocument.create()'));
    assert.ok(receipt.includes("format === 'png' ? 'image/png' : 'image/jpeg'"));
  });

  it('clearly marks unverified deposits as records, not proof of payment', () => {
    assert.ok(receipt.includes('This is not proof of payment'));
    assert.ok(receipt.includes('This record is not proof of payment.'));
    assert.ok(receipt.includes('Wallet Transaction Record'));
    assert.ok(receipt.includes('PAYMENT VERIFIED'));
  });
});
