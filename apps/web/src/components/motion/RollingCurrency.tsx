'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { formatCurrencyMinor, type NumberFormatLocale } from '@finvault/ui';
import { animateNumberRoll } from '../../lib/motion';

export interface RollingCurrencyProps {
  valueMinor: bigint;
  currencyCode: string;
  numberFormat: NumberFormatLocale;
  privacyMasked?: boolean;
  compact?: boolean;
  showSign?: boolean;
  prefix?: string;
  suffix?: string;
  className?: string;
  style?: React.CSSProperties;
  'data-testid'?: string;
}

/**
 * RollingCurrency
 * Pure visual balance counter using lossless BigInt integer basis-point interpolation (360ms power2.out).
 * Privacy toggles settle instantaneously so masking/unmasking never flashes stale intermediate values.
 */
export const RollingCurrency: React.FC<RollingCurrencyProps> = ({
  valueMinor,
  currencyCode,
  numberFormat,
  privacyMasked = false,
  compact = false,
  showSign = false,
  prefix = '',
  suffix = '',
  className = '',
  style,
  'data-testid': dataTestId,
}) => {
  const spanRef = useRef<HTMLSpanElement>(null);
  const prevValueRef = useRef<bigint>(valueMinor);
  const prevMaskedRef = useRef<boolean>(privacyMasked);

  const formatFull = useMemo(
    () => (val: bigint) =>
      `${prefix}${formatCurrencyMinor(val, {
        currencyCode,
        numberFormat,
        compact,
        showSign,
        privacyMasked,
      })}${suffix}`,
    [prefix, suffix, currencyCode, numberFormat, compact, showSign, privacyMasked],
  );

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;

    const prevVal = prevValueRef.current;
    const prevMasked = prevMaskedRef.current;
    prevValueRef.current = valueMinor;
    prevMaskedRef.current = privacyMasked;

    // Never roll across privacy mask state flips or unchanged amounts
    if (prevMasked !== privacyMasked || privacyMasked || prevVal === valueMinor) {
      el.textContent = formatFull(valueMinor);
      return;
    }

    return animateNumberRoll(el, prevVal, valueMinor, formatFull);
  }, [valueMinor, privacyMasked, formatFull]);

  return (
    <span ref={spanRef} data-testid={dataTestId} className={className} style={style}>
      {formatFull(valueMinor)}
    </span>
  );
};
