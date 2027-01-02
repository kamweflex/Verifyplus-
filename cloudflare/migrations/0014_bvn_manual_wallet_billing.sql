-- BVN manual requests now use the standard wallet ledger and snapshot the amount charged.
-- Existing requests remain intact; obsolete "sent" entries are moved to "processing".
ALTER TABLE bvn_manual_requests ADD COLUMN amount_charged_kobo INTEGER NOT NULL DEFAULT 0;
ALTER TABLE bvn_manual_requests ADD COLUMN wallet_transaction_id INTEGER;
UPDATE bvn_manual_requests SET status='processing' WHERE status='sent';
