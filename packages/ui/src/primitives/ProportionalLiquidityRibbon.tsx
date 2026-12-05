import React from 'react';
import { useFinVaultTheme } from '../theme/ThemeProvider';
import { getEffectiveDuration, MOTION_TOKENS } from '../motion/tokens';
import { usePrefersReducedMotion } from '../motion/useReducedMotion';
import {
  computeLiquidityRibbonSegments,
  type LiquidityRibbonInput,
  type LiquiditySegmentKey,
} from './geometry';

export interface ProportionalLiquidityRibbonProps extends LiquidityRibbonInput {
  size?: 'full' | 'mini';
  ariaLabel?: string;
  className?: string;
}

export const ProportionalLiquidityRibbon: React.FC<ProportionalLiquidityRibbonProps> = ({
  freeMinor = 0n,
  jarsMinor = 0n,
  cardReserveMinor = 0n,
  dueSoonMinor = 0n,
  shortfallMinor = 0n,
  size = 'full',
  ariaLabel,
  className = '',
}) => {
  const { tokens } = useFinVaultTheme();
  const reducedMotion = usePrefersReducedMotion();
  const duration = getEffectiveDuration('theme', reducedMotion);

  const { segments } = computeLiquidityRibbonSegments({
    freeMinor,
    jarsMinor,
    cardReserveMinor,
    dueSoonMinor,
    shortfallMinor,
  });

  const colorMap: Record<LiquiditySegmentKey, string> = {
    free: tokens.accent,
    jars: tokens.mutedSage,
    cardReserve: tokens.cardReserve,
    dueSoon: '#DE9B28',
    shortfall: tokens.alert,
  };

  const heightPx = size === 'mini' ? 6 : 12;

  return (
    <div
      role="img"
      aria-label={
        ariaLabel ??
        (segments.length > 0
          ? segments.map((s) => `${s.label} ${s.widthPct}%`).join(', ')
          : 'No active liquidity allocation')
      }
      className={`w-full flex items-center gap-[2px] rounded-full overflow-hidden ${className}`}
      style={{
        height: heightPx,
        backgroundColor: segments.length === 0 ? tokens.emiMuted : 'transparent',
      }}
    >
      {segments.map((seg) => (
        <div
          key={seg.key}
          title={`${seg.label}: ${seg.widthPct}%`}
          className="h-full rounded-full"
          style={{
            width: `${seg.widthPct}%`,
            minWidth: seg.widthPct > 0 ? 4 : 0,
            backgroundColor: colorMap[seg.key],
            transitionProperty: 'width, background-color',
            transitionDuration: `${duration > 0 ? 420 : 0}ms`,
            transitionTimingFunction: MOTION_TOKENS.easing.springGlide,
          }}
        />
      ))}
    </div>
  );
};
