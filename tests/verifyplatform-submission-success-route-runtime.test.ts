import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { handleD1VerificationSubmit } from "../cloudflare/d1VerificationRoutes.ts";
import { encryptSecretValue } from "../cloudflare/d1Crypto.ts";
import type { D1Database, D1PreparedStatement, D1Result, WorkerApiEnv } from "../cloudflare/d1Api.ts";

type Statement = { sql: string; values: unknown[] };
type RequestRow = { id: number; status: string; provider_status: string | null; wallet_transaction_id: number | null; amount_charged_kobo: number };

class VerificationSuccessStatement implements D1PreparedStatement {
  values: unknown[] = [];
  constructor(private readonly db: VerificationSuccessDb, private readonly sql: string) {}
  bind(...values: unknown[]): D1PreparedStatement { this.values = values; return this; }
  async first<T>(): Promise<T | null> { return this.db.first(this.sql, this.values) as T | null; }
  async all<T>(): Promise<D1Result<T>> { return { results: [], success: true, meta: { changes: 0 } } as D1Result<T>; }
  async run(): Promise<D1Result> { return this.db.run(this.sql, this.values); }
}

class VerificationSuccessDb implements D1Database {
  statements: Statement[] = [];
  wallet = { id: 77, balance_kobo: 500000, total_spent_kobo: 0, version: 1 };
  request: RequestRow = { id: 915, status: "processing", provider_status: null, wallet_transaction_id: null, amount_charged_kobo: 0 };
  ledger = new Map<string, { id: number; amount_kobo: number; balance_before_kobo: number; balance_after_kobo: number }>();
  resultStored = false;
  failLedgerInsert = false;
  idempotentRequests = new Map<string, { reference: string; status: string }>();
  raceInitialLookups = false;
  private initialLookupCount = 0;
  private releaseInitialLookups!: () => void;
  private initialLookupGate = new Promise<void>((resolve) => { this.releaseInitialLookups = resolve; });
  private nextLedgerId = 1;
  private apiKeyEncrypted: string;

  constructor(private readonly encryptionKey: string) {
    this.apiKeyEncrypted = encryptSecretValue("mock-provider-key", encryptionKey)!;
  }
  prepare(sql: string): D1PreparedStatement { return new VerificationSuccessStatement(this, sql); }

  async first(sql: string, values: unknown[]): Promise<unknown> {
    this.statements.push({ sql, values });
    if (/INSERT INTO auth_rate_limits/.test(sql)) return { request_count: 1 };
    if (sql.includes("SELECT reference, status FROM verification_requests WHERE user_id = ? AND idempotency_key")) {
      // Snapshot before releasing the barrier: both concurrent requests must observe the
      // same initial absence, then compete at the unique idempotency-key reservation.
      const existing = this.idempotentRequests.get(String(values[1])) ?? null;
      if (this.raceInitialLookups && this.initialLookupCount < 2) {
        this.initialLookupCount += 1;
        if (this.initialLookupCount === 2) this.releaseInitialLookups();
        await this.initialLookupGate;
      }
      return existing;
    }
    if (/SELECT id, code, name, category, provider_operation/.test(sql)) {
      return { id: 42, code: "ipe_clearance", name: "IPE Clearance", category: "Identity",
        provider_operation: "ipe.clearance", price_kobo: 250000, is_enabled: 1,
        is_refundable: 1, input_fields_json: "[]", authorized_fields_json: "[]" };
    }
    if (/SELECT reference, status, provider_status/.test(sql)) return null;
    if (/SELECT provider_name, base_url, environment, api_key_encrypted/.test(sql)) {
      return { provider_name: "VerifyPlatform", base_url: "https://verifyplatform.com",
        environment: "live", api_key_encrypted: this.apiKeyEncrypted,
        endpoint_mappings_json: "{}", timeout_ms: 5000, is_enabled: 1 };
    }
    if (/SELECT id, balance_kobo FROM wallets/.test(sql)) return { id: this.wallet.id, balance_kobo: this.wallet.balance_kobo };
    if (/INSERT INTO verification_requests/.test(sql) && /RETURNING id/.test(sql)) {
      const idempotencyKey = String(values[3]);
      if (this.idempotentRequests.has(idempotencyKey)) throw new Error("UNIQUE constraint failed: verification_requests.idempotency_key");
      this.idempotentRequests.set(idempotencyKey, { reference: "NT-VER-MOCK-0001", status: "processing" });
      return { id: this.request.id };
    }
    if (/SELECT balance_kobo FROM wallets WHERE id =/.test(sql)) return { balance_kobo: this.wallet.balance_kobo };
    if (/SELECT status, amount_charged_kobo FROM verification_requests/.test(sql)) {
      return { status: this.request.status, amount_charged_kobo: this.request.amount_charged_kobo };
    }
    throw new Error("Unexpected D1 first() query: " + sql);
  }

  async run(sql: string, values: unknown[]): Promise<D1Result> {
    this.statements.push({ sql, values });
    if (/INSERT INTO api_request_logs/.test(sql)) return this.result(1);
    if (/INSERT INTO verification_results/.test(sql)) { this.resultStored = true; return this.result(1); }
    if (/UPDATE verification_requests SET status = 'needs_reconciliation'/.test(sql)) {
      this.request.status = "needs_reconciliation";
      this.request.provider_status = "VERIFIED_AWAITING_SETTLEMENT";
      return this.result(1);
    }
    throw new Error("Unexpected D1 run() query: " + sql);
  }

  async batch<T = Record<string, unknown>>(rawStatements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
    const statements = rawStatements as VerificationSuccessStatement[];
    const walletBefore = { ...this.wallet };
    const requestBefore = { ...this.request };
    const ledgerBefore = new Map([...this.ledger].map(([key, value]) => [key, { ...value }]));
    const resultStoredBefore = this.resultStored;
    let previousChanges = 0;
    const results: D1Result[] = [];
    try {
      for (const statement of statements) {
        const { sql, values } = statement as unknown as Statement;
        this.statements.push({ sql, values });
        let changes = 0;
        if (/INSERT OR IGNORE INTO verification_results/.test(sql)) {
          if (!this.resultStored) { this.resultStored = true; changes = 1; }
        } else if (/UPDATE verification_requests SET status = 'needs_reconciliation'/.test(sql)) {
          if (this.request.status === "processing") {
            this.request.status = "needs_reconciliation";
            this.request.provider_status = "VERIFIED_AWAITING_SETTLEMENT";
            changes = 1;
          }
        } else if (/UPDATE wallets SET balance_kobo = balance_kobo -/.test(sql)) {
          const [amount, spent, , walletId, minimum, requestId, userId, ledgerKey] = values;
          if (Number(walletId) === this.wallet.id && Number(amount) === Number(minimum) &&
              this.wallet.balance_kobo >= Number(minimum) && !this.ledger.has(String(ledgerKey)) &&
              Number(requestId) === this.request.id && Number(userId) === 7 &&
              this.request.status === "needs_reconciliation" &&
              this.request.provider_status === "VERIFIED_AWAITING_SETTLEMENT" &&
              this.request.wallet_transaction_id === null) {
            this.wallet.balance_kobo -= Number(amount);
            this.wallet.total_spent_kobo += Number(spent);
            this.wallet.version += 1;
            changes = 1;
          }
        } else if (/INSERT INTO wallet_transactions/.test(sql)) {
          if (this.failLedgerInsert) throw new Error("simulated wallet ledger insert failure");
          const [walletId, userId, , ledgerKey, amount] = values;
          if (previousChanges > 0 && Number(walletId) === this.wallet.id && Number(userId) === 7 && !this.ledger.has(String(ledgerKey))) {
            this.ledger.set(String(ledgerKey), { id: this.nextLedgerId++, amount_kobo: Number(amount),
              balance_before_kobo: this.wallet.balance_kobo + Number(amount), balance_after_kobo: this.wallet.balance_kobo });
            changes = 1;
          }
        } else if (/UPDATE verification_requests SET wallet_transaction_id =/.test(sql)) {
          const [ledgerKey, amount, , requestId, existsLedgerKey] = values;
          const entry = this.ledger.get(String(ledgerKey));
          if (previousChanges > 0 && entry && String(ledgerKey) === String(existsLedgerKey) &&
              Number(requestId) === this.request.id && this.request.wallet_transaction_id === null) {
            this.request.wallet_transaction_id = entry.id;
            this.request.amount_charged_kobo = Number(amount);
            this.request.status = "succeeded";
            this.request.provider_status = "VERIFIED";
            for (const [key, value] of this.idempotentRequests) this.idempotentRequests.set(key, { ...value, status: "succeeded" });
            changes = 1;
          }
        } else if (/INSERT INTO notifications/.test(sql)) {
          changes = this.request.status === "succeeded" ? 1 : 0;
        } else {
          throw new Error("Unexpected D1 batch query: " + sql);
        }
        previousChanges = changes;
        results.push(this.result(changes));
      }
      return results as D1Result<T>[];
    } catch (error) {
      this.wallet = walletBefore;
      this.request = requestBefore;
      this.ledger = ledgerBefore;
      this.resultStored = resultStoredBefore;
      throw error;
    }
  }

  private result(changes: number): D1Result {
    return { results: [], success: true, meta: { changes } };
  }
}

function makeRequest(idempotencyKey: string): Request {
  return new Request("https://verifyplus.com.ng/api/customer/verifications", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.13" },
    body: JSON.stringify({ serviceCode: "ipe_clearance", fields: { trackingId: "TRACKTEST004" },
      consentAccepted: true, consentPurpose: "Authorized owner test fixture", idempotencyKey }),
  });
}

async function submit(db: VerificationSuccessDb, encryptionKey: string, idempotencyKey: string, sharedProviderCalls?: { count: number }) {
  const env = { ENCRYPTION_KEY: encryptionKey, VERIFICATION_SUBMISSIONS_ENABLED: "true",
    VERIFICATION_SUBMISSIONS_RELEASE_GATE: "true" } as unknown as WorkerApiEnv;
  let providerCalls = 0;
  const response = await handleD1VerificationSubmit(makeRequest(idempotencyKey), env, db, {
    json: (data: unknown, status = 200) => new Response(JSON.stringify(data), { status }),
    getAuthenticatedUser: async () => ({ id: 7 } as never),
    allowApiKey: true,
    providerFetch: async () => {
      providerCalls += 1;
      if (sharedProviderCalls) sharedProviderCalls.count += 1;
      assert.equal(db.request.status, "processing", "request reservation must exist before provider call");
      return new Response(JSON.stringify({ success: true, status: "success",
        data: { trackingID: "TRACKTEST004", result: { verificationStatus: "verified" } } }),
      { status: 200, headers: { "content-type": "application/json" } });
    },
  });
  return { response, providerCalls };
}

describe("VerifyPlatform confirmed-success settlement runtime", () => {
  it("stores the verified result and creates exactly one debit and ledger entry", async () => {
    const key = "a".repeat(64);
    const db = new VerificationSuccessDb(key);
    const { response, providerCalls } = await submit(db, key, "success-test-001");
    assert.ok(response);
    assert.equal(response.status, 200, await response.clone().text());
    const body = await response.json() as { status: string; charged: boolean; amountChargedKobo: number; balanceAfterKobo: number };
    assert.equal(body.status, "succeeded");
    assert.equal(body.charged, true);
    assert.equal(body.amountChargedKobo, 250000);
    assert.equal(body.balanceAfterKobo, 250000);
    assert.equal(providerCalls, 1);
    assert.equal(db.resultStored, true);
    assert.equal(db.wallet.balance_kobo, 250000);
    assert.equal(db.wallet.total_spent_kobo, 250000);
    assert.equal(db.ledger.size, 1);
    const entry = [...db.ledger.values()][0];
    assert.equal(entry.amount_kobo, 250000);
    assert.equal(entry.balance_before_kobo, 500000);
    assert.equal(entry.balance_after_kobo, 250000);
    assert.equal(db.request.status, "succeeded");
    assert.equal(db.request.amount_charged_kobo, 250000);
    assert.equal(db.request.wallet_transaction_id, entry.id);
  });

  it("prevents two simultaneous identical submissions from reaching the provider or charging twice", async () => {
    const key = "c".repeat(64);
    const db = new VerificationSuccessDb(key);
    db.raceInitialLookups = true;
    const providerCalls = { count: 0 };
    const [first, second] = await Promise.all([
      submit(db, key, "concurrent-success-001", providerCalls),
      submit(db, key, "concurrent-success-001", providerCalls),
    ]);

    const firstBody = await first.response!.json() as { duplicate?: boolean; reference: string; status: string; charged?: boolean; amountChargedKobo?: number };
    const secondBody = await second.response!.json() as { duplicate?: boolean; reference: string; status: string; charged?: boolean; amountChargedKobo?: number };
    assert.equal(first.response!.status, 200);
    assert.equal(second.response!.status, 200);
    assert.equal(firstBody.reference, secondBody.reference, "both callers must receive the same reserved reference");
    assert.equal([firstBody.duplicate, secondBody.duplicate].filter(Boolean).length, 1, "exactly one caller must be treated as the duplicate");
    assert.equal(providerCalls.count, 1, "only the reservation winner may call VerifyPlatform");
    assert.equal(db.wallet.balance_kobo, 250000, "only one ₦2,500 debit may occur");
    assert.equal(db.wallet.total_spent_kobo, 250000);
    assert.equal(db.ledger.size, 1, "only one wallet ledger entry may be created");
    assert.equal(db.request.status, "succeeded");
    assert.equal(db.request.amount_charged_kobo, 250000);
  });

  it("rolls back the wallet debit when the ledger insert fails and leaves the request for reconciliation", async () => {
    const key = "b".repeat(64);
    const db = new VerificationSuccessDb(key);
    db.failLedgerInsert = true;
    await assert.rejects(() => submit(db, key, "success-ledger-failure-001"), /simulated wallet ledger insert failure/);
    assert.equal(db.wallet.balance_kobo, 500000, "failed D1 settlement must not leave a partial wallet debit");
    assert.equal(db.wallet.total_spent_kobo, 0);
    assert.equal(db.ledger.size, 0);
    assert.equal(db.request.status, "needs_reconciliation");
    assert.equal(db.request.wallet_transaction_id, null);
    assert.equal(db.request.amount_charged_kobo, 0);
    assert.equal(db.request.provider_status, "VERIFIED_AWAITING_SETTLEMENT");
  });
});
