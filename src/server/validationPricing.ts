import { desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { apiConfigurations } from '../db/schema.ts';

export const NIN_VALIDATION_PRICING_STORAGE_KEY = '__nin_validation_prices__';

export const DEFAULT_NIN_VALIDATION_PRICE_KOBO: Record<string, number> = {
  'No Record Found': 99900,
  'SIM Validation': 99900,
  'vNIN Validation': 120000,
  'Update Records Validation': 99900,
  'Bank Validation': 99900,
  'Modification Validation': 99900,
  'Photographic Error': 99900,
};

function sanitizePrices(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const cleanKey = k.trim();
    if (!cleanKey || cleanKey.length > 80) continue;
    const n = Number(v);
    if (Number.isInteger(n) && n >= 0 && n <= 50_000_000) {
      out[cleanKey] = n;
    }
  }
  return out;
}

let cachedPrices: { value: Record<string, number>; expiresAt: number } | null = null;
const CACHE_TTL_MS = 30_000;

export async function loadNinValidationPrices(): Promise<Record<string, number>> {
  const now = Date.now();
  if (cachedPrices && cachedPrices.expiresAt > now) {
    return cachedPrices.value;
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
    const merged = {
      ...DEFAULT_NIN_VALIDATION_PRICE_KOBO,
      ...sanitizePrices(mappings[NIN_VALIDATION_PRICING_STORAGE_KEY]),
    };
    cachedPrices = { value: merged, expiresAt: now + CACHE_TTL_MS };
    return merged;
  } catch {
    return { ...DEFAULT_NIN_VALIDATION_PRICE_KOBO };
  }
}

export async function saveNinValidationPrices(
  pricesKobo: Record<string, number>,
  adminId: number | null,
): Promise<Record<string, number>> {
  const sanitized = {
    ...DEFAULT_NIN_VALIDATION_PRICE_KOBO,
    ...sanitizePrices(pricesKobo),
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
          [NIN_VALIDATION_PRICING_STORAGE_KEY]: sanitized,
        },
        updatedByAdminId: adminId ?? undefined,
        updatedAt: new Date(),
      })
      .where(eq(apiConfigurations.id, existing.id));
  } else {
    await db.insert(apiConfigurations).values({
      providerName: 'VerifyPlatform',
      endpointMappingsJson: {
        [NIN_VALIDATION_PRICING_STORAGE_KEY]: sanitized,
      },
      updatedByAdminId: adminId ?? undefined,
      updatedAt: new Date(),
    });
  }

  cachedPrices = { value: sanitized, expiresAt: Date.now() + CACHE_TTL_MS };
  return sanitized;
}
