import {
  TOKENS,
  organicPaperLight,
  warmOrganicDark,
  livelyDataPalette,
  radii,
  typography,
} from './tokens';
import { MOTION_TOKENS } from './motion/tokens';

export interface TailwindConfigPreset {
  theme?: {
    extend?: Record<string, any>;
  };
  plugins?: any[];
}

/**
 * FinVault Organic Paper (Light) + Warm Organic (Dark) Tailwind CSS Preset
 * Extends apps/web and packages/ui while preserving legacy color keys until M9.3 completes.
 */
const finvaultPreset: TailwindConfigPreset = {
  theme: {
    extend: {
      colors: {
        // Organic Paper Light Tokens (ADR-016)
        'warm-paper': organicPaperLight.canvas,
        'tactile-ivory': organicPaperLight.card,
        'warm-stone': organicPaperLight.cardBorder,
        'warm-divider': organicPaperLight.divider,
        'soft-sage': organicPaperLight.heroWashStart,
        'pale-linen': organicPaperLight.heroWashEnd,
        'sage-border': organicPaperLight.heroBorder,
        'soft-parchment': organicPaperLight.recessed,
        'tab-track': organicPaperLight.tabTrack,
        'pill-track': organicPaperLight.pillTrack,
        'forest-charcoal': organicPaperLight.inkPrimary,
        'olive-slate': organicPaperLight.inkSecondary,
        'quiet-meta': organicPaperLight.inkQuiet,
        'botanical-moss': organicPaperLight.accent,
        'dock-active-pill': organicPaperLight.activeTabCapsule,
        terracotta: organicPaperLight.alert,
        'peach-clay': organicPaperLight.alertBg,
        'card-vault-pocket': organicPaperLight.cardVaultPocket,
        'card-charcoal': organicPaperLight.cardCharcoal,
        'card-charcoal-sheen': organicPaperLight.cardCharcoalSheen,

        // Warm Organic Dark Tokens
        'dark-canvas': warmOrganicDark.canvas,
        'dark-card': warmOrganicDark.card,
        'dark-border': warmOrganicDark.cardBorder,
        'dark-hero-start': warmOrganicDark.heroWashStart,
        'dark-hero-end': warmOrganicDark.heroWashEnd,
        'dark-ink': warmOrganicDark.inkPrimary,
        'dark-ink-secondary': warmOrganicDark.inkSecondary,
        'dark-ink-quiet': warmOrganicDark.inkQuiet,
        'dark-moss': warmOrganicDark.accent,
        'dark-dock-pill': warmOrganicDark.activeTabCapsule,
        'dark-terracotta': warmOrganicDark.alert,
        'dark-alert-bg': warmOrganicDark.alertBg,

        // Lively Organic Data Palette
        'lively-moss': livelyDataPalette.moss,
        'lively-terracotta': livelyDataPalette.terracotta,
        'lively-marigold': livelyDataPalette.marigold,
        'lively-teal': livelyDataPalette.teal,
        'lively-plum': livelyDataPalette.plum,

        // Legacy ADR-007 Aliases (backward compatible until M9.3)
        obsidian: TOKENS.colors.obsidianCarbon,
        obsidianCarbon: TOKENS.colors.obsidianCarbon,
        softMint: TOKENS.colors.softMint,
        mossCeladon: TOKENS.colors.mossCeladon,
        sagePistachio: TOKENS.colors.mossCeladon,
        oliveLeaf: TOKENS.colors.oliveLeaf,
        botanicalGreen: TOKENS.colors.oliveLeaf,
        sageSlate: TOKENS.colors.sageSlate,
        mutedSage: TOKENS.colors.sageSlate,
        slateBase: TOKENS.colors.slateBase,
        charcoalSlate: TOKENS.colors.slateBase,
        alert: TOKENS.colors.alert,
        imbalance: TOKENS.colors.alert,
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"Spline Sans Mono"', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        '3xl': `${radii.card}px`,
        'card-sm': `${radii.cardSm}px`,
        cta: `${radii.cta}px`,
        xl: `${radii.control}px`,
      },
      fontSize: {
        'display-xl': [`${typography.scale.displayXl.fontSize}px`, { lineHeight: `${typography.scale.displayXl.lineHeight}px`, letterSpacing: `${typography.scale.displayXl.letterSpacing}px`, fontWeight: '700' }],
        'display-lg': [`${typography.scale.displayLg.fontSize}px`, { lineHeight: `${typography.scale.displayLg.lineHeight}px`, letterSpacing: `${typography.scale.displayLg.letterSpacing}px`, fontWeight: '700' }],
      },
      transitionDuration: {
        '90': `${MOTION_TOKENS.durations.press}ms`,
        '100': `${MOTION_TOKENS.durations.digit}ms`,
        '140': `${MOTION_TOKENS.durations.toggle}ms`,
        '150': `${MOTION_TOKENS.durations.tab}ms`,
        '160': `${MOTION_TOKENS.durations.theme}ms`,
        '180': `${MOTION_TOKENS.durations.sheet}ms`,
      },
      transitionTimingFunction: {
        'finvault-standard': MOTION_TOKENS.easing.standard,
        'finvault-exit': MOTION_TOKENS.easing.exit,
        'venzer-out': MOTION_TOKENS.easing.standard,
      },
    },
  },
};

export default finvaultPreset;
