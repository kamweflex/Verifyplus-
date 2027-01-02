-- Add an expiring per-request lease for safe scheduled reconciliation.
-- These fields do not change customer balances, verification statuses, or provider settings.
ALTER TABLE verification_requests ADD COLUMN reconciliation_claim_token TEXT;
ALTER TABLE verification_requests ADD COLUMN reconciliation_claimed_at INTEGER;

CREATE INDEX IF NOT EXISTS idx_verification_requests_reconciliation_queue
  ON verification_requests(environment, status, provider_status, created_at);
