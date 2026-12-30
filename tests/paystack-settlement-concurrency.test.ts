import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  settlePaymentD1,
  type D1Database,
  type D1Meta,
  type D1PreparedStatement,
  type D1Result,
} from "../cloudflare/d1Api.ts";

type Payment = {
  id: number;
  user_id: number;
  wallet_id: number;
  amount_kobo: number;
  status: string;
  webhook_verified: number;
  gateway: string;
  webhook_event_id?: string | null;
};
type Wallet = { id: number; balance_kobo: number; total_funded_kobo: number; version: number };
type Ledger = {
  id: number;
  wallet_id: number;
  user_id: number;
  reference: string;
  idempotency_key: string;
  amount_kobo: number;
  balance_before_kobo: number;
  balance_after_kobo: number;
};

class SettlementStatement implements D1PreparedStatement {
  values: unknown[] = [];
  constructor(private readonly owner: SettlementDb, private readonly sql: string) {}
  bind(...values: unknown[]): D1PreparedStatement {
    this.values = values;
    return this;
  }
  async first<T>(colName?: string): Promise<T | null> {
    const row = this.owner.first(this.sql, this.values);
    if (!row) return null;
    return (colName ? row[colName] : row) as T;
  }
  async all<T>(): Promise<D1Result<T>> {
    return { results: [], success: true, meta: { changes: 0 } } as D1Result<T>;
  }
  async run(): Promise<D1Result> {
    return this.owner.run(this.sql, this.values);
  }
}

class SettlementDb implements D1Database {
  payments = new Map<string, Payment>();
  wallets = new Map<number, Wallet>();
  ledger = new Map<string, Ledger>();
  notifications: Array<{ user_id: number; message: string }> = [];
  failLedgerInsert = false;
  failNotificationInsert = false;
  private nextLedgerId = 1;

  prepare(query: string): D1PreparedStatement {
    return new SettlementStatement(this, query);
  }

  first(sql: string, values: unknown[]): Record<string, unknown> | null {
    if (sql.includes("FROM payment_transactions WHERE reference = ?")) {
      const payment = this.payments.get(String(values[0]));
      return payment ? { ...payment } : null;
    }
    if (sql.includes("FROM wallet_transactions WHERE idempotency_key = ?")) {
      const row = this.ledger.get(String(values[0]));
      return row ? { id: row.id } : null;
    }
    if (sql.includes("SELECT id FROM wallets WHERE id = ?")) {
      const wallet = this.wallets.get(Number(values[0]));
      return wallet ? { id: wallet.id } : null;
    }
    if (sql.includes("SELECT balance_kobo FROM wallets WHERE id = ?")) {
      const wallet = this.wallets.get(Number(values[0]));
      return wallet ? { balance_kobo: wallet.balance_kobo } : null;
    }
    throw new Error("Unexpected D1 first() query in settlement test: " + sql);
  }

  async run(sql: string, values: unknown[]): Promise<D1Result> {
    if (sql.includes("INSERT INTO notifications")) {
      if (this.failNotificationInsert) throw new Error("simulated notification table outage");
      this.notifications.push({ user_id: Number(values[0]), message: String(values[1]) });
      return this.result(1);
    }
    throw new Error("Unexpected D1 run() query in settlement test: " + sql);
  }

  async batch<T = Record<string, unknown>>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
    const paymentsBefore = new Map([...this.payments].map(([key, value]) => [key, { ...value }]));
    const walletsBefore = new Map([...this.wallets].map(([key, value]) => [key, { ...value }]));
    const ledgerBefore = new Map([...this.ledger].map(([key, value]) => [key, { ...value }]));
    const ledgerIdBefore = this.nextLedgerId;
    let previousChanges = 0;
    const results: D1Result[] = [];
    try {
      for (const raw of statements) {
        const statement = raw as SettlementStatement;
        const { sql, values } = statement as unknown as { sql: string; values: unknown[] };
        let changes = 0;

        if (sql.includes("UPDATE payment_transactions")) {
          const payment = [...this.payments.values()].find(row => row.id === Number(values[4]));
          if (payment && payment.status !== "verified" && payment.webhook_verified === 0) {
            payment.status = "verified";
            payment.webhook_verified = 1;
            payment.webhook_event_id = String(values[0]);
            changes = 1;
          }
        } else if (sql.includes("UPDATE wallets")) {
          const wallet = this.wallets.get(Number(values[3]));
          const creditKey = String(values[4]);
          if (previousChanges > 0 && wallet && !this.ledger.has(creditKey)) {
            wallet.balance_kobo += Number(values[0]);
            wallet.total_funded_kobo += Number(values[1]);
            wallet.version += 1;
            changes = 1;
          }
        } else if (sql.includes("INSERT INTO wallet_transactions")) {
          if (this.failLedgerInsert) throw new Error("simulated ledger insert failure");
          const walletId = Number(values[0]);
          const wallet = this.wallets.get(walletId);
          const creditKey = String(values[3]);
          if (previousChanges > 0 && wallet && !this.ledger.has(creditKey)) {
            this.ledger.set(creditKey, {
              id: this.nextLedgerId++,
              wallet_id: walletId,
              user_id: Number(values[1]),
              reference: String(values[2]),
              idempotency_key: creditKey,
              amount_kobo: Number(values[4]),
              balance_before_kobo: wallet.balance_kobo - Number(values[5]),
              balance_after_kobo: wallet.balance_kobo,
            });
            changes = 1;
          }
        } else {
          throw new Error("Unexpected D1 batch query in settlement test: " + sql);
        }

        previousChanges = changes;
        results.push(this.result(changes));
      }
      return results as D1Result<T>[];
    } catch (error) {
      this.payments = paymentsBefore;
      this.wallets = walletsBefore;
      this.ledger = ledgerBefore;
      this.nextLedgerId = ledgerIdBefore;
      throw error;
    }
  }

  private result(changes: number): D1Result {
    return { results: [], success: true, meta: { changes } };
  }
}

function seedPayment(db: SettlementDb, reference: string, id: number, amountKobo = 5000) {
  db.payments.set(reference, {
    id, user_id: 7, wallet_id: 3, amount_kobo: amountKobo,
    status: "pending", webhook_verified: 0, gateway: "paystack",
  });
  if (!db.wallets.has(3)) {
    db.wallets.set(3, { id: 3, balance_kobo: 10000, total_funded_kobo: 0, version: 1 });
  }
}

function settle(db: SettlementDb, reference: string, eventId: string) {
  return settlePaymentD1({
    db,
    reference,
    webhookEventId: eventId,
    gatewayReference: "gateway-" + reference,
    rawStatusRedacted: "webhook:paystack:success",
    expectedAmountKobo: db.payments.get(reference)!.amount_kobo,
    expectedGateway: "paystack",
  });
}

describe("Paystack D1 settlement concurrency and failure boundaries", () => {
  it("credits one payment exactly once across 30 concurrent duplicate deliveries", async () => {
    const db = new SettlementDb();
    seedPayment(db, "PAY-CONCURRENT-1", 1, 7500);
    const results = await Promise.all(
      Array.from({ length: 30 }, (_, index) => settle(db, "PAY-CONCURRENT-1", "event-" + index)),
    );
    assert.equal(results.filter(result => result.settled && !result.duplicate).length, 1);
    assert.equal(results.filter(result => result.settled).length, 30);
    assert.equal(db.wallets.get(3)?.balance_kobo, 17500);
    assert.equal(db.wallets.get(3)?.total_funded_kobo, 7500);
    assert.equal(db.ledger.size, 1);
    assert.equal(db.ledger.get("credit:PAY-CONCURRENT-1")?.balance_after_kobo, 17500);
  });

  it("preserves every balance update across 25 concurrent distinct payments to one wallet", async () => {
    const db = new SettlementDb();
    seedPayment(db, "PAY-0", 1, 1000);
    for (let index = 1; index < 25; index++) seedPayment(db, "PAY-" + index, index + 1, 1000 + index);
    const results = await Promise.all(
      Array.from({ length: 25 }, (_, index) => settle(db, "PAY-" + index, "event-distinct-" + index)),
    );
    const expectedCredit = Array.from({ length: 25 }, (_, index) => 1000 + index).reduce((sum, value) => sum + value, 0);
    assert.equal(results.every(result => result.settled), true);
    assert.equal(db.wallets.get(3)?.balance_kobo, 10000 + expectedCredit);
    assert.equal(db.wallets.get(3)?.total_funded_kobo, expectedCredit);
    assert.equal(db.ledger.size, 25);
    assert.equal(
      [...db.ledger.values()].reduce((sum, row) => sum + row.amount_kobo, 0),
      expectedCredit,
    );
  });

  it("keeps the financial settlement committed when notification insertion fails", async () => {
    const db = new SettlementDb();
    seedPayment(db, "PAY-NOTIFY-FAIL", 1, 4200);
    db.failNotificationInsert = true;
    const result = await settle(db, "PAY-NOTIFY-FAIL", "event-notify-fail");
    assert.equal(result.settled, true);
    assert.equal(db.wallets.get(3)?.balance_kobo, 14200);
    assert.equal(db.ledger.size, 1);
    assert.equal(db.payments.get("PAY-NOTIFY-FAIL")?.status, "verified");
  });

  it("rolls back payment state and wallet balance when the ledger insert fails", async () => {
    const db = new SettlementDb();
    seedPayment(db, "PAY-LEDGER-FAIL", 1, 4200);
    db.failLedgerInsert = true;
    await assert.rejects(() => settle(db, "PAY-LEDGER-FAIL", "event-ledger-fail"));
    assert.equal(db.payments.get("PAY-LEDGER-FAIL")?.status, "pending");
    assert.equal(db.payments.get("PAY-LEDGER-FAIL")?.webhook_verified, 0);
    assert.equal(db.wallets.get(3)?.balance_kobo, 10000);
    assert.equal(db.ledger.size, 0);
  });

  it("returns a safe duplicate result when the same payment is replayed after settlement", async () => {
    const db = new SettlementDb();
    seedPayment(db, "PAY-REPLAY", 1, 3100);
    const first = await settle(db, "PAY-REPLAY", "event-replay");
    const replay = await settle(db, "PAY-REPLAY", "event-replay");
    assert.equal(first.settled, true);
    assert.equal(replay.settled, true);
    assert.equal(replay.duplicate, true);
    assert.equal(db.wallets.get(3)?.balance_kobo, 13100);
    assert.equal(db.ledger.size, 1);
  });
});
