import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

describe("BVN manual request billing and status safeguards", () => {
  const routes = read("cloudflare/d1BvnManualRoutes.ts");
  const customer = read("src/components/BvnManualRequestPanel.tsx");
  const admin = read("src/components/AdminBvnRequestsPanel.tsx");
  const migration = read("cloudflare/migrations/0014_bvn_manual_wallet_billing.sql");

  it("requires a verified transaction PIN and server-side configured price before charging", () => {
    assert.match(routes, /verifyScryptPassword\(pin,pinRow\.transaction_pin_hash\)/);
    assert.match(routes, /SELECT id,name,price_kobo FROM verification_services WHERE code=\?/);
    assert.match(routes, /Insufficient wallet balance/);
  });

  it("debits the wallet and records an idempotent ledger entry in the same D1 batch as the request", () => {
    assert.match(routes, /const ledgerKey='bvnmanual:'/);
    assert.match(routes, /UPDATE wallets SET balance_kobo=balance_kobo-\?/);
    assert.match(routes, /INSERT INTO wallet_transactions/);
    assert.match(routes, /INSERT INTO bvn_manual_requests .*wallet_transaction_id/s);
    assert.match(routes, /NOT EXISTS\(SELECT 1 FROM wallet_transactions WHERE idempotency_key=\?\)/);
  });

  it("exposes current retrieval and modification prices to customers and displays charged amounts", () => {
    assert.match(routes, /api\/customer\/bvn-request-prices/);
    assert.match(customer, /api\/customer\/bvn-request-prices/);
    assert.match(customer, /amount_charged_kobo/);
    assert.match(customer, /Current request fee/);
  });

  it("uses only four customer-facing statuses and displays rejection reasons", () => {
    assert.match(routes, /!\['pending','processing','successful','rejected'\]\.includes\(status\)/);
    assert.match(admin, /const statuses=\['pending','processing','successful','rejected'\]/);
    assert.match(customer, /statusStyles/);
    assert.match(customer, /Rejection reason:/);
  });

  it("adds immutable charge snapshots and wallet transaction linkage to existing requests", () => {
    assert.match(migration, /ADD COLUMN amount_charged_kobo/);
    assert.match(migration, /ADD COLUMN wallet_transaction_id/);
    assert.match(migration, /UPDATE bvn_manual_requests SET status='processing' WHERE status='sent'/);
  });
});
