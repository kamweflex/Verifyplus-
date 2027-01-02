CREATE TABLE IF NOT EXISTS bvn_manual_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  reference TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('retrieval','modification')),
  idempotency_key TEXT NOT NULL,
  request_data_encrypted TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','sent','successful','rejected')),
  customer_consent INTEGER NOT NULL DEFAULT 0,
  admin_note TEXT,
  rejection_reason TEXT,
  admin_note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by_admin_id INTEGER,
  UNIQUE(user_id,idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_bvn_manual_requests_status_created ON bvn_manual_requests(status,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bvn_manual_requests_user_created ON bvn_manual_requests(user_id,created_at DESC);
