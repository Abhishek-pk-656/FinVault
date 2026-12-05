import React, { useEffect } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useMobileTheme } from '../../providers/MobileThemeProvider';
import { FINVAULT_SPRING } from './physics';
import { haptics } from './haptics';

interface TactileSwitchProps {
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  accessibilityLabel: string;
  testID?: string;
  disabled?: boolean;
}

export const TactileSwitch: React.FC<TactileSwitchProps> = ({
  checked,
  onCheckedChange,
  accessibilityLabel,
  testID,
  disabled = false,
}) => {
  const { tokens } = useMobileTheme();
  const reducedMotion = useReducedMotion();
  const translateX = useSharedValue(checked ? 20 : 0);

  useEffect(() => {
    const target = checked ? 20 : 0;
    if (reducedMotion) {
      translateX.value = target;
    } else {
      translateX.value = withSpring(target, FINVAULT_SPRING);
    }
  }, [checked, reducedMotion, translateX]);

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => {
        if (disabled) return;
        haptics.selection();
        onCheckedChange(!checked);
      }}
      style={[
        styles.track,
        {
          backgroundColor: checked ? tokens.accent : tokens.tabTrack,
          borderColor: checked ? tokens.accent : tokens.cardBorder,
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      <Animated.View
        style={[
          styles.thumb,
          {
            backgroundColor: checked ? tokens.onAccent : tokens.card,
          },
          thumbStyle,
        ]}
      />
    </Pressable>
  );
};

const styles = StyleSheet.create({
  track: {
    width: 48,
    height: 28,
    borderRadius: 9999,
    borderWidth: 1,
    padding: 3,
    justifyContent: 'center',
  },
  thumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    elevation: 1,
  },
});
