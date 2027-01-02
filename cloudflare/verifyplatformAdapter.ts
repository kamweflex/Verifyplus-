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

const MANUAL_SERVICES: Record<string, string> = {
  nin_modification: 'nin_modification.php',
  bvn_modification: 'bvn_modification.php',
  cac_registration: 'cac_registration.php',
  nin_attestation: 'nin_attestation.php',
  bvn_licence: 'bvn_licence.php',
  self_service_modification: 'self_service_modification.php',
  modification_after_delinking: 'modification_after_delinking.php',
  bvn_crm: 'bvn_crm.php',
};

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
  const endpoint = fixed[serviceCode] || MANUAL_SERVICES[serviceCode];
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
      const formatted = /^\\d{4}-\\d{2}-\\d{2}$/.test(dob) ? dob.slice(8, 10) + '-' + dob.slice(5, 7) + '-' + dob.slice(0, 4) : dob;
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
    const allow = Object.keys(fields).filter((key) => /^[A-Za-z][A-Za-z0-9_]{0,49}$/.test(key));
    return json({ service, ...cleanFields(fields, allow) });
  }
  if (MANUAL_SERVICES[serviceCode]) {
    const allowed = Object.keys(fields).filter((key) => /^[A-Za-z][A-Za-z0-9_]{0,49}$/.test(key));
    const payload = cleanFields(fields, allowed);
    payload.reference = input.reference || '';
    if (serviceCode === 'nin_modification' || serviceCode === 'bvn_modification') {
      payload.type = fields.modificationType || fields.type || '';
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
    nin_modification: { path: ROOT + 'request_status.php', referenceField: 'reference' },
    bvn_modification: { path: ROOT + 'request_status.php', referenceField: 'reference' },
  };
  return map[serviceCode] || null;
}

export function buildVerifyPlatformStatusPayload(
  serviceCode: string, apiKey: string, providerReference: string,
): Record<string, string> {
  const payload: Record<string, string> = { api_key: apiKey.trim() };
  const mapping = verifyPlatformStatusMapping(serviceCode);
  if (mapping?.referenceField === 'trackingID') payload.trackingID = providerReference;
  else if (mapping?.referenceField === 'reference') payload.reference = providerReference;
  else if (serviceCode === 'nin_validation') payload.transaction_id = providerReference;
  else payload.transaction_id = providerReference;
  return payload;
}
