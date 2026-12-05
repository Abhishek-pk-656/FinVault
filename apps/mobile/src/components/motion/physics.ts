import { Easing, FadeInDown, ReduceMotion } from 'react-native-reanimated';

/**
 * Calibrated Reanimated v3 UI-thread spring & timing curves for FinVault Mobile V1.
 */
export const FINVAULT_SPRING = {
  damping: 22,
  stiffness: 260,
  mass: 0.9,
  reduceMotion: ReduceMotion.System,
} as const;

export const FINVAULT_PRESS_SPRING = {
  damping: 20,
  stiffness: 340,
  mass: 0.72,
  reduceMotion: ReduceMotion.System,
} as const;

export const FINVAULT_TIMING = {
  duration: 320,
  easing: Easing.out(Easing.cubic),
  reduceMotion: ReduceMotion.System,
} as const;

export const FINVAULT_MICRO_TIMING = {
  duration: 120,
  easing: Easing.out(Easing.cubic),
  reduceMotion: ReduceMotion.System,
} as const;

/**
 * Crisp micro-staggered card group entrance builder adhering strictly to ADR-017.
 */
export function cardStaggerEnter(index: number, reducedMotion: boolean) {
  if (reducedMotion) return undefined;
  const clampedDelay = Math.min(Math.max(0, index), 6) * 30;
  return FadeInDown.duration(300).delay(clampedDelay).springify().damping(22);
}
