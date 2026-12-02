import { livelyDataColors } from '../theme/tokens';

/**
 * Pure platform-agnostic BigInt geometry & proportion helpers for Signature V1 Primitives.
 * Shared across Web (packages/ui) and Mobile (apps/mobile).
 * Strictly zero floating-point currency math, float parsing, or float rounding helpers.
 */

export function parseMinorInput(value: bigint | string | undefined | null): bigint {
  if (value === undefined || value === null) return 0n;
  if (typeof value === 'bigint') return value;
  const trimmed = value.trim();
  if (!/^-?\d+$/.test(trimmed)) {
    throw new Error(`Invalid integer minor unit string: "${value}"`);
  }
  return BigInt(trimmed);
}

/**
 * Distributes 10,000 basis points across non-negative BigInt amounts using
 * exact largest-remainder allocation so SUM(bps) === 10000 whenever total > 0n.
 */
export function distributeBasisPoints(amounts: ReadonlyArray<bigint>): number[] {
  const positives = amounts.map((a) => (a > 0n ? a : 0n));
  const total = positives.reduce((s, a) => s + a, 0n);
  if (total <= 0n) {
    return amounts.map(() => 0);
  }

  const TOTAL_BPS = 10000n;
  const base = positives.map((val, idx) => {
    const num = val * TOTAL_BPS;
    return {
      idx,
      q: num / total,
      rem: num % total,
    };
  });

  const assigned = base.reduce((s, b) => s + b.q, 0n);
  let left = TOTAL_BPS - assigned;

  const order = [...base].sort((a, b) => {
    if (b.rem > a.rem) return 1;
    if (b.rem < a.rem) return -1;
    return a.idx - b.idx;
  });

  const out = base.map((b) => Number(b.q));
  for (let i = 0; i < order.length && left > 0n; i++) {
    out[order[i]!.idx]! += 1;
    left -= 1n;
  }
  return out;
}

export function bpsToPercentNumber(bps: number): number {
  return bps / 100;
}

export function bpsToPercentLabel(bps: number): string {
  const whole = (bps - (bps % 100)) / 100;
  return `${whole}%`;
}

// ============================================================================
// 1. Proportional Liquidity Ribbon Geometry
// ============================================================================

export type LiquiditySegmentKey = 'free' | 'jars' | 'cardReserve' | 'dueSoon' | 'shortfall';

export interface LiquidityRibbonInput {
  freeMinor?: bigint | string;
  jarsMinor?: bigint | string;
  cardReserveMinor?: bigint | string;
  dueSoonMinor?: bigint | string;
  shortfallMinor?: bigint | string;
}

export interface LiquidityRibbonSegmentMetric {
  key: LiquiditySegmentKey;
  label: string;
  amountMinor: bigint;
  shareBps: number;
  widthPct: number;
}

export function computeLiquidityRibbonSegments(input: LiquidityRibbonInput): {
  segments: LiquidityRibbonSegmentMetric[];
  totalMinor: bigint;
  hasShortfall: boolean;
} {
  const free = parseMinorInput(input.freeMinor);
  const jars = parseMinorInput(input.jarsMinor);
  const cardReserve = parseMinorInput(input.cardReserveMinor);
  const dueSoon = parseMinorInput(input.dueSoonMinor);
  const explicitShortfall = parseMinorInput(input.shortfallMinor);

  const shortfall =
    explicitShortfall > 0n ? explicitShortfall : free < 0n ? -free : 0n;
  const positiveFree = free > 0n ? free : 0n;

  const rawEntries: Array<{ key: LiquiditySegmentKey; label: string; amountMinor: bigint }> = [
    { key: 'free', label: 'Free / Safe-to-Spend', amountMinor: positiveFree },
    { key: 'jars', label: 'Reserved in Jars', amountMinor: jars > 0n ? jars : 0n },
    { key: 'cardReserve', label: 'Card Bill Reserve', amountMinor: cardReserve > 0n ? cardReserve : 0n },
    { key: 'dueSoon', label: 'Due Soon', amountMinor: dueSoon > 0n ? dueSoon : 0n },
    { key: 'shortfall', label: 'Shortfall', amountMinor: shortfall },
  ];
  const entries = rawEntries.filter((e) => e.amountMinor > 0n);

  const totalMinor = entries.reduce((s, e) => s + e.amountMinor, 0n);
  const bpsList = distributeBasisPoints(entries.map((e) => e.amountMinor));

  return {
    segments: entries.map((e, i) => ({
      ...e,
      shareBps: bpsList[i]!,
      widthPct: bpsToPercentNumber(bpsList[i]!),
    })),
    totalMinor,
    hasShortfall: shortfall > 0n,
  };
}

// ============================================================================
// 2. Liquid-Fill Jar Geometry (44x56 Vessel)
// ============================================================================

export interface LiquidFillJarInput {
  activeMinor: bigint | string;
  pausedMinor?: bigint | string;
  targetMinor?: bigint | string;
  jarType?: 'goal' | 'rolling';
  innerHeight?: number;
}

export interface LiquidFillJarMetrics {
  activeMinor: bigint;
  pausedMinor: bigint;
  targetMinor: bigint;
  activeBps: number;
  pausedBps: number;
  activeHeight: number;
  pausedHeight: number;
  activeY: number;
  pausedY: number;
  hasPausedSlice: boolean;
}

export function computeLiquidFillJarMetrics(input: LiquidFillJarInput): LiquidFillJarMetrics {
  const active = parseMinorInput(input.activeMinor);
  const paused = parseMinorInput(input.pausedMinor);
  const target = parseMinorInput(input.targetMinor);
  const innerHeight = input.innerHeight ?? 44; // interior height inside 44x56 glass vessel
  const topOffset = 8;

  const posActive = active > 0n ? active : 0n;
  const posPaused = paused > 0n ? paused : 0n;
  const totalFill = posActive + posPaused;

  const denom =
    input.jarType !== 'rolling' && target > totalFill && target > 0n
      ? target
      : totalFill > 0n
        ? totalFill
        : 1n;

  const remainingRoom = denom > totalFill ? denom - totalFill : 0n;
  const bps = distributeBasisPoints([posActive, posPaused, remainingRoom]);
  const activeBps = totalFill === 0n ? 0 : bps[0]!;
  const pausedBps = totalFill === 0n ? 0 : bps[1]!;

  const activeHeight = (innerHeight * activeBps) / 10000;
  const pausedHeight = (innerHeight * pausedBps) / 10000;

  const bottomY = topOffset + innerHeight;
  const activeY = bottomY - activeHeight;
  const pausedY = activeY - pausedHeight;

  return {
    activeMinor: posActive,
    pausedMinor: posPaused,
    targetMinor: target,
    activeBps,
    pausedBps,
    activeHeight,
    pausedHeight,
    activeY,
    pausedY,
    hasPausedSlice: posPaused > 0n,
  };
}

// ============================================================================
// 3. Segmented EMI Payoff Track Geometry
// ============================================================================

export interface SegmentedEmiMetrics {
  total: number;
  paid: number;
  remaining: number;
  progressBps: number;
  segments: Array<{ index: number; isPaid: boolean }>;
}

export function computeSegmentedEmiMetrics(
  totalInstallments: number,
  paidInstallments: number
): SegmentedEmiMetrics {
  const total = totalInstallments > 0 ? totalInstallments : 1;
  const paid = paidInstallments < 0 ? 0 : paidInstallments > total ? total : paidInstallments;
  const remaining = total - paid;
  const progressBps = Number((BigInt(paid) * 10000n) / BigInt(total));
  const segments = Array.from({ length: total }, (_, index) => ({
    index,
    isPaid: index < paid,
  }));

  return { total, paid, remaining, progressBps, segments };
}

// ============================================================================
// 4. Bilateral IOU Center-Axis Geometry
// ============================================================================

export interface BilateralIouGeometry {
  netMinor: bigint;
  direction: 'owed_to_you' | 'you_owe' | 'settled';
  barWidthPct: number; // 0..50% of full axis width
  shareBps: number;    // 0..10000 relative to maxScale
}

export function computeBilateralIouGeometry(
  netMinorInput: bigint | string,
  maxScaleMinorInput?: bigint | string
): BilateralIouGeometry {
  const netMinor = parseMinorInput(netMinorInput);
  if (netMinor === 0n) {
    return { netMinor: 0n, direction: 'settled', barWidthPct: 0, shareBps: 0 };
  }

  const absNet = netMinor > 0n ? netMinor : -netMinor;
  const maxScale = parseMinorInput(maxScaleMinorInput);
  const denom = maxScale > absNet ? maxScale : absNet;

  const shareBps = Number((absNet * 10000n) / denom);
  const barWidthPct = shareBps / 200; // maps 10000 bps -> 50% half-track width

  return {
    netMinor,
    direction: netMinor > 0n ? 'owed_to_you' : 'you_owe',
    barWidthPct,
    shareBps,
  };
}

// ============================================================================
// 5. Lively Organic Doughnut Geometry
// ============================================================================

export interface DoughnutSliceInput {
  id: string;
  label: string;
  amountMinor: bigint | string;
  color?: string;
}

export interface DoughnutSliceGeometry {
  id: string;
  label: string;
  amountMinor: bigint;
  color: string;
  shareBps: number;
  percentLabel: string;
  circumference: number;
  dashLength: number;
  dashOffset: number;
  popOffsetX: number;
  popOffsetY: number;
}

export function computeDoughnutSlices(
  slices: ReadonlyArray<DoughnutSliceInput>,
  radius: number = 56,
  gapPx: number = 3,
  popDistancePx: number = 5
): { slices: DoughnutSliceGeometry[]; totalMinor: bigint; circumference: number } {
  const circumference = 2 * Math.PI * radius;
  const positiveSlices = slices
    .map((s, idx) => ({
      id: s.id,
      label: s.label,
      amountMinor: parseMinorInput(s.amountMinor),
      color: s.color ?? livelyDataColors[idx % livelyDataColors.length]!,
    }))
    .filter((s) => s.amountMinor > 0n);

  const totalMinor = positiveSlices.reduce((s, item) => s + item.amountMinor, 0n);
  if (positiveSlices.length === 0 || totalMinor <= 0n) {
    return { slices: [], totalMinor: 0n, circumference };
  }

  const bpsList = distributeBasisPoints(positiveSlices.map((s) => s.amountMinor));
  const gap = positiveSlices.length > 1 ? gapPx : 0;

  let cumulativeArc = 0;
  const result: DoughnutSliceGeometry[] = positiveSlices.map((s, idx) => {
    const shareBps = bpsList[idx]!;
    const rawArc = (circumference * shareBps) / 10000;
    const dashLength = rawArc - gap > 1 ? rawArc - gap : 1;
    const dashOffset = -cumulativeArc;

    // Midpoint angle starting from 12 o'clock (-90deg = -PI/2)
    const midArc = cumulativeArc + rawArc / 2;
    const midAngleRad = -Math.PI / 2 + (midArc / circumference) * 2 * Math.PI;
    const popOffsetX = Math.cos(midAngleRad) * popDistancePx;
    const popOffsetY = Math.sin(midAngleRad) * popDistancePx;

    cumulativeArc += rawArc;

    return {
      id: s.id,
      label: s.label,
      amountMinor: s.amountMinor,
      color: s.color,
      shareBps,
      percentLabel: bpsToPercentLabel(shareBps),
      circumference,
      dashLength,
      dashOffset,
      popOffsetX,
      popOffsetY,
    };
  });

  return { slices: result, totalMinor, circumference };
}

// ============================================================================
// 6. Current-Month Pulse Paired Bar Chart & Spending Flexibility Geometry
// ============================================================================

export interface MonthlyPulseInput {
  label: string;
  incomeMinor: bigint | string;
  expenseMinor: bigint | string;
  isCurrent?: boolean;
}

export interface MonthlyPulseMetric {
  label: string;
  incomeMinor: bigint;
  expenseMinor: bigint;
  isCurrent: boolean;
  incomeHeightPct: number;
  expenseHeightPct: number;
}

export function computeCurrentMonthPulseMetrics(
  months: ReadonlyArray<MonthlyPulseInput>
): { months: MonthlyPulseMetric[]; maxMinor: bigint } {
  const parsed = months.map((m, idx) => ({
    label: m.label,
    incomeMinor: parseMinorInput(m.incomeMinor),
    expenseMinor: parseMinorInput(m.expenseMinor),
    isCurrent: m.isCurrent ?? idx === months.length - 1,
  }));

  let maxMinor = 0n;
  for (const m of parsed) {
    if (m.incomeMinor > maxMinor) maxMinor = m.incomeMinor;
    if (m.expenseMinor > maxMinor) maxMinor = m.expenseMinor;
  }

  const out: MonthlyPulseMetric[] = parsed.map((m) => {
    if (maxMinor <= 0n) {
      return { ...m, incomeHeightPct: 0, expenseHeightPct: 0 };
    }
    const incBps = m.incomeMinor > 0n ? Number((m.incomeMinor * 10000n) / maxMinor) : 0;
    const expBps = m.expenseMinor > 0n ? Number((m.expenseMinor * 10000n) / maxMinor) : 0;
    return {
      ...m,
      incomeHeightPct: incBps / 100,
      expenseHeightPct: expBps / 100,
    };
  });

  return { months: out, maxMinor };
}

export interface SpendingFlexibilityMetrics {
  fixedMinor: bigint;
  flexibleMinor: bigint;
  totalMinor: bigint;
  fixedBps: number;
  flexibleBps: number;
  fixedPct: number;
  flexiblePct: number;
  fixedLabel: string;
  flexibleLabel: string;
}

export function computeSpendingFlexibilityMetrics(
  fixedInput: bigint | string,
  flexibleInput: bigint | string
): SpendingFlexibilityMetrics {
  const fixedMinor = parseMinorInput(fixedInput);
  const flexibleMinor = parseMinorInput(flexibleInput);
  const posFixed = fixedMinor > 0n ? fixedMinor : 0n;
  const posFlexible = flexibleMinor > 0n ? flexibleMinor : 0n;
  const totalMinor = posFixed + posFlexible;

  const [fixedBps, flexibleBps] =
    totalMinor > 0n ? distributeBasisPoints([posFixed, posFlexible]) : [0, 0];

  const fixedWhole =
    totalMinor > 0n ? ((fixedBps! + 50) - ((fixedBps! + 50) % 100)) / 100 : 0;
  const flexibleWhole = totalMinor > 0n ? 100 - fixedWhole : 0;

  return {
    fixedMinor: posFixed,
    flexibleMinor: posFlexible,
    totalMinor,
    fixedBps: fixedBps!,
    flexibleBps: flexibleBps!,
    fixedPct: bpsToPercentNumber(fixedBps!),
    flexiblePct: bpsToPercentNumber(flexibleBps!),
    fixedLabel: `${fixedWhole}%`,
    flexibleLabel: `${flexibleWhole}%`,
  };
}

// ============================================================================
// 7. Indian Bank Identity Metadata
// ============================================================================

export type SupportedBankSlug = 'hdfc' | 'sbi' | 'axis' | 'icici' | 'kotak' | 'federal';

export interface BankIdentityMeta {
  slug: SupportedBankSlug;
  displayName: string;
  shortCode: string;
  primaryColor: string;
  accentColor: string;
}

export const BANK_METADATA: Record<SupportedBankSlug, BankIdentityMeta> = {
  hdfc: {
    slug: 'hdfc',
    displayName: 'HDFC Bank',
    shortCode: 'HDFC',
    primaryColor: '#004C8F',
    accentColor: '#ED232A',
  },
  sbi: {
    slug: 'sbi',
    displayName: 'State Bank of India',
    shortCode: 'SBI',
    primaryColor: '#280071',
    accentColor: '#00B5EF',
  },
  axis: {
    slug: 'axis',
    displayName: 'Axis Bank',
    shortCode: 'AXIS',
    primaryColor: '#861F41',
    accentColor: '#EAECF0',
  },
  icici: {
    slug: 'icici',
    displayName: 'ICICI Bank',
    shortCode: 'ICICI',
    primaryColor: '#B02A30',
    accentColor: '#F37E20',
  },
  kotak: {
    slug: 'kotak',
    displayName: 'Kotak Mahindra',
    shortCode: 'KOTAK',
    primaryColor: '#ED1C24',
    accentColor: '#003874',
  },
  federal: {
    slug: 'federal',
    displayName: 'Federal Bank',
    shortCode: 'FED',
    primaryColor: '#004B87',
    accentColor: '#FDB913',
  },
};

export function getBankMetadata(bankSlug?: string | null): BankIdentityMeta | null {
  if (!bankSlug) return null;
  const key = bankSlug.trim().toLowerCase() as SupportedBankSlug;
  return BANK_METADATA[key] ?? null;
}
