import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { computeLiquidityRibbonSegments } from '@finvault/ui/geometry';
import { useMobileTheme } from '../../providers/MobileThemeProvider';
import { FINVAULT_SPRING } from '../motion/physics';

interface ProportionalLiquidityRibbonProps {
  freeMinor?: bigint | string;
  jarsMinor?: bigint | string;
  cardReserveMinor?: bigint | string;
  dueSoonMinor?: bigint | string;
  shortfallMinor?: bigint | string;
  size?: 'standard' | 'mini';
}

const AnimatedSegment: React.FC<{ grow: number; color: string }> = ({ grow, color }) => {
  const reducedMotion = useReducedMotion();
  const safeGrow = grow > 0 ? grow : 1;
  const flexGrowVal = useSharedValue(safeGrow);

  useEffect(() => {
    if (reducedMotion) {
      flexGrowVal.value = safeGrow;
    } else {
      flexGrowVal.value = withSpring(safeGrow, FINVAULT_SPRING);
    }
  }, [safeGrow, reducedMotion, flexGrowVal]);

  const animStyle = useAnimatedStyle(() => ({
    flexGrow: Math.max(0.01, flexGrowVal.value),
  }));

  return (
    <Animated.View
      style={[
        styles.segment,
        { backgroundColor: color },
        animStyle,
      ]}
    />
  );
};

export const ProportionalLiquidityRibbon: React.FC<ProportionalLiquidityRibbonProps> = ({
  freeMinor,
  jarsMinor,
  cardReserveMinor,
  dueSoonMinor,
  shortfallMinor,
  size = 'standard',
}) => {
  const { tokens } = useMobileTheme();
  const { segments } = computeLiquidityRibbonSegments({
    freeMinor,
    jarsMinor,
    cardReserveMinor,
    dueSoonMinor,
    shortfallMinor,
  });

  const height = size === 'mini' ? 5 : 8;

  if (segments.length === 0) {
    return (
      <View
        style={[
          styles.track,
          { height, backgroundColor: tokens.emiMuted },
        ]}
      />
    );
  }

  return (
    <View style={[styles.row, { height }]}>
      {segments.map((seg) => (
        <AnimatedSegment
          key={seg.key}
          grow={seg.shareBps}
          color={
            seg.key === 'free'
              ? tokens.accent
              : seg.key === 'jars'
                ? tokens.mutedSage
                : seg.key === 'cardReserve'
                  ? tokens.cardReserve
                  : seg.key === 'shortfall'
                    ? tokens.alert
                    : tokens.inkSecondary
          }
        />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  track: {
    width: '100%',
    borderRadius: 9999,
  },
  row: {
    width: '100%',
    flexDirection: 'row',
    gap: 2,
  },
  segment: {
    height: '100%',
    borderRadius: 9999,
    minWidth: 4,
  },
});
