import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, StyleSheet, View } from 'react-native';
import { useFinVaultDatabase } from '../providers/DatabaseProvider';
import { useAuth } from '../providers/AuthProvider';
import { useMobileTheme } from '../providers/MobileThemeProvider';
import { resolveAuthGateScreen } from '../lib/auth/auth-gate';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { BiometricLockScreen } from '../screens/auth/BiometricLockScreen';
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
  const fadeAnim = useRef(new Animated.Value(0)).current;

  if (error) {
    throw error;
  }

  const activeScreen = resolveAuthGateScreen({
    isInitializing: !isReady || isAuthLoading || ((Boolean(session) || isOfflineGuest) && !isProvisioned),
    hasSession: Boolean(session),
    isBiometricUnlocked,
    isDev: typeof __DEV__ !== 'undefined' ? __DEV__ : false,
    bypassEnv: process.env.EXPO_PUBLIC_E2E_BYPASS_BIOMETRIC,
  });

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 150,
      useNativeDriver: true,
    }).start();
  }, [activeScreen, isOfflineGuest, fadeAnim]);

  const handleUnlockSuccess = () => {
    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 75,
      useNativeDriver: true,
    }).start(() => {
      unlockBiometrics();
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 75,
        useNativeDriver: true,
      }).start();
    });
  };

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
      <Animated.View style={[styles.inner, { opacity: fadeAnim }]}>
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
