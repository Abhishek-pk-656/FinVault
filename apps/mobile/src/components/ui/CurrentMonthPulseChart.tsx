import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated';
import { computeCurrentMonthPulseMetrics, type MonthlyPulseInput } from '@finvault/ui/geometry';
import { useMobileTheme } from '../../providers/MobileThemeProvider';
import { useMobilePrivacy } from '../../providers/MobilePrivacyProvider';
import { FONT_FAMILIES } from '../../lib/theme/tokens';
import { FINVAULT_SPRING } from '../motion/physics';

interface CurrentMonthPulseChartProps {
  months: ReadonlyArray<MonthlyPulseInput>;
  heightPx?: number;
}

const AnimatedPulseBar: React.FC<{
  targetHeight: number;
  width: number;
  color: string;
  delayMs: number;
}> = ({ targetHeight, width, color, delayMs }) => {
  const reducedMotion = useReducedMotion();
  const safeTarget = targetHeight < 4 ? 4 : targetHeight;
  const barHeight = useSharedValue(reducedMotion ? safeTarget : 4);

  useEffect(() => {
    if (reducedMotion) {
      barHeight.value = safeTarget;
    } else {
      barHeight.value = withDelay(delayMs, withSpring(safeTarget, FINVAULT_SPRING));
    }
  }, [safeTarget, delayMs, reducedMotion, barHeight]);

  const animStyle = useAnimatedStyle(() => ({
    height: barHeight.value,
  }));

  return (
    <Animated.View
      style={[
        styles.bar,
        {
          width,
          backgroundColor: color,
        },
        animStyle,
      ]}
    />
  );
};

export const CurrentMonthPulseChart: React.FC<CurrentMonthPulseChartProps> = ({
  months,
  heightPx = 88,
}) => {
  const { tokens } = useMobileTheme();
  const { fmt } = useMobilePrivacy();
  const computed = computeCurrentMonthPulseMetrics(months);
  const barMaxPx = heightPx - 28;

  return (
    <View style={styles.grid}>
      {computed.months.map((pt, idx) => {
        const inH = ((barMaxPx * pt.incomeHeightPct) / 100) | 0;
        const outH = ((barMaxPx * pt.expenseHeightPct) / 100) | 0;
        const net = pt.incomeMinor - pt.expenseMinor;
        const barWidth = pt.isCurrent ? 10 : 8;

        return (
          <View
            key={pt.label}
            style={[
              styles.col,
              pt.isCurrent && {
                backgroundColor: tokens.heroWashEnd,
                borderColor: tokens.heroBorder,
                borderWidth: 1,
                borderRadius: 12,
              },
            ]}
          >
            {pt.isCurrent && (
              <View
                style={[
                  styles.calloutPill,
                  {
                    backgroundColor: tokens.card,
                    borderColor: tokens.heroBorder,
                  },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.calloutText,
                    { color: tokens.accent, fontFamily: FONT_FAMILIES.bold },
                  ]}
                >
                  {fmt(net, { compact: true })}
                </Text>
              </View>
            )}

            <View style={[styles.barsWrap, { height: barMaxPx }]}>
              <AnimatedPulseBar
                targetHeight={inH}
                width={barWidth}
                color={pt.isCurrent ? tokens.accent : tokens.heroBorder}
                delayMs={idx * 30}
              />
              <AnimatedPulseBar
                targetHeight={outH}
                width={barWidth}
                color={pt.isCurrent ? tokens.inkPrimary : tokens.emiMuted}
                delayMs={idx * 30 + 25}
              />
            </View>

            <Text
              style={[
                styles.monthLabel,
                {
                  color: pt.isCurrent ? tokens.inkPrimary : tokens.inkSecondary,
                  fontFamily: pt.isCurrent ? FONT_FAMILIES.bold : FONT_FAMILIES.medium,
                },
              ]}
            >
              {pt.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 4,
    paddingTop: 14,
  },
  col: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingVertical: 6,
    paddingHorizontal: 2,
    gap: 5,
    position: 'relative',
  },
  calloutPill: {
    position: 'absolute',
    top: -12,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
    zIndex: 2,
  },
  calloutText: {
    fontSize: 9,
    fontVariant: ['tabular-nums'],
  },
  barsWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
  },
  bar: {
    borderTopLeftRadius: 5,
    borderTopRightRadius: 5,
  },
  monthLabel: {
    fontSize: 10,
  },
});
