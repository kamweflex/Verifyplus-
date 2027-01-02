import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { apiConfigurations } from '../db/schema.ts';
import {
  ALL_NIN_MOD_OPTIONS,
  DEFAULT_AFFIDAVIT_ASSISTANCE_FEE_KOBO,
  MAX_NIN_MOD_FILE_BYTES,
  findNinModOption,
} from '../lib/ninModification.ts';

export const NIN_MOD_PRICING_STORAGE_KEY = '__nin_mod_pricing__';

export interface NinModPricingConfig {
  pricesKobo: Record<string, number>;
  affidavitAssistanceFeeKobo: number;
  updatedAt: string | null;
}

export function getDefaultNinModPricing(): NinModPricingConfig {
  const pricesKobo: Record<string, number> = {};
  for (const opt of ALL_NIN_MOD_OPTIONS) {
    pricesKobo[opt.key] = opt.defaultPriceKobo;
  }
  return {
    pricesKobo,
    affidavitAssistanceFeeKobo: DEFAULT_AFFIDAVIT_ASSISTANCE_FEE_KOBO,
    updatedAt: null,
  };
}

export const ninModPricingUpdateSchema = z.object({
  pricesKobo: z.record(z.string().max(40), z.number().int().min(100).max(100_000_000)),
  affidavitAssistanceFeeKobo: z
    .number()
    .int()
    .min(0)
    .max(50_000_000)
    .default(DEFAULT_AFFIDAVIT_ASSISTANCE_FEE_KOBO),
});

export function normalizeNinModPricing(raw: unknown): NinModPricingConfig {
  const defaults = getDefaultNinModPricing();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return defaults;
  const obj = raw as Record<string, unknown>;
  const rawPrices =
    obj['pricesKobo'] && typeof obj['pricesKobo'] === 'object' && !Array.isArray(obj['pricesKobo'])
      ? (obj['pricesKobo'] as Record<string, unknown>)
      : {};
  const pricesKobo: Record<string, number> = { ...defaults.pricesKobo };
  for (const opt of ALL_NIN_MOD_OPTIONS) {
    const candidate = Number(rawPrices[opt.key]);
    if (Number.isInteger(candidate) && candidate >= 100 && candidate <= 100_000_000) {
      pricesKobo[opt.key] = candidate;
    }
  }
  const rawFee = Number(obj['affidavitAssistanceFeeKobo']);
  const affidavitAssistanceFeeKobo =
    Number.isInteger(rawFee) && rawFee >= 0 && rawFee <= 50_000_000
      ? rawFee
      : DEFAULT_AFFIDAVIT_ASSISTANCE_FEE_KOBO;

  return {
    pricesKobo,
    affidavitAssistanceFeeKobo,
    updatedAt: typeof obj['updatedAt'] === 'string' ? obj['updatedAt'] : null,
  };
}

let cachedPricing: { value: NinModPricingConfig; expiresAt: number } | null = null;
const CACHE_TTL_MS = 30_000;

export async function loadNinModPricing(): Promise<NinModPricingConfig> {
  const now = Date.now();
  if (cachedPricing && cachedPricing.expiresAt > now) {
    return cachedPricing.value;
  }
  try {
    const [row] = await db
      .select({ endpointMappingsJson: apiConfigurations.endpointMappingsJson })
      .from(apiConfigurations)
      .orderBy(desc(apiConfigurations.id))
      .limit(1);

    const mappings =
      row?.endpointMappingsJson &&
      typeof row.endpointMappingsJson === 'object' &&
      !Array.isArray(row.endpointMappingsJson)
        ? (row.endpointMappingsJson as Record<string, unknown>)
        : {};
    const pricing = normalizeNinModPricing(mappings[NIN_MOD_PRICING_STORAGE_KEY]);
    cachedPricing = { value: pricing, expiresAt: now + CACHE_TTL_MS };
    return pricing;
  } catch (error) {
    console.error('Unable to load persisted NIN modification pricing:', error instanceof Error ? error.message : 'unknown');
    // Fail closed rather than silently displaying/charging hardcoded prices when persistence is unavailable.
    throw new Error('Unable to load saved NIN modification prices. Please try again.');
  }
}

export async function saveNinModPricing(
  input: z.infer<typeof ninModPricingUpdateSchema>,
  adminId: number | null,
): Promise<NinModPricingConfig> {
  const defaults = getDefaultNinModPricing();
  const pricesKobo: Record<string, number> = { ...defaults.pricesKobo };
  for (const [k, v] of Object.entries(input.pricesKobo)) {
    if (findNinModOption(k)) {
      pricesKobo[k] = v;
    }
  }
  const nextConfig: NinModPricingConfig = {
    pricesKobo,
    affidavitAssistanceFeeKobo: input.affidavitAssistanceFeeKobo,
    updatedAt: new Date().toISOString(),
  };

  const [existing] = await db
    .select({ id: apiConfigurations.id, endpointMappingsJson: apiConfigurations.endpointMappingsJson })
    .from(apiConfigurations)
    .orderBy(desc(apiConfigurations.id))
    .limit(1);

  if (existing) {
    const currentMappings =
      existing.endpointMappingsJson &&
      typeof existing.endpointMappingsJson === 'object' &&
      !Array.isArray(existing.endpointMappingsJson)
        ? (existing.endpointMappingsJson as Record<string, unknown>)
        : {};
    await db
      .update(apiConfigurations)
      .set({
        endpointMappingsJson: {
          ...currentMappings,
          [NIN_MOD_PRICING_STORAGE_KEY]: nextConfig,
        },
        updatedByAdminId: adminId ?? undefined,
        updatedAt: new Date(),
      })
      .where(eq(apiConfigurations.id, existing.id));
  } else {
    await db.insert(apiConfigurations).values({
      providerName: 'VerifyPlatform',
      endpointMappingsJson: {
        [NIN_MOD_PRICING_STORAGE_KEY]: nextConfig,
      },
      updatedByAdminId: adminId ?? undefined,
      updatedAt: new Date(),
    });
  }

  cachedPricing = { value: nextConfig, expiresAt: Date.now() + CACHE_TTL_MS };
  return nextConfig;
}

export interface ValidatedDocument {
  fieldLabel: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  base64Data: string;
}

const MIME_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  heic: 'image/heic',
  heif: 'image/heif',
};

const EXT_BY_MIME: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/bmp': 'bmp',
  'image/tiff': 'tiff',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

function detectMimeFromMagicBytes(buf: Buffer): string | null {
  if (buf.length < 4) return null;
  // PDF: %PDF-
  if (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46 && buf[4] === 0x2d) {
    return 'application/pdf';
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // GIF: GIF87a / GIF89a
  if (buf.length >= 6) {
    const hdr = buf.subarray(0, 6).toString('ascii');
    if (hdr === 'GIF87a' || hdr === 'GIF89a') return 'image/gif';
  }
  // WebP: RIFF....WEBP
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  // BMP: BM
  if (buf[0] === 0x42 && buf[1] === 0x4d) {
    return 'image/bmp';
  }
  // TIFF: II*\0 or MM\0*
  if (
    (buf[0] === 0x49 && buf[1] === 0x49 && buf[2] === 0x2a && buf[3] === 0x00) ||
    (buf[0] === 0x4d && buf[1] === 0x4d && buf[2] === 0x00 && buf[3] === 0x2a)
  ) {
    return 'image/tiff';
  }
  // HEIC / HEIF (ISO BMFF ftyp box)
  if (buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('ascii').toLowerCase();
    if (['heic', 'heix', 'hevc', 'hevx'].includes(brand)) return 'image/heic';
    if (['mif1', 'msf1', 'heif'].includes(brand)) return 'image/heif';
  }
  return null;
}

export function sanitizeDocumentFileName(rawName: string, verifiedMime: string): string {
  const safeExt = EXT_BY_MIME[verifiedMime] || 'bin';
  const base = String(rawName || 'document')
    .replace(/[/\\]+/g, ' ')
    .replace(/[^a-zA-Z0-9._ -]/g, '')
    .trim();
  const withoutExt = base.replace(/\.[a-zA-Z0-9]{1,8}$/, '').trim().slice(0, 60) || 'document';
  const cleanStem = withoutExt.replace(/\s+/g, '_').replace(/_+/g, '_');
  return `${cleanStem}.${safeExt}`;
}

export function validateUploadedDocument(input: {
  fieldLabel: string;
  fileName: string;
  mimeType?: string;
  dataBase64: string;
}): { ok: true; doc: ValidatedDocument } | { ok: false; error: string } {
  const rawField = String(input.fieldLabel || 'Supporting Document').trim().slice(0, 80);
  const rawData = String(input.dataBase64 || '').trim();
  if (!rawData) {
    return { ok: false, error: `${rawField} is empty.` };
  }

  // Strip optional data URL prefix
  const stripped = rawData.replace(/^data:[^;,]+(?:;charset=[^;,]+)?;base64,/i, '').replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/=]+$/.test(stripped) || stripped.length < 16) {
    return { ok: false, error: `${rawField} contains invalid file data.` };
  }

  const maxB64Len = Math.ceil((MAX_NIN_MOD_FILE_BYTES * 4) / 3) + 16;
  if (stripped.length > maxB64Len) {
    return { ok: false, error: `${rawField} exceeds the 5 MB file size limit.` };
  }

  const buf = Buffer.from(stripped, 'base64');
  if (buf.length === 0 || buf.length > MAX_NIN_MOD_FILE_BYTES) {
    return { ok: false, error: `${rawField} must be between 1 byte and 5 MB.` };
  }

  const detectedMime = detectMimeFromMagicBytes(buf);
  if (!detectedMime) {
    return {
      ok: false,
      error: `${rawField} must be a valid PDF, JPG, PNG, WebP, GIF, BMP, TIFF, or HEIC document.`,
    };
  }

  // Extra check: if client claimed a known extension, allow any valid detected image/PDF
  const cleanName = sanitizeDocumentFileName(input.fileName, detectedMime);
  const extMatch = /\.([a-z0-9]+)$/i.exec(cleanName);
  if (extMatch && !MIME_BY_EXT[extMatch[1].toLowerCase()]) {
    return { ok: false, error: `${rawField} has an unsupported file type.` };
  }

  return {
    ok: true,
    doc: {
      fieldLabel: rawField,
      fileName: cleanName,
      mimeType: detectedMime,
      sizeBytes: buf.length,
      base64Data: buf.toString('base64'),
    },
  };
}
