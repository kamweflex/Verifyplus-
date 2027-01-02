import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { recordProviderTransportFailure } from "../cloudflare/d1VerificationRoutes.ts";
import type { D1Database } from "../cloudflare/d1Api.ts";

describe("VerifyPlatform transport failure persistence runtime", () => {
  for (const errorCode of ["PROVIDER_TIMEOUT", "PROVIDER_NETWORK_UNKNOWN"] as const) {
    it(`records ${errorCode} as reconciliation without wallet settlement`, async () => {
      const statements: Array<{ sql: string; values: unknown[] }> = [];
      let batchCalls = 0;
      const db = {
        prepare(sql: string) {
          const statement = { sql, values: [] as unknown[] };
          return {
            bind(...values: unknown[]) { statement.values = values; return this; },
            async run() { statements.push(statement); return { results: [], success: true, meta: { changes: 1 } }; },
            async first() { throw new Error("Unexpected first()"); },
            async all() { throw new Error("Unexpected all()"); },
          };
        },
        async batch() { batchCalls += 1; throw new Error("Wallet settlement batch must not run"); },
      } as unknown as D1Database;

      const response = await recordProviderTransportFailure(db,
        (data: unknown, status = 200) => new Response(JSON.stringify(data), { status }),
        {
          requestId: 912,
          serviceCode: "nin_verify",
          endpointPath: "/api/nin/verify",
          method: "POST",
          reference: "VER-TRANSPORT-TEST",
          maskedIdentifier: "*******000",
          operation: "nin_verify",
          startedAt: Date.now(),
          errorCode,
        },
      );

      assert.equal(response.status, 202);
      const body = await response.json() as { reference: string; status: string; charged: boolean };
      assert.equal(body.reference, "VER-TRANSPORT-TEST");
      assert.equal(body.status, "needs_reconciliation");
      assert.equal(body.charged, false);
      assert.equal(statements.length, 2);
      assert.match(statements[0].sql, /INSERT INTO api_request_logs/);
      assert.equal(statements[0].values[7], errorCode);
      assert.match(String(statements[0].values[6]), /PROVIDER_OUTCOME_UNKNOWN/);
      assert.match(statements[1].sql, /status = 'needs_reconciliation'/);
      assert.equal(statements[1].values[0], errorCode);
      assert.equal(statements[1].values[1], 912);
      assert.equal(batchCalls, 0);
      assert.ok(statements.every((statement) => !/wallet_transactions|UPDATE wallets/i.test(statement.sql)));
    });
  }
});
