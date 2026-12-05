import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useFinVaultDatabase } from '../providers/DatabaseProvider';
import { useAuth } from '../providers/AuthProvider';
import { useMobileTheme } from '../providers/MobileThemeProvider';
import { resolveAuthGateScreen } from '../lib/auth/auth-gate';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { BiometricLockScreen } from '../screens/auth/BiometricLockScreen';
import { FINVAULT_SPRING, FINVAULT_TIMING } from '../components/motion/physics';
import { TabNavigator } from './TabNavigator';

export const RootNavigator: React.FC = () => {
  const { isReady, isProvisioned, error } = useFinVaultDatabase();
  const {
    session,
    isAuthLoading,
    isBiometricUnlocked,
    isOfflineGuest,
    unlockBiometrics,
  } = useAuth();
  const { tokens } = useMobileTheme();
  const reducedMotion = useReducedMotion();

  const fade = useSharedValue(1);
  const slideY = useSharedValue(0);

  if (error) {
    throw error;
  }

  const activeScreen = resolveAuthGateScreen({
    isInitializing:
      !isReady || isAuthLoading || ((Boolean(session) || isOfflineGuest) && !isProvisioned),
    hasSession: Boolean(session),
    isBiometricUnlocked,
    isDev: typeof __DEV__ !== 'undefined' ? __DEV__ : false,
    bypassEnv: process.env.EXPO_PUBLIC_E2E_BYPASS_BIOMETRIC,
  });

  useEffect(() => {
    if (reducedMotion) {
      fade.value = 1;
      slideY.value = 0;
      return;
    }
    const rafId = requestAnimationFrame(() => {
      fade.value = 0.85;
      slideY.value = 10;
      fade.value = withTiming(1, FINVAULT_TIMING);
      slideY.value = withSpring(0, FINVAULT_SPRING);
    });
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [activeScreen, isOfflineGuest, reducedMotion, fade, slideY]);

  const handleUnlockSuccess = () => {
    if (reducedMotion) {
      unlockBiometrics();
      return;
    }
    fade.value = withTiming(
      0.2,
      { duration: 90, easing: Easing.out(Easing.cubic) },
      (finished) => {
        if (finished) {
          runOnJS(unlockBiometrics)();
        }
      },
    );
  };

  const innerStyle = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [{ translateY: slideY.value }],
  }));

  if (activeScreen === 'LOADING') {
    return (
      <View
        testID="mobile-loading-screen"
        style={[styles.container, styles.loadingCenter, { backgroundColor: tokens.canvas }]}
      >
        <ActivityIndicator size="large" color={tokens.accent} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: tokens.canvas }]}>
      <Animated.View style={[styles.inner, innerStyle]}>
        {activeScreen === 'LOGIN' && (isOfflineGuest ? <TabNavigator /> : <LoginScreen />)}
        {activeScreen === 'BIOMETRIC_LOCK' && (
          <BiometricLockScreen onUnlockSuccess={handleUnlockSuccess} />
        )}
        {activeScreen === 'UNLOCKED' && <TabNavigator />}
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingCenter: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  inner: {
    flex: 1,
  },
});
