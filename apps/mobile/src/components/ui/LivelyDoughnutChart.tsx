import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { computeDoughnutSlices, type DoughnutSliceInput } from '@finvault/ui/geometry';
import { useMobileTheme } from '../../providers/MobileThemeProvider';
import { useMobilePrivacy } from '../../providers/MobilePrivacyProvider';
import { FONT_FAMILIES } from '../../lib/theme/tokens';
import { haptics } from '../motion/haptics';

interface LivelyDoughnutChartProps {
  slices: ReadonlyArray<DoughnutSliceInput>;
  activeSliceId?: string | null;
  onSelectSlice?: (id: string | null) => void;
  centerLabel?: string;
  size?: number;
}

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
              <G
                key={slice.id}
                x={isActive ? slice.popOffsetX : 0}
                y={isActive ? slice.popOffsetY : 0}
              >
                <Circle
                  cx={80}
                  cy={80}
                  r={radius}
                  fill="none"
                  stroke={slice.color}
                  strokeWidth={isActive ? 20 : 18}
                  strokeLinecap="round"
                  strokeDasharray={`${slice.dashLength} ${slice.circumference}`}
                  strokeDashoffset={slice.dashOffset}
                  rotation={-90}
                  origin="80, 80"
                  opacity={!activeSliceId || isActive ? 1 : 0.65}
                  onPress={() => {
                    haptics.selection();
                    onSelectSlice?.(isActive ? null : slice.id);
                  }}
                />
              </G>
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
