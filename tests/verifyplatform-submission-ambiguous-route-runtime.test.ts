import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { handleD1VerificationSubmit } from "../cloudflare/d1VerificationRoutes.ts";
import { encryptSecretValue } from "../cloudflare/d1Crypto.ts";
import type { D1Database, WorkerApiEnv } from "../cloudflare/d1Api.ts";

describe("VerifyPlatform submission route ambiguous response runtime", () => {
  it("moves an ambiguous provider response to reconciliation without charging or retrying", async () => {
    const encryptionKey = "a".repeat(64);
    const encryptedApiKey = encryptSecretValue("mock-provider-key", encryptionKey);
    assert.ok(encryptedApiKey);

    const statements: Array<{ sql: string; values: unknown[] }> = [];
    let batchCalls = 0;
    let providerCalls = 0;
    let reservedBeforeProvider = false;

    const db = {
      prepare(sql: string) {
        const statement = { sql, values: [] as unknown[] };
        return {
          bind(...values: unknown[]) { statement.values = values; return this; },
          async first() {
            statements.push(statement);
            if (/INSERT INTO auth_rate_limits/.test(sql)) return { request_count: 1 };
            if (/SELECT reference, status FROM verification_requests WHERE user_id = \? AND idempotency_key/.test(sql)) return null;
            if (/SELECT id, code, name, category, provider_operation/.test(sql)) {
              return {
                id: 42, code: "ipe_clearance", name: "IPE Clearance", category: "Identity",
                provider_operation: "ipe.clearance", price_kobo: 250000, is_enabled: 1,
                is_refundable: 1, input_fields_json: "[]", authorized_fields_json: "[]",
              };
            }
            if (/SELECT reference, status, provider_status/.test(sql)) return null;
            if (/SELECT provider_name, base_url, environment, api_key_encrypted/.test(sql)) {
              return {
                provider_name: "VerifyPlatform", base_url: "https://verifyplatform.com",
                environment: "live", api_key_encrypted: encryptedApiKey,
                endpoint_mappings_json: "{}", timeout_ms: 5000, is_enabled: 1,
              };
            }
            if (/SELECT id, balance_kobo FROM wallets/.test(sql)) return { id: 77, balance_kobo: 500000 };
            if (/INSERT INTO verification_requests/.test(sql) && /RETURNING id/.test(sql)) {
              reservedBeforeProvider = true;
              return { id: 914 };
            }
            throw new Error("Unexpected D1 first() query: " + sql);
          },
          async run() {
            statements.push(statement);
            return { results: [], success: true, meta: { changes: 1 } };
          },
          async all() {
            throw new Error("Unexpected D1 all() query: " + sql);
          },
        };
      },
      async batch() {
        batchCalls += 1;
        throw new Error("Wallet settlement batch must not run for an ambiguous provider response");
      },
    } as unknown as D1Database;

    const env = {
      ENCRYPTION_KEY: encryptionKey,
      VERIFICATION_SUBMISSIONS_ENABLED: "true",
      VERIFICATION_SUBMISSIONS_RELEASE_GATE: "true",
    } as unknown as WorkerApiEnv;

    const request = new Request("https://verifyplus.com.ng/api/customer/verifications", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.12" },
      body: JSON.stringify({
        serviceCode: "ipe_clearance",
        fields: { trackingId: "TRACKTEST003" },
        consentAccepted: true,
        consentPurpose: "Authorized owner test fixture",
        idempotencyKey: "ambiguous-test-001",
      }),
    });

    const response = await handleD1VerificationSubmit(
      request,
      env,
      db,
      {
        json: (data: unknown, status = 200) => new Response(JSON.stringify(data), { status }),
        getAuthenticatedUser: async () => ({ id: 7 } as never),
        allowApiKey: true,
        providerFetch: async () => {
          providerCalls += 1;
          assert.equal(reservedBeforeProvider, true, "request must be reserved before contacting provider");
          return new Response(JSON.stringify({
            message: "Mock upstream service temporarily unavailable",
          }), { status: 503, headers: { "content-type": "application/json" } });
        },
      },
    );

    assert.ok(response);
    assert.equal(response.status, 202, `Unexpected response: ${await response.clone().text()} | SQL: ${statements.map((item) => item.sql).join(" || ")}`);
    const body = await response.json() as { reference: string; status: string; charged: boolean; error: string };
    assert.match(body.reference, /^NT-VER-/);
    assert.equal(body.status, "needs_reconciliation");
    assert.equal(body.charged, false);
    assert.match(body.error, /no wallet charge was made/i);
    assert.equal(providerCalls, 1, "the provider must not be retried when its outcome is ambiguous");
    assert.equal(batchCalls, 0, "wallet settlement must not run for an ambiguous provider response");
    assert.ok(statements.some((item) => /INSERT INTO verification_requests/.test(item.sql) && /'processing'/.test(item.sql)),
      "a processing reservation must exist before the provider request");
    assert.ok(statements.some((item) => /UPDATE verification_requests SET status = 'needs_reconciliation'/.test(item.sql)),
      "the ambiguous provider outcome must be persisted for reconciliation");
    assert.ok(statements.every((item) => !/wallet_transactions|UPDATE wallets/i.test(item.sql)),
      "the ambiguous path must not debit or write the wallet ledger");
  });
});
