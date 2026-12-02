import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Fingerprint, KeyRound } from 'lucide-react-native';
import { authenticateWithBiometrics } from '../../lib/auth/biometrics';
import { useAuth } from '../../providers/AuthProvider';
import { useMobileTheme } from '../../providers/MobileThemeProvider';
import { FONT_FAMILIES } from '../../lib/theme/tokens';
import { TactilePressable } from '../../components/motion/TactilePressable';

interface BiometricLockScreenProps {
  onUnlockSuccess: () => void;
}

export const BiometricLockScreen: React.FC<BiometricLockScreenProps> = ({
  onUnlockSuccess,
}) => {
  const { userEmail, signOut } = useAuth();
  const { tokens } = useMobileTheme();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isAuthenticating, setIsAuthenticating] = useState<boolean>(false);

  const handleUnlock = async () => {
    setIsAuthenticating(true);
    setErrorMessage(null);
    try {
      const result = await authenticateWithBiometrics();
      if (result.success) {
        onUnlockSuccess();
      } else {
        setErrorMessage(result.error ?? 'Authentication cancelled or failed.');
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsAuthenticating(false);
    }
  };

  return (
    <View
      testID="biometric-lock-screen"
      style={[styles.container, { backgroundColor: tokens.canvas }]}
    >
      <View
        style={[
          styles.lockCard,
          {
            backgroundColor: tokens.card,
            borderColor: tokens.cardBorder,
          },
        ]}
      >
        <View
          style={[
            styles.badge,
            {
              backgroundColor: tokens.heroWashStart,
              borderColor: tokens.heroBorder,
            },
          ]}
        >
          <Fingerprint size={34} strokeWidth={1.75} color={tokens.accent} />
        </View>

        <Text
          testID="biometric-lock-heading"
          style={[styles.title, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}
        >
          FinVault Locked
        </Text>
        <Text
          style={[styles.subtitle, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}
        >
          Unlock with biometrics or your device PIN to access balances and Vault cards.
        </Text>

        {userEmail && (
          <View
            style={[
              styles.emailPill,
              {
                backgroundColor: tokens.recessed,
                borderColor: tokens.cardBorder,
              },
            ]}
          >
            <Text
              testID="biometric-user-email"
              numberOfLines={1}
              style={[styles.emailText, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.semibold }]}
            >
              {userEmail}
            </Text>
          </View>
        )}

        {errorMessage && (
          <View
            style={[
              styles.errorBox,
              { backgroundColor: tokens.alertBg, borderColor: tokens.alert },
            ]}
          >
            <Text style={[styles.errorText, { color: tokens.alertInk, fontFamily: FONT_FAMILIES.medium }]}>
              {errorMessage}
            </Text>
          </View>
        )}

        <TactilePressable
          testID="biometric-unlock-btn"
          haptic="medium"
          disabled={isAuthenticating}
          onPress={() => void handleUnlock()}
          style={[styles.unlockBtn, { backgroundColor: tokens.accent }]}
        >
          <Text style={[styles.unlockBtnText, { color: tokens.onAccent, fontFamily: FONT_FAMILIES.bold }]}>
            {isAuthenticating ? 'Verifying...' : 'Unlock'}
          </Text>
        </TactilePressable>

        <TactilePressable
          testID="biometric-pin-btn"
          haptic="light"
          disabled={isAuthenticating}
          onPress={() => void handleUnlock()}
          style={[
            styles.pinBtn,
            {
              backgroundColor: tokens.recessed,
              borderColor: tokens.cardBorder,
            },
          ]}
        >
          <View style={styles.pinInner}>
            <KeyRound size={14} strokeWidth={1.75} color={tokens.inkPrimary} />
            <Text style={[styles.pinText, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.semibold }]}>
              Use Device PIN
            </Text>
          </View>
        </TactilePressable>

        <TactilePressable
          testID="biometric-signout-btn"
          haptic="selection"
          disabled={isAuthenticating}
          onPress={() => void signOut()}
          style={styles.signOutBtn}
        >
          <Text style={[styles.signOutText, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
            Switch Account / Sign Out
          </Text>
        </TactilePressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  lockCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 12,
    elevation: 3,
  },
  badge: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: {
    fontSize: 22,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  emailPill: {
    borderRadius: 9999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 6,
    maxWidth: '100%',
  },
  emailText: {
    fontSize: 12,
  },
  errorBox: {
    width: '100%',
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
  errorText: {
    fontSize: 12,
    textAlign: 'center',
  },
  unlockBtn: {
    width: '100%',
    height: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  unlockBtnText: {
    fontSize: 15,
  },
  pinBtn: {
    width: '100%',
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pinText: {
    fontSize: 13,
  },
  signOutBtn: {
    paddingVertical: 8,
  },
  signOutText: {
    fontSize: 12,
  },
});
