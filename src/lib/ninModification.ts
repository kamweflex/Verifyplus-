export type NinModMode = 'standard' | 'dob_gap' | 'attestation' | 'delink_mod' | 'self_unlinking';

export interface NinModOptionDef {
  key: string;
  mode: NinModMode;
  label: string;
  defaultPriceKobo: number;
  hasDob?: boolean;
  hasName?: boolean;
  hasPhone?: boolean;
  hasAddress?: boolean;
  hasGender?: boolean;
  requiresAttestationFile?: boolean;
}

export const DEFAULT_AFFIDAVIT_ASSISTANCE_FEE_KOBO = 200_000; // ₦2,000

export const NIN_MOD_STANDARD_OPTIONS: NinModOptionDef[] = [
  {
    key: 'dob',
    mode: 'standard',
    label: 'Change of Date of Birth',
    defaultPriceKobo: 3_330_000,
    hasDob: true,
    requiresAttestationFile: true,
  },
  {
    key: 'name',
    mode: 'standard',
    label: 'Change of Name',
    defaultPriceKobo: 550_000,
    hasName: true,
  },
  {
    key: 'phone',
    mode: 'standard',
    label: 'Change of Phone Number',
    defaultPriceKobo: 550_000,
    hasPhone: true,
  },
  {
    key: 'address',
    mode: 'standard',
    label: 'Change of Address',
    defaultPriceKobo: 550_000,
    hasAddress: true,
  },
  {
    key: 'name_dob',
    mode: 'standard',
    label: 'Change Name and DOB',
    defaultPriceKobo: 3_870_000,
    hasDob: true,
    hasName: true,
    requiresAttestationFile: true,
  },
  {
    key: 'dob_phone',
    mode: 'standard',
    label: 'Change DOB and Phone Number',
    defaultPriceKobo: 3_870_000,
    hasDob: true,
    hasPhone: true,
    requiresAttestationFile: true,
  },
  {
    key: 'dob_address',
    mode: 'standard',
    label: 'Change DOB and Address',
    defaultPriceKobo: 3_870_000,
    hasDob: true,
    hasAddress: true,
    requiresAttestationFile: true,
  },
  {
    key: 'name_phone',
    mode: 'standard',
    label: 'Change Name and Phone Number',
    defaultPriceKobo: 840_000,
    hasName: true,
    hasPhone: true,
  },
  {
    key: 'name_address',
    mode: 'standard',
    label: 'Change Name and Address',
    defaultPriceKobo: 840_000,
    hasName: true,
    hasAddress: true,
  },
  {
    key: 'address_phone',
    mode: 'standard',
    label: 'Change Address and Phone Number',
    defaultPriceKobo: 840_000,
    hasPhone: true,
    hasAddress: true,
  },
  {
    key: 'gender',
    mode: 'standard',
    label: 'Change of Gender',
    defaultPriceKobo: 1_500_000,
    hasGender: true,
  },
];

export const NIN_MOD_DOB_GAP_OPTIONS: NinModOptionDef[] = [
  {
    key: 'dob_gap_6_9',
    mode: 'dob_gap',
    label: 'DOB 6 - 9 years gap',
    defaultPriceKobo: 7_500_000,
  },
  {
    key: 'dob_gap_10_15',
    mode: 'dob_gap',
    label: 'DOB 10 - 15 years gap',
    defaultPriceKobo: 8_500_000,
  },
  {
    key: 'dob_gap_16_20',
    mode: 'dob_gap',
    label: 'DOB 16 - 20 years gap',
    defaultPriceKobo: 10_500_000,
  },
  {
    key: 'dob_gap_21_25',
    mode: 'dob_gap',
    label: 'DOB 21 - 25 years gap',
    defaultPriceKobo: 11_500_000,
  },
  {
    key: 'dob_gap_26_30',
    mode: 'dob_gap',
    label: 'DOB 26 - 30 years gap',
    defaultPriceKobo: 12_500_000,
  },
  {
    key: 'dob_gap_31_35',
    mode: 'dob_gap',
    label: 'DOB 31 - 35 years gap',
    defaultPriceKobo: 15_500_000,
  },
];

export const NIN_MOD_ATTESTATION_OPTION: NinModOptionDef = {
  key: 'attestation_form',
  mode: 'attestation',
  label: 'Attestation Form',
  defaultPriceKobo: 1_800_000,
};

export const NIN_MOD_DELINK_OPTIONS: NinModOptionDef[] = [
  {
    key: 'delink_dob',
    mode: 'delink_mod',
    label: 'Change of Date of Birth (Delink Issue)',
    defaultPriceKobo: 5_300_000,
    hasDob: true,
    requiresAttestationFile: true,
  },
  {
    key: 'delink_name',
    mode: 'delink_mod',
    label: 'Change of Name (Delink Issue)',
    defaultPriceKobo: 1_800_000,
    hasName: true,
  },
  {
    key: 'delink_phone',
    mode: 'delink_mod',
    label: 'Change of Phone Number (Delink Issue)',
    defaultPriceKobo: 1_800_000,
    hasPhone: true,
  },
  {
    key: 'delink_address',
    mode: 'delink_mod',
    label: 'Change of Address (Delink Issue)',
    defaultPriceKobo: 1_800_000,
    hasAddress: true,
  },
];

export const NIN_MOD_UNLINK_OPTIONS: NinModOptionDef[] = [
  {
    key: 'delink_email',
    mode: 'self_unlinking',
    label: 'Delink email',
    defaultPriceKobo: 700_000,
  },
  {
    key: 'recover_email',
    mode: 'self_unlinking',
    label: 'Recover email',
    defaultPriceKobo: 450_000,
  },
];

export const ALL_NIN_MOD_OPTIONS: NinModOptionDef[] = [
  ...NIN_MOD_STANDARD_OPTIONS,
  ...NIN_MOD_DOB_GAP_OPTIONS,
  NIN_MOD_ATTESTATION_OPTION,
  ...NIN_MOD_DELINK_OPTIONS,
  ...NIN_MOD_UNLINK_OPTIONS,
];

export function findNinModOption(key: string): NinModOptionDef | undefined {
  return ALL_NIN_MOD_OPTIONS.find((opt) => opt.key === key);
}

export const ALLOWED_DOC_ACCEPT =
  '.pdf,.jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff,.heic,.heif,application/pdf,image/*';

export const MAX_NIN_MOD_FILE_BYTES = 900 * 1024; // D1-safe encrypted row payload limit
export const MAX_NIN_MOD_TOTAL_BYTES = 900 * 1024; // D1-safe total decoded attachment size

export function formatNinModPrice(kobo: number): string {
  const naira = Math.round(kobo) / 100;
  return `₦${naira.toLocaleString('en-NG', {
    minimumFractionDigits: Number.isInteger(naira) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function formatDobWithMonthInWords(dateIso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateIso || '').trim());
  if (!match) return '';
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return '';
  return `${day} ${MONTH_NAMES[monthIdx]} ${year}`;
}

export interface NinModAttachmentMeta {
  index: number;
  fieldLabel: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface NinModRecordSummary {
  id: number;
  reference: string;
  customerEmail?: string;
  customerName?: string;
  maskedNin: string;
  mode: NinModMode;
  serviceKey: string;
  serviceType: string;
  trackingId: string;
  amountChargedKobo: number;
  isRefunded: boolean;
  status: 'pending' | 'processing' | 'succeeded' | 'failed' | 'needs_reconciliation' | string;
  providerStatus?: string;
  outcomeLabel?: 'Pending' | 'Processing' | 'Successful' | 'Failed' | 'Rejected';
  hasAttachments: boolean;
  attachmentCount: number;
  hasResultFile: boolean;
  resultFileName: string | null;
  resultNote: string;
  requestAffidavitAssistance: boolean;
  createdAt: string;
  completedAt: string | null;
}

export interface NinModRecordDetail extends NinModRecordSummary {
  nin: string;
  fields: Record<string, string>;
  attachments: NinModAttachmentMeta[];
  resultFileMime: string | null;
  resultFileSizeBytes: number | null;
}
