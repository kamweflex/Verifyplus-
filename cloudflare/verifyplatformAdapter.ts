/**
 * VerifyPlatform API adapter.
 *
 * The official API uses api_key in JSON bodies for lookup/queue APIs, but
 * Bearer authentication with multipart form-data for manual modification orders.
 * Never log or return the credential or raw identity payload.
 */
export type VerifyPlatformRequest =
  | { path: string; method: 'POST'; headers: Record<string, string>; body: Record<string, unknown>; contentType: 'json' }
  | { path: string; method: 'POST'; headers: Record<string, string>; body: Record<string, string>; contentType: 'form' };

export interface VerifyPlatformInput {
  serviceCode: string;
  fields: Record<string, string>;
  apiKey: string;
  slipType?: string;
  verificationMethod?: string;
  reference?: string;
}

const ROOT = '/api/verification/';

const NIN_BY_NIN: Record<string, string> = {
  premium: 'nin_by_nin.php',
  standard: 'nin_standard_slip.php',
  regular: 'nin_regular_slip.php',
  basic: 'nin_basic_slip.php',
  vnin: 'vnin_slip.php',
};
const NIN_BY_PHONE: Record<string, string> = {
  premium: 'nin_by_phone_premium.php',
  standard: 'nin_by_phone_standard.php',
  regular: 'nin_by_phone_regular.php',
};
const BVN_SLIPS: Record<string, string> = {
  premium: 'bvn_premium_slip.php',
  standard: 'bvn_full_details_slip.php',
};

export const VERIFYPLATFORM_LOOKUP_SERVICES = [
  'tin', 'tin_by_nin', 'tin_by_phone', 'tin_by_cac', 'tcc', 'business_tax',
  'cac_basic', 'cac_advance', 'cac_premium', 'scuml',
  'voters_card', 'drivers_license', 'passport', 'plate_number', 'plate_advance',
  'vin_chassis', 'bank_account', 'bank_account_match', 'bvn_bank_verify', 'meter_address',
] as const;

const LOOKUP_FIELDS: Record<string, readonly string[]> = {
  tin: ['number'], tin_by_nin: ['number'], tin_by_phone: ['number'], tin_by_cac: ['number'],
  tcc: ['tcc_number', 'tin_or_firs_id'], business_tax: ['tax_number'],
  cac_basic: ['rc_number', 'company_type'], cac_advance: ['rc_number', 'company_type'],
  cac_premium: ['rc_number', 'company_type'], scuml: ['company_number'],
  voters_card: ['number', 'first_name', 'last_name', 'dob', 'state', 'lga'],
  drivers_license: ['number', 'first_name', 'last_name'], passport: ['number', 'nin', 'dob'],
  plate_number: ['vehicle_number'], plate_advance: ['vehicle_number'], vin_chassis: ['vin'],
  bank_account: ['number', 'bank_code'], bank_account_match: ['number', 'bank_code', 'customer_name'],
  bvn_bank_verify: ['bvn', 'bankCode', 'bankAccount'], meter_address: ['meter_number', 'electricity_company'],
};

export const VERIFYPLATFORM_MANUAL_SERVICES = [\n  'nin_modification', 'bvn_modification', 'cac_registration', 'nin_attestation',\n  'bvn_licence', 'self_service_modification', 'modification_after_delinking', 'bvn_crm',\n] as const;\n\nconst MANUAL_SERVICES: Record<string, string> = {
  nin_modification: 'nin_modification.php',
  bvn_modification: 'bvn_modification.php',
  cac_registration: 'cac_registration.php',
  nin_attestation: 'nin_attestation.php',
  bvn_licence: 'bvn_licence.php',
  self_service_modification: 'self_service_modification.php',
  modification_after_delinking: 'modification_after_delinking.php',
  bvn_crm: 'bvn_crm.php',
};

export function resolveVerifyPlatformManualCode(serviceCode: string): { serviceCode: string; type: string | null } | null {
  if (resolveVerifyPlatformManualCode(serviceCode)) {
    return { serviceCode, type: null };
  }
  if (!serviceCode.startsWith('vp_manual_')) return null;
  const suffix = serviceCode.slice('vp_manual_'.length);
  const service = [...VERIFYPLATFORM_MANUAL_SERVICES].sort((a, b) => b.length - a.length)
    .find((candidate) => suffix.startsWith(candidate + '_'));
  if (!service) return null;
  const type = suffix.slice(service.length + 1);
  return /^[a-z0-9_.-]{1,64}$/.test(type) ? { serviceCode: service, type } : null;
}

export function isVerifyPlatformProvider(name: string): boolean {
  return name.trim().toLowerCase() === 'verifyplatform';
}

export function verifyPlatformMapping(
  serviceCode: string,
  slipType = 'regular',
  method = 'nin',
): { path: string; method: 'POST' } | null {
  if (serviceCode === 'nin_verify') {
    if (method === 'phone') {
      const endpoint = NIN_BY_PHONE[slipType];
      return endpoint ? { path: ROOT + endpoint, method: 'POST' } : null;
    }
    if (method === 'demographic') return { path: ROOT + 'nin_by_demo.php', method: 'POST' };
    if (method !== 'nin') return null;
    const endpoint = NIN_BY_NIN[slipType];
    return endpoint ? { path: ROOT + endpoint, method: 'POST' } : null;
  }
  if (serviceCode === 'bvn_verify') {
    const endpoint = BVN_SLIPS[slipType];
    return endpoint ? { path: ROOT + endpoint, method: 'POST' } : null;
  }
  const fixed: Record<string, string> = {
    bvn_retrieval: 'bvn_retrieval.php',
    ipe_clearance: 'ipe.php',
    ipe_modification_clearance: 'ipe_modification.php',
    nin_validation: 'validation.php',
    nin_personalisation: 'personalization.php',
    cac_verify: 'lookup.php',
  };
  const manualCode = resolveVerifyPlatformManualCode(serviceCode);
  const endpoint = fixed[serviceCode] || MANUAL_SERVICES[serviceCode] || (manualCode ? MANUAL_SERVICES[manualCode.serviceCode] : undefined);
  if (endpoint) return { path: ROOT + endpoint, method: 'POST' };
  if (serviceCode.startsWith('vp_lookup_')) {
    const code = serviceCode.slice('vp_lookup_'.length);
    return (VERIFYPLATFORM_LOOKUP_SERVICES as readonly string[]).includes(code)
      ? { path: ROOT + 'lookup.php', method: 'POST' } : null;
  }
  return null;
}

function cleanFields(fields: Record<string, string>, allow: readonly string[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const key of allow) {
    const value = fields[key];
    if (typeof value === 'string' && value.trim()) result[key] = value.trim();
  }
  return result;
}

export function buildVerifyPlatformRequest(input: VerifyPlatformInput): VerifyPlatformRequest | null {
  const apiKey = input.apiKey.trim();
  if (!apiKey) return null;
  const { serviceCode, fields } = input;
  const slip = (input.slipType || 'regular').toLowerCase();
  const method = (input.verificationMethod || 'nin').toLowerCase();
  const mapping = verifyPlatformMapping(serviceCode, slip, method);
  if (!mapping) return null;

  const json = (payload: Record<string, unknown>): VerifyPlatformRequest => ({
    path: mapping.path, method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: { api_key: apiKey, ...payload }, contentType: 'json',
  });
  const form = (payload: Record<string, string>): VerifyPlatformRequest => ({
    path: mapping.path, method: 'POST',
    headers: { Accept: 'application/json', Authorization: 'Bearer ' + apiKey },
    body: payload, contentType: 'form',
  });

  if (serviceCode === 'nin_verify') {
    if (method === 'phone') return json({ nin: fields.phone || '' });
    if (method === 'demographic') {
      const dob = fields.dateOfBirth || fields.dob || '';
      const formatted = /^\d{4}-\d{2}-\d{2}$/.test(dob) ? dob.slice(8, 10) + '-' + dob.slice(5, 7) + '-' + dob.slice(0, 4) : dob;
      return json({ firstname: fields.firstName || fields.firstname || '', lastname: fields.lastName || fields.lastname || '', dob: formatted, gender: (fields.gender || '').toUpperCase() });
    }
    return json({ nin: fields.nin || '' });
  }
  if (serviceCode === 'bvn_verify') return json({ bvn: fields.bvn || '' });
  if (serviceCode === 'bvn_retrieval') return json({
    phone: fields.phone || fields.phone_number || '',
    first_name: fields.firstName || fields.first_name || '',
    last_name: fields.lastName || fields.last_name || '',
  });
  if (serviceCode === 'ipe_clearance' || serviceCode === 'ipe_modification_clearance') {
    return json({ trackingID: fields.trackingId || fields.trackingID || '' });
  }
  if (serviceCode === 'nin_validation') {
    const types: Record<string, string> = {
      'No Record Found': 'no_record', 'SIM Validation': 'sim',
      'Bank Validation': 'bank_validation', 'Modification Validation': 'modification',
      'Photographic Error': 'photo_error',
    };
    const rawType = fields.validationType || fields.error_type || '';
    return json({ nin: fields.nin || '', error_type: types[rawType] || rawType });
  }
  if (serviceCode === 'nin_personalisation') {
    return json({ tracking_id: fields.trackingId || fields.tracking_id || '' });
  }
  if (serviceCode === 'cac_verify' || serviceCode.startsWith('vp_lookup_')) {
    const service = serviceCode === 'cac_verify' ? 'cac_basic' : serviceCode.slice('vp_lookup_'.length);
    if (!(VERIFYPLATFORM_LOOKUP_SERVICES as readonly string[]).includes(service)) return null;
    const allow = LOOKUP_FIELDS[service];
    if (!allow) return null;
    const lookupFields = cleanFields(fields, allow);
    if (service.startsWith('cac_')) {
      if (!lookupFields.rc_number && fields.rcNumber) lookupFields.rc_number = fields.rcNumber.trim().replace(/^(RC|BN)\\s*/i, '');
      if (!lookupFields.company_type && fields.companyType) lookupFields.company_type = fields.companyType.trim().toUpperCase();
    }
    if (!Object.keys(lookupFields).length) return null;
    return json({ service, ...lookupFields });
  }
  const manualCode = resolveVerifyPlatformManualCode(serviceCode);
  if (manualCode) {
    const providerServiceCode = manualCode.serviceCode;
    // Manual order endpoints require multipart/form-data and Bearer authentication.
    // Preserve explicitly supplied blank optional fields because the provider requires
    // some "may be empty" parameters to be present in the form body.
    const payload: Record<string, string> = {};
    for (const [key, value] of Object.entries(fields)) {
      if (/^[A-Za-z][A-Za-z0-9_]{0,49}$/.test(key) && typeof value === 'string') payload[key] = value;
    }
    payload.reference = input.reference || '';
    if (manualCode.type) payload.type = manualCode.type;
    else if (['nin_modification', 'bvn_modification', 'cac_registration', 'self_service_modification', 'modification_after_delinking'].includes(providerServiceCode)) {
      payload.type = fields.type || fields.modificationType || '';
    }
    return form(payload);
  }
  return null;
}

export function verifyPlatformStatusMapping(serviceCode: string): { path: string; referenceField: string } | null {
  const map: Record<string, { path: string; referenceField: string }> = {
    bvn_retrieval: { path: ROOT + 'bvn_retrieval_status.php', referenceField: 'transaction_id' },
    ipe_clearance: { path: ROOT + 'ipe_status.php', referenceField: 'trackingID' },
    ipe_modification_clearance: { path: ROOT + 'ipe_modification_status.php', referenceField: 'trackingID' },
    nin_validation: { path: ROOT + 'validation_status.php', referenceField: 'transaction_id' },
    nin_personalisation: { path: ROOT + 'personalization_status.php', referenceField: 'transaction_id' },
    nin_modification: { path: ROOT + 'request_status.php', referenceField: 'transaction_id' },
    bvn_modification: { path: ROOT + 'request_status.php', referenceField: 'transaction_id' },
    cac_registration: { path: ROOT + 'request_status.php', referenceField: 'transaction_id' },
    nin_attestation: { path: ROOT + 'request_status.php', referenceField: 'transaction_id' },
    bvn_licence: { path: ROOT + 'request_status.php', referenceField: 'transaction_id' },
    self_service_modification: { path: ROOT + 'request_status.php', referenceField: 'transaction_id' },
    modification_after_delinking: { path: ROOT + 'request_status.php', referenceField: 'transaction_id' },
    bvn_crm: { path: ROOT + 'request_status.php', referenceField: 'transaction_id' },
  };
  const manualCode = resolveVerifyPlatformManualCode(serviceCode);
  return map[manualCode?.serviceCode || serviceCode] || null;
}

export function buildVerifyPlatformStatusPayload(
  serviceCode: string, apiKey: string, providerReference: string,
): Record<string, string> {
  const mapping = verifyPlatformStatusMapping(serviceCode);
  // Manual work orders authenticate with Bearer in the header; request_status accepts
  // the provider transaction_id in its JSON body. Other async APIs use api_key in-body.
  if ((VERIFYPLATFORM_MANUAL_SERVICES as readonly string[]).includes(serviceCode)) {
    return { transaction_id: providerReference };
  }
  const payload: Record<string, string> = { api_key: apiKey.trim() };
  if (mapping?.referenceField === 'trackingID') payload.trackingID = providerReference;
  else payload.transaction_id = providerReference;
  return payload;
}
