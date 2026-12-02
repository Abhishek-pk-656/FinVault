import React, { useEffect, useRef } from 'react';
import { LayoutAnimation, Platform, UIManager, View, type StyleProp, type ViewStyle } from 'react-native';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

interface SmoothCollapsibleProps {
  open: boolean;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export const SmoothCollapsible: React.FC<SmoothCollapsibleProps> = ({
  open,
  children,
  style,
}) => {
  const prevOpen = useRef(open);

  useEffect(() => {
    if (prevOpen.current !== open) {
      LayoutAnimation.configureNext({
        duration: 160,
        create: {
          type: LayoutAnimation.Types.easeInEaseOut,
          property: LayoutAnimation.Properties.opacity,
        },
        update: {
          type: LayoutAnimation.Types.easeInEaseOut,
        },
        delete: {
          type: LayoutAnimation.Types.easeInEaseOut,
          property: LayoutAnimation.Properties.opacity,
        },
      });
      prevOpen.current = open;
    }
  }, [open]);

  if (!open) return null;
  return <View style={style}>{children}</View>;
};
