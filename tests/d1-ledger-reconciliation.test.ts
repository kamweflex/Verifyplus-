import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Database } from "bun:sqlite";

const admin = readFileSync(new URL("../cloudflare/d1AdminRoutes.ts", import.meta.url), "utf8");
const migration = (name: string) => readFileSync(new URL("../cloudflare/migrations/" + name, import.meta.url), "utf8");

function extractLedgerQuery(): string {
  const marker = "ledgerCounts = await db.prepare(`";
  const start = admin.indexOf(marker);
  const end = admin.indexOf("`).first<{ verification_mismatches: number; payment_mismatches: number; wallet_balance_mismatches", start);
  assert.ok(start >= 0 && end > start, "release check ledger query should exist");
  return admin.slice(start + marker.length, end);
}

describe("read-only production wallet ledger reconciliation", () => {
  it("recognizes matching identity, NIN Modification and Paystack wallet ledger entries", () => {
    const db = new Database(":memory:");
    try {
      for (const name of [
        "0001_initial_schema.sql",
        "0002_seed_defaults.sql",
        "0003_auth_rate_limits.sql",
        "0004_seed_default_verification_services.sql",
        "0005_disable_unauthorized_bvn_services.sql",
      ]) db.exec(migration(name));

      db.query("INSERT INTO users (email, full_name, password_hash) VALUES (?, ?, ?)").run("ledger-test@example.com", "Ledger Test", "hash");
      const userId = Number((db.query("SELECT id FROM users WHERE email = ?").get("ledger-test@example.com") as {id:number}).id);
      db.query("INSERT INTO wallets (user_id, balance_kobo) VALUES (?, ?)").run(userId, 10000);
      const walletId = Number((db.query("SELECT id FROM wallets WHERE user_id = ?").get(userId) as {id:number}).id);
      const ninService = Number((db.query("SELECT id FROM verification_services WHERE code = 'nin_verify'").get() as {id:number}).id);
      const modService = Number((db.query("SELECT id FROM verification_services WHERE code = 'nin_modification'").get() as {id:number}).id);

      const insertDebit = (ref: string, key: string, amount: number) => {
        db.query(`INSERT INTO wallet_transactions
          (wallet_id,user_id,reference,idempotency_key,type,category,amount_kobo,balance_before_kobo,balance_after_kobo,description)
          VALUES(?,?,?,?,'debit','verification',?,?,?,?)`).run(walletId,userId,"WAL-"+ref,key,amount,10000,10000-amount,"Test debit "+ref);
        return Number((db.query("SELECT id FROM wallet_transactions WHERE idempotency_key = ?").get(key) as {id:number}).id);
      };
      const insertVerification = (serviceId: number, ref: string, key: string, amount: number, walletTxId: number | null) => {
        db.query(`INSERT INTO verification_requests
          (user_id,service_id,reference,idempotency_key,wallet_transaction_id,masked_identifier,identifier_hash,
           consent_accepted,consent_purpose,consent_timestamp,is_refundable,status,environment,amount_due_kobo,amount_charged_kobo)
          VALUES(?,?,?,?,?,'***1234','hash',1,'test','2026-12-30T00:00:00.000Z',1,'succeeded','live',?,?)`)
          .run(userId,serviceId,ref,key,walletTxId,amount,amount);
      };

      const regularKey = "verification:"+userId+":regular";
      const regularTx = insertDebit("regular", "debit:"+regularKey, 100);
      insertVerification(ninService,"VER-REGULAR",regularKey,100,regularTx);

      const modKey = "mod-unique";
      const modTx = insertDebit("mod", "ninmod:"+userId+":"+modKey, 200);
      insertVerification(modService,"VER-MOD",modKey,200,modTx);

      db.query("INSERT INTO payment_transactions (user_id,wallet_id,reference,gateway,amount_kobo,status,webhook_verified) VALUES (?,?,?,?,?,'verified',1)")
        .run(userId,walletId,"PAY-LEDGER-1","paystack",500);
      db.query(`INSERT INTO wallet_transactions
        (wallet_id,user_id,reference,idempotency_key,type,category,amount_kobo,balance_before_kobo,balance_after_kobo,description)
        VALUES(?,?,?,'credit:PAY-LEDGER-1','credit','funding',500,10000,10500,'Test funding credit')`)
        .run(walletId,userId,"WAL-PAY-LEDGER-1");

      db.query("UPDATE wallets SET balance_kobo = 10500 WHERE id = ?").run(walletId);
      const result = db.query(extractLedgerQuery()).get() as {verification_mismatches:number;payment_mismatches:number;wallet_balance_mismatches:number;pending_verification_reconciliation:number;pending_payment_reconciliation:number};
      assert.equal(result.verification_mismatches, 0);
      assert.equal(result.payment_mismatches, 0);
      assert.equal(result.wallet_balance_mismatches, 0);
      assert.equal(result.pending_verification_reconciliation, 0);
      assert.equal(result.pending_payment_reconciliation, 0);
    } finally {
      db.close();
    }
  });

  it("reports successful verifications and verified payments with missing wallet entries", () => {
    const db = new Database(":memory:");
    try {
      for (const name of [
        "0001_initial_schema.sql",
        "0002_seed_defaults.sql",
        "0003_auth_rate_limits.sql",
        "0004_seed_default_verification_services.sql",
        "0005_disable_unauthorized_bvn_services.sql",
      ]) db.exec(migration(name));
      db.query("INSERT INTO users (email, full_name, password_hash) VALUES (?, ?, ?)").run("ledger-missing@example.com", "Ledger Missing", "hash");
      const userId = Number((db.query("SELECT id FROM users WHERE email = ?").get("ledger-missing@example.com") as {id:number}).id);
      db.query("INSERT INTO wallets (user_id, balance_kobo) VALUES (?, ?)").run(userId, 0);
      const walletId = Number((db.query("SELECT id FROM wallets WHERE user_id = ?").get(userId) as {id:number}).id);
      const serviceId = Number((db.query("SELECT id FROM verification_services WHERE code = 'nin_verify'").get() as {id:number}).id);
      db.query(`INSERT INTO verification_requests
        (user_id,service_id,reference,idempotency_key,masked_identifier,identifier_hash,consent_accepted,consent_purpose,consent_timestamp,status,environment,amount_due_kobo,amount_charged_kobo)
        VALUES(?,?,?,'verification:missing:1','***1234','hash',1,'test','2026-12-30T00:00:00.000Z','succeeded','live',100,100)`)
        .run(userId,serviceId,"VER-MISSING-LEDGER");
      db.query("INSERT INTO payment_transactions (user_id,wallet_id,reference,gateway,amount_kobo,status,webhook_verified) VALUES (?,?,?,?,?,'verified',1)")
        .run(userId,walletId,"PAY-MISSING-LEDGER","paystack",500);
      db.query(`INSERT INTO verification_requests
        (user_id,service_id,reference,idempotency_key,masked_identifier,identifier_hash,consent_accepted,consent_purpose,consent_timestamp,status,environment,amount_due_kobo,amount_charged_kobo)
        VALUES(?,?,?,'verification:pending:1','***1234','hash',1,'test','2026-12-30T00:00:00.000Z','needs_reconciliation','live',100,0)`)
        .run(userId,serviceId,"VER-PENDING-RECONCILIATION");
      db.query("INSERT INTO payment_transactions (user_id,wallet_id,reference,gateway,amount_kobo,status,webhook_verified) VALUES (?,?,?,?,?,'needs_reconciliation',0)")
        .run(userId,walletId,"PAY-PENDING-RECONCILIATION","paystack",300);

      const result = db.query(extractLedgerQuery()).get() as {verification_mismatches:number;payment_mismatches:number;wallet_balance_mismatches:number;pending_verification_reconciliation:number;pending_payment_reconciliation:number};
      assert.equal(result.verification_mismatches, 1);
      assert.equal(result.payment_mismatches, 1);
      assert.equal(result.wallet_balance_mismatches, 0);
      assert.equal(result.pending_verification_reconciliation, 1);
      assert.equal(result.pending_payment_reconciliation, 1);
      db.query("UPDATE wallets SET balance_kobo = 1000 WHERE id = ?").run(walletId);
      const unledgeredBalance = db.query(extractLedgerQuery()).get() as {wallet_balance_mismatches:number};
      assert.equal(unledgeredBalance.wallet_balance_mismatches, 1);
    } finally {
      db.close();
    }
  });
});
