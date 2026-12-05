import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Activity, Home, Plus, Users, Wallet } from 'lucide-react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useMobileTheme } from '../../providers/MobileThemeProvider';
import { FONT_FAMILIES } from '../../lib/theme/tokens';
import { TactilePressable } from '../motion/TactilePressable';
import { FINVAULT_SPRING } from '../motion/physics';

export type MobileTabKey = 'home' | 'activity' | 'wallet' | 'contacts';

interface TabBox {
  x: number;
  width: number;
  height: number;
}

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
  const reducedMotion = useReducedMotion();

  const [tabBoxes, setTabBoxes] = useState<Partial<Record<MobileTabKey, TabBox>>>({});
  const pillX = useSharedValue(0);
  const pillW = useSharedValue(0);
  const pillH = useSharedValue(0);

  const dockBg =
    resolvedTheme === 'dark' ? 'rgba(26, 32, 29, 0.94)' : 'rgba(252, 251, 248, 0.94)';

  const activeBox = tabBoxes[activeTab];

  useEffect(() => {
    if (!activeBox || activeBox.width <= 0) return;
    if (reducedMotion || pillW.value <= 0) {
      pillX.value = activeBox.x;
      pillW.value = activeBox.width;
      pillH.value = activeBox.height;
    } else {
      pillX.value = withSpring(activeBox.x, FINVAULT_SPRING);
      pillW.value = withSpring(activeBox.width, FINVAULT_SPRING);
      pillH.value = activeBox.height;
    }
  }, [activeBox, reducedMotion, pillX, pillW, pillH]);

  const capsuleAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillX.value }],
    width: pillW.value,
    height: pillH.value,
    opacity: pillW.value > 0 ? 1 : 0,
  }));

  const handleTabLayout = (key: MobileTabKey) => (e: LayoutChangeEvent) => {
    const { x, y: _y, width, height } = e.nativeEvent.layout;
    setTabBoxes((prev) => {
      const existing = prev[key];
      if (
        existing &&
        Math.abs(existing.x - x) < 1 &&
        Math.abs(existing.width - width) < 1 &&
        Math.abs(existing.height - height) < 1
      ) {
        return prev;
      }
      return { ...prev, [key]: { x, width, height } };
    });
  };

  const hasMeasured = Boolean(activeBox && activeBox.width > 0);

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
        onLayout={handleTabLayout(key)}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        style={styles.tabPress}
      >
        <View
          style={[
            styles.tabCapsule,
            !hasMeasured && {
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
        {/* Reanimated UI-thread gliding Soft Sage active pill */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.glidingCapsule,
            { backgroundColor: tokens.activeTabCapsule },
            capsuleAnimStyle,
          ]}
        />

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
    position: 'relative',
    borderRadius: 28,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    elevation: 6,
  },
  glidingCapsule: {
    position: 'absolute',
    left: 0,
    top: 6,
    borderRadius: 18,
    zIndex: 0,
  },
  tabPress: {
    flex: 1,
    zIndex: 1,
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
    zIndex: 2,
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
