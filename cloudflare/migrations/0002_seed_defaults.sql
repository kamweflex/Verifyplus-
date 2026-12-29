-- Idempotent default roles & permissions seed for Cloudflare D1
-- Safe to run on both fresh D1 databases and before importing existing Postgres data.

INSERT OR IGNORE INTO permissions (code, description) VALUES
  ('overview:read', 'View administrator analytics overview'),
  ('customers:manage', 'View, search, suspend, and activate customers'),
  ('verifications:read', 'Inspect verification requests and redacted provider statuses'),
  ('pricing:manage', 'Manage service pricing, margins, and enablement'),
  ('api_config:manage', 'Configure verification provider credentials and health checks'),
  ('finance:manage', 'Inspect wallet ledger, payments, refunds, and export CSV reports'),
  ('audit:read', 'Read platform audit logs and redacted API request logs'),
  ('admins:manage', 'Add, edit, audit, and assign permissions to other administrators');

INSERT OR IGNORE INTO roles (name, description, is_system) VALUES
  ('Super Admin', 'Full platform configuration, finance, and security access', 1),
  ('Compliance Officer', 'Read verifications, customers, and audit logs', 1),
  ('Finance Manager', 'Manage pricing, wallets, payments, and financial exports', 1);

-- Grant all permissions to Super Admin
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.name = 'Super Admin';

-- Grant Compliance Officer permissions
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
  ON p.code IN ('overview:read', 'customers:manage', 'verifications:read', 'audit:read')
WHERE r.name = 'Compliance Officer';

-- Grant Finance Manager permissions
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
  ON p.code IN ('overview:read', 'pricing:manage', 'finance:manage', 'verifications:read')
WHERE r.name = 'Finance Manager';
