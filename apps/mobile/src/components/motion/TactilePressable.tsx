import React, { useRef } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { MOTION_TOKENS } from '@finvault/ui/motion';
import { triggerHaptic, type HapticKind } from './haptics';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface TactilePressableProps extends Omit<PressableProps, 'style'> {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  haptic?: HapticKind;
  pressScale?: number;
}

/**
 * TactilePressable
 * Reacts instantaneously on `onPressIn` (90ms GPU-composited scale 0.975 + opacity 0.92)
 * and releases cleanly in 90ms (ease-out cubic) directly on AnimatedPressable so
 * `flexDirection`, `gap`, and alignment styles behave natively with zero layout wrappers.
 */
export const TactilePressable: React.FC<TactilePressableProps> = ({
  children,
  style,
  contentStyle,
  haptic = 'light',
  pressScale = MOTION_TOKENS.pressScale,
  disabled,
  onPress,
  onPressIn,
  onPressOut,
  ...rest
}) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const opacityAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = (e: GestureResponderEvent) => {
    if (!disabled) {
      triggerHaptic(haptic);
      Animated.parallel([
        Animated.timing(scaleAnim, {
          toValue: pressScale,
          duration: MOTION_TOKENS.durations.press,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 0.92,
          duration: MOTION_TOKENS.durations.press,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    }
    onPressIn?.(e);
  };

  const handlePressOut = (e: GestureResponderEvent) => {
    Animated.parallel([
      Animated.timing(scaleAnim, {
        toValue: 1,
        duration: MOTION_TOKENS.durations.press,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: MOTION_TOKENS.durations.press,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
    onPressOut?.(e);
  };

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[
        style,
        contentStyle,
        {
          transform: [{ scale: scaleAnim }],
          opacity: disabled ? 0.52 : opacityAnim,
        },
      ]}
    >
      {children}
    </AnimatedPressable>
  );
};
