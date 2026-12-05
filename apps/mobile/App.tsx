import 'react-native-gesture-handler';
import React from 'react';
import { registerRootComponent } from 'expo';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import { AuthProvider } from './src/providers/AuthProvider';
import { DatabaseProvider } from './src/providers/DatabaseProvider';
import { SyncProvider } from './src/providers/SyncProvider';
import { MobileThemeProvider } from './src/providers/MobileThemeProvider';
import { MobilePrivacyProvider } from './src/providers/MobilePrivacyProvider';
import { FinVaultMobileProvider } from './src/providers/FinVaultMobileProvider';
import { RootNavigator } from './src/navigation/RootNavigator';

export default function App() {
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  if (!fontsLoaded) {
    // Allow brief async native font registration (<20ms) without blocking forever on error
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ErrorBoundary>
        <SafeAreaProvider>
          <MobileThemeProvider>
            <MobilePrivacyProvider>
              <AuthProvider>
                <DatabaseProvider>
                  <SyncProvider>
                    <FinVaultMobileProvider>
                      <RootNavigator />
                    </FinVaultMobileProvider>
                  </SyncProvider>
                </DatabaseProvider>
              </AuthProvider>
            </MobilePrivacyProvider>
          </MobileThemeProvider>
        </SafeAreaProvider>
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}

registerRootComponent(App);
