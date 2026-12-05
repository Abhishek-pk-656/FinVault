import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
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
} from '../src/theme/tokens';
import {
  MOTION_TOKENS,
  CHOREOGRAPHY_TOKENS,
  MICRO_TACTILE_RANGE_MS,
  CHOREOGRAPHY_RANGE_MS,
  getEffectiveDuration,
  getEffectiveChoreographyDuration,
  computeSegmentedIndicator,
  resolveAmountDisplayFontSize,
} from '../src/motion/tokens';
import { formatCurrencyMinor, SUPPORTED_CURRENCIES } from '../src/utils/currency';
import {
  computeLiquidityRibbonSegments,
  computeLiquidFillJarMetrics,
  computeSegmentedEmiMetrics,
  computeBilateralIouGeometry,
  computeDoughnutSlices,
  computeCurrentMonthPulseMetrics,
  computeSpendingFlexibilityMetrics,
  getBankMetadata,
} from '../src/primitives/geometry';

function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = l1 >= l2 ? l1 : l2;
  const darker = l1 >= l2 ? l2 : l1;
  return (lighter + 0.05) / (darker + 0.05);
}

describe('FinVault Milestone 9.2 — Shared UI Theme, Motion, Currency & Signature Primitives', () => {
  // =========================================================================
  // 1. Lossless Multi-Currency BigInt Formatter
  // =========================================================================

  it('UI-CUR-01: formats Indian grouping (en-IN), negative values, non-zero paise, and zero values losslessly', () => {
    expect(formatCurrencyMinor(0n)).toBe('₹0');
    expect(formatCurrencyMinor(0n, { omitZeroDecimals: false })).toBe('₹0.00');
    expect(formatCurrencyMinor(1845000n)).toBe('₹18,450');
    expect(formatCurrencyMinor(12500000n)).toBe('₹1,25,000');
    expect(formatCurrencyMinor(12345678900n)).toBe('₹12,34,56,789');
    expect(formatCurrencyMinor(-150000n)).toBe('-₹1,500');
    expect(formatCurrencyMinor(1250050n)).toBe('₹12,500.50');
    expect(formatCurrencyMinor(12500050n)).toBe('₹1,25,000.50');
    expect(formatCurrencyMinor(-5n)).toBe('-₹0.05');
    expect(formatCurrencyMinor(150000n, { showSign: true })).toBe('+₹1,500');
    // String-buffered 64-bit precision beyond MAX_SAFE_INTEGER
    expect(formatCurrencyMinor('900719925474099123')).toBe('₹9,00,71,99,25,47,40,991.23');
  });

  it('UI-CUR-02: formats USD, EUR, GBP, compact Indian/international labels, and privacyMasked', () => {
    expect(formatCurrencyMinor(125000000n, { currencyCode: 'USD' })).toBe('$1,250,000');
    expect(formatCurrencyMinor(1250050n, { currencyCode: 'EUR' })).toBe('€12.500,50');
    expect(formatCurrencyMinor(99950n, { currencyCode: 'GBP' })).toBe('£999.50');

    // Compact labels
    expect(formatCurrencyMinor(1550000n, { compact: true })).toBe('₹15.5k');
    expect(formatCurrencyMinor(12000000n, { compact: true })).toBe('₹1.2L');
    expect(formatCurrencyMinor(2000000000n, { compact: true })).toBe('₹2Cr');
    expect(formatCurrencyMinor(250000000n, { currencyCode: 'USD', compact: true })).toBe('$2.5M');

    // Privacy mask
    expect(formatCurrencyMinor(12500000n, { privacyMasked: true })).toBe('₹•••••');
    expect(formatCurrencyMinor(50000n, { currencyCode: 'USD', privacyMasked: true })).toBe('$•••••');

    expect(SUPPORTED_CURRENCIES.length).toBeGreaterThanOrEqual(5);
    expect(() => formatCurrencyMinor('12.34')).toThrow(/Invalid BigInt/);
  });

  // =========================================================================
  // 2. Tactile Motion Tokens, Reduced-Motion & AliveAmountDisplay Math
  // =========================================================================

  it('UI-MOT-01: enforces Two-Tier Motion Budget (90-160ms micro-tactile, 260-480ms choreography) & reduced-motion fallback', () => {
    for (const [key, ms] of Object.entries(MOTION_TOKENS.durations)) {
      expect(ms).toBeGreaterThanOrEqual(MICRO_TACTILE_RANGE_MS.min);
      expect(ms).toBeLessThanOrEqual(MICRO_TACTILE_RANGE_MS.max);
      expect(getEffectiveDuration(key as keyof typeof MOTION_TOKENS.durations, false)).toBe(ms);
      expect(getEffectiveDuration(key as keyof typeof MOTION_TOKENS.durations, true)).toBe(0);
    }

    for (const [key, ms] of Object.entries(CHOREOGRAPHY_TOKENS.durations)) {
      expect(ms).toBeGreaterThanOrEqual(CHOREOGRAPHY_RANGE_MS.min);
      expect(ms).toBeLessThanOrEqual(CHOREOGRAPHY_RANGE_MS.max);
      expect(
        getEffectiveChoreographyDuration(key as keyof typeof CHOREOGRAPHY_TOKENS.durations, false)
      ).toBe(ms);
      expect(
        getEffectiveChoreographyDuration(key as keyof typeof CHOREOGRAPHY_TOKENS.durations, true)
      ).toBe(0);
    }

    expect(CHOREOGRAPHY_TOKENS.overlayRecede.scale).toBe(0.978);
    expect(CHOREOGRAPHY_TOKENS.gestures.cardHoldRevealMs).toBe(500);
    expect(MOTION_TOKENS.pressScale).toBe(0.975);
    expect(MOTION_TOKENS.easing.standard).toBe('cubic-bezier(0.2, 0, 0, 1)');
  });

  it('UI-MOT-02: resolves AliveAmountDisplay dynamic font tiers and SlidingSegmentedControl offsets', () => {
    expect(resolveAmountDisplayFontSize('₹0')).toBe(52);
    expect(resolveAmountDisplayFontSize('₹18,450')).toBe(52);
    expect(resolveAmountDisplayFontSize('₹1,25,000')).toBe(42);
    expect(resolveAmountDisplayFontSize('₹12,34,56,789')).toBe(34);

    // 3-tab Wallet switch
    const tab2 = computeSegmentedIndicator(1, 3, 308, 4);
    expect(tab2.activeIndex).toBe(1);
    expect(tab2.translateXPct).toBe(100);
    expect(tab2.widthPx).toBe(100);
    expect(tab2.translateXPx).toBe(100);

    // 5-mode Quick Add switcher clamped bounds
    const clamped = computeSegmentedIndicator(9, 5);
    expect(clamped.activeIndex).toBe(4);
    expect(clamped.translateXPct).toBe(400);
  });

  // =========================================================================
  // 3. Signature Primitive Pure Geometry Calculators
  // =========================================================================

  it('UI-GEO-01: computes ProportionalLiquidityRibbon proportions and shortfall states', () => {
    const healthy = computeLiquidityRibbonSegments({
      freeMinor: 260000n,
      jarsMinor: 590000n,
      cardReserveMinor: 60000n,
      dueSoonMinor: 90000n,
    });
    expect(healthy.hasShortfall).toBe(false);
    expect(healthy.totalMinor).toBe(1000000n);
    const sumBps = healthy.segments.reduce((s, seg) => s + seg.shareBps, 0);
    expect(sumBps).toBe(10000);

    // Negative free triggers shortfall bar
    const deficit = computeLiquidityRibbonSegments({
      freeMinor: -15000n,
      jarsMinor: 45000n,
    });
    expect(deficit.hasShortfall).toBe(true);
    expect(deficit.segments.some((s) => s.key === 'shortfall' && s.amountMinor === 15000n)).toBe(true);

    // Zero edge case
    const empty = computeLiquidityRibbonSegments({});
    expect(empty.totalMinor).toBe(0n);
    expect(empty.segments.length).toBe(0);
  });

  it('UI-GEO-02: computes LiquidFillJar active + diagonal-hatched paused metrics & EMI track', () => {
    const pausedJar = computeLiquidFillJarMetrics({
      activeMinor: 3000n,
      pausedMinor: 2000n,
      targetMinor: 10000n,
      jarType: 'goal',
    });
    expect(pausedJar.hasPausedSlice).toBe(true);
    expect(pausedJar.activeBps).toBe(3000);
    expect(pausedJar.pausedBps).toBe(2000);
    expect(pausedJar.activeHeight).toBeGreaterThan(0);
    expect(pausedJar.pausedHeight).toBeGreaterThan(0);

    const rollingJar = computeLiquidFillJarMetrics({
      activeMinor: 5000n,
      pausedMinor: 0n,
      jarType: 'rolling',
    });
    expect(rollingJar.hasPausedSlice).toBe(false);
    expect(rollingJar.activeBps).toBe(10000);

    const emi = computeSegmentedEmiMetrics(12, 5);
    expect(emi.paid).toBe(5);
    expect(emi.remaining).toBe(7);
    expect(emi.segments.filter((s) => s.isPaid).length).toBe(5);
  });

  it('UI-GEO-03: computes LivelyDoughnutChart, CurrentMonthPulseChart, SpendingFlexibility & BilateralIouAxis', () => {
    const doughnut = computeDoughnutSlices([
      { id: 'c1', label: 'Dining', amountMinor: 40000n },
      { id: 'c2', label: 'Groceries', amountMinor: 30000n },
      { id: 'c3', label: 'Transit', amountMinor: 20000n },
      { id: 'c4', label: 'Travel', amountMinor: 10000n },
    ]);
    expect(doughnut.totalMinor).toBe(100000n);
    expect(doughnut.slices.reduce((s, x) => s + x.shareBps, 0)).toBe(10000);
    expect(doughnut.slices[0]!.color).toBe(livelyDataColors[0]);

    const pulse = computeCurrentMonthPulseMetrics([
      { label: 'Jul', incomeMinor: 100000n, expenseMinor: 60000n },
      { label: 'Aug', incomeMinor: 120000n, expenseMinor: 70000n },
      { label: 'Sep', incomeMinor: 110000n, expenseMinor: 80000n },
      { label: 'Oct', incomeMinor: 130000n, expenseMinor: 75000n },
      { label: 'Nov', incomeMinor: 115000n, expenseMinor: 65000n },
      { label: 'Dec', incomeMinor: 140000n, expenseMinor: 50000n, isCurrent: true },
    ]);
    expect(pulse.maxMinor).toBe(140000n);
    expect(pulse.months[5]!.isCurrent).toBe(true);
    expect(pulse.months[5]!.incomeHeightPct).toBe(100);

    const flex = computeSpendingFlexibilityMetrics(42000n, 58000n);
    expect(flex.fixedLabel).toBe('42%');
    expect(flex.flexibleLabel).toBe('58%');
    expect(flex.fixedBps + flex.flexibleBps).toBe(10000);

    const owed = computeBilateralIouGeometry(5000n, 10000n);
    expect(owed.direction).toBe('owed_to_you');
    expect(owed.barWidthPct).toBe(25);

    const owe = computeBilateralIouGeometry(-10000n, 10000n);
    expect(owe.direction).toBe('you_owe');
    expect(owe.barWidthPct).toBe(50);

    expect(getBankMetadata('HDFC')?.shortCode).toBe('HDFC');
    expect(getBankMetadata('unknown')).toBeNull();
  });

  // =========================================================================
  // 4. Theme Contrast, Zero-Emoji & Zero-Float Pattern Compliance
  // =========================================================================

  it('UI-THM-01: enforces Organic Paper Light/Dark tokens, WCAG AA contrast, zero emojis & zero prohibited math', () => {
    expect(organicPaperLight.canvas).toBe('#F5F2EB');
    expect(organicPaperLight.card).toBe('#FCFBF8');
    expect(organicPaperLight.accent).toBe('#2D6541');
    expect(organicPaperLight.alert).toBe('#B55829');
    expect(warmOrganicDark.canvas).toBe('#111513');
    expect(warmOrganicDark.card).toBe('#1A201D');
    expect(warmOrganicDark.accent).toBe('#6EAD7B');
    expect(warmOrganicDark.alert).toBe('#E07A54');
    expect(livelyDataPalette.moss).toBe('#2E7D4F');
    expect(livelyDataPalette.plum).toBe('#96526D');
    expect(radii.card).toBe(24);
    expect(spacing.gridUnit).toBe(8);
    expect(typography.numericVariant).toBe('tabular-nums');
    expect(themeTransitionSpec.durationMs).toBe(160);
    expect(resolveThemePalette('system', 'dark').mode).toBe('dark');

    // WCAG AA >= 4.5 contrast for primary ink on canvas & card in both themes
    expect(contrastRatio(organicPaperLight.inkPrimary, organicPaperLight.canvas)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(organicPaperLight.inkPrimary, organicPaperLight.card)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(warmOrganicDark.inkPrimary, warmOrganicDark.canvas)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(warmOrganicDark.inkPrimary, warmOrganicDark.card)).toBeGreaterThanOrEqual(4.5);

    // Scan packages/ui/src for zero Unicode emojis and zero prohibited Math rounding/parseFloat
    const srcRoot = path.resolve(import.meta.dirname, '../src');
    const emojiPattern = /\p{Extended_Pictographic}/u;
    const prohibitedMath = /\b(Math\.round|Math\.floor|Math\.ceil|parseFloat)\b/;

    function scan(dir: string) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          scan(full);
        } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
          const content = fs.readFileSync(full, 'utf8');
          expect(emojiPattern.test(content), `emoji in ${full}`).toBe(false);
          expect(prohibitedMath.test(content), `prohibited math in ${full}`).toBe(false);
        }
      }
    }
    scan(srcRoot);
  });
});
