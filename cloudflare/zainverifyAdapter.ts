/**
 * Zainverify API adapter.
 *
 * Zainverify authenticates JSON POST requests with an api_key body property.
 * This is the sole external identity-verification provider adapter for VerifyPlus.
 * No credentials or identity values are logged by this module.
 */
export interface ZainverifyMapping {
  path: string;
  method: 'POST';
}

export interface ZainverifyRequestInput {
  serviceCode: string;
  operation: string;
  fields: Record<string, string>;
  slipType?: string;
  verificationMethod?: string;
  apiKey: string;
  /** Provider-synced field names from verification_services.input_fields_json. */
  allowedFieldNames?: string[];
}

const LOOKUP_PATH = '/api/verification/lookup.php';

/** The complete 20-service instant lookup catalogue published by Zainverify. */
export const ZAINVERIFY_INSTANT_LOOKUP_SERVICES = [
  'tin', 'tin_by_nin', 'tin_by_phone', 'tin_by_cac', 'tcc', 'business_tax',
  'cac_basic', 'cac_advance', 'cac_premium', 'scuml',
  'voters_card', 'drivers_license', 'passport',
  'plate_number', 'plate_advance', 'vin_chassis',
  'bank_account', 'bank_account_match', 'bvn_bank_verify', 'meter_address',
] as const;

const LOOKUP_FIELDS: Record<string, readonly string[]> = {
  tin: ['number'],
  tin_by_nin: ['number'],
  tin_by_phone: ['number'],
  tin_by_cac: ['number'],
  tcc: ['tcc_number', 'tin_or_firs_id'],
  business_tax: ['tax_number'],
  cac_basic: ['rc_number', 'company_type'],
  cac_advance: ['rc_number', 'company_type'],
  cac_premium: ['rc_number', 'company_type'],
  scuml: ['company_number'],
  voters_card: ['number', 'first_name', 'last_name', 'dob', 'state', 'lga'],
  drivers_license: ['number', 'first_name', 'last_name'],
  passport: ['number', 'nin', 'dob'],
  plate_number: ['vehicle_number'],
  plate_advance: ['vehicle_number'],
  vin_chassis: ['vin'],
  bank_account: ['number', 'bank_code'],
  bank_account_match: ['number', 'bank_code', 'customer_name'],
  bvn_bank_verify: ['bvn', 'bankCode', 'bankAccount', 'bank_code', 'number', 'account_number'],
  meter_address: ['meter_number', 'electricity_company'],
};

const NIN_SLIP_PATHS: Record<string, string> = {
  premium: '/api/verification/nin_by_nin.php',
  standard: '/api/verification/nin_standard_slip.php',
  regular: '/api/verification/nin_regular_slip.php',
  vnin: '/api/verification/vnin_slip.php',
  basic: '/api/verification/nin_basic_slip.php',
};

const NIN_PHONE_PATHS: Record<string, string> = {
  premium: '/api/verification/nin_by_phone_premium.php',
  standard: '/api/verification/nin_by_phone_standard.php',
  regular: '/api/verification/nin_by_phone_regular.php',
};

const BVN_PATHS: Record<string, string> = {
  premium: '/api/verification/bvn_premium_slip.php',
  standard: '/api/verification/bvn_full_details_slip.php',
  regular: '/api/verification/bvn_full_details_slip.php',
  full_details: '/api/verification/bvn_full_details_slip.php',
};

const FIXED_PATHS: Record<string, string> = {
  nin_personalisation: '/api/verification/personalization.php',
  cac_verify: LOOKUP_PATH,
  ipe_clearance: '/api/verification/ipe.php',
  ipe_modification_clearance: '/api/verification/ipe_modification.php',
  ipe_modification: '/api/verification/ipe_modification.php',
};

export function isZainverifyProvider(providerName: string): boolean {
  return providerName.trim().toLowerCase() === 'zainverify';
}

/** BVN + bank-account matching remains gated by documented CBN/financial-institution authorization. */
export function requiresBvnAccessAuthorization(serviceCode: string): boolean {
  return serviceCode.startsWith('bvn_') || serviceCode === 'zv_lookup_bvn_bank_verify';
}

export function getZainverifyMapping(
  serviceCode: string,
  slipType = 'regular',
  verificationMethod = 'nin',
): ZainverifyMapping | null {
  if (serviceCode === 'nin_verify') {
    if (verificationMethod === 'phone') {
      const path = NIN_PHONE_PATHS[slipType];
      return path ? { path, method: 'POST' } : null;
    }
    if (verificationMethod === 'demographic') return { path: '/api/verification/nin_by_demo.php', method: 'POST' };
    if (verificationMethod === 'tracking_id') return null;
    const path = NIN_SLIP_PATHS[slipType];
    return path ? { path, method: 'POST' } : null;
  }
  if (serviceCode === 'bvn_verify') {
    const normalizedBvnSlip = slipType === 'premium' ? 'premium' : (slipType || 'standard');
    const path = BVN_PATHS[normalizedBvnSlip];
    return path ? { path, method: 'POST' } : null;
  }
  if (serviceCode === 'cac_verify' || serviceCode.startsWith('zv_lookup_')) {
    const lookupCode = serviceCode === 'cac_verify' ? 'cac_basic' : serviceCode.slice('zv_lookup_'.length);
    return Object.prototype.hasOwnProperty.call(LOOKUP_FIELDS, lookupCode) ? { path: LOOKUP_PATH, method: 'POST' } : null;
  }
  const path = FIXED_PATHS[serviceCode];
  return path ? { path, method: 'POST' } : null;
}

function buildInstantLookupPayload(
  serviceCode: string,
  fields: Record<string, string>,
  providerFieldNames?: string[],
): Record<string, unknown> | null {
  const lookupCode = serviceCode === 'cac_verify' ? 'cac_basic' : serviceCode.slice('zv_lookup_'.length);
  const documentedFields = LOOKUP_FIELDS[lookupCode];
  if (!documentedFields) return null;
  const allowedFields = Array.isArray(providerFieldNames) && providerFieldNames.length
    ? [...new Set(providerFieldNames.filter((name) => /^[A-Za-z][A-Za-z0-9_]{0,49}$/.test(name)))].slice(0, 20)
    : documentedFields;
  if (!allowedFields.length) return null;

  const payload: Record<string, unknown> = { service: lookupCode };
  for (const key of allowedFields) {
    const value = fields[key];
    if (typeof value === 'string' && value.trim()) payload[key] = value.trim();
  }
  if (lookupCode.startsWith('cac_')) {
    const rc = fields.rc_number || fields.rcNumber || '';
    const companyType = fields.company_type || fields.companyType || '';
    if (!payload.rc_number && rc.trim()) payload.rc_number = rc.trim();
    if (!payload.company_type && companyType.trim()) payload.company_type = companyType.trim();
  }

  // Zainverify accepts documented aliases for BVN/account matching.
  if (lookupCode === 'bvn_bank_verify') {
    if (!payload.bankCode && fields.bank_code) payload.bankCode = fields.bank_code.trim();
    if (!payload.bankAccount && (fields.number || fields.account_number)) {
      payload.bankAccount = (fields.number || fields.account_number).trim();
    }
  }
  if (lookupCode.startsWith('cac_')) {
    const rc = String(payload.rc_number || '').replace(/^(RC|BN)\s*/i, '');
    if (rc) payload.rc_number = rc;
    if (payload.company_type) payload.company_type = String(payload.company_type).toUpperCase();
  }

  // Never forward arbitrary form keys, secrets, or internal VerifyPlus metadata.
  // When a live provider catalogue is supplied, d1VerificationRoutes has already
  // validated every required field from that provider schema. Otherwise use the
  // documented static schema as a safe fallback for adapter-level calls and tests.
  if (!providerFieldNames?.length) {
    const requiredFields = documentedFields.filter((key) => !(lookupCode === 'bvn_bank_verify' && ['bank_code', 'number', 'account_number'].includes(key)));
    if (requiredFields.some((key) => !payload[key])) return null;
  }
  if (!Object.keys(payload).some((key) => key !== 'service')) return null;
  return payload;
}

export function buildZainverifyPayload(input: ZainverifyRequestInput): Record<string, unknown> | null {
  const { serviceCode, fields, apiKey } = input;
  if (!apiKey.trim()) return null;
  const payload: Record<string, unknown> = { api_key: apiKey.trim() };

  if (serviceCode === 'nin_verify') {
    if (input.verificationMethod === 'phone') payload.nin = fields.phone || '';
    else if (input.verificationMethod === 'demographic') {
      payload.firstname = fields.firstName || '';
      payload.lastname = fields.lastName || '';
      const dob = fields.dateOfBirth || '';
      payload.dob = /^\d{4}-\d{2}-\d{2}$/.test(dob) ? `${dob.slice(8, 10)}-${dob.slice(5, 7)}-${dob.slice(0, 4)}` : dob;
      payload.gender = (fields.gender || '').toUpperCase();
    } else payload.nin = fields.nin || '';
    return payload;
  }

  if (serviceCode === 'bvn_verify') {
    payload.bvn = fields.bvn || '';
    return payload;
  }
  if (serviceCode === 'nin_personalisation') {
    payload.tracking_id = fields.trackingId || fields.tracking_id || fields.nin || '';
    return payload;
  }
  if (serviceCode === 'ipe_clearance') {
    payload.trackingID = fields.trackingId || fields.trackingID || '';
    return payload;
  }
  if (serviceCode === 'ipe_modification_clearance' || serviceCode === 'ipe_modification') {
    payload.trackingID = fields.trackingId || fields.trackingID || '';
    return payload;
  }
  if (serviceCode === 'cac_verify' || serviceCode.startsWith('zv_lookup_')) {
    const lookupPayload = buildInstantLookupPayload(serviceCode, fields, input.allowedFieldNames);
    return lookupPayload ? { ...payload, ...lookupPayload } : null;
  }
  return null;
}

export function zainverifyStatusPath(serviceCode: string): string | null {
  if (serviceCode === 'ipe_clearance') return '/api/verification/ipe_status.php';
  if (serviceCode === 'ipe_modification_clearance' || serviceCode === 'ipe_modification') return '/api/verification/ipe_modification_status.php';
  if (serviceCode === 'nin_personalisation') return '/api/verification/personalization_status.php';
  return null;
}

export function buildZainverifyStatusPayload(serviceCode: string, apiKey: string, providerReference: string): Record<string, string> {
  const payload: Record<string, string> = { api_key: apiKey.trim() };
  if (serviceCode === 'ipe_clearance' || serviceCode === 'ipe_modification_clearance' || serviceCode === 'ipe_modification') {
    payload.trackingID = providerReference;
  } else if (serviceCode === 'nin_personalisation') {
    payload.transaction_id = providerReference;
  }
  return payload;
}
