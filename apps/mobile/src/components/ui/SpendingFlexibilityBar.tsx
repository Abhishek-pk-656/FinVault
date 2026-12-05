import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { computeSpendingFlexibilityMetrics } from '@finvault/ui/geometry';
import { FONT_FAMILIES, livelyDataPalette } from '../../lib/theme/tokens';
import { useMobileTheme } from '../../providers/MobileThemeProvider';
import { useMobilePrivacy } from '../../providers/MobilePrivacyProvider';
import { FINVAULT_SPRING } from '../motion/physics';

interface SpendingFlexibilityBarProps {
  fixedMinor: bigint | string;
  flexibleMinor: bigint | string;
}

const AnimatedFlexBarSegment: React.FC<{ grow: number; color: string }> = ({ grow, color }) => {
  const reducedMotion = useReducedMotion();
  const safeGrow = grow > 0 ? grow : 1;
  const growVal = useSharedValue(safeGrow);

  useEffect(() => {
    if (reducedMotion) {
      growVal.value = safeGrow;
    } else {
      growVal.value = withSpring(safeGrow, FINVAULT_SPRING);
    }
  }, [safeGrow, reducedMotion, growVal]);

  const animStyle = useAnimatedStyle(() => ({
    flexGrow: Math.max(0.01, growVal.value),
  }));

  return <Animated.View style={[styles.seg, { backgroundColor: color }, animStyle]} />;
};

export const SpendingFlexibilityBar: React.FC<SpendingFlexibilityBarProps> = ({
  fixedMinor,
  flexibleMinor,
}) => {
  const { tokens } = useMobileTheme();
  const { fmt } = useMobilePrivacy();
  const metrics = computeSpendingFlexibilityMetrics(fixedMinor, flexibleMinor);

  return (
    <View style={styles.wrap}>
      <View
        style={[
          styles.track,
          { backgroundColor: metrics.totalMinor === 0n ? tokens.emiMuted : 'transparent' },
        ]}
      >
        {metrics.fixedBps > 0 && (
          <AnimatedFlexBarSegment
            grow={metrics.fixedBps}
            color={livelyDataPalette.teal}
          />
        )}
        {metrics.flexibleBps > 0 && (
          <AnimatedFlexBarSegment
            grow={metrics.flexibleBps}
            color={livelyDataPalette.moss}
          />
        )}
      </View>

      <View style={styles.legendRow}>
        <View style={styles.col}>
          <View style={styles.dotRow}>
            <View style={[styles.dot, { backgroundColor: livelyDataPalette.teal }]} />
            <Text style={[styles.label, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold }]}>
              Fixed • {metrics.fixedLabel}
            </Text>
          </View>
          <Text style={[styles.amount, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
            {fmt(metrics.fixedMinor)}
          </Text>
        </View>

        <View style={[styles.col, { alignItems: 'flex-end' }]}>
          <View style={styles.dotRow}>
            <View style={[styles.dot, { backgroundColor: livelyDataPalette.moss }]} />
            <Text style={[styles.label, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold }]}>
              Flexible • {metrics.flexibleLabel}
            </Text>
          </View>
          <Text style={[styles.amount, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
            {fmt(metrics.flexibleMinor)}
          </Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    gap: 12,
  },
  track: {
    height: 12,
    width: '100%',
    flexDirection: 'row',
    gap: 4,
    borderRadius: 9999,
    overflow: 'hidden',
  },
  seg: {
    height: '100%',
    borderRadius: 9999,
    minWidth: 6,
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  col: {
    gap: 2,
  },
  dotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  label: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  amount: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
});
