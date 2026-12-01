import React, { useEffect, useState } from 'react';
import { useFinVaultTheme } from '../theme/ThemeProvider';
import { usePrivacyMode } from '../theme/PrivacyModeProvider';
import { formatCurrencyMinor, type NumberFormatLocale } from '../utils/currency';
import { getEffectiveDuration, MOTION_TOKENS, resolveAmountDisplayFontSize } from './tokens';
import { usePrefersReducedMotion } from './useReducedMotion';

export interface AliveAmountDisplayProps {
  amountMinor: bigint | string;
  currencyCode?: string;
  numberFormat?: NumberFormatLocale;
  showSign?: boolean;
  privacyMasked?: boolean;
  omitZeroDecimals?: boolean;
  className?: string;
}

/**
 * AliveAmountDisplay
 * Enforces strict tabular-nums, dynamic font-size tiers (52px -> 42px -> 34px),
 * and a whisper-fast 90-100ms micro-settle animation on digit updates.
 */
export const AliveAmountDisplay: React.FC<AliveAmountDisplayProps> = ({
  amountMinor,
  currencyCode = 'INR',
  numberFormat,
  showSign = false,
  privacyMasked,
  omitZeroDecimals = true,
  className = '',
}) => {
  const { tokens } = useFinVaultTheme();
  const { isPrivacyMasked, privacyStyle } = usePrivacyMode();
  const reducedMotion = usePrefersReducedMotion();

  const masked = privacyMasked ?? isPrivacyMasked;
  const formatted = formatCurrencyMinor(amountMinor, {
    currencyCode,
    numberFormat,
    showSign,
    privacyMasked: masked,
    omitZeroDecimals,
  });

  const fontSize = resolveAmountDisplayFontSize(formatted);
  const digitDuration = getEffectiveDuration('digit', reducedMotion);
  const [settling, setSettling] = useState(false);

  useEffect(() => {
    if (reducedMotion) return;
    setSettling(true);
    const id = setTimeout(() => setSettling(false), digitDuration);
    return () => clearTimeout(id);
  }, [formatted, digitDuration, reducedMotion]);

  return (
    <div
      className={`inline-flex items-baseline justify-center font-bold select-none ${className}`}
      style={{
        ...privacyStyle,
        color: tokens.inkPrimary,
        fontSize,
        lineHeight: `${fontSize + 4}px`,
        letterSpacing: '-0.8px',
        fontVariantNumeric: 'tabular-nums',
        transform: settling ? 'translateY(3px)' : 'translateY(0px)',
        transitionProperty: 'transform, font-size, opacity, color',
        transitionDuration: `${digitDuration}ms`,
        transitionTimingFunction: MOTION_TOKENS.easing.standard,
      }}
      aria-live="polite"
    >
      {formatted}
    </div>
  );
};
