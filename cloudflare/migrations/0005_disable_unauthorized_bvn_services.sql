-- BVN database access is restricted and must never be enabled by a default catalog seed.
-- Re-enable an individual BVN service only after the Worker authorization evidence is configured
-- and the operator has verified the applicable CBN/financial-institution approval.
UPDATE verification_services
SET is_enabled = 0
WHERE code IN ('bvn_verify', 'bvn_info_match', 'bvn_modification', 'bvn_retrieval');
