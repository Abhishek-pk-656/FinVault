import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Activity, Home, Plus, Users, Wallet } from 'lucide-react-native';
import { useMobileTheme } from '../../providers/MobileThemeProvider';
import { FONT_FAMILIES } from '../../lib/theme/tokens';
import { TactilePressable } from '../motion/TactilePressable';

export type MobileTabKey = 'home' | 'activity' | 'wallet' | 'contacts';

interface FloatingFrostedDockProps {
  activeTab: MobileTabKey;
  onSelectTab: (tab: MobileTabKey) => void;
  onQuickAdd: () => void;
}

export const FloatingFrostedDock: React.FC<FloatingFrostedDockProps> = ({
  activeTab,
  onSelectTab,
  onQuickAdd,
}) => {
  const { resolvedTheme, tokens } = useMobileTheme();
  const insets = useSafeAreaInsets();

  const dockBg =
    resolvedTheme === 'dark' ? 'rgba(26, 32, 29, 0.94)' : 'rgba(252, 251, 248, 0.94)';

  const renderTab = (
    key: MobileTabKey,
    label: string,
    testID: string,
    IconComponent: typeof Home
  ) => {
    const active = activeTab === key;
    return (
      <TactilePressable
        key={key}
        testID={testID}
        haptic="selection"
        onPress={() => onSelectTab(key)}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        style={styles.tabPress}
      >
        <View
          style={[
            styles.tabCapsule,
            {
              backgroundColor: active ? tokens.activeTabCapsule : 'transparent',
            },
          ]}
        >
          <IconComponent
            size={19}
            strokeWidth={active ? 2.2 : 1.75}
            color={active ? tokens.accent : tokens.inkSecondary}
          />
          <Text
            numberOfLines={1}
            style={[
              styles.tabLabel,
              {
                color: active ? tokens.inkPrimary : tokens.inkSecondary,
                fontFamily: active ? FONT_FAMILIES.bold : FONT_FAMILIES.medium,
              },
            ]}
          >
            {label}
          </Text>
        </View>
      </TactilePressable>
    );
  };

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.anchorWrap,
        { bottom: Math.max(insets.bottom, 10) + 6 },
      ]}
    >
      <View
        style={[
          styles.dockBar,
          {
            backgroundColor: dockBg,
            borderColor: tokens.cardBorder,
          },
        ]}
      >
        {renderTab('home', 'Home', 'tab-home', Home)}
        {renderTab('activity', 'Activity', 'tab-activity', Activity)}

        {/* Enlarged 58px center Botanical Moss + FAB raised 10px with 4px canvas halo */}
        <View style={styles.fabSlot}>
          <TactilePressable
            testID="dock-quick-add-btn"
            haptic="medium"
            onPress={onQuickAdd}
            accessibilityLabel="Quick Add Transaction"
            style={styles.fabTouch}
          >
            <View
              style={[
                styles.fabCircle,
                {
                  backgroundColor: tokens.accent,
                  borderColor: tokens.canvas,
                },
              ]}
            >
              <Plus size={25} strokeWidth={2.4} color={tokens.onAccent} />
            </View>
          </TactilePressable>
        </View>

        {renderTab('wallet', 'Wallet', 'tab-wallet', Wallet)}
        {renderTab('contacts', 'Contacts', 'tab-contacts', Users)}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  anchorWrap: {
    position: 'absolute',
    left: 14,
    right: 14,
    zIndex: 40,
  },
  dockBar: {
    borderRadius: 28,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    elevation: 6,
  },
  tabPress: {
    flex: 1,
  },
  tabCapsule: {
    borderRadius: 18,
    paddingVertical: 7,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  tabLabel: {
    fontSize: 10,
    letterSpacing: 0.1,
  },
  fabSlot: {
    width: 68,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -22,
    marginBottom: -4,
  },
  fabTouch: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 7,
  },
});
