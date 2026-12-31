-- Reassert the safety gate after catalog seeding: unapproved BVN and unconfigured CAC
-- services must not be enabled by an earlier seed or manual configuration.
-- This only changes service availability; it does not touch customer, wallet, or payment data.
UPDATE verification_services
SET is_enabled = 0
WHERE code IN ('bvn_verify', 'bvn_info_match', 'bvn_modification', 'bvn_retrieval', 'cac_verify');
