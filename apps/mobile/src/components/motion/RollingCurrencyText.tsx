import React, { useEffect, useRef, useState } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useMobilePrivacy } from '../../providers/MobilePrivacyProvider';

interface RollingCurrencyTextProps {
  valueMinor: bigint;
  compact?: boolean;
  showSign?: boolean;
  prefix?: string;
  suffix?: string;
  style?: StyleProp<TextStyle>;
  testID?: string;
  numberOfLines?: number;
}

/**
 * Visual-only rolling currency counter strictly backed by lossless bigint minor units.
 * Uses integer basis points (`0..10000n`) with zero float currency arithmetic and instantaneous
 * settle on privacy toggles or prefers-reduced-motion.
 */
export const RollingCurrencyText: React.FC<RollingCurrencyTextProps> = ({
  valueMinor,
  compact = false,
  showSign = false,
  prefix = '',
  suffix = '',
  style,
  testID,
  numberOfLines,
}) => {
  const { fmt, isPrivacyMasked } = useMobilePrivacy();
  const reducedMotion = useReducedMotion();

  const [displayMinor, setDisplayMinor] = useState<bigint>(valueMinor);
  const prevMinorRef = useRef<bigint>(valueMinor);
  const prevMaskedRef = useRef<boolean>(isPrivacyMasked);

  useEffect(() => {
    const prevVal = prevMinorRef.current;
    const prevMasked = prevMaskedRef.current;
    prevMinorRef.current = valueMinor;
    prevMaskedRef.current = isPrivacyMasked;

    if (reducedMotion || prevMasked !== isPrivacyMasked || isPrivacyMasked || prevVal === valueMinor) {
      setDisplayMinor(valueMinor);
      return;
    }

    const delta = valueMinor - prevVal;
    const durationMs = 360;
    let rafId: number | null = null;
    const startedAt = Date.now();

    const step = () => {
      const elapsed = Date.now() - startedAt;
      if (elapsed >= durationMs) {
        setDisplayMinor(valueMinor);
        return;
      }
      // Cubic ease-out mapped to integer basis points 0..10000
      const ratio = elapsed / durationMs;
      const inv = 1 - ratio;
      const eased = 1 - inv * inv * inv;
      const bp = BigInt(((eased * 10000) | 0));
      setDisplayMinor(prevVal + (delta * bp) / 10000n);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [valueMinor, isPrivacyMasked, reducedMotion]);

  return (
    <Text testID={testID} numberOfLines={numberOfLines} style={style}>
      {`${prefix}${fmt(displayMinor, { compact, showSign })}${suffix}`}
    </Text>
  );
};
