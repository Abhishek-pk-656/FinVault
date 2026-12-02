import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronDown, ChevronUp, ShieldCheck } from 'lucide-react-native';
import Svg, { Path } from 'react-native-svg';
import { useAuth } from '../../providers/AuthProvider';
import { useMobileTheme } from '../../providers/MobileThemeProvider';
import { FONT_FAMILIES } from '../../lib/theme/tokens';
import { FinVaultEmblem } from '../../components/ui/FinVaultEmblem';
import { TactilePressable } from '../../components/motion/TactilePressable';
import { SmoothCollapsible } from '../../components/motion/SmoothCollapsible';

export const LoginScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { tokens } = useMobileTheme();
  const { signInWithGoogle, signInWithEmail, continueOffline } = useAuth();

  const [emailOpen, setEmailOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    setIsLoading(true);
    try {
      const res = await signInWithGoogle();
      if (!res.success && !res.cancelled) {
        setErrorMessage(res.error ?? 'Google authentication failed');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleEmailSignIn = async () => {
    setErrorMessage(null);
    setIsLoading(true);
    try {
      const res = await signInWithEmail(email, password);
      if (!res.success) {
        setErrorMessage(res.error ?? 'Invalid email or password');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: tokens.canvas }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top, 24) + 16,
            paddingBottom: Math.max(insets.bottom, 20) + 16,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Visual Group 1: Hero Emblem & Identity */}
        <View style={styles.brandBlock}>
          <View
            style={[
              styles.emblemWrap,
              {
                backgroundColor: tokens.heroWashStart,
                borderColor: tokens.heroBorder,
              },
            ]}
          >
            <FinVaultEmblem size={38} />
          </View>
          <Text
            testID="login-brand-heading"
            style={[
              styles.title,
              { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.extrabold },
            ]}
          >
            FinVault
          </Text>
          <Text
            style={[
              styles.subtitle,
              { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium },
            ]}
          >
            Private personal finance, synced seamlessly.
          </Text>
        </View>

        {/* Visual Group 2: Authentication Card */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: tokens.card,
              borderColor: tokens.cardBorder,
            },
          ]}
        >
          {errorMessage && (
            <View
              testID="login-error-box"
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
            testID="mobile-google-login-btn"
            haptic="medium"
            disabled={isLoading}
            onPress={() => void handleGoogleSignIn()}
            style={[
              styles.googleBtn,
              {
                backgroundColor: tokens.card,
                borderColor: tokens.cardBorder,
              },
            ]}
          >
            <View style={styles.googleInner}>
              <Svg width={18} height={18} viewBox="0 0 24 24">
                <Path
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  fill="#4285F4"
                />
                <Path
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  fill="#34A853"
                />
                <Path
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  fill="#FBBC05"
                />
                <Path
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  fill="#EA4335"
                />
              </Svg>
              <Text style={[styles.googleText, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                {isLoading ? 'Connecting Google...' : 'Continue with Google'}
              </Text>
            </View>
          </TactilePressable>

          <TactilePressable
            testID="mobile-offline-continue-btn"
            haptic="light"
            disabled={isLoading}
            onPress={continueOffline}
            style={[
              styles.offlineBtn,
              {
                backgroundColor: tokens.activeTabCapsule,
                borderColor: tokens.heroBorder,
              },
            ]}
          >
            <Text style={[styles.offlineText, { color: tokens.accent, fontFamily: FONT_FAMILIES.bold }]}>
              Continue Offline (Sync Later)
            </Text>
          </TactilePressable>

          {/* Optional expandable email sign-in */}
          <TactilePressable
            testID="mobile-email-toggle"
            haptic="selection"
            onPress={() => setEmailOpen((v) => !v)}
            style={styles.emailToggle}
          >
            <View style={styles.emailToggleInner}>
              <Text style={[styles.emailToggleText, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                Or sign in with email
              </Text>
              {emailOpen ? (
                <ChevronUp size={15} color={tokens.inkSecondary} />
              ) : (
                <ChevronDown size={15} color={tokens.inkSecondary} />
              )}
            </View>
          </TactilePressable>

          <SmoothCollapsible open={emailOpen} style={styles.emailForm}>
            <TextInput
              testID="mobile-email-input"
              style={[
                styles.input,
                {
                  backgroundColor: tokens.recessed,
                  borderColor: tokens.cardBorder,
                  color: tokens.inkPrimary,
                  fontFamily: FONT_FAMILIES.regular,
                },
              ]}
              value={email}
              onChangeText={setEmail}
              placeholder="you@domain.com"
              placeholderTextColor={tokens.inkQuiet}
              autoCapitalize="none"
              keyboardType="email-address"
            />
            <TextInput
              testID="mobile-password-input"
              style={[
                styles.input,
                {
                  backgroundColor: tokens.recessed,
                  borderColor: tokens.cardBorder,
                  color: tokens.inkPrimary,
                  fontFamily: FONT_FAMILIES.regular,
                },
              ]}
              value={password}
              onChangeText={setPassword}
              placeholder="Password"
              placeholderTextColor={tokens.inkQuiet}
              secureTextEntry
            />
            <TactilePressable
              testID="mobile-email-login-btn"
              haptic="medium"
              onPress={() => void handleEmailSignIn()}
              style={[styles.emailSubmitBtn, { backgroundColor: tokens.accent }]}
            >
              <Text style={[styles.emailSubmitText, { color: tokens.onAccent, fontFamily: FONT_FAMILIES.bold }]}>
                Sign In with Email
              </Text>
            </TactilePressable>
          </SmoothCollapsible>
        </View>

        {/* Visual Group 3: Privacy Trust Footer */}
        <View style={styles.footer}>
          <ShieldCheck size={15} strokeWidth={1.75} color={tokens.accent} />
          <Text style={[styles.footerText, { color: tokens.inkQuiet, fontFamily: FONT_FAMILIES.medium }]}>
            Offline-first SQLite • AES-256 encrypted vault
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    gap: 24,
  },
  brandBlock: {
    alignItems: 'center',
    gap: 8,
  },
  emblemWrap: {
    width: 64,
    height: 64,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: {
    fontSize: 30,
    letterSpacing: -0.6,
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    gap: 12,
    elevation: 2,
  },
  errorBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  errorText: {
    fontSize: 12,
  },
  googleBtn: {
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    justifyContent: 'center',
    paddingHorizontal: 16,
    elevation: 1,
  },
  googleInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  googleText: {
    fontSize: 15,
  },
  offlineBtn: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  offlineText: {
    fontSize: 13,
  },
  emailToggle: {
    alignItems: 'center',
    paddingTop: 4,
  },
  emailToggleInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  emailToggleText: {
    fontSize: 12,
  },
  emailForm: {
    gap: 10,
    paddingTop: 6,
  },
  input: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 14,
  },
  emailSubmitBtn: {
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emailSubmitText: {
    fontSize: 14,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  footerText: {
    fontSize: 12,
  },
});
