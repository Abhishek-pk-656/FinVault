import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Copy, CreditCard, Eye, EyeOff, Landmark } from 'lucide-react-native';
import { FONT_FAMILIES } from '../../lib/theme/tokens';
import { BankLogo } from './BankLogo';
import { TactilePressable } from '../motion/TactilePressable';

interface PhysicalCardProps {
  label: string;
  cardType: 'credit' | 'debit' | 'bank_info';
  bankSlug?: string | null;
  network?: string | null;
  last4?: string | null;
  masked?: boolean;
  revealedNumber?: string | null;
  revealedExpiry?: string | null;
  revealedCvv?: string | null;
  holderName?: string | null;
  ifsc?: string | null;
  onToggleReveal?: () => void;
  onCopyNumber?: () => void;
  headerRightSlot?: React.ReactNode;
  testID?: string;
}

/**
 * 1.586:1 ISO/IEC 7810 ID-1 physical bank/credit card primitive.
 */
export const PhysicalCard: React.FC<PhysicalCardProps> = ({
  label,
  cardType,
  bankSlug,
  network,
  last4,
  masked = true,
  revealedNumber,
  revealedExpiry,
  revealedCvv,
  holderName,
  ifsc,
  onToggleReveal,
  onCopyNumber,
  headerRightSlot,
  testID,
}) => {
  const isBankInfo = cardType === 'bank_info';
  const bg = cardType === 'credit' ? '#1F2D27' : cardType === 'debit' ? '#2B3A32' : '#26342D';

  const displayDigits = !masked && revealedNumber
    ? revealedNumber
    : isBankInfo
      ? `XXXX XXXX ${last4 ?? '0000'}`
      : `••••  ••••  ••••  ${last4 ?? '0000'}`;

  return (
    <View
      testID={testID}
      style={[
        styles.card,
        {
          backgroundColor: bg,
          borderColor: 'rgba(255,255,255,0.14)',
        },
      ]}
    >
      <View style={styles.topRow}>
        <View style={styles.brandRow}>
          <BankLogo bankSlug={bankSlug} size={26} />
          <View>
            <Text style={[styles.cardTitle, { fontFamily: FONT_FAMILIES.bold }]}>
              {label}
            </Text>
            <Text style={[styles.cardSub, { fontFamily: FONT_FAMILIES.medium }]}>
              {isBankInfo ? 'Bank Account Details' : network || cardType.toUpperCase()}
            </Text>
          </View>
        </View>

        <View style={styles.iconRow}>
          {headerRightSlot}
          {onToggleReveal && (
            <TactilePressable
              haptic="selection"
              onPress={onToggleReveal}
              accessibilityLabel={masked ? 'Reveal credentials' : 'Hide credentials'}
              style={styles.iconBtn}
            >
              {masked ? (
                <Eye size={16} strokeWidth={1.75} color="#EAE5DA" />
              ) : (
                <EyeOff size={16} strokeWidth={1.75} color="#EAE5DA" />
              )}
            </TactilePressable>
          )}
          {onCopyNumber && (
            <TactilePressable
              haptic="light"
              onPress={onCopyNumber}
              accessibilityLabel="Copy number"
              style={styles.iconBtn}
            >
              <Copy size={15} strokeWidth={1.75} color="#EAE5DA" />
            </TactilePressable>
          )}
        </View>
      </View>

      <View style={styles.numberWrap}>
        <Text style={[styles.monoDigits, { fontFamily: FONT_FAMILIES.mono }]}>
          {displayDigits}
        </Text>
      </View>

      <View style={styles.bottomRow}>
        <View>
          <Text style={styles.metaCaption}>{holderName || 'FINVAULT HOLDER'}</Text>
          {isBankInfo && ifsc ? (
            <Text style={[styles.metaValue, { fontFamily: FONT_FAMILIES.mono }]}>
              {masked ? 'IFSC ••••••' : `IFSC ${ifsc}`}
            </Text>
          ) : (
            <Text style={[styles.metaValue, { fontFamily: FONT_FAMILIES.mono }]}>
              {masked ? 'EXP ••/••   CVV •••' : `EXP ${revealedExpiry || '--/--'}   CVV ${revealedCvv || '---'}`}
            </Text>
          )}
        </View>

        <View style={styles.chipMark}>
          {isBankInfo ? (
            <Landmark size={18} strokeWidth={1.75} color="#C7E0BA" />
          ) : (
            <CreditCard size={18} strokeWidth={1.75} color="#C7E0BA" />
          )}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    width: '100%',
    aspectRatio: 1.586,
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
    justifyContent: 'space-between',
    elevation: 4,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  cardTitle: {
    color: '#FCFBF8',
    fontSize: 15,
  },
  cardSub: {
    color: 'rgba(241,237,228,0.68)',
    fontSize: 11,
  },
  iconRow: {
    flexDirection: 'row',
    gap: 8,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  numberWrap: {
    paddingVertical: 6,
  },
  monoDigits: {
    color: '#F1EDE4',
    fontSize: 16,
    letterSpacing: 1.2,
    fontVariant: ['tabular-nums'],
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  metaCaption: {
    color: 'rgba(241,237,228,0.62)',
    fontSize: 10,
    letterSpacing: 0.8,
  },
  metaValue: {
    color: '#DCE9D9',
    fontSize: 12,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  chipMark: {
    width: 34,
    height: 26,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
