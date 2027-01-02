import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { handleD1VerificationSubmit } from "../cloudflare/d1VerificationRoutes.ts";
import type { D1Database, SessionUser, WorkerApiEnv } from "../cloudflare/d1Api.ts";

describe("VerifyPlatform submission route runtime safety", () => {
  it("fails closed before authentication, D1 access, or provider transport while paid gates are disabled", async () => {
    let authenticationCalls = 0;
    let databaseCalls = 0;
    let providerCalls = 0;

    const db = {
      prepare() {
        databaseCalls += 1;
        throw new Error("D1 must not be accessed while the release gate is closed");
      },
      async batch() {
        databaseCalls += 1;
        throw new Error("D1 batch must not be accessed while the release gate is closed");
      },
    } as unknown as D1Database;

    const env: WorkerApiEnv = {
      VERIFICATION_SUBMISSIONS_ENABLED: "false",
      VERIFICATION_SUBMISSIONS_RELEASE_GATE: "false",
    };

    const request = new Request("https://verifyplus.com.ng/api/customer/verifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        serviceCode: "nin_verify",
        fields: { nin: "00000000000" },
        consentAccepted: true,
        idempotencyKey: "runtime-gate-test-001",
      }),
    });

    const response = await handleD1VerificationSubmit(request, env, db, {
      json: (data: unknown, status = 200) => new Response(JSON.stringify(data), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
      getAuthenticatedUser: async (_request: Request, _database: D1Database): Promise<SessionUser | null> => {
        authenticationCalls += 1;
        return null;
      },
      providerFetch: async () => {
        providerCalls += 1;
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      },
    });

    assert.ok(response instanceof Response);
    assert.equal(response.status, 503);
    const body = await response.json() as { code?: string; error?: string };
    assert.equal(body.code, "VERIFICATION_SUBMISSIONS_PAUSED");
    assert.match(body.error || "", /No provider request was sent and no wallet charge was made/);
    assert.equal(authenticationCalls, 0);
    assert.equal(databaseCalls, 0);
    assert.equal(providerCalls, 0);
  });

  it("fails closed at the second release gate when the first gate is enabled", async () => {
    let authenticationCalls = 0;
    let databaseQueries = 0;
    let providerCalls = 0;

    const service = {
      id: 41,
      code: "nin_verify",
      name: "NIN Verification",
      category: "NIN",
      provider_operation: "nin_verify",
      price_kobo: 50000,
      is_enabled: 1,
      is_refundable: 1,
      input_fields_json: "[]",
      authorized_fields_json: "[]",
    };

    const db = {
      prepare(query: string) {
        databaseQueries += 1;
        return {
          bind() { return this; },
          async first<T>() {
            if (query.includes("INSERT INTO auth_rate_limits")) return { request_count: 1 } as T;
            if (query.includes("SELECT reference, status FROM verification_requests")) return null;
            if (query.includes("FROM verification_services WHERE code = ? AND is_enabled = 1")) return service as T;
            if (query.includes("SELECT reference, status, provider_status")) return null;
            throw new Error("Unexpected D1 first() query in closed second-gate test: " + query);
          },
          async all() { throw new Error("Unexpected D1 all() query"); },
          async run() { throw new Error("Unexpected D1 run() query"); },
        };
      },
      async batch() { throw new Error("D1 batch must not run while the second release gate is closed"); },
    } as unknown as D1Database;

    const env: WorkerApiEnv = {
      ENCRYPTION_KEY: "test-only-encryption-key-with-more-than-32-characters",
      VERIFICATION_SUBMISSIONS_ENABLED: "true",
      VERIFICATION_SUBMISSIONS_RELEASE_GATE: "false",
    };

    const request = new Request("https://verifyplus.com.ng/api/customer/verifications", {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": "192.0.2.10" },
      body: JSON.stringify({
        serviceCode: "nin_verify",
        fields: { nin: "00000000000" },
        consentAccepted: true,
        idempotencyKey: "runtime-second-gate-001",
        verificationMethod: "nin",
        slipType: "regular",
      }),
    });

    const response = await handleD1VerificationSubmit(request, env, db, {
      allowApiKey: true,
      json: (data: unknown, status = 200) => new Response(JSON.stringify(data), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
      getAuthenticatedUser: async (): Promise<SessionUser | null> => {
        authenticationCalls += 1;
        return { id: 77, email: "mock@example.test", role: "customer" } as SessionUser;
      },
      providerFetch: async () => {
        providerCalls += 1;
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      },
    });

    assert.ok(response instanceof Response);
    assert.equal(response.status, 503);
    const body = await response.json() as { code?: string; error?: string };
    assert.equal(body.code, "VERIFICATION_SUBMISSIONS_PAUSED");
    assert.match(body.error || "", /No provider request was sent and no wallet charge was made/);
    assert.equal(authenticationCalls, 1);
    assert.ok(databaseQueries >= 5);
    assert.equal(providerCalls, 0);
  });

  it("returns an existing idempotent request before service lookup or provider transport", async () => {
    let authenticationCalls = 0;
    let rateLimitWrites = 0;
    let duplicateLookups = 0;
    let providerCalls = 0;
    let batchCalls = 0;

    const existingRequest = { reference: "VER-EXISTING-001", status: "needs_reconciliation" };
    const db = {
      prepare(query: string) {
        return {
          bind(..._values: unknown[]) { return this; },
          async first<T>() {
            if (query.includes("INSERT INTO auth_rate_limits")) {
              rateLimitWrites += 1;
              return { request_count: 1 } as T;
            }
            if (query.includes("SELECT reference, status FROM verification_requests WHERE user_id = ? AND idempotency_key = ? LIMIT 1")) {
              duplicateLookups += 1;
              return existingRequest as T;
            }
            throw new Error("Unexpected D1 first() query in duplicate idempotency test: " + query);
          },
          async all() { throw new Error("Unexpected D1 all() query"); },
          async run() { throw new Error("Unexpected D1 run() query"); },
        };
      },
      async batch() { batchCalls += 1; throw new Error("No wallet settlement batch is expected"); },
    } as unknown as D1Database;

    const env: WorkerApiEnv = {
      VERIFICATION_SUBMISSIONS_ENABLED: "true",
      VERIFICATION_SUBMISSIONS_RELEASE_GATE: "false",
    };
    const request = new Request("https://verifyplus.com.ng/api/customer/verifications", {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": "192.0.2.11" },
      body: JSON.stringify({
        serviceCode: "nin_verify",
        fields: { nin: "00000000000" },
        consentAccepted: true,
        idempotencyKey: "runtime-duplicate-001",
        verificationMethod: "nin",
        slipType: "regular",
      }),
    });

    const response = await handleD1VerificationSubmit(request, env, db, {
      json: (data: unknown, status = 200) => new Response(JSON.stringify(data), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
      getAuthenticatedUser: async (): Promise<SessionUser | null> => {
        authenticationCalls += 1;
        return { id: 77, email: "mock@example.test", role: "customer" } as SessionUser;
      },
      providerFetch: async () => {
        providerCalls += 1;
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      },
    });

    assert.equal(response.status, 200);
    const body = await response.json() as { duplicate?: boolean; reference?: string; status?: string; message?: string };
    assert.equal(body.duplicate, true);
    assert.equal(body.reference, existingRequest.reference);
    assert.equal(body.status, existingRequest.status);
    assert.match(body.message || "", /no second charge was made/i);
    assert.equal(authenticationCalls, 1);
    assert.equal(rateLimitWrites, 2);
    assert.equal(duplicateLookups, 1);
    assert.equal(providerCalls, 0);
    assert.equal(batchCalls, 0);
  });

});