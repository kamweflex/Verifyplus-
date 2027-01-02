import { describe, expect, test } from 'bun:test';
import { classifyProviderResponse, classifyProviderTransportFailure } from '../cloudflare/d1VerificationRoutes.ts';

describe('VerifyPlatform provider response classification', () => {
  const manual = true;
  const verifyplatform = true;

  test('recognizes an explicit successful provider response', () => {
    const result = classifyProviderResponse(
      new Response(null, { status: 200 }),
      { success: true, status: 'completed', data: { amount_charged: 5000, transaction_id: 'VP-123' } },
      verifyplatform, manual,
    );
    expect(result.explicitSuccess).toBe(true);
    expect(result.explicitFailure).toBe(false);
    expect(result.pending).toBe(false);
  });

  test('keeps accepted processing orders pending rather than treating them as completed', () => {
    const result = classifyProviderResponse(
      new Response(null, { status: 200 }),
      { success: true, message: 'Accepted', data: { status: 'processing' } },
      verifyplatform, manual,
    );
    expect(result.explicitSuccess).toBe(true);
    expect(result.pending).toBe(true);
    expect(result.explicitFailure).toBe(false);
  });

  test('treats HTTP 409 as an existing order conflict that needs status reconciliation', () => {
    const result = classifyProviderResponse(
      new Response(null, { status: 409 }),
      { success: false, message: 'Reference already exists' },
      verifyplatform, manual,
    );
    expect(result.manualOrderConflict).toBe(true);
    expect(result.explicitFailure).toBe(false);
    expect(result.pending).toBe(true);
  });

  test('treats HTTP 429 as a provider rejection, not an accepted order', () => {
    const result = classifyProviderResponse(
      new Response(null, { status: 429 }),
      { success: false, message: 'Rate limit' },
      verifyplatform, manual,
    );
    expect(result.explicitFailure).toBe(true);
    expect(result.pending).toBe(false);
  });

  test('recognizes explicit provider rejection codes and statuses', () => {
    for (const body of [
      { success: false },
      { response_code: '03' },
      { data: { status: 'rejected' } },
    ]) {
      const result = classifyProviderResponse(new Response(null, { status: 422 }), body, verifyplatform, manual);
      expect(result.explicitFailure).toBe(true);
      expect(result.pending).toBe(false);
    }
  });

  test('leaves a server error with no definitive outcome unconfirmed', () => {
    const result = classifyProviderResponse(
      new Response(null, { status: 503 }),
      { message: 'Temporarily unavailable' },
      verifyplatform, manual,
    );
    expect(result.explicitSuccess).toBe(false);
    expect(result.explicitFailure).toBe(false);
    expect(result.pending).toBe(false);
  });

  test('keeps ambiguous provider responses unconfirmed instead of inventing success or failure', () => {
    for (const response of [
      new Response(null, { status: 200 }),
      new Response(null, { status: 503 }),
      new Response(null, { status: 504 }),
    ]) {
      const result = classifyProviderResponse(response, { message: 'Outcome not confirmed' }, verifyplatform, false);
      expect(result.explicitSuccess).toBe(false);
      expect(result.explicitFailure).toBe(false);
      expect(result.pending).toBe(false);
    }
  });

  test('does not mistake a provider HTTP 500 with no definitive body status for a confirmed outcome', () => {
    const result = classifyProviderResponse(
      new Response(null, { status: 500 }),
      { error: 'Temporary upstream issue' },
      verifyplatform, false,
    );
    expect(result.explicitSuccess).toBe(false);
    expect(result.explicitFailure).toBe(false);
    expect(result.pending).toBe(false);
  });

  test('recognizes asynchronous accepted responses from non-manual VerifyPlatform services', () => {
    const result = classifyProviderResponse(
      new Response(null, { status: 202 }),
      { status: 'accepted', data: { trackingID: 'IPE-123' } },
      verifyplatform, false,
    );
    expect(result.pending).toBe(true);
    expect(result.explicitFailure).toBe(false);
  });
  test('classifies aborts as timeouts and other transport errors as unknown outcomes', () => {
    const timeout = new Error('request aborted');
    timeout.name = 'AbortError';
    expect(classifyProviderTransportFailure(timeout)).toBe('PROVIDER_TIMEOUT');
    expect(classifyProviderTransportFailure(new TypeError('network connection lost'))).toBe('PROVIDER_NETWORK_UNKNOWN');
    expect(classifyProviderTransportFailure('unexpected transport failure')).toBe('PROVIDER_NETWORK_UNKNOWN');
  });

});
