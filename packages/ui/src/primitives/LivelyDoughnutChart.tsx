import React, { useState } from 'react';
import { useFinVaultTheme } from '../theme/ThemeProvider';
import { usePrivacyMode } from '../theme/PrivacyModeProvider';
import { formatCurrencyMinor, type NumberFormatLocale } from '../utils/currency';
import { getEffectiveDuration, MOTION_TOKENS } from '../motion/tokens';
import { usePrefersReducedMotion } from '../motion/useReducedMotion';
import { computeDoughnutSlices, type DoughnutSliceInput } from './geometry';

export interface LivelyDoughnutChartProps {
  slices: ReadonlyArray<DoughnutSliceInput>;
  activeSliceId?: string | null;
  onSelectSlice?: (sliceId: string | null) => void;
  centerLabel?: string;
  currencyCode?: string;
  numberFormat?: NumberFormatLocale;
  privacyMasked?: boolean;
  size?: number;
  className?: string;
}

export const LivelyDoughnutChart: React.FC<LivelyDoughnutChartProps> = ({
  slices,
  activeSliceId: controlledActiveId,
  onSelectSlice,
  centerLabel = 'Total Spend',
  currencyCode = 'INR',
  numberFormat,
  privacyMasked,
  size = 180,
  className = '',
}) => {
  const { tokens } = useFinVaultTheme();
  const { isPrivacyMasked, privacyStyle } = usePrivacyMode();
  const reducedMotion = usePrefersReducedMotion();
  const [internalActiveId, setInternalActiveId] = useState<string | null>(null);

  const activeId = controlledActiveId !== undefined ? controlledActiveId : internalActiveId;
  const masked = privacyMasked ?? isPrivacyMasked;
  const duration = getEffectiveDuration('tab', reducedMotion);

  const radius = 56;
  const { slices: geomSlices, totalMinor } = computeDoughnutSlices(slices, radius, 3, 5);
  const activeSlice = geomSlices.find((s) => s.id === activeId) ?? null;

  const displayAmount = activeSlice ? activeSlice.amountMinor : totalMinor;
  const displayCaption = activeSlice ? activeSlice.label : centerLabel;

  const handleToggle = (id: string) => {
    const next = activeId === id ? null : id;
    if (controlledActiveId === undefined) {
      setInternalActiveId(next);
    }
    onSelectSlice?.(next);
  };

  return (
    <div className={`relative inline-flex items-center justify-center ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 160 160"
        role="img"
        aria-label={`${centerLabel}: ${formatCurrencyMinor(totalMinor, {
          currencyCode,
          numberFormat,
          privacyMasked: masked,
        })}`}
      >
        <g transform="rotate(-90 80 80)">
          {geomSlices.length === 0 ? (
            <circle
              cx="80"
              cy="80"
              r={radius}
              fill="none"
              stroke={tokens.emiMuted}
              strokeWidth="18"
            />
          ) : (
            geomSlices.map((s) => {
              const isSelected = activeId === s.id;
              return (
                <circle
                  key={s.id}
                  cx="80"
                  cy="80"
                  r={radius}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={isSelected ? 20 : 18}
                  strokeLinecap="round"
                  strokeDasharray={`${s.dashLength} ${s.circumference}`}
                  strokeDashoffset={s.dashOffset}
                  onClick={() => handleToggle(s.id)}
                  style={{
                    cursor: 'pointer',
                    opacity: activeId && !isSelected ? 0.55 : 1,
                    transform:
                      isSelected && !reducedMotion
                        ? `translate(${s.popOffsetY}px, ${-s.popOffsetX}px)`
                        : 'translate(0px, 0px)',
                    transitionProperty: 'stroke-dasharray, stroke-dashoffset, transform, opacity, stroke-width',
                    transitionDuration: `${duration > 0 ? 420 : 0}ms`,
                    transitionTimingFunction: MOTION_TOKENS.easing.springGlide,
                  }}
                />
              );
            })
          )}
        </g>
      </svg>

      {/* Centered Tier 1 Total */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
        <span
          className="text-[11px] font-medium truncate max-w-[96px]"
          style={{ color: tokens.inkSecondary }}
        >
          {displayCaption}
        </span>
        <span
          className="text-base font-bold mt-0.5 tabular-nums"
          style={{ ...privacyStyle, color: tokens.inkPrimary }}
        >
          {formatCurrencyMinor(displayAmount, {
            currencyCode,
            numberFormat,
            compact: true,
            privacyMasked: masked,
          })}
        </span>
      </div>
    </div>
  );
};
