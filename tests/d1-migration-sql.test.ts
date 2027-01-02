import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Database } from "bun:sqlite";

const migration = (name: string) =>
  readFileSync(new URL("../cloudflare/migrations/" + name, import.meta.url), "utf8");

describe("fresh Cloudflare D1 migration SQL", () => {
  it("preserves an active Zainverify credential when the retired provider table has no Zainverify row", () => {
    const db = new Database(":memory:");
    try {
      db.exec(migration("0001_initial_schema.sql"));
      db.exec(migration("0011_preserve_provider_configurations.sql"));
      db.query(`INSERT INTO api_configurations
        (provider_name, base_url, environment, api_key_encrypted, api_key_last4, paystack_secret_key_encrypted, paystack_secret_key_last4, endpoint_mappings_json)
        VALUES ('Zainverify', 'https://zainverify.com.ng', 'live', 'encrypted-zainverify-key', '7890', 'encrypted-paystack-key', '1234', '{}')`).run();
      db.query("DELETE FROM provider_api_configurations WHERE lower(provider_name) = 'zainverify'").run();

      db.exec(migration("0012_retire_legacy_provider_configuration.sql"));
      db.exec(migration("0013_bvn_manual_requests.sql"));
      db.exec(migration("0013_bvn_manual_requests.sql"));
      db.exec(migration("0014_bvn_manual_wallet_billing.sql"));

      const config = db.query("SELECT provider_name, base_url, environment, api_key_encrypted, api_key_last4, paystack_secret_key_encrypted, paystack_secret_key_last4 FROM api_configurations LIMIT 1").get() as {
        provider_name: string; base_url: string; environment: string; api_key_encrypted: string | null; api_key_last4: string | null; paystack_secret_key_encrypted: string | null; paystack_secret_key_last4: string | null;
      };
      assert.equal(config.provider_name, "Zainverify");
      assert.equal(config.base_url, "https://zainverify.com.ng");
      assert.equal(config.environment, "live");
      assert.equal(config.api_key_encrypted, "encrypted-zainverify-key");
      assert.equal(config.api_key_last4, "7890");
      assert.equal(config.paystack_secret_key_encrypted, "encrypted-paystack-key");
      assert.equal(config.paystack_secret_key_last4, "1234");
    } finally {
      db.close();
    }
  });

  it("promotes the saved Zainverify key and preserves Paystack plus VerifyPlus-owned metadata", () => {
    const db = new Database(":memory:");
    try {
      db.exec(migration("0001_initial_schema.sql"));
      db.exec(migration("0011_preserve_provider_configurations.sql"));
      db.query(`INSERT INTO api_configurations
        (provider_name, base_url, environment, api_key_encrypted, api_key_last4, paystack_secret_key_encrypted, paystack_secret_key_last4, endpoint_mappings_json)
        VALUES ('LegacyProvider', 'https://legacy.invalid', 'live', 'encrypted-old-key', '0000', 'encrypted-paystack-key', '1234', '{}')`).run();
      db.query(`INSERT INTO provider_api_configurations
        (provider_name, base_url, environment, api_key_encrypted, api_key_last4, auth_header_type, auth_header_name, endpoint_mappings_json, timeout_ms, max_retries, is_enabled, updated_at)
        VALUES ('Zainverify', 'https://zainverify.com.ng', 'live', 'encrypted-zainverify-key', '7890', 'bearer', 'Authorization',
          '{"nin.verify":{"path":"/api/verification/nin_by_nin.php","method":"POST"},"nin.validation":{"path":"/api/verification/validation.php","method":"POST"},"__nin_validation_prices__":{"noRecord":5000},"__site_theme__":{"accent":"green"},"__zainverify_catalog":{"services":[]}}',
          15000, 1, 1, '2027-01-01T00:00:00.000Z')`).run();

      db.exec(migration("0012_retire_legacy_provider_configuration.sql"));
      db.exec(migration("0013_bvn_manual_requests.sql"));
      db.exec(migration("0014_bvn_manual_wallet_billing.sql"));

      const config = db.query("SELECT provider_name, base_url, environment, api_key_encrypted, api_key_last4, paystack_secret_key_encrypted, paystack_secret_key_last4, endpoint_mappings_json, is_enabled FROM api_configurations LIMIT 1").get() as {
        provider_name: string; base_url: string; environment: string; api_key_encrypted: string | null; api_key_last4: string | null; paystack_secret_key_encrypted: string | null; paystack_secret_key_last4: string | null; endpoint_mappings_json: string; is_enabled: number;
      };
      const mappings = JSON.parse(config.endpoint_mappings_json) as Record<string, unknown>;
      assert.equal(config.provider_name, "Zainverify");
      assert.equal(config.base_url, "https://zainverify.com.ng");
      assert.equal(config.environment, "live");
      assert.equal(config.api_key_encrypted, "encrypted-zainverify-key");
      assert.equal(config.api_key_last4, "7890");
      assert.equal(config.paystack_secret_key_encrypted, "encrypted-paystack-key");
      assert.equal(config.paystack_secret_key_last4, "1234");
      assert.equal(config.is_enabled, 1);
      assert.ok(mappings["nin.verify"]);
      assert.equal(mappings["nin.validation"], undefined);
      assert.deepEqual(mappings["__nin_validation_prices__"], { noRecord: 5000 });
      assert.deepEqual(mappings["__site_theme__"], { accent: "green" });
      assert.deepEqual(mappings["__zainverify_catalog"], { services: [] });
    } finally {
      db.close();
    }
  });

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
      db.exec(migration("0013_bvn_manual_requests.sql"));
      db.exec(migration("0014_bvn_manual_wallet_billing.sql"));

      const tables = db.query("SELECT name FROM sqlite_master WHERE type='table'").all() as Array<{name:string}>;
      const names = new Set(tables.map((row) => row.name));
      for (const name of [
        "users", "admins", "sessions", "wallets", "wallet_transactions",
        "verification_services", "verification_requests", "verification_results",
        "payment_transactions", "api_configurations", "api_request_logs",
        "audit_logs", "customer_api_keys", "dedicated_virtual_accounts",
        "auth_rate_limits", "roles", "permissions", "role_permissions", "bvn_manual_requests",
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
