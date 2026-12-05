import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useMobileTheme } from '../providers/MobileThemeProvider';
import { useFinVaultMobile } from '../providers/FinVaultMobileProvider';
import {
  FloatingFrostedDock,
  type MobileTabKey,
} from '../components/ui/FloatingFrostedDock';
import { FINVAULT_SPRING, FINVAULT_TIMING } from '../components/motion/physics';
import { HomeScreen } from '../screens/HomeScreen';
import { ActivityScreen } from '../screens/ActivityScreen';
import { WalletScreen } from '../screens/WalletScreen';
import { ContactsScreen } from '../screens/ContactsScreen';
import { QuickAddModal } from '../screens/QuickAddModal';
import { CardVaultModal } from '../screens/CardVaultModal';
import { SettingsScreen } from '../screens/SettingsScreen';

const TAB_INDEX: Record<MobileTabKey, number> = {
  home: 0,
  activity: 1,
  wallet: 2,
  contacts: 3,
};

export const TabNavigator: React.FC = () => {
  const { tokens } = useMobileTheme();
  const { activeTab, setActiveTab, openQuickAdd, hasActiveOverlay } = useFinVaultMobile();
  const reducedMotion = useReducedMotion();

  const prevTabRef = useRef<MobileTabKey>(activeTab);
  const slideX = useSharedValue(0);
  const opacity = useSharedValue(1);
  const contentScale = useSharedValue(1);

  // Subtle background depth scale when sheets/modals open
  const shellScale = useSharedValue(1);
  const shellRadius = useSharedValue(0);

  useEffect(() => {
    if (prevTabRef.current === activeTab) return;
    const prevIdx = TAB_INDEX[prevTabRef.current] ?? 0;
    const nextIdx = TAB_INDEX[activeTab] ?? 0;
    const direction = nextIdx >= prevIdx ? 1 : -1;
    prevTabRef.current = activeTab;

    if (reducedMotion) {
      slideX.value = 0;
      opacity.value = 1;
      contentScale.value = 1;
      return;
    }

    slideX.value = direction * 18;
    opacity.value = 0.84;
    contentScale.value = 0.985;

    slideX.value = withSpring(0, FINVAULT_SPRING);
    contentScale.value = withSpring(1, FINVAULT_SPRING);
    opacity.value = withTiming(1, FINVAULT_TIMING);
  }, [activeTab, reducedMotion, slideX, opacity, contentScale]);

  useEffect(() => {
    if (reducedMotion) {
      shellScale.value = 1;
      shellRadius.value = 0;
      return;
    }
    if (hasActiveOverlay) {
      shellScale.value = withSpring(0.965, FINVAULT_SPRING);
      shellRadius.value = withTiming(20, {
        duration: 240,
        easing: Easing.out(Easing.cubic),
      });
    } else {
      shellScale.value = withSpring(1, FINVAULT_SPRING);
      shellRadius.value = withTiming(0, {
        duration: 220,
        easing: Easing.out(Easing.cubic),
      });
    }
  }, [hasActiveOverlay, reducedMotion, shellScale, shellRadius]);

  const shellAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: shellScale.value }],
    borderRadius: shellRadius.value,
    overflow: 'hidden',
  }));

  const screenAnimStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateX: slideX.value }, { scale: contentScale.value }],
  }));

  return (
    <View testID="mobile-tab-shell" style={[styles.container, { backgroundColor: '#111513' }]}>
      <Animated.View
        style={[
          styles.shellSurface,
          { backgroundColor: tokens.canvas },
          shellAnimStyle,
        ]}
      >
        <Animated.View style={[styles.screenWrap, screenAnimStyle]}>
          {activeTab === 'home' && <HomeScreen />}
          {activeTab === 'activity' && <ActivityScreen />}
          {activeTab === 'wallet' && <WalletScreen />}
          {activeTab === 'contacts' && <ContactsScreen />}
        </Animated.View>

        <FloatingFrostedDock
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          onQuickAdd={() => openQuickAdd()}
        />
      </Animated.View>

      <QuickAddModal />
      <CardVaultModal />
      <SettingsScreen />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  shellSurface: {
    flex: 1,
  },
  screenWrap: {
    flex: 1,
  },
});
