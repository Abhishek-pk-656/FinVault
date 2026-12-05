import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import Animated, {
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { computeDoughnutSlices, type DoughnutSliceInput } from '@finvault/ui/geometry';
import { useMobileTheme } from '../../providers/MobileThemeProvider';
import { useMobilePrivacy } from '../../providers/MobilePrivacyProvider';
import { FONT_FAMILIES } from '../../lib/theme/tokens';
import { FINVAULT_SPRING, FINVAULT_TIMING } from '../motion/physics';
import { haptics } from '../motion/haptics';

const AnimatedG = Animated.createAnimatedComponent(G);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface LivelyDoughnutChartProps {
  slices: ReadonlyArray<DoughnutSliceInput>;
  activeSliceId?: string | null;
  onSelectSlice?: (id: string | null) => void;
  centerLabel?: string;
  size?: number;
}

const AnimatedDoughnutSlice: React.FC<{
  radius: number;
  color: string;
  dashLength: number;
  circumference: number;
  dashOffset: number;
  popOffsetX: number;
  popOffsetY: number;
  isActive: boolean;
  hasAnySelection: boolean;
  onPress: () => void;
}> = ({
  radius,
  color,
  dashLength,
  circumference,
  dashOffset,
  popOffsetX,
  popOffsetY,
  isActive,
  hasAnySelection,
  onPress,
}) => {
  const reducedMotion = useReducedMotion();
  const x = useSharedValue(isActive ? popOffsetX : 0);
  const y = useSharedValue(isActive ? popOffsetY : 0);
  const strokeWidth = useSharedValue(isActive ? 20 : 18);
  const strokeOpacity = useSharedValue(!hasAnySelection || isActive ? 1 : 0.6);

  useEffect(() => {
    const tx = isActive ? popOffsetX : 0;
    const ty = isActive ? popOffsetY : 0;
    const tw = isActive ? 20 : 18;
    const to = !hasAnySelection || isActive ? 1 : 0.6;
    if (reducedMotion) {
      x.value = tx;
      y.value = ty;
      strokeWidth.value = tw;
      strokeOpacity.value = to;
    } else {
      x.value = withSpring(tx, FINVAULT_SPRING);
      y.value = withSpring(ty, FINVAULT_SPRING);
      strokeWidth.value = withSpring(tw, FINVAULT_SPRING);
      strokeOpacity.value = withTiming(to, FINVAULT_TIMING);
    }
  }, [
    isActive,
    hasAnySelection,
    popOffsetX,
    popOffsetY,
    reducedMotion,
    x,
    y,
    strokeWidth,
    strokeOpacity,
  ]);

  const gAnimatedProps = useAnimatedProps(() => ({
    x: x.value,
    y: y.value,
  }));

  const circleAnimatedProps = useAnimatedProps(() => ({
    strokeWidth: strokeWidth.value,
    opacity: strokeOpacity.value,
  }));

  return (
    <AnimatedG animatedProps={gAnimatedProps}>
      <AnimatedCircle
        cx={80}
        cy={80}
        r={radius}
        fill="none"
        stroke={color}
        strokeLinecap="round"
        strokeDasharray={`${dashLength} ${circumference}`}
        strokeDashoffset={dashOffset}
        rotation={-90}
        origin="80, 80"
        animatedProps={circleAnimatedProps}
        onPress={onPress}
      />
    </AnimatedG>
  );
};

export const LivelyDoughnutChart: React.FC<LivelyDoughnutChartProps> = ({
  slices,
  activeSliceId = null,
  onSelectSlice,
  centerLabel = 'Total Spent',
  size = 180,
}) => {
  const { tokens } = useMobileTheme();
  const { fmt } = useMobilePrivacy();
  const radius = 56;
  const computed = computeDoughnutSlices(slices, radius, 4, 5);
  const selectedSlice = computed.slices.find((s) => s.id === activeSliceId) ?? null;

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      <Svg width={size} height={size} viewBox="0 0 160 160">
        {computed.slices.length === 0 ? (
          <Circle
            cx={80}
            cy={80}
            r={radius}
            fill="none"
            stroke={tokens.emiMuted}
            strokeWidth={18}
          />
        ) : (
          computed.slices.map((slice) => {
            const isActive = slice.id === activeSliceId;
            return (
              <AnimatedDoughnutSlice
                key={slice.id}
                radius={radius}
                color={slice.color}
                dashLength={slice.dashLength}
                circumference={slice.circumference}
                dashOffset={slice.dashOffset}
                popOffsetX={slice.popOffsetX}
                popOffsetY={slice.popOffsetY}
                isActive={isActive}
                hasAnySelection={Boolean(activeSliceId)}
                onPress={() => {
                  haptics.selection();
                  onSelectSlice?.(isActive ? null : slice.id);
                }}
              />
            );
          })
        )}
      </Svg>

      <View pointerEvents="none" style={styles.center}>
        <Text
          numberOfLines={1}
          style={[
            styles.centerAmount,
            { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold },
          ]}
        >
          {fmt(selectedSlice ? selectedSlice.amountMinor : computed.totalMinor, { compact: true })}
        </Text>
        <Text
          numberOfLines={1}
          style={[
            styles.centerLabel,
            { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium },
          ]}
        >
          {selectedSlice ? `${selectedSlice.label} ${selectedSlice.percentLabel}` : centerLabel}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: 96,
  },
  centerAmount: {
    fontSize: 18,
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
  },
  centerLabel: {
    fontSize: 11,
    marginTop: 2,
    textAlign: 'center',
  },
});
