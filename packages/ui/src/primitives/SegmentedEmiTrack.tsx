import React from 'react';
import { useFinVaultTheme } from '../theme/ThemeProvider';
import { getEffectiveDuration, MOTION_TOKENS } from '../motion/tokens';
import { usePrefersReducedMotion } from '../motion/useReducedMotion';
import { computeSegmentedEmiMetrics } from './geometry';

export interface SegmentedEmiTrackProps {
  totalInstallments: number;
  paidInstallments: number;
  ariaLabel?: string;
  className?: string;
}

export const SegmentedEmiTrack: React.FC<SegmentedEmiTrackProps> = ({
  totalInstallments,
  paidInstallments,
  ariaLabel,
  className = '',
}) => {
  const { tokens } = useFinVaultTheme();
  const reducedMotion = usePrefersReducedMotion();
  const duration = getEffectiveDuration('tab', reducedMotion);

  const metrics = computeSegmentedEmiMetrics(totalInstallments, paidInstallments);

  return (
    <div
      role="progressbar"
      aria-valuenow={metrics.paid}
      aria-valuemin={0}
      aria-valuemax={metrics.total}
      aria-label={ariaLabel ?? `${metrics.paid} of ${metrics.total} installments paid`}
      className={`w-full flex items-center gap-1 ${className}`}
    >
      {metrics.segments.map((seg, idx) => (
        <span
          key={seg.index}
          className="h-2 flex-1 rounded-full"
          style={{
            backgroundColor: seg.isPaid ? tokens.accent : tokens.emiMuted,
            transitionProperty: 'background-color, transform',
            transitionDuration: `${duration > 0 ? 280 : 0}ms`,
            transitionDelay: `${duration > 0 ? idx * 20 : 0}ms`,
            transitionTimingFunction: MOTION_TOKENS.easing.springGlide,
          }}
        />
      ))}
    </div>
  );
};
