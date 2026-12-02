import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { computeCurrentMonthPulseMetrics, type MonthlyPulseInput } from '@finvault/ui/geometry';
import { useMobileTheme } from '../../providers/MobileThemeProvider';
import { useMobilePrivacy } from '../../providers/MobilePrivacyProvider';
import { FONT_FAMILIES } from '../../lib/theme/tokens';

interface CurrentMonthPulseChartProps {
  months: ReadonlyArray<MonthlyPulseInput>;
  heightPx?: number;
}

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
      {computed.months.map((pt) => {
        const inH = ((barMaxPx * pt.incomeHeightPct) / 100) | 0;
        const outH = ((barMaxPx * pt.expenseHeightPct) / 100) | 0;
        const net = pt.incomeMinor - pt.expenseMinor;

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
              <View
                style={[
                  styles.bar,
                  {
                    width: pt.isCurrent ? 10 : 8,
                    height: inH < 4 ? 4 : inH,
                    backgroundColor: pt.isCurrent ? tokens.accent : tokens.heroBorder,
                  },
                ]}
              />
              <View
                style={[
                  styles.bar,
                  {
                    width: pt.isCurrent ? 10 : 8,
                    height: outH < 4 ? 4 : outH,
                    backgroundColor: pt.isCurrent ? tokens.inkPrimary : tokens.emiMuted,
                  },
                ]}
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
    borderRadius: 9999,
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
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
  },
  monthLabel: {
    fontSize: 11,
  },
});
