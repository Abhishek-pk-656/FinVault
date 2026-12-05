import React from 'react';
import { useFinVaultTheme } from '../theme/ThemeProvider';
import { livelyDataPalette } from '../theme/tokens';
import { usePrivacyMode } from '../theme/PrivacyModeProvider';
import { formatCurrencyMinor, type NumberFormatLocale } from '../utils/currency';
import { getEffectiveDuration, MOTION_TOKENS } from '../motion/tokens';
import { usePrefersReducedMotion } from '../motion/useReducedMotion';
import { computeSpendingFlexibilityMetrics } from './geometry';

export interface SpendingFlexibilityBarProps {
  fixedMinor: bigint | string;
  flexibleMinor: bigint | string;
  currencyCode?: string;
  numberFormat?: NumberFormatLocale;
  privacyMasked?: boolean;
  className?: string;
}

/**
 * SpendingFlexibilityBar
 * 12px Fixed (#2B838C) vs. Flexible (#2E7D4F) split bar with opposing 2-column readouts.
 */
export const SpendingFlexibilityBar: React.FC<SpendingFlexibilityBarProps> = ({
  fixedMinor,
  flexibleMinor,
  currencyCode = 'INR',
  numberFormat,
  privacyMasked,
  className = '',
}) => {
  const { tokens } = useFinVaultTheme();
  const { isPrivacyMasked, privacyStyle } = usePrivacyMode();
  const reducedMotion = usePrefersReducedMotion();
  const duration = getEffectiveDuration('theme', reducedMotion);

  const masked = privacyMasked ?? isPrivacyMasked;
  const metrics = computeSpendingFlexibilityMetrics(fixedMinor, flexibleMinor);

  const fixedAmountLabel = formatCurrencyMinor(metrics.fixedMinor, {
    currencyCode,
    numberFormat,
    privacyMasked: masked,
  });
  const flexibleAmountLabel = formatCurrencyMinor(metrics.flexibleMinor, {
    currencyCode,
    numberFormat,
    privacyMasked: masked,
  });

  return (
    <div className={`w-full flex flex-col gap-2.5 ${className}`}>
      <div
        role="img"
        aria-label={`${metrics.fixedLabel} Fixed vs ${metrics.flexibleLabel} Flexible`}
        className="w-full h-3 flex gap-1 rounded-full overflow-hidden"
        style={{
          backgroundColor: metrics.totalMinor === 0n ? tokens.emiMuted : 'transparent',
        }}
      >
        {metrics.fixedPct > 0 && (
          <div
            className="h-full rounded-full"
            style={{
              width: `${metrics.fixedPct}%`,
              backgroundColor: livelyDataPalette.teal,
              transitionProperty: 'width',
              transitionDuration: `${duration > 0 ? 420 : 0}ms`,
              transitionTimingFunction: MOTION_TOKENS.easing.springGlide,
            }}
          />
        )}
        {metrics.flexiblePct > 0 && (
          <div
            className="h-full rounded-full"
            style={{
              width: `${metrics.flexiblePct}%`,
              backgroundColor: livelyDataPalette.moss,
              transitionProperty: 'width',
              transitionDuration: `${duration > 0 ? 420 : 0}ms`,
              transitionTimingFunction: MOTION_TOKENS.easing.springGlide,
            }}
          />
        )}
      </div>

      {/* Opposing 2-column readouts */}
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col">
          <div className="flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: livelyDataPalette.teal }}
              aria-hidden="true"
            />
            <span className="text-xs font-medium tabular-nums" style={{ color: tokens.inkSecondary }}>
              Fixed • {metrics.fixedLabel}
            </span>
          </div>
          <span
            className="text-sm font-semibold mt-0.5 tabular-nums"
            style={{ ...privacyStyle, color: tokens.inkPrimary }}
          >
            {fixedAmountLabel}
          </span>
        </div>

        <div className="flex flex-col items-end text-right">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium tabular-nums" style={{ color: tokens.inkSecondary }}>
              Flexible • {metrics.flexibleLabel}
            </span>
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: livelyDataPalette.moss }}
              aria-hidden="true"
            />
          </div>
          <span
            className="text-sm font-semibold mt-0.5 tabular-nums"
            style={{ ...privacyStyle, color: tokens.inkPrimary }}
          >
            {flexibleAmountLabel}
          </span>
        </div>
      </div>
    </div>
  );
};
