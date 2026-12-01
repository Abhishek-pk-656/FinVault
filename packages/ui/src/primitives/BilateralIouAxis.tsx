import React from 'react';
import { useFinVaultTheme } from '../theme/ThemeProvider';
import { usePrivacyMode } from '../theme/PrivacyModeProvider';
import { formatCurrencyMinor, type NumberFormatLocale } from '../utils/currency';
import { getEffectiveDuration, MOTION_TOKENS } from '../motion/tokens';
import { usePrefersReducedMotion } from '../motion/useReducedMotion';
import { computeBilateralIouGeometry } from './geometry';

export interface BilateralIouAxisProps {
  netMinor: bigint | string;
  maxScaleMinor?: bigint | string;
  currencyCode?: string;
  numberFormat?: NumberFormatLocale;
  privacyMasked?: boolean;
  className?: string;
}

export const BilateralIouAxis: React.FC<BilateralIouAxisProps> = ({
  netMinor,
  maxScaleMinor,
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
  const geom = computeBilateralIouGeometry(netMinor, maxScaleMinor);
  const absMinor = geom.netMinor < 0n ? -geom.netMinor : geom.netMinor;
  const amountLabel = formatCurrencyMinor(absMinor, {
    currencyCode,
    numberFormat,
    privacyMasked: masked,
  });

  const isOwedToYou = geom.direction === 'owed_to_you';
  const isYouOwe = geom.direction === 'you_owe';

  return (
    <div className={`w-full flex flex-col gap-1.5 ${className}`}>
      <div className="flex items-center justify-between text-xs font-medium">
        <span style={{ color: isYouOwe ? tokens.alert : tokens.inkQuiet }}>
          {isYouOwe ? `You Owe ${amountLabel}` : 'You Owe'}
        </span>
        <span
          style={{
            ...privacyStyle,
            color: isOwedToYou ? tokens.accent : tokens.inkQuiet,
          }}
        >
          {isOwedToYou ? `Owed to You ${amountLabel}` : 'Owed to You'}
        </span>
      </div>

      <div
        role="img"
        aria-label={
          geom.direction === 'settled'
            ? 'Settled balance'
            : isOwedToYou
              ? `Owed to You ${amountLabel}`
              : `You Owe ${amountLabel}`
        }
        className="relative h-2.5 w-full rounded-full overflow-hidden"
        style={{ backgroundColor: tokens.recessed }}
      >
        {/* Center zero-axis */}
        <span
          aria-hidden="true"
          className="absolute top-0 bottom-0 left-1/2 w-[2px] -translate-x-1/2 z-10"
          style={{ backgroundColor: tokens.inkQuiet }}
        />

        {/* Left (You Owe) */}
        {isYouOwe && (
          <span
            className="absolute top-0 bottom-0 right-1/2 rounded-l-full"
            style={{
              width: `${geom.barWidthPct}%`,
              backgroundColor: tokens.alert,
              transitionProperty: 'width, background-color',
              transitionDuration: `${duration}ms`,
              transitionTimingFunction: MOTION_TOKENS.easing.standard,
            }}
          />
        )}

        {/* Right (Owed to You) */}
        {isOwedToYou && (
          <span
            className="absolute top-0 bottom-0 left-1/2 rounded-r-full"
            style={{
              width: `${geom.barWidthPct}%`,
              backgroundColor: tokens.accent,
              transitionProperty: 'width, background-color',
              transitionDuration: `${duration}ms`,
              transitionTimingFunction: MOTION_TOKENS.easing.standard,
            }}
          />
        )}
      </div>
    </div>
  );
};
