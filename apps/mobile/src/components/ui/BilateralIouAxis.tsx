import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { computeBilateralIouGeometry } from '@finvault/ui/geometry';
import { useMobileTheme } from '../../providers/MobileThemeProvider';
import { useMobilePrivacy } from '../../providers/MobilePrivacyProvider';
import { FONT_FAMILIES } from '../../lib/theme/tokens';

interface BilateralIouAxisProps {
  netMinor: bigint | string;
  maxScaleMinor?: bigint | string;
}

export const BilateralIouAxis: React.FC<BilateralIouAxisProps> = ({
  netMinor,
  maxScaleMinor,
}) => {
  const { tokens } = useMobileTheme();
  const { fmt } = useMobilePrivacy();
  const geom = computeBilateralIouGeometry(netMinor, maxScaleMinor);

  return (
    <View style={styles.wrap}>
      <View style={styles.axisRow}>
        {/* Left: You Owe */}
        <View style={[styles.halfTrack, { justifyContent: 'flex-end' }]}>
          {geom.direction === 'you_owe' && (
            <View
              style={[
                styles.bar,
                {
                  width: `${geom.barWidthPct * 2}%`,
                  backgroundColor: tokens.alert,
                },
              ]}
            />
          )}
        </View>

        {/* Zero center pin */}
        <View style={[styles.centerTick, { backgroundColor: tokens.heroBorder }]} />

        {/* Right: Owed to You */}
        <View style={[styles.halfTrack, { justifyContent: 'flex-start' }]}>
          {geom.direction === 'owed_to_you' && (
            <View
              style={[
                styles.bar,
                {
                  width: `${geom.barWidthPct * 2}%`,
                  backgroundColor: tokens.accent,
                },
              ]}
            />
          )}
        </View>
      </View>

      <Text
        style={[
          styles.caption,
          {
            fontFamily: FONT_FAMILIES.semibold,
            color:
              geom.direction === 'owed_to_you'
                ? tokens.accent
                : geom.direction === 'you_owe'
                  ? tokens.alertInk
                  : tokens.inkSecondary,
          },
        ]}
      >
        {geom.direction === 'settled'
          ? 'Net Balanced (₹0)'
          : geom.direction === 'owed_to_you'
            ? `Net Owed to You: ${fmt(geom.netMinor)}`
            : `Net You Owe: ${fmt(-geom.netMinor)}`}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    gap: 8,
  },
  axisRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 10,
    width: '100%',
  },
  halfTrack: {
    flex: 1,
    flexDirection: 'row',
    height: 8,
  },
  bar: {
    height: '100%',
    borderRadius: 9999,
  },
  centerTick: {
    width: 2,
    height: 14,
    borderRadius: 1,
    marginHorizontal: 2,
  },
  caption: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
});
