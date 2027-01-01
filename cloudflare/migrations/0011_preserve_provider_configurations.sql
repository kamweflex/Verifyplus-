-- Keep each identity provider's encrypted credentials and routing configuration
-- when the administrator switches the active provider. Paystack remains in
-- api_configurations and is intentionally not duplicated here.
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
  is_enabled INTEGER NOT NULL DEFAULT 1,
  updated_by_admin_id INTEGER REFERENCES admins(id),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Preserve the existing live Hubbu (or whichever provider is active) config
-- before the new provider-switching code is used for the first time.
INSERT OR IGNORE INTO provider_api_configurations
  (provider_name, base_url, environment, api_key_encrypted, api_key_last4,
   auth_header_type, auth_header_name, endpoint_mappings_json, timeout_ms,
   max_retries, is_enabled, updated_by_admin_id, updated_at)
SELECT provider_name, base_url, environment, api_key_encrypted, api_key_last4,
       auth_header_type, auth_header_name, endpoint_mappings_json, timeout_ms,
       max_retries, is_enabled, updated_by_admin_id, updated_at
FROM api_configurations
WHERE id = (SELECT id FROM api_configurations ORDER BY id DESC LIMIT 1);
