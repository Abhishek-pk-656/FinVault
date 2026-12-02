import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { MOTION_TOKENS } from '@finvault/ui/motion';
import { useMobileTheme } from '../../providers/MobileThemeProvider';
import { FONT_FAMILIES } from '../../lib/theme/tokens';
import { haptics } from './haptics';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  testID?: string;
}

interface SlidingSegmentBarProps<T extends string> {
  options: ReadonlyArray<SegmentOption<T>>;
  value: T;
  onChange: (next: T) => void;
  variant?: 'default' | 'moss';
  ariaLabel?: string;
}

/**
 * SlidingSegmentBar
 * Native `useNativeDriver: true` `translateX` gliding capsule (150ms cubic-out)
 * for Wallet (`Accounts | Jars | EMIs`), Activity (`Feed | Stats`), and 5-Mode Quick Add.
 */
export function SlidingSegmentBar<T extends string>({
  options,
  value,
  onChange,
  variant = 'default',
  ariaLabel,
}: SlidingSegmentBarProps<T>) {
  const { tokens } = useMobileTheme();
  const [containerWidth, setContainerWidth] = useState(0);
  const translateX = useRef(new Animated.Value(0)).current;

  const activeIdx = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const paddingPx = 4;
  const innerWidth = Math.max(0, containerWidth - paddingPx * 2);
  const segWidth = options.length > 0 ? innerWidth / options.length : 0;

  useEffect(() => {
    if (segWidth <= 0) return;
    Animated.timing(translateX, {
      toValue: activeIdx * segWidth,
      duration: MOTION_TOKENS.durations.tab,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [activeIdx, segWidth, translateX]);

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && w !== containerWidth) {
      setContainerWidth(w);
      const nextSeg = (w - paddingPx * 2) / Math.max(1, options.length);
      translateX.setValue(activeIdx * nextSeg);
    }
  };

  const pillBg = variant === 'moss' ? tokens.accent : tokens.card;

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={ariaLabel}
      onLayout={handleLayout}
      style={[
        styles.track,
        {
          backgroundColor: tokens.tabTrack,
          borderColor: tokens.cardBorder,
        },
      ]}
    >
      {segWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.glidingPill,
            {
              width: segWidth,
              backgroundColor: pillBg,
              borderColor: variant === 'moss' ? tokens.accent : tokens.cardBorder,
              transform: [{ translateX }],
            },
          ]}
        />
      )}

      {options.map((opt) => {
        const active = opt.value === value;
        const textColor = active
          ? variant === 'moss'
            ? tokens.onAccent
            : tokens.inkPrimary
          : tokens.inkSecondary;

        return (
          <Pressable
            key={opt.value}
            testID={opt.testID}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (!active) {
                haptics.selection();
                onChange(opt.value);
              }
            }}
            style={styles.tabBtn}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.tabLabel,
                {
                  color: textColor,
                  fontFamily: active ? FONT_FAMILIES.bold : FONT_FAMILIES.medium,
                },
              ]}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 9999,
    borderWidth: 1,
    padding: 4,
    position: 'relative',
  },
  glidingPill: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: 9999,
    borderWidth: 1,
    elevation: 1,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  tabLabel: {
    fontSize: 12,
    letterSpacing: -0.1,
  },
});
