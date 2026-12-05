import React from 'react';
import { useFinVaultTheme } from '../theme/ThemeProvider';
import { CHOREOGRAPHY_TOKENS, MOTION_TOKENS, getEffectiveChoreographyDuration, getEffectiveDuration } from '../motion/tokens';
import { usePrefersReducedMotion } from '../motion/useReducedMotion';
import {
  computeCurrentMonthPulseMetrics,
  type MonthlyPulseInput,
} from './geometry';

export interface CurrentMonthPulseChartProps {
  months: ReadonlyArray<MonthlyPulseInput>;
  heightPx?: number;
  className?: string;
}

/**
 * CurrentMonthPulseChart
 * 6-month paired bar chart (Income vs Expense) with prior 5 months softly recessed
 * and the current month spotlighted inside an elevated highlight column.
 */
export const CurrentMonthPulseChart: React.FC<CurrentMonthPulseChartProps> = ({
  months,
  heightPx = 112,
  className = '',
}) => {
  const { tokens } = useFinVaultTheme();
  const reducedMotion = usePrefersReducedMotion();
  const duration = getEffectiveDuration('theme', reducedMotion);
  const refillDuration = getEffectiveChoreographyDuration('barRefill', reducedMotion);

  const { months: metrics } = computeCurrentMonthPulseMetrics(months);

  return (
    <div
      role="img"
      aria-label="6-month income versus expense pulse with current month spotlight"
      className={`w-full grid gap-2 items-end ${className}`}
      style={{
        gridTemplateColumns: `repeat(${Math.max(1, metrics.length)}, minmax(0, 1fr))`,
      }}
    >
      {metrics.map((m) => (
        <div
          key={m.label}
          className="flex flex-col items-center gap-1.5 rounded-2xl px-1.5 py-2"
          style={{
            backgroundColor: m.isCurrent ? tokens.heroWashStart : 'transparent',
            border: m.isCurrent ? `1px solid ${tokens.heroBorder}` : '1px solid transparent',
            transitionProperty: 'background-color, border-color',
            transitionDuration: `${duration}ms`,
            transitionTimingFunction: MOTION_TOKENS.easing.standard,
          }}
        >
          <div
            className="w-full flex items-end justify-center gap-1"
            style={{
              height: heightPx,
              opacity: m.isCurrent ? 1 : 0.45,
            }}
          >
            {/* Income Bar */}
            <div
              data-motion-bar="true"
              className="w-2.5 rounded-t-[4px]"
              style={{
                height: `${m.incomeHeightPct}%`,
                minHeight: m.incomeMinor > 0n ? 4 : 0,
                backgroundColor: tokens.accent,
                transitionProperty: 'height, background-color',
                transitionDuration: `${refillDuration}ms`,
                transitionTimingFunction: CHOREOGRAPHY_TOKENS.eases.cssSpringGlide,
              }}
              title={`${m.label} Income`}
            />
            {/* Expense Bar */}
            <div
              data-motion-bar="true"
              className="w-2.5 rounded-t-[4px]"
              style={{
                height: `${m.expenseHeightPct}%`,
                minHeight: m.expenseMinor > 0n ? 4 : 0,
                backgroundColor: m.isCurrent ? tokens.alert : tokens.cardReserve,
                transitionProperty: 'height, background-color',
                transitionDuration: `${refillDuration}ms`,
                transitionTimingFunction: CHOREOGRAPHY_TOKENS.eases.cssSpringGlide,
              }}
              title={`${m.label} Expense`}
            />
          </div>

          <span
            className="text-[11px] tabular-nums"
            style={{
              color: m.isCurrent ? tokens.inkPrimary : tokens.inkQuiet,
              fontWeight: m.isCurrent ? 700 : 500,
            }}
          >
            {m.label}
          </span>
        </div>
      ))}
    </div>
  );
};
