import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Animated, Easing, StyleSheet, useColorScheme, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import {
  resolveThemePalette,
  type FinVaultThemePalette,
  type ResolvedTheme,
  type ThemeMode,
} from '../lib/theme/tokens';

interface MobileThemeContextValue {
  themeMode: ThemeMode;
  resolvedTheme: ResolvedTheme;
  tokens: FinVaultThemePalette;
  setThemeMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  hydrateThemeMode: (mode: ThemeMode) => void;
}

const MobileThemeContext = createContext<MobileThemeContextValue | null>(null);

export const MobileThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const systemScheme = useColorScheme();
  const [themeMode, setThemeModeState] = useState<ThemeMode>('light');
  const fadeFlashAnim = useRef(new Animated.Value(0)).current;

  const resolvedTheme: ResolvedTheme =
    themeMode === 'system'
      ? systemScheme === 'dark'
        ? 'dark'
        : 'light'
      : themeMode;

  const tokens = useMemo(
    () => resolveThemePalette(themeMode, systemScheme === 'dark' ? 'dark' : 'light'),
    [themeMode, systemScheme]
  );

  const runCrossFade = useCallback(() => {
    fadeFlashAnim.setValue(0.18);
    Animated.timing(fadeFlashAnim, {
      toValue: 0,
      duration: 160,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [fadeFlashAnim]);

  const setThemeMode = useCallback(
    (next: ThemeMode) => {
      setThemeModeState((prev) => {
        if (prev !== next) runCrossFade();
        return next;
      });
    },
    [runCrossFade]
  );

  const toggleTheme = useCallback(() => {
    setThemeMode(resolvedTheme === 'dark' ? 'light' : 'dark');
  }, [resolvedTheme, setThemeMode]);

  const hydrateThemeMode = useCallback((mode: ThemeMode) => {
    setThemeModeState(mode);
  }, []);

  useEffect(() => {
    return () => {
      fadeFlashAnim.stopAnimation();
    };
  }, [fadeFlashAnim]);

  const value = useMemo<MobileThemeContextValue>(
    () => ({
      themeMode,
      resolvedTheme,
      tokens,
      setThemeMode,
      toggleTheme,
      hydrateThemeMode,
    }),
    [themeMode, resolvedTheme, tokens, setThemeMode, toggleTheme, hydrateThemeMode]
  );

  return (
    <MobileThemeContext.Provider value={value}>
      <View style={[styles.root, { backgroundColor: tokens.canvas }]}>
        <StatusBar
          style={resolvedTheme === 'dark' ? 'light' : 'dark'}
          backgroundColor={tokens.canvas}
        />
        {children}
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFillObject,
            {
              backgroundColor: tokens.canvas,
              opacity: fadeFlashAnim,
            },
          ]}
        />
      </View>
    </MobileThemeContext.Provider>
  );
};

export function useMobileTheme(): MobileThemeContextValue {
  const ctx = useContext(MobileThemeContext);
  if (!ctx) {
    throw new Error('useMobileTheme must be used inside MobileThemeProvider');
  }
  return ctx;
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
