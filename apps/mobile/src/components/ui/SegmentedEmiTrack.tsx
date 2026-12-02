import React from 'react';
import { StyleSheet, View } from 'react-native';
import { computeSegmentedEmiMetrics } from '@finvault/ui/geometry';
import { useMobileTheme } from '../../providers/MobileThemeProvider';

interface SegmentedEmiTrackProps {
  totalInstallments: number;
  paidInstallments: number;
  compact?: boolean;
}

export const SegmentedEmiTrack: React.FC<SegmentedEmiTrackProps> = ({
  totalInstallments,
  paidInstallments,
  compact = false,
}) => {
  const { tokens } = useMobileTheme();
  const metrics = computeSegmentedEmiMetrics(totalInstallments, paidInstallments);

  return (
    <View style={styles.row}>
      {metrics.segments.map((seg) => (
        <View
          key={seg.index}
          style={[
            styles.bar,
            {
              height: compact ? 4 : 6,
              backgroundColor: seg.isPaid ? tokens.accent : tokens.emiMuted,
            },
          ]}
        />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    width: '100%',
  },
  bar: {
    flex: 1,
    borderRadius: 9999,
  },
});
