import {
  organicPaperLight,
  warmOrganicDark,
  livelyDataPalette,
  livelyDataColors,
  radii,
  spacing,
  typography,
  themeTransitionSpec,
  resolveThemePalette,
  type ThemeMode,
  type ResolvedTheme,
  type FinVaultThemePalette,
} from '@finvault/ui/tokens';

export {
  organicPaperLight,
  warmOrganicDark,
  livelyDataPalette,
  livelyDataColors,
  radii,
  spacing,
  typography,
  themeTransitionSpec,
  resolveThemePalette,
  type ThemeMode,
  type ResolvedTheme,
  type FinVaultThemePalette,
};

export const FONT_FAMILIES = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
  mono: 'monospace',
} as const;

export const TOKENS = {
  colors: {
    // Organic Paper Light & Warm Organic Dark semantics
    canvasLight: organicPaperLight.canvas,
    canvasDark: warmOrganicDark.canvas,
    accentLight: organicPaperLight.accent,
    accentDark: warmOrganicDark.accent,
    // Legacy property aliases preserved for test compatibility during transition
    obsidianCarbon: warmOrganicDark.canvas,
    softMint: organicPaperLight.heroWashStart,
    mossCeladon: organicPaperLight.heroBorder,
    oliveLeaf: organicPaperLight.accent,
    sageSlate: organicPaperLight.inkSecondary,
    slateBase: organicPaperLight.inkPrimary,
    alert: organicPaperLight.alert,
    white: organicPaperLight.card,
    transparent: 'transparent',
  },
  radii: {
    container: radii.xl,
    cardSm: radii.cardSm,
    control: radii.md,
    cta: radii.cta,
    pill: radii.pill,
  },
  motion: {
    durationMs: 160,
  },
  layout: {
    maxVisualGroups: 3,
    maxRowAttributes: 3,
    dockBottomClearance: 115,
  },
} as const;

export type ThemeTokens = FinVaultThemePalette;
