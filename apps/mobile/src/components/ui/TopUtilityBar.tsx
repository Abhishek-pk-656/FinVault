import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Eye, EyeOff, Settings } from 'lucide-react-native';
import { useMobileTheme } from '../../providers/MobileThemeProvider';
import { useMobilePrivacy } from '../../providers/MobilePrivacyProvider';
import { useSyncStatus } from '../../providers/SyncProvider';
import { useAuth } from '../../providers/AuthProvider';
import { FONT_FAMILIES } from '../../lib/theme/tokens';
import { TactilePressable } from '../motion/TactilePressable';

interface TopUtilityBarProps {
  title: string;
  headingTestID: string;
  onOpenSettings: () => void;
}

export const TopUtilityBar: React.FC<TopUtilityBarProps> = ({
  title,
  headingTestID,
  onOpenSettings,
}) => {
  const insets = useSafeAreaInsets();
  const { tokens } = useMobileTheme();
  const { isPrivacyMasked, togglePrivacyMode } = useMobilePrivacy();
  const { isSyncing, pendingCount } = useSyncStatus();
  const { session } = useAuth();

  const statusText = !session
    ? 'Offline'
    : isSyncing
      ? 'Syncing'
      : pendingCount > 0
        ? `Pending (${pendingCount})`
        : 'Synced';

  const statusDotColor =
    !session ? tokens.inkQuiet : pendingCount > 0 ? tokens.alert : tokens.accent;

  return (
    <View
      style={[
        styles.bar,
        {
          paddingTop: Math.max(insets.top, 24) + 8,
          backgroundColor: tokens.canvas,
        },
      ]}
    >
      <Text
        testID={headingTestID}
        style={[
          styles.heading,
          { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold },
        ]}
      >
        {title}
      </Text>

      <View style={styles.actions}>
        <TactilePressable
          testID="privacy-toggle-btn"
          haptic="selection"
          onPress={togglePrivacyMode}
          accessibilityLabel="Toggle privacy mode"
          style={[
            styles.iconCircle,
            {
              backgroundColor: isPrivacyMasked ? tokens.activeTabCapsule : tokens.card,
              borderColor: isPrivacyMasked ? tokens.heroBorder : tokens.cardBorder,
            },
          ]}
        >
          {isPrivacyMasked ? (
            <EyeOff size={16} strokeWidth={1.75} color={tokens.accent} />
          ) : (
            <Eye size={16} strokeWidth={1.75} color={tokens.inkSecondary} />
          )}
        </TactilePressable>

        <View
          testID="sync-status-badge"
          style={[
            styles.syncPill,
            {
              backgroundColor: tokens.card,
              borderColor: tokens.cardBorder,
            },
          ]}
        >
          <View style={[styles.dot, { backgroundColor: statusDotColor }]} />
          <Text
            style={[
              styles.syncText,
              { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.semibold },
            ]}
          >
            {statusText}
          </Text>
        </View>

        <TactilePressable
          testID="settings-btn"
          haptic="light"
          onPress={onOpenSettings}
          accessibilityLabel="Open Settings"
          style={[
            styles.iconCircle,
            {
              backgroundColor: tokens.card,
              borderColor: tokens.cardBorder,
            },
          ]}
        >
          <Settings size={16} strokeWidth={1.75} color={tokens.inkSecondary} />
        </TactilePressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heading: {
    fontSize: 26,
    letterSpacing: -0.4,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncPill: {
    height: 32,
    borderRadius: 9999,
    borderWidth: 1,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  syncText: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
});
