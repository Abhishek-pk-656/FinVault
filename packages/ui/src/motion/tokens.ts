/**
 * FinVault Two-Tier Tactile Fluidity & Choreography Motion Tokens (ADR-017)
 * - Tier 1 (Micro-Tactile): 90ms-160ms instant tactile responses
 * - Tier 2 (Choreography & Physics): 260ms-480ms GSAP / Reanimated trajectories
 * - Zero ambient/infinite looping animations; automatic prefers-reduced-motion support.
 */

export const MICRO_TACTILE_RANGE_MS = { min: 90, max: 160 } as const;
export const CHOREOGRAPHY_RANGE_MS = { min: 260, max: 480 } as const;

export const CHOREOGRAPHY_TOKENS = {
  durations: {
    pillGlide: 280,
    sidebarCollapse: 320,
    overlayGlide: 340,
    pageEnter: 360,
    numberRoll: 360,
    barRefill: 420,
    liquidLevel: 420,
    doughnutDraw: 420,
    cardFlip: 440,
  },
  gestures: {
    cardHoldRevealMs: 500,
  },
  staggerMs: 30,
  staggerSec: 0.03,
  eases: {
    glide: 'power3.out',
    counter: 'power2.out',
    flip: 'power3.inOut',
    settle: 'expo.out',
    cssSpringGlide: 'cubic-bezier(0.22, 1, 0.36, 1)',
  },
  overlayRecede: {
    scale: 0.978,
    borderRadiusPx: 16,
    opacity: 0.92,
  },
} as const;

export const MOTION_TOKENS = {
  durations: {
    press: 90,
    digit: 100,
    toggle: 140,
    tab: 150,
    theme: 160,
    sheet: 160,
  },
  choreography: CHOREOGRAPHY_TOKENS,
  easing: {
    standard: 'cubic-bezier(0.2, 0, 0, 1)',
    exit: 'cubic-bezier(0.4, 0, 1, 1)',
    springGlide: 'cubic-bezier(0.22, 1, 0.36, 1)',
  },
  pressScale: 0.975,
} as const;

export type MotionDurationKey = keyof typeof MOTION_TOKENS.durations;
export type ChoreographyDurationKey = keyof typeof CHOREOGRAPHY_TOKENS.durations;
export type HapticFeedbackKind = 'selection' | 'light' | 'medium';

export function getEffectiveDuration(
  kind: MotionDurationKey,
  reducedMotion: boolean = false
): number {
  return reducedMotion ? 0 : MOTION_TOKENS.durations[kind];
}

export function getEffectiveChoreographyDuration(
  kind: ChoreographyDurationKey,
  reducedMotion: boolean = false
): number {
  return reducedMotion ? 0 : CHOREOGRAPHY_TOKENS.durations[kind];
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export interface SegmentedIndicatorMetrics {
  activeIndex: number;
  segmentCount: number;
  widthPct: number;
  translateXPct: number;
  widthPx?: number;
  translateXPx?: number;
}

/**
 * Pure GPU translateX geometry for SlidingSegmentedControl (reusable on Web & Mobile).
 */
export function computeSegmentedIndicator(
  activeIndex: number,
  segmentCount: number,
  containerWidthPx?: number,
  paddingPx: number = 4
): SegmentedIndicatorMetrics {
  if (segmentCount <= 0) {
    return {
      activeIndex: 0,
      segmentCount: 0,
      widthPct: 0,
      translateXPct: 0,
      widthPx: containerWidthPx !== undefined ? 0 : undefined,
      translateXPx: containerWidthPx !== undefined ? 0 : undefined,
    };
  }
  const safeIndex = activeIndex < 0 ? 0 : activeIndex >= segmentCount ? segmentCount - 1 : activeIndex;
  const widthPct = 100 / segmentCount;
  // Since the pill itself has width = (100 / segmentCount)%, translateX(index * 100%) moves by exact segment widths!
  const translateXPct = safeIndex * 100;

  if (containerWidthPx !== undefined) {
    const innerWidth = containerWidthPx - paddingPx * 2;
    const widthPx = innerWidth > 0 ? innerWidth / segmentCount : 0;
    const translateXPx = safeIndex * widthPx;
    return {
      activeIndex: safeIndex,
      segmentCount,
      widthPct,
      translateXPct,
      widthPx,
      translateXPx,
    };
  }

  return {
    activeIndex: safeIndex,
    segmentCount,
    widthPct,
    translateXPct,
  };
}

/**
 * Dynamic font-size tier calculator for AliveAmountDisplay (52px -> 42px -> 34px).
 */
export function resolveAmountDisplayFontSize(formattedText: string): 52 | 42 | 34 {
  const cleanLen = formattedText.replace(/\s+/g, '').length;
  if (cleanLen <= 8) return 52;
  if (cleanLen <= 11) return 42;
  return 34;
}
