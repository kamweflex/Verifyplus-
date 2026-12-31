export const SITE_THEME_STORAGE_KEY = '__site_theme__';

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const PRESET_ID_RE = /^[a-z0-9_-]{1,32}$/i;

export interface SiteTheme {
  presetId: string;
  primary: string;
  primaryDark: string;
  primaryHover: string;
  accent: string;
  tint: string;
  pageBg: string;
  borderTint: string;
  updatedAt: string | null;
}

export interface SiteThemePreset extends Omit<SiteTheme, 'updatedAt'> {
  label: string;
  description: string;
}

export const THEME_PRESETS: SiteThemePreset[] = [
  {
    presetId: 'forest',
    label: 'Forest Green',
    description: 'Classic Verify Plus trust green (default)',
    primary: '#0D5C2F',
    primaryDark: '#083D1F',
    primaryHover: '#0A4B26',
    accent: '#10B981',
    tint: '#EEF6F1',
    pageBg: '#F3F6F4',
    borderTint: '#C6E0D0',
  },
  {
    presetId: 'ocean',
    label: 'Ocean Shield',
    description: 'Matches the Verify Plus shield logo',
    primary: '#0F4C81',
    primaryDark: '#0A2E52',
    primaryHover: '#0B3D6B',
    accent: '#10B981',
    tint: '#EFF6FB',
    pageBg: '#F3F7FA',
    borderTint: '#C5DCEF',
  },
  {
    presetId: 'indigo',
    label: 'Royal Indigo',
    description: 'Crisp fintech indigo for modern banking feel',
    primary: '#3730A3',
    primaryDark: '#1E1B4B',
    primaryHover: '#312E81',
    accent: '#6366F1',
    tint: '#EEF2FF',
    pageBg: '#F4F5FB',
    borderTint: '#C7D2FE',
  },
  {
    presetId: 'teal',
    label: 'Deep Teal',
    description: 'Clean identity & verification teal palette',
    primary: '#0F766E',
    primaryDark: '#115E59',
    primaryHover: '#0D655E',
    accent: '#14B8A6',
    tint: '#F0FDFA',
    pageBg: '#F2F7F6',
    borderTint: '#B9E6DF',
  },
  {
    presetId: 'slate',
    label: 'Obsidian Slate',
    description: 'Minimal monochrome executive console',
    primary: '#1E293B',
    primaryDark: '#0F172A',
    primaryHover: '#334155',
    accent: '#0EA5E9',
    tint: '#F1F5F9',
    pageBg: '#F4F6F8',
    borderTint: '#CBD5E1',
  },
  {
    presetId: 'crimson',
    label: 'Burgundy Trust',
    description: 'Bold executive crimson & warm neutral surfaces',
    primary: '#881337',
    primaryDark: '#4C0519',
    primaryHover: '#6F102C',
    accent: '#E11D48',
    tint: '#FFF1F2',
    pageBg: '#F8F4F5',
    borderTint: '#FBCFE8',
  },
  {
    presetId: 'amber',
    label: 'Amber Bronze',
    description: 'Warm bronze & charcoal premium styling',
    primary: '#92400E',
    primaryDark: '#451A03',
    primaryHover: '#78350F',
    accent: '#D97706',
    tint: '#FFFBEB',
    pageBg: '#F8F6F2',
    borderTint: '#FDE68A',
  },
];

export const DEFAULT_SITE_THEME: SiteTheme = {
  presetId: 'forest',
  primary: '#0D5C2F',
  primaryDark: '#083D1F',
  primaryHover: '#0A4B26',
  accent: '#10B981',
  tint: '#EEF6F1',
  pageBg: '#F3F6F4',
  borderTint: '#C6E0D0',
  updatedAt: null,
};

function pickHex(raw: unknown, fallback: string): string {
  return typeof raw === 'string' && HEX_COLOR_RE.test(raw.trim())
    ? raw.trim().toUpperCase()
    : fallback;
}

export function normalizeSiteTheme(raw: unknown): SiteTheme {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_SITE_THEME };
  }
  const obj = raw as Record<string, unknown>;
  const presetRaw = typeof obj.presetId === 'string' ? obj.presetId.trim() : 'forest';
  const presetId = PRESET_ID_RE.test(presetRaw) ? presetRaw : 'custom';

  return {
    presetId,
    primary: pickHex(obj.primary, DEFAULT_SITE_THEME.primary),
    primaryDark: pickHex(obj.primaryDark, DEFAULT_SITE_THEME.primaryDark),
    primaryHover: pickHex(obj.primaryHover, DEFAULT_SITE_THEME.primaryHover),
    accent: pickHex(obj.accent, DEFAULT_SITE_THEME.accent),
    tint: pickHex(obj.tint, DEFAULT_SITE_THEME.tint),
    pageBg: pickHex(obj.pageBg, DEFAULT_SITE_THEME.pageBg),
    borderTint: pickHex(obj.borderTint, DEFAULT_SITE_THEME.borderTint),
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : null,
  };
}

export function parseSiteThemeUpdate(
  raw: unknown,
): { ok: true; theme: SiteTheme } | { ok: false; error: string } {
  const source =
    raw &&
    typeof raw === 'object' &&
    !Array.isArray(raw) &&
    'theme' in raw &&
    (raw as { theme?: unknown }).theme &&
    typeof (raw as { theme?: unknown }).theme === 'object' &&
    !Array.isArray((raw as { theme?: unknown }).theme)
      ? ((raw as { theme: Record<string, unknown> }).theme)
      : raw && typeof raw === 'object' && !Array.isArray(raw)
        ? (raw as Record<string, unknown>)
        : null;

  if (!source) {
    return { ok: false, error: 'Invalid theme payload.' };
  }

  const presetRaw = typeof source.presetId === 'string' ? source.presetId.trim() : 'custom';
  if (!PRESET_ID_RE.test(presetRaw)) {
    return { ok: false, error: 'Invalid preset ID.' };
  }

  const fields: Array<keyof Omit<SiteTheme, 'presetId' | 'updatedAt'>> = [
    'primary',
    'primaryDark',
    'primaryHover',
    'accent',
    'tint',
    'pageBg',
    'borderTint',
  ];

  const colors = {} as Record<keyof Omit<SiteTheme, 'presetId' | 'updatedAt'>, string>;
  for (const field of fields) {
    const val = typeof source[field] === 'string' ? (source[field] as string).trim() : '';
    if (!HEX_COLOR_RE.test(val)) {
      return { ok: false, error: 'Use a valid 6-digit hex color like #0D5C2F.' };
    }
    colors[field] = val.toUpperCase();
  }

  return {
    ok: true,
    theme: {
      presetId: presetRaw,
      ...colors,
      updatedAt: new Date().toISOString(),
    },
  };
}
