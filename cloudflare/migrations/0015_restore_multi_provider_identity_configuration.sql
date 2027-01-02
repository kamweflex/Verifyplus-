-- Restore multi-provider identity configuration without touching Paystack,
-- customer records, wallets, payment ledgers, or verification history.
-- The prior single-provider migration removed this table; VerifyPlatform now
-- requires per-provider credentials so Zainverify can be retained during cutover.

CREATE TABLE IF NOT EXISTS provider_api_configurations (
  provider_name TEXT PRIMARY KEY COLLATE NOCASE,
  base_url TEXT NOT NULL DEFAULT '',
  environment TEXT NOT NULL DEFAULT 'mock',
  api_key_encrypted TEXT,
  api_key_last4 TEXT,
  auth_header_type TEXT NOT NULL DEFAULT 'bearer',
  auth_header_name TEXT NOT NULL DEFAULT 'Authorization',
  endpoint_mappings_json TEXT NOT NULL DEFAULT '{}',
  timeout_ms INTEGER NOT NULL DEFAULT 15000,
  max_retries INTEGER NOT NULL DEFAULT 1,
  is_enabled INTEGER NOT NULL DEFAULT 0,
  updated_by_admin_id INTEGER REFERENCES admins(id),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT OR IGNORE INTO provider_api_configurations
  (provider_name, base_url, environment, api_key_encrypted, api_key_last4,
   auth_header_type, auth_header_name, endpoint_mappings_json, timeout_ms,
   max_retries, is_enabled, updated_by_admin_id, updated_at)
SELECT provider_name, base_url, environment, api_key_encrypted, api_key_last4,
       auth_header_type, auth_header_name, endpoint_mappings_json, timeout_ms,
       max_retries, is_enabled, updated_by_admin_id, updated_at
FROM api_configurations
WHERE id = (SELECT id FROM api_configurations ORDER BY id DESC LIMIT 1)
  AND lower(COALESCE(provider_name, '')) = 'zainverify';

CREATE TABLE IF NOT EXISTS verification_provider_routes (
  service_code TEXT PRIMARY KEY,
  provider_name TEXT NOT NULL COLLATE NOCASE,
  is_enabled INTEGER NOT NULL DEFAULT 0 CHECK (is_enabled IN (0,1)),
  updated_by_admin_id INTEGER REFERENCES admins(id),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (provider_name) REFERENCES provider_api_configurations(provider_name)
);

CREATE INDEX IF NOT EXISTS idx_verification_provider_routes_provider
  ON verification_provider_routes(provider_name, is_enabled);
