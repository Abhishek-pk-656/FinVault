import React from 'react';
import { StyleSheet, View } from 'react-native';
import { computeLiquidityRibbonSegments } from '@finvault/ui/geometry';
import { useMobileTheme } from '../../providers/MobileThemeProvider';

interface ProportionalLiquidityRibbonProps {
  freeMinor?: bigint | string;
  jarsMinor?: bigint | string;
  cardReserveMinor?: bigint | string;
  dueSoonMinor?: bigint | string;
  shortfallMinor?: bigint | string;
  size?: 'standard' | 'mini';
}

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
        <View
          key={seg.key}
          style={[
            styles.segment,
            {
              flexGrow: seg.shareBps > 0 ? seg.shareBps : 1,
              backgroundColor:
                seg.key === 'free'
                  ? tokens.accent
                  : seg.key === 'jars'
                    ? tokens.mutedSage
                    : seg.key === 'cardReserve'
                      ? tokens.cardReserve
                      : seg.key === 'shortfall'
                        ? tokens.alert
                        : tokens.inkSecondary,
            },
          ]}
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
