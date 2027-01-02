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
});
