import React from 'react';
import {
  Pressable,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { FINVAULT_MICRO_TIMING, FINVAULT_PRESS_SPRING } from './physics';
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
 * 120fps Reanimated worklet press scale (0.972 spring) paired with calibrated expo-haptics.
 */
export const TactilePressable: React.FC<TactilePressableProps> = ({
  children,
  style,
  contentStyle,
  haptic = 'light',
  pressScale = 0.972,
  disabled,
  onPress,
  onPressIn,
  onPressOut,
  ...rest
}) => {
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: disabled ? 0.52 : opacity.value,
  }));

  const handlePressIn = (e: GestureResponderEvent) => {
    if (!disabled) {
      triggerHaptic(haptic);
      if (reducedMotion) {
        scale.value = 1;
        opacity.value = 0.88;
      } else {
        scale.value = withSpring(pressScale, FINVAULT_PRESS_SPRING);
        opacity.value = withTiming(0.92, FINVAULT_MICRO_TIMING);
      }
    }
    onPressIn?.(e);
  };

  const handlePressOut = (e: GestureResponderEvent) => {
    if (reducedMotion) {
      scale.value = 1;
      opacity.value = 1;
    } else {
      scale.value = withSpring(1, FINVAULT_PRESS_SPRING);
      opacity.value = withTiming(1, FINVAULT_MICRO_TIMING);
    }
    onPressOut?.(e);
  };

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[style, contentStyle, animatedStyle]}
    >
      {children}
    </AnimatedPressable>
  );
};
