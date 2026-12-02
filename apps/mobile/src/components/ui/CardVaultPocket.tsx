import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Lock } from 'lucide-react-native';
import { FONT_FAMILIES } from '../../lib/theme/tokens';
import { TactilePressable } from '../motion/TactilePressable';

interface PocketCardStub {
  id: string;
  label: string;
  last4?: string | null;
}

interface CardVaultPocketProps {
  cards: PocketCardStub[];
  onUnlock: () => void;
  testID?: string;
}

/**
 * Tactile #1E2B25 wallet cardholder pocket sleeve displaying up to 3 stacked
 * physical card rims inside Wallet -> Accounts and triggering Biometric Unlock.
 */
export const CardVaultPocket: React.FC<CardVaultPocketProps> = ({
  cards,
  onUnlock,
  testID = 'card-vault-unlock-btn',
}) => {
  const stubs = cards.slice(0, 3);
  const tones = ['#2C4338', '#3B4D44', '#26382F'];

  return (
    <TactilePressable testID={testID} haptic="medium" onPress={onUnlock} style={styles.wrap}>
      {/* Fanned physical card rims */}
      <View style={styles.rimStack}>
        {stubs.map((c, idx) => (
          <View
            key={c.id}
            style={[
              styles.cardRim,
              {
                backgroundColor: tones[idx % tones.length],
                marginTop: idx === 0 ? 0 : -14,
                marginHorizontal: (2 - idx) * 6,
              },
            ]}
          >
            <Text numberOfLines={1} style={[styles.rimLabel, { fontFamily: FONT_FAMILIES.semibold }]}>
              {c.label}
            </Text>
            <Text style={[styles.rimLast4, { fontFamily: FONT_FAMILIES.mono }]}>
              •• {c.last4 ?? '4821'}
            </Text>
          </View>
        ))}
      </View>

      {/* Dark forest pocket sleeve */}
      <View style={styles.sleeve}>
        <View style={styles.sleeveLeft}>
          <View style={styles.lockCircle}>
            <Lock size={15} strokeWidth={1.75} color="#FCFBF8" />
          </View>
          <View>
            <Text style={[styles.sleeveTitle, { fontFamily: FONT_FAMILIES.bold }]}>
              Encrypted Card Vault
            </Text>
            <Text style={[styles.sleeveSub, { fontFamily: FONT_FAMILIES.medium }]}>
              {cards.length} item{cards.length === 1 ? '' : 's'} • AES-256-GCM
            </Text>
          </View>
        </View>

        <View style={styles.unlockPill}>
          <Text style={[styles.unlockText, { fontFamily: FONT_FAMILIES.bold }]}>
            Unlock
          </Text>
        </View>
      </View>
    </TactilePressable>
  );
};

const styles = StyleSheet.create({
  wrap: {
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: '#1E2B25',
    borderWidth: 1,
    borderColor: '#2E3D35',
    paddingTop: 12,
    elevation: 3,
  },
  rimStack: {
    paddingHorizontal: 14,
  },
  cardRim: {
    height: 36,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 14,
    paddingTop: 7,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  rimLabel: {
    color: '#F1EDE4',
    fontSize: 11,
  },
  rimLast4: {
    color: '#C7E0BA',
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  sleeve: {
    backgroundColor: '#1F2D27',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sleeveLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  lockCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sleeveTitle: {
    color: '#FCFBF8',
    fontSize: 14,
  },
  sleeveSub: {
    color: '#9DA69F',
    fontSize: 11,
    marginTop: 1,
  },
  unlockPill: {
    backgroundColor: '#2D6541',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 9999,
  },
  unlockText: {
    color: '#FCFBF8',
    fontSize: 12,
  },
});
