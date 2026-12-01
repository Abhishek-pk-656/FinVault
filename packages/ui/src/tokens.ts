/**
 * FinVault Design System Tokens
 * - Primary V1 System (ADR-016): Organic Paper (Light, Default) + Warm Organic (Dark) + Lively Organic Data Palette.
 * - Legacy TOKENS export retained for backwards compatibility with pre-M9.3 Web/Mobile tests.
 * - Kept dependency-free so both bundlers and Node native strip-types tests can import this module directly.
 */

export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export interface FinVaultThemePalette {
  mode: ResolvedTheme;
  canvas: string;
  card: string;
  cardBorder: string;
  divider: string;
  heroWashStart: string;
  heroWashEnd: string;
  heroBorder: string;
  recessed: string;
  tabTrack: string;
  pillTrack: string;
  frostedChrome: string;
  frostedHex: string;
  frostedOpacity: number;
  inkPrimary: string;
  inkSecondary: string;
  inkQuiet: string;
  accent: string;
  onAccent: string;
  mutedSage: string;
  cardReserve: string;
  emiMuted: string;
  activeTabCapsule: string;
  alert: string;
  alertBg: string;
  alertInk: string;
  cardVaultPocket: string;
  cardCharcoal: string;
  cardCharcoalSheen: string;
  ambientShadow: string;
}

export const organicPaperLight: FinVaultThemePalette = {
  mode: 'light',
  canvas: '#F5F2EB',
  card: '#FCFBF8',
  cardBorder: '#E5E0D5',
  divider: '#EDE9DF',
  heroWashStart: '#E3ECE0',
  heroWashEnd: '#EFF3EA',
  heroBorder: '#CEDAC9',
  recessed: '#F1EDE4',
  tabTrack: '#EAE5DA',
  pillTrack: '#EFECE4',
  frostedChrome: 'rgba(252, 251, 248, 0.86)',
  frostedHex: '#FCFBF8',
  frostedOpacity: 0.86,
  inkPrimary: '#18211C',
  inkSecondary: '#5B655D',
  inkQuiet: '#7A837C',
  accent: '#2D6541',
  onAccent: '#FCFBF8',
  mutedSage: '#7D9E79',
  cardReserve: '#B8AE9C',
  emiMuted: '#DFDAD0',
  activeTabCapsule: '#DCE9D9',
  alert: '#B55829',
  alertBg: '#F7EAE2',
  alertInk: '#9E461B',
  cardVaultPocket: '#1E2B25',
  cardCharcoal: '#1F2D27',
  cardCharcoalSheen: '#293A32',
  ambientShadow: '0 8px 24px -6px rgba(24, 33, 28, 0.06)',
} as const;

export const warmOrganicDark: FinVaultThemePalette = {
  mode: 'dark',
  canvas: '#111513',
  card: '#1A201D',
  cardBorder: '#2B332E',
  divider: '#232A26',
  heroWashStart: '#1E2C24',
  heroWashEnd: '#25342B',
  heroBorder: '#384B3F',
  recessed: '#232A26',
  tabTrack: '#202824',
  pillTrack: '#232A26',
  frostedChrome: 'rgba(26, 32, 29, 0.86)',
  frostedHex: '#1A201D',
  frostedOpacity: 0.86,
  inkPrimary: '#F1EDE4',
  inkSecondary: '#9DA69F',
  inkQuiet: '#707A73',
  accent: '#6EAD7B',
  onAccent: '#111513',
  mutedSage: '#6EAD7B',
  cardReserve: '#7A7366',
  emiMuted: '#2B332E',
  activeTabCapsule: '#26372C',
  alert: '#E07A54',
  alertBg: '#2D1F1A',
  alertInk: '#E07A54',
  cardVaultPocket: '#1E2B25',
  cardCharcoal: '#1F2D27',
  cardCharcoalSheen: '#293A32',
  ambientShadow: '0 10px 28px -6px rgba(0, 0, 0, 0.35)',
} as const;

export const livelyDataPalette = {
  moss: '#2E7D4F',
  terracotta: '#D4623B',
  marigold: '#DE9B28',
  teal: '#2B838C',
  plum: '#96526D',
} as const;

export const livelyDataColors: readonly string[] = [
  livelyDataPalette.moss,
  livelyDataPalette.terracotta,
  livelyDataPalette.marigold,
  livelyDataPalette.teal,
  livelyDataPalette.plum,
];

export const radii = {
  xs: 4,
  sm: 8,
  md: 12,
  cta: 14,
  lg: 16,
  cardSm: 20,
  xl: 24,
  card: 24,
  control: 12,
  pill: 9999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  pageMargin: 16,
  cardPadding: 20,
  gridUnit: 8,
} as const;

export const typography = {
  fontFamily: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  monoFamily: '"Spline Sans Mono", ui-monospace, SFMono-Regular, monospace',
  numericVariant: 'tabular-nums' as const,
  scale: {
    displayXl: { fontSize: 42, lineHeight: 46, letterSpacing: -0.8, fontWeight: 700 },
    displayXlMobile: { fontSize: 32, lineHeight: 36, letterSpacing: -0.6, fontWeight: 700 },
    displayLg: { fontSize: 38, lineHeight: 42, letterSpacing: -0.5, fontWeight: 700 },
    headlineMd: { fontSize: 22, lineHeight: 28, letterSpacing: -0.3, fontWeight: 600 },
    titleLg: { fontSize: 18, lineHeight: 24, letterSpacing: -0.2, fontWeight: 600 },
    titleMd: { fontSize: 16, lineHeight: 22, letterSpacing: -0.1, fontWeight: 600 },
    bodyMd: { fontSize: 14, lineHeight: 20, letterSpacing: 0, fontWeight: 500 },
    labelMd: { fontSize: 13, lineHeight: 18, letterSpacing: 0, fontWeight: 500 },
    labelSm: { fontSize: 12, lineHeight: 16, letterSpacing: 0.1, fontWeight: 500 },
    labelXs: { fontSize: 11, lineHeight: 14, letterSpacing: 0.2, fontWeight: 500 },
    monoMd: { fontSize: 15, lineHeight: 20, letterSpacing: 1.2, fontWeight: 500 },
  },
} as const;

export const themeTransitionSpec = {
  durationMs: 160,
  timingFunction: 'cubic-bezier(0.2, 0, 0, 1)',
  properties: ['background-color', 'border-color', 'color', 'fill', 'stroke'] as const,
} as const;

export function resolveThemePalette(
  mode: ThemeMode,
  systemScheme: ResolvedTheme = 'light'
): FinVaultThemePalette {
  const resolved: ResolvedTheme = mode === 'system' ? systemScheme : mode;
  return resolved === 'dark' ? warmOrganicDark : organicPaperLight;
}

export const ORGANIC_PAPER_TOKENS = {
  light: organicPaperLight,
  dark: warmOrganicDark,
  dataPalette: livelyDataPalette,
  radii,
  spacing,
  typography,
  motion: themeTransitionSpec,
} as const;

export const TOKENS = {
  colors: {
    // Legacy ADR-007 aliases preserved for backwards compatibility until M9.3 migration completes
    obsidianCarbon: '#040A0A',
    softMint: '#DEEEDA',
    mossCeladon: '#C7E0BA',
    oliveLeaf: '#7AAA4A',
    sageSlate: '#90A999',
    slateBase: '#38424C',
    alert: '#E06A55',
    obsidian: '#040A0A',
    sagePistachio: '#C7E0BA',
    botanicalGreen: '#7AAA4A',
    mutedSage: '#90A999',
    charcoalSlate: '#38424C',
    imbalance: '#E06A55',
  },
  layout: {
    maxVisualGroups: 3,
    maxRowAttributes: 3,
    containerRadius: '24px',
    controlRadius: '12px',
    borderRadius: '24px',
    transitionDurationMs: 150,
    timingFunction: 'cubic-bezier(0.2, 0, 0, 1)',
  },
} as const;

export type VenzerColor = keyof typeof TOKENS.colors;
