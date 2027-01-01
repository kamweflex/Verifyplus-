-- Make the complete verification catalogue visible/enabled in production.
-- This flag controls catalogue availability only. It does NOT grant provider access,
-- legal authorization, or permission to charge customers.
-- Runtime routes retain the paid-trial allowlist, BVN authorization checks,
-- explicit provider mapping checks, and NIN Modification trial restrictions.
-- No customer, wallet, payment, credential, or encrypted data is modified.
UPDATE verification_services
SET is_enabled = 1;
