/**
 * Zainverify API adapter.
 *
 * Zainverify authenticates JSON POST requests with an api_key body property.
 * Keep this provider-specific behaviour separate from the legacy Hubbu adapter.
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
}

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
};

const FIXED_PATHS: Record<string, string> = {
  nin_personalisation: '/api/verification/personalization.php',
  nin_validation: '/api/verification/validation.php',
  cac_verify: '/api/verification/lookup.php',
  ipe_clearance: '/api/verification/ipe.php',
  ipe_modification_clearance: '/api/verification/ipe_modification.php',
  ipe_modification: '/api/verification/ipe_modification.php',
};

export function isZainverifyProvider(providerName: string): boolean {
  return providerName.trim().toLowerCase() === 'zainverify';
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
    if (verificationMethod === 'tracking_id') return null; // Tracking IDs belong to the documented IPE/personalisation workflows.
    const path = NIN_SLIP_PATHS[slipType];
    return path ? { path, method: 'POST' } : null;
  }
  if (serviceCode === 'bvn_verify') {
    const path = BVN_PATHS[slipType];
    return path ? { path, method: 'POST' } : null;
  }
  if (serviceCode === 'cac_verify' || serviceCode.startsWith('zv_lookup_')) return { path: '/api/verification/lookup.php', method: 'POST' };
  const path = FIXED_PATHS[serviceCode];
  return path ? { path, method: 'POST' } : null;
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
  if (serviceCode.startsWith('zv_lookup_')) {
    payload.service = serviceCode.slice('zv_lookup_'.length);
    for (const [key, value] of Object.entries(fields)) payload[key] = value;
    return payload;
  }
  if (serviceCode === 'cac_verify') {
    payload.service = 'cac_basic';
    payload.rc_number = (fields.rcNumber || fields.rc_number || '').replace(/^(RC|BN)\s*/i, '');
    payload.company_type = (fields.companyType || fields.company_type || 'RC').toUpperCase();
    return payload;
  }
  if (serviceCode === 'nin_validation') {
    payload.nin = fields.nin || '';
    payload.error_type = fields.errorType || fields.error_type || '';
    return payload;
  }
  return null;
}

export function zainverifyStatusPath(serviceCode: string): string | null {
  if (serviceCode === 'ipe_clearance') return '/api/verification/ipe_status.php';
  if (serviceCode === 'ipe_modification_clearance' || serviceCode === 'ipe_modification') return '/api/verification/ipe_modification_status.php';
  if (serviceCode === 'nin_validation') return '/api/verification/validation_status.php';
  if (serviceCode === 'nin_personalisation') return '/api/verification/personalization_status.php';
  return null;
}

export function buildZainverifyStatusPayload(serviceCode: string, apiKey: string, providerReference: string): Record<string, string> {
  const payload: Record<string, string> = { api_key: apiKey.trim() };
  if (serviceCode === 'ipe_clearance' || serviceCode === 'ipe_modification_clearance' || serviceCode === 'ipe_modification') {
    payload.trackingID = providerReference;
  } else if (serviceCode === 'nin_validation') {
    payload.ticket_id = providerReference;
    payload.transaction_id = providerReference;
  } else if (serviceCode === 'nin_personalisation') {
    payload.transaction_id = providerReference;
  }
  return payload;
}
