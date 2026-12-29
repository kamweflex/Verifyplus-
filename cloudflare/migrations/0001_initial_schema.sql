-- Verify Plus — Cloudflare D1 (SQLite) Schema Migration
-- Matches all 18 PostgreSQL tables in src/db/schema.ts (including profile_picture_data_url,
-- verification_requests.amount_due_kobo, and dedicated_virtual_accounts).
-- Apply with: npx wrangler d1 migrations apply verify-plus-db --remote

PRAGMA foreign_keys = ON;

-- 1. Roles & Permissions
CREATE TABLE IF NOT EXISTS roles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  is_system INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS permissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS role_permissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id INTEGER NOT NULL REFERENCES permissions(id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS role_permissions_unique_idx ON role_permissions(role_id, permission_id);

-- 2. Users (Customers & Admin base records)
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL DEFAULT '',
  full_name TEXT NOT NULL,
  company_name TEXT NOT NULL DEFAULT '',
  profile_picture_data_url TEXT,
  password_hash TEXT NOT NULL,
  account_role TEXT NOT NULL DEFAULT 'customer',
  account_status TEXT NOT NULL DEFAULT 'active',
  email_verified INTEGER NOT NULL DEFAULT 0,
  phone_verified INTEGER NOT NULL DEFAULT 0,
  verification_code_hash TEXT,
  verification_code_expires_at TEXT,
  reset_token_hash TEXT,
  reset_token_expires_at TEXT,
  transaction_pin_hash TEXT,
  last_login_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS users_email_idx ON users(email);
CREATE INDEX IF NOT EXISTS users_status_idx ON users(account_status);

-- 3. Admins
CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  role_id INTEGER NOT NULL REFERENCES roles(id),
  department TEXT NOT NULL DEFAULT 'Platform Operations',
  is_active INTEGER NOT NULL DEFAULT 1,
  last_login_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 4. Sessions (opaque SHA-256 hashed session tokens)
CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  user_agent TEXT NOT NULL DEFAULT '',
  ip_address TEXT NOT NULL DEFAULT '',
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);
CREATE INDEX IF NOT EXISTS sessions_expires_idx ON sessions(expires_at);

-- 5. Wallets (integer kobo: 1 NGN = 100 kobo)
CREATE TABLE IF NOT EXISTS wallets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  currency TEXT NOT NULL DEFAULT 'NGN',
  balance_kobo INTEGER NOT NULL DEFAULT 0,
  total_funded_kobo INTEGER NOT NULL DEFAULT 0,
  total_spent_kobo INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 6. Wallet Transactions
CREATE TABLE IF NOT EXISTS wallet_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  wallet_id INTEGER NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reference TEXT NOT NULL UNIQUE,
  idempotency_key TEXT UNIQUE,
  type TEXT NOT NULL,
  category TEXT NOT NULL,
  amount_kobo INTEGER NOT NULL,
  balance_before_kobo INTEGER NOT NULL,
  balance_after_kobo INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'completed',
  description TEXT NOT NULL,
  metadata_json TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS wallet_tx_user_idx ON wallet_transactions(user_id);
CREATE INDEX IF NOT EXISTS wallet_tx_created_idx ON wallet_transactions(created_at);
CREATE INDEX IF NOT EXISTS wallet_tx_category_idx ON wallet_transactions(category);

-- 7. Verification Services
CREATE TABLE IF NOT EXISTS verification_services (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  provider_operation TEXT NOT NULL,
  base_cost_kobo INTEGER NOT NULL DEFAULT 10000,
  price_kobo INTEGER NOT NULL DEFAULT 15000,
  margin_percent INTEGER NOT NULL DEFAULT 50,
  is_enabled INTEGER NOT NULL DEFAULT 1,
  is_refundable INTEGER NOT NULL DEFAULT 1,
  supports_status_check INTEGER NOT NULL DEFAULT 1,
  input_fields_json TEXT NOT NULL,
  authorized_fields_json TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 8. Verification Requests (NEVER stores raw NIN or BVN)
CREATE TABLE IF NOT EXISTS verification_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  service_id INTEGER NOT NULL REFERENCES verification_services(id),
  reference TEXT NOT NULL UNIQUE,
  idempotency_key TEXT UNIQUE,
  wallet_transaction_id INTEGER REFERENCES wallet_transactions(id),
  masked_identifier TEXT NOT NULL,
  identifier_hash TEXT NOT NULL,
  consent_accepted INTEGER NOT NULL,
  consent_purpose TEXT NOT NULL,
  consent_timestamp TEXT NOT NULL,
  slip_type TEXT,
  verification_method TEXT,
  is_refundable INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'pending',
  environment TEXT NOT NULL DEFAULT 'mock',
  amount_due_kobo INTEGER NOT NULL DEFAULT 0,
  amount_charged_kobo INTEGER NOT NULL,
  provider_reference TEXT,
  provider_status TEXT,
  error_code TEXT,
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  completed_at TEXT
);
CREATE INDEX IF NOT EXISTS verif_req_user_idx ON verification_requests(user_id);
CREATE INDEX IF NOT EXISTS verif_req_status_idx ON verification_requests(status);
CREATE INDEX IF NOT EXISTS verif_req_created_idx ON verification_requests(created_at);
CREATE INDEX IF NOT EXISTS verif_req_hash_idx ON verification_requests(identifier_hash);

-- 9. Verification Results (encrypted minimal authorized fields)
CREATE TABLE IF NOT EXISTS verification_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL UNIQUE REFERENCES verification_requests(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  summary_status TEXT NOT NULL,
  authorized_data_encrypted TEXT NOT NULL,
  retention_expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 10. Payment Transactions
CREATE TABLE IF NOT EXISTS payment_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  wallet_id INTEGER NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
  reference TEXT NOT NULL UNIQUE,
  gateway TEXT NOT NULL,
  gateway_reference TEXT,
  amount_kobo INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'NGN',
  status TEXT NOT NULL DEFAULT 'initialized',
  webhook_verified INTEGER NOT NULL DEFAULT 0,
  webhook_event_id TEXT UNIQUE,
  raw_status_redacted TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  verified_at TEXT
);
CREATE INDEX IF NOT EXISTS pay_tx_user_idx ON payment_transactions(user_id);
CREATE INDEX IF NOT EXISTS pay_tx_status_idx ON payment_transactions(status);

-- 11. Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'info',
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS notif_user_idx ON notifications(user_id);

-- 12. API Configurations (secrets AES-256-GCM encrypted)
CREATE TABLE IF NOT EXISTS api_configurations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider_name TEXT NOT NULL DEFAULT 'Hubbu',
  base_url TEXT NOT NULL DEFAULT '',
  environment TEXT NOT NULL DEFAULT 'mock',
  api_key_encrypted TEXT,
  api_key_last4 TEXT,
  auth_header_type TEXT NOT NULL DEFAULT 'bearer',
  auth_header_name TEXT NOT NULL DEFAULT 'Authorization',
  endpoint_mappings_json TEXT NOT NULL DEFAULT '{}',
  timeout_ms INTEGER NOT NULL DEFAULT 15000,
  max_retries INTEGER NOT NULL DEFAULT 1,
  payment_gateway_provider TEXT NOT NULL DEFAULT 'paystack',
  paystack_secret_key_encrypted TEXT,
  paystack_secret_key_last4 TEXT,
  payment_webhook_secret_encrypted TEXT,
  is_enabled INTEGER NOT NULL DEFAULT 1,
  last_health_status TEXT NOT NULL DEFAULT 'mock_mode',
  last_health_message TEXT NOT NULL DEFAULT 'Running in mock testing mode until your Hubbu API URL, key, and endpoint paths are saved.',
  last_health_checked_at TEXT,
  updated_by_admin_id INTEGER REFERENCES admins(id),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 13. API Request Logs (redacted)
CREATE TABLE IF NOT EXISTS api_request_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER REFERENCES verification_requests(id) ON DELETE SET NULL,
  service_code TEXT NOT NULL,
  endpoint_path TEXT NOT NULL,
  http_method TEXT NOT NULL,
  http_status INTEGER,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  environment TEXT NOT NULL DEFAULT 'mock',
  request_redacted TEXT NOT NULL DEFAULT '{}',
  response_redacted TEXT NOT NULL DEFAULT '{}',
  error_code TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS api_logs_created_idx ON api_request_logs(created_at);
CREATE INDEX IF NOT EXISTS api_logs_service_idx ON api_request_logs(service_code);

-- 14. Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  actor_role TEXT NOT NULL DEFAULT 'system',
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT NOT NULL DEFAULT '',
  details_redacted TEXT NOT NULL DEFAULT '{}',
  ip_address TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS audit_logs_created_idx ON audit_logs(created_at);

-- 15. Customer Developer API Keys
CREATE TABLE IF NOT EXISTS customer_api_keys (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  key_prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  is_active INTEGER NOT NULL DEFAULT 1,
  last_used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS customer_api_keys_user_idx ON customer_api_keys(user_id);

-- 16. Paystack Dedicated Virtual Accounts
CREATE TABLE IF NOT EXISTS dedicated_virtual_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'paystack',
  customer_code TEXT,
  provider_account_id TEXT,
  account_name TEXT,
  account_number TEXT UNIQUE,
  bank_name TEXT,
  bank_slug TEXT,
  currency TEXT NOT NULL DEFAULT 'NGN',
  status TEXT NOT NULL DEFAULT 'not_requested',
  assignment_reference TEXT,
  failure_reason TEXT,
  assigned_at TEXT,
  last_webhook_event_id TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS dva_user_status_idx ON dedicated_virtual_accounts(user_id, status);
CREATE INDEX IF NOT EXISTS dva_customer_code_idx ON dedicated_virtual_accounts(customer_code);
CREATE INDEX IF NOT EXISTS dva_status_idx ON dedicated_virtual_accounts(status);
