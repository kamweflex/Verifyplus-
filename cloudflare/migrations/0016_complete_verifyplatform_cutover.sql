-- Complete the identity-provider cutover to VerifyPlatform.
-- Only provider configuration/routing rows are changed. Paystack credentials,
-- customer accounts, wallets, payment ledgers and verification history are untouched.

-- Ensure an old provider row cannot remain the active provider. If a new
-- VerifyPlatform row is absent, retain a disabled empty configuration shell so
-- the administrator can save the correct credential without reusing old secrets.
UPDATE provider_api_configurations
SET provider_name = 'VerifyPlatform',
    base_url = 'https://verifyplatform.com',
    environment = 'mock',
    api_key_encrypted = NULL,
    api_key_last4 = NULL,
    auth_header_type = 'api_key_body',
    auth_header_name = 'api_key',
    endpoint_mappings_json = '{}',
    is_enabled = 0,
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE lower(provider_name) = 'zainverify'
  AND NOT EXISTS (
    SELECT 1 FROM provider_api_configurations
    WHERE lower(provider_name) = 'verifyplatform'
  );

-- Move any service routing references to the sole provider, but keep them
-- disabled until each service independently passes its readiness checks.
UPDATE verification_provider_routes
SET provider_name = 'VerifyPlatform',
    is_enabled = 0,
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE lower(provider_name) = 'zainverify'
  AND EXISTS (
    SELECT 1 FROM provider_api_configurations
    WHERE lower(provider_name) = 'verifyplatform'
  );

DELETE FROM verification_provider_routes WHERE lower(provider_name) = 'zainverify';
DELETE FROM provider_api_configurations WHERE lower(provider_name) = 'zainverify';

-- The legacy shared row now contains payment credentials and VerifyPlus-owned
-- metadata only. Clear its retired identity-provider credential and endpoint
-- mappings while preserving Paystack columns and internal pricing/theme data.
UPDATE api_configurations
SET provider_name = 'VerifyPlatform',
    base_url = 'https://verifyplatform.com',
    environment = 'mock',
    api_key_encrypted = NULL,
    api_key_last4 = NULL,
    auth_header_type = 'api_key_body',
    auth_header_name = 'api_key',
    endpoint_mappings_json = json_remove(
      CASE WHEN json_valid(endpoint_mappings_json) THEN endpoint_mappings_json ELSE '{}' END,
      '$."nin.verify"',
      '$."bvn.verify"',
      '$."nin.personalisation"',
      '$."ipe.clearance"',
      '$."ipe.modification"',
      '$."cac.verify"',
      '$.__zainverify_catalog'
    ),
    is_enabled = 0,
    last_health_status = 'not_checked',
    last_health_message = 'VerifyPlatform is managed in its dedicated configuration panel.',
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE id = (SELECT id FROM api_configurations ORDER BY id DESC LIMIT 1);
