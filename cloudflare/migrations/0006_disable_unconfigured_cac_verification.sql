-- CAC verification must remain unavailable until an approved provider endpoint mapping,
-- production credentials, and the required authorization basis have been verified.
-- This migration is idempotent and does not alter pricing or customer/financial data.
UPDATE verification_services
SET is_enabled = 0
WHERE code = 'cac_verify';
