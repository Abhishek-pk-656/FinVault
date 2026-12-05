import React from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  FadeInDown,
  FadeOut,
  useReducedMotion,
} from 'react-native-reanimated';

interface SmoothCollapsibleProps {
  open: boolean;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Reanimated UI-thread collapsible reveal without experimental Android LayoutAnimation hacks.
 */
export const SmoothCollapsible: React.FC<SmoothCollapsibleProps> = ({
  open,
  children,
  style,
}) => {
  const reducedMotion = useReducedMotion();
  if (!open) return null;

  return (
    <Animated.View
      entering={
        reducedMotion
          ? undefined
          : FadeInDown.duration(220).springify().damping(22)
      }
      exiting={reducedMotion ? undefined : FadeOut.duration(140)}
      style={style}
    >
      {children}
    </Animated.View>
  );
};
