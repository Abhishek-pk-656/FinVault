import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useMobileTheme } from '../../providers/MobileThemeProvider';
import { FONT_FAMILIES } from '../../lib/theme/tokens';

interface AccountLabelPillProps {
  label: string;
}

export const AccountLabelPill: React.FC<AccountLabelPillProps> = ({ label }) => {
  const { tokens } = useMobileTheme();
  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: tokens.recessed,
          borderColor: tokens.cardBorder,
        },
      ]}
    >
      <Text
        numberOfLines={1}
        style={[
          styles.text,
          { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold },
        ]}
      >
        {label}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  pill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 9999,
    borderWidth: 1,
  },
  text: {
    fontSize: 11,
  },
});
