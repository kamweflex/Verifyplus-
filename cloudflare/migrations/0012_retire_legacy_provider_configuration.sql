-- Retire the legacy identity-provider switcher. Preserve Paystack columns and all
-- customer, wallet, payment, verification-history and result records.
-- If a saved Zainverify configuration exists, promote its encrypted key and routes
-- into the single active configuration before dropping the provider-switch table.
UPDATE api_configurations
SET provider_name = 'Zainverify',
    base_url = (SELECT base_url FROM provider_api_configurations WHERE lower(provider_name) = 'zainverify' LIMIT 1),
    environment = (SELECT environment FROM provider_api_configurations WHERE lower(provider_name) = 'zainverify' LIMIT 1),
    api_key_encrypted = (SELECT api_key_encrypted FROM provider_api_configurations WHERE lower(provider_name) = 'zainverify' LIMIT 1),
    api_key_last4 = (SELECT api_key_last4 FROM provider_api_configurations WHERE lower(provider_name) = 'zainverify' LIMIT 1),
    auth_header_type = 'bearer',
    auth_header_name = 'Authorization',
    endpoint_mappings_json = (SELECT endpoint_mappings_json FROM provider_api_configurations WHERE lower(provider_name) = 'zainverify' LIMIT 1),
    timeout_ms = (SELECT timeout_ms FROM provider_api_configurations WHERE lower(provider_name) = 'zainverify' LIMIT 1),
    max_retries = (SELECT max_retries FROM provider_api_configurations WHERE lower(provider_name) = 'zainverify' LIMIT 1),
    is_enabled = (SELECT is_enabled FROM provider_api_configurations WHERE lower(provider_name) = 'zainverify' LIMIT 1),
    updated_by_admin_id = (SELECT updated_by_admin_id FROM provider_api_configurations WHERE lower(provider_name) = 'zainverify' LIMIT 1),
    updated_at = (SELECT updated_at FROM provider_api_configurations WHERE lower(provider_name) = 'zainverify' LIMIT 1)
WHERE id = (SELECT id FROM api_configurations ORDER BY id DESC LIMIT 1)
  AND EXISTS (SELECT 1 FROM provider_api_configurations WHERE lower(provider_name) = 'zainverify');

-- If no Zainverify row exists in the retired provider table, clear the old provider
-- credential only when the active row is not already Zainverify. Preserve a Zainverify
-- key that was saved directly into api_configurations before this migration.
UPDATE api_configurations
SET provider_name = 'Zainverify',
    base_url = 'https://zainverify.com.ng',
    environment = 'mock',
    api_key_encrypted = NULL,
    api_key_last4 = NULL,
    auth_header_type = 'bearer',
    auth_header_name = 'Authorization',
    endpoint_mappings_json = '{}',
    is_enabled = 0,
    last_health_status = 'mock_mode',
    last_health_message = 'Zainverify must be configured and verified before live submissions are enabled.',
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE id = (SELECT id FROM api_configurations ORDER BY id DESC LIMIT 1)
  AND lower(COALESCE(provider_name, '')) <> 'zainverify'
  AND NOT EXISTS (SELECT 1 FROM provider_api_configurations WHERE lower(provider_name) = 'zainverify');

-- Zainverify has no sandbox environment; normalize old values safely.
UPDATE api_configurations
SET environment = CASE WHEN lower(environment) = 'live' THEN 'live' ELSE 'mock' END
WHERE id = (SELECT id FROM api_configurations ORDER BY id DESC LIMIT 1);

-- Replace all saved external endpoint mappings with the documented Zainverify routes.
-- Keep VerifyPlus-owned pricing metadata for its internal admin workflows.
UPDATE api_configurations
SET endpoint_mappings_json = json_object(
  'nin.verify', json('{"path":"/api/verification/nin_by_nin.php","method":"POST"}'),
  'bvn.verify', json('{"path":"/api/verification/bvn_full_details_slip.php","method":"POST"}'),
  'nin.personalisation', json('{"path":"/api/verification/personalization.php","method":"POST"}'),
  'ipe.clearance', json('{"path":"/api/verification/ipe.php","method":"POST"}'),
  'ipe.modification', json('{"path":"/api/verification/ipe_modification.php","method":"POST"}'),
  'cac.verify', json('{"path":"/api/verification/lookup.php","method":"POST"}'),
  '__nin_validation_prices__', json(json_extract(CASE WHEN json_valid(endpoint_mappings_json) THEN endpoint_mappings_json ELSE '{}' END, '$.__nin_validation_prices__')),
  '__nin_mod_pricing__', json(json_extract(CASE WHEN json_valid(endpoint_mappings_json) THEN endpoint_mappings_json ELSE '{}' END, '$.__nin_mod_pricing__')),
  '__zainverify_catalog', json(json_extract(CASE WHEN json_valid(endpoint_mappings_json) THEN endpoint_mappings_json ELSE '{}' END, '$.__zainverify_catalog')),
  '__low_balance_alert__', json(json_extract(CASE WHEN json_valid(endpoint_mappings_json) THEN endpoint_mappings_json ELSE '{}' END, '$.__low_balance_alert__')),
  '__site_theme__', json(json_extract(CASE WHEN json_valid(endpoint_mappings_json) THEN endpoint_mappings_json ELSE '{}' END, '$.__site_theme__')),
  '__virtual_purchase_pricing__', json(json_extract(CASE WHEN json_valid(endpoint_mappings_json) THEN endpoint_mappings_json ELSE '{}' END, '$.__virtual_purchase_pricing__'))
)
WHERE id = (SELECT id FROM api_configurations ORDER BY id DESC LIMIT 1);

-- The single active configuration now owns Zainverify only. Drop all saved
-- provider-switch records, including encrypted credentials for retired providers.
-- Disable legacy static services without a documented Zainverify route.
-- Manual NIN Validation and NIN Modification remain separate internal queues.
UPDATE verification_services
SET is_enabled = 0, updated_at = CURRENT_TIMESTAMP
WHERE code IN ('nin_info_match', 'bvn_info_match', 'bvn_modification', 'bvn_retrieval');

DROP TABLE IF EXISTS provider_api_configurations;
