import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useMobileTheme } from '../providers/MobileThemeProvider';
import { useFinVaultMobile } from '../providers/FinVaultMobileProvider';
import { FloatingFrostedDock } from '../components/ui/FloatingFrostedDock';
import { HomeScreen } from '../screens/HomeScreen';
import { ActivityScreen } from '../screens/ActivityScreen';
import { WalletScreen } from '../screens/WalletScreen';
import { ContactsScreen } from '../screens/ContactsScreen';
import { QuickAddModal } from '../screens/QuickAddModal';
import { CardVaultModal } from '../screens/CardVaultModal';
import { SettingsScreen } from '../screens/SettingsScreen';

export const TabNavigator: React.FC = () => {
  const { tokens } = useMobileTheme();
  const { activeTab, setActiveTab, openQuickAdd } = useFinVaultMobile();
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const prevTabRef = useRef(activeTab);

  useEffect(() => {
    if (prevTabRef.current !== activeTab) {
      prevTabRef.current = activeTab;
      fadeAnim.setValue(0.84);
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 140,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    }
  }, [activeTab, fadeAnim]);

  return (
    <View testID="mobile-tab-shell" style={[styles.container, { backgroundColor: tokens.canvas }]}>
      <Animated.View style={[styles.screenWrap, { opacity: fadeAnim }]}>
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
  screenWrap: {
    flex: 1,
  },
});
