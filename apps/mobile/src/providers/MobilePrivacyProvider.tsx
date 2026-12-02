import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';
import { formatCurrencyMinor, type NumberFormatLocale } from '@finvault/ui/currency';
import { haptics } from '../components/motion/haptics';

interface MobilePrivacyContextValue {
  isPrivacyMasked: boolean;
  setPrivacyMasked: (masked: boolean) => void;
  togglePrivacyMode: () => void;
  privacyFade: Animated.Value;
  currencyCode: string;
  numberFormat: NumberFormatLocale;
  setCurrencyPrefs: (code: string, format: NumberFormatLocale) => void;
  fmt: (
    amountMinor: bigint | string,
    opts?: { compact?: boolean; showSign?: boolean; omitZeroDecimals?: boolean }
  ) => string;
  fmtUnmasked: (
    amountMinor: bigint | string,
    opts?: { compact?: boolean; showSign?: boolean; omitZeroDecimals?: boolean }
  ) => string;
}

const MobilePrivacyContext = createContext<MobilePrivacyContextValue | null>(null);

export const MobilePrivacyProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [isPrivacyMasked, setIsPrivacyMasked] = useState(false);
  const [currencyCode, setCurrencyCode] = useState('INR');
  const [numberFormat, setNumberFormat] = useState<NumberFormatLocale>('en-IN');
  const privacyFade = useRef(new Animated.Value(1)).current;

  const animatePrivacyTransition = useCallback(() => {
    privacyFade.setValue(0.45);
    Animated.timing(privacyFade, {
      toValue: 1,
      duration: 140,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [privacyFade]);

  const setPrivacyMasked = useCallback(
    (masked: boolean) => {
      setIsPrivacyMasked((prev) => {
        if (prev !== masked) animatePrivacyTransition();
        return masked;
      });
    },
    [animatePrivacyTransition]
  );

  const togglePrivacyMode = useCallback(() => {
    haptics.selection();
    setPrivacyMasked(!isPrivacyMasked);
  }, [isPrivacyMasked, setPrivacyMasked]);

  const setCurrencyPrefs = useCallback((code: string, format: NumberFormatLocale) => {
    setCurrencyCode(code || 'INR');
    setNumberFormat(format || 'en-IN');
  }, []);

  const fmt = useCallback(
    (
      amountMinor: bigint | string,
      opts?: { compact?: boolean; showSign?: boolean; omitZeroDecimals?: boolean }
    ) =>
      formatCurrencyMinor(amountMinor, {
        currencyCode,
        numberFormat,
        compact: opts?.compact,
        showSign: opts?.showSign,
        omitZeroDecimals: opts?.omitZeroDecimals,
        privacyMasked: isPrivacyMasked,
      }),
    [currencyCode, numberFormat, isPrivacyMasked]
  );

  const fmtUnmasked = useCallback(
    (
      amountMinor: bigint | string,
      opts?: { compact?: boolean; showSign?: boolean; omitZeroDecimals?: boolean }
    ) =>
      formatCurrencyMinor(amountMinor, {
        currencyCode,
        numberFormat,
        compact: opts?.compact,
        showSign: opts?.showSign,
        omitZeroDecimals: opts?.omitZeroDecimals,
        privacyMasked: false,
      }),
    [currencyCode, numberFormat]
  );

  const value = useMemo<MobilePrivacyContextValue>(
    () => ({
      isPrivacyMasked,
      setPrivacyMasked,
      togglePrivacyMode,
      privacyFade,
      currencyCode,
      numberFormat,
      setCurrencyPrefs,
      fmt,
      fmtUnmasked,
    }),
    [
      isPrivacyMasked,
      setPrivacyMasked,
      togglePrivacyMode,
      privacyFade,
      currencyCode,
      numberFormat,
      setCurrencyPrefs,
      fmt,
      fmtUnmasked,
    ]
  );

  return (
    <MobilePrivacyContext.Provider value={value}>
      {children}
    </MobilePrivacyContext.Provider>
  );
};

export function useMobilePrivacy(): MobilePrivacyContextValue {
  const ctx = useContext(MobilePrivacyContext);
  if (!ctx) {
    throw new Error('useMobilePrivacy must be used inside MobilePrivacyProvider');
  }
  return ctx;
}
