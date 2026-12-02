import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Banknote, Landmark } from 'lucide-react-native';
import { getBankMetadata } from '@finvault/ui/geometry';
import { useMobileTheme } from '../../providers/MobileThemeProvider';

interface BankLogoProps {
  bankSlug?: string | null;
  isCash?: boolean;
  size?: number;
}

export const BankLogo: React.FC<BankLogoProps> = ({ bankSlug, isCash = false, size = 30 }) => {
  const { tokens } = useMobileTheme();
  const meta = getBankMetadata(bankSlug);

  if (isCash) {
    return (
      <View
        style={[
          styles.fallback,
          {
            width: size,
            height: size,
            borderRadius: 9,
            backgroundColor: tokens.recessed,
            borderColor: tokens.cardBorder,
          },
        ]}
      >
        <Banknote size={size > 24 ? 15 : 12} strokeWidth={1.75} color={tokens.inkPrimary} />
      </View>
    );
  }

  if (!meta) {
    return (
      <View
        style={[
          styles.fallback,
          {
            width: size,
            height: size,
            borderRadius: 9,
            backgroundColor: tokens.recessed,
            borderColor: tokens.cardBorder,
          },
        ]}
      >
        <Landmark size={size > 24 ? 15 : 12} strokeWidth={1.75} color={tokens.inkSecondary} />
      </View>
    );
  }

  return (
    <Svg width={size} height={size} viewBox="0 0 28 28" fill="none">
      <Rect width="28" height="28" rx="8" fill={meta.primaryColor} />
      {meta.slug === 'hdfc' && (
        <>
          <Rect x="6" y="6" width="16" height="16" stroke="#FFFFFF" strokeWidth="2.4" />
          <Rect x="11" y="11" width="6" height="6" fill={meta.accentColor} />
          <Rect x="12.8" y="5" width="2.4" height="18" fill={meta.primaryColor} />
          <Rect x="5" y="12.8" width="18" height="2.4" fill={meta.primaryColor} />
        </>
      )}
      {meta.slug === 'sbi' && (
        <>
          <Circle cx="14" cy="14" r="7.5" fill={meta.accentColor} />
          <Circle cx="14" cy="13" r="2.2" fill={meta.primaryColor} />
          <Rect x="13" y="14.2" width="2" height="7" fill={meta.primaryColor} />
        </>
      )}
      {meta.slug === 'axis' && (
        <Path d="M14 5L22 21H17.8L14 13.2L10.2 21H6L14 5Z" fill="#FFFFFF" />
      )}
      {meta.slug === 'icici' && (
        <Path
          d="M11 8C15 8 18 10.7 18 14C18 17.3 15 20 11 20"
          stroke="#FFFFFF"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      )}
      {meta.slug === 'kotak' && (
        <Path
          d="M8 14C8 10.7 10.7 8 14 8C17.3 8 20 10.7 20 14C20 17.3 17.3 20 14 20"
          stroke="#FFFFFF"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      )}
      {meta.slug === 'federal' && (
        <>
          <Path d="M7 9H21L19 12.5H7V9Z" fill={meta.accentColor} />
          <Path d="M7 15.5H17.5L15.5 19H7V15.5Z" fill="#FFFFFF" />
        </>
      )}
    </Svg>
  );
};

const styles = StyleSheet.create({
  fallback: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
