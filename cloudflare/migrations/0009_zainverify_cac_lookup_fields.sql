-- Add the provider-required CAC entity type to the existing CAC verification form.
-- This does not change prices, enable services, or call the provider.
UPDATE verification_services
SET input_fields_json = '[{"name":"rcNumber","label":"CAC RC / BN Number","type":"text","placeholder":"RC1234567 or BN1234567","required":true,"sensitive":false,"helpText":"Enter the registered RC or BN number."},{"name":"companyType","label":"Registration Type","type":"text","placeholder":"RC, BN, IT, LP or LLP","required":true,"pattern":"^(RC|BN|IT|LP|LLP|rc|bn|it|lp|llp)$","sensitive":false,"helpText":"Use RC for company, BN for business name, IT for incorporated trustees, LP or LLP for partnership."}]'
WHERE code = 'cac_verify';
