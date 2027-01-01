import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Database } from "bun:sqlite";

const migration = (name: string) =>
  readFileSync(new URL("../cloudflare/migrations/" + name, import.meta.url), "utf8");

describe("fresh Cloudflare D1 migration SQL", () => {
  it("applies the complete fresh schema, defaults, auth throttling, and service catalog to SQLite", () => {
    const db = new Database(":memory:");
    try {
      db.exec(migration("0001_initial_schema.sql"));
      db.exec(migration("0002_seed_defaults.sql"));
      db.exec(migration("0003_auth_rate_limits.sql"));
      db.exec(migration("0004_seed_default_verification_services.sql"));
      db.exec(migration("0005_disable_unauthorized_bvn_services.sql"));
      db.exec(migration("0005_disable_unauthorized_bvn_services.sql"));

      // Pending migrations must be safe to retry after an interrupted deployment.
      db.exec(migration("0003_auth_rate_limits.sql"));
      db.exec(migration("0004_seed_default_verification_services.sql"));
      db.exec(migration("0011_preserve_provider_configurations.sql"));
      db.exec(migration("0012_retire_legacy_provider_configuration.sql"));

      const tables = db.query("SELECT name FROM sqlite_master WHERE type='table'").all() as Array<{name:string}>;
      const names = new Set(tables.map((row) => row.name));
      for (const name of [
        "users", "admins", "sessions", "wallets", "wallet_transactions",
        "verification_services", "verification_requests", "verification_results",
        "payment_transactions", "api_configurations", "api_request_logs",
        "audit_logs", "customer_api_keys", "dedicated_virtual_accounts",
        "auth_rate_limits", "roles", "permissions", "role_permissions",
      ]) assert.ok(names.has(name), "missing table " + name);

      assert.ok(!names.has("provider_api_configurations"), "retired provider-switch storage must be dropped by migration 0012");
      const roles = db.query("SELECT COUNT(*) AS count FROM roles").get() as {count:number};
      const permissions = db.query("SELECT COUNT(*) AS count FROM permissions").get() as {count:number};
      const services = db.query("SELECT COUNT(*) AS count FROM verification_services").get() as {count:number};
      assert.equal(roles.count, 3);
      assert.equal(permissions.count, 8);
      assert.equal(services.count, 11);

      const enabledBvn = db.query("SELECT COUNT(*) AS count FROM verification_services WHERE code IN ('bvn_verify','bvn_info_match','bvn_modification','bvn_retrieval') AND is_enabled=1").get() as {count:number};
      assert.equal(enabledBvn.count, 0, "BVN services must remain disabled until documented authorization is configured");

      const personalisation = db.query("SELECT is_refundable FROM verification_services WHERE code='nin_personalisation'").get() as {is_refundable:number};
      const ipe = db.query("SELECT is_refundable FROM verification_services WHERE code='ipe_clearance'").get() as {is_refundable:number};
      assert.equal(personalisation.is_refundable, 0);
      assert.equal(ipe.is_refundable, 0);
      const ninMod = db.query("SELECT description FROM verification_services WHERE code='nin_modification'").get() as {description:string};
      assert.match(ninMod.description, /administrator review, tracking, and delivery of the completed result/i);

      const config = db.query("SELECT COUNT(*) AS count FROM api_configurations").get() as {count:number};
      const admins = db.query("SELECT COUNT(*) AS count FROM admins").get() as {count:number};
      assert.equal(config.count, 0, "migration must not invent provider credentials/configuration");
      assert.equal(admins.count, 0, "migration must not create an administrator or password");
    } finally {
      db.close();
    }
  });
});
