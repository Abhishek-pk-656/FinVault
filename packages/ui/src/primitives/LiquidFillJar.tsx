import React, { useId } from 'react';
import { useFinVaultTheme } from '../theme/ThemeProvider';
import { getEffectiveDuration, MOTION_TOKENS } from '../motion/tokens';
import { usePrefersReducedMotion } from '../motion/useReducedMotion';
import { computeLiquidFillJarMetrics } from './geometry';

export interface LiquidFillJarProps {
  activeMinor: bigint | string;
  pausedMinor?: bigint | string;
  targetMinor?: bigint | string;
  jarType?: 'goal' | 'rolling';
  label?: string;
  className?: string;
}

/**
 * LiquidFillJar
 * Minimalist 44x56 SVG glass vessel supporting 'goal' (with ceiling tick) and 'rolling' (open rim),
 * crisp botanical fill for activeMinor, and a diagonal-hatched SVG pattern for pausedMinor > 0n.
 */
export const LiquidFillJar: React.FC<LiquidFillJarProps> = ({
  activeMinor,
  pausedMinor = 0n,
  targetMinor = 0n,
  jarType = 'goal',
  label,
  className = '',
}) => {
  const { tokens } = useFinVaultTheme();
  const reducedMotion = usePrefersReducedMotion();
  const duration = getEffectiveDuration('theme', reducedMotion);
  const uid = useId().replace(/:/g, '_');

  const metrics = computeLiquidFillJarMetrics({
    activeMinor,
    pausedMinor,
    targetMinor,
    jarType,
  });

  const clipId = `jar_clip_${uid}`;
  const hatchId = `jar_hatch_${uid}`;

  return (
    <svg
      width={44}
      height={56}
      viewBox="0 0 44 56"
      fill="none"
      role="img"
      aria-label={
        label ??
        `Jar liquid meter: ${metrics.activeBps / 100}% active${
          metrics.hasPausedSlice ? `, ${metrics.pausedBps / 100}% paused` : ''
        }`
      }
      className={`shrink-0 ${className}`}
    >
      <defs>
        <clipPath id={clipId}>
          <rect x="6" y="8" width="32" height="44" rx="8" />
        </clipPath>
        <pattern
          id={hatchId}
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="6" height="6" fill={tokens.recessed} />
          <line
            x1="0"
            y1="0"
            x2="0"
            y2="6"
            stroke={tokens.inkQuiet}
            strokeWidth="2"
            strokeOpacity="0.55"
          />
        </pattern>
      </defs>

      {/* Glass background */}
      <rect
        x="6"
        y="8"
        width="32"
        height="44"
        rx="8"
        fill={tokens.recessed}
        fillOpacity={0.65}
      />

      {/* Clipped liquid fills */}
      <g clipPath={`url(#${clipId})`}>
        {metrics.hasPausedSlice && (
          <rect
            x="6"
            y={metrics.pausedY}
            width="32"
            height={metrics.pausedHeight}
            fill={`url(#${hatchId})`}
            style={{
              transitionProperty: 'y, height',
              transitionDuration: `${duration > 0 ? 420 : 0}ms`,
              transitionTimingFunction: MOTION_TOKENS.easing.springGlide,
            }}
          />
        )}
        <rect
          x="6"
          y={metrics.activeY}
          width="32"
          height={metrics.activeHeight}
          fill={tokens.accent}
          fillOpacity={0.85}
          style={{
            transitionProperty: 'y, height, fill',
            transitionDuration: `${duration > 0 ? 420 : 0}ms`,
            transitionTimingFunction: MOTION_TOKENS.easing.springGlide,
          }}
        />
      </g>

      {/* Vessel rim / goal ceiling tick */}
      {jarType === 'goal' ? (
        <>
          <rect
            x="6"
            y="8"
            width="32"
            height="44"
            rx="8"
            stroke={tokens.cardBorder}
            strokeWidth="1.5"
          />
          <line
            x1="13"
            y1="4"
            x2="31"
            y2="4"
            stroke={tokens.inkSecondary}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      ) : (
        <path
          d="M6 10V44C6 48.4183 9.58172 52 14 52H30C34.4183 52 38 48.4183 38 44V10"
          stroke={tokens.cardBorder}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
};
