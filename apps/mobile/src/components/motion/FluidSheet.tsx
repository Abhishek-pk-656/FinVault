import React, { useEffect } from 'react';
import {
  Dimensions,
  Modal,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';
import Animated, {
  Easing,
  Extrapolation,
  cancelAnimation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useMobileTheme } from '../../providers/MobileThemeProvider';
import { useMobileOverlayDepth } from '../../providers/FinVaultMobileProvider';
import { FINVAULT_SPRING } from './physics';
import { haptics } from './haptics';

const SCREEN_HEIGHT = Dimensions.get('window').height || 840;

interface FluidSheetProps {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  variant?: 'bottom-sheet' | 'full-screen';
  testID?: string;
  sheetStyle?: StyleProp<ViewStyle>;
  dragEntireSheet?: boolean;
}

/**
 * Velocity-aware UI-thread Reanimated bottom/full-screen sheet with Gesture.Pan() rubber-band
 * pull resistance, velocity flick dismissal, dim backdrop, and background screen depth scaling.
 */
export const FluidSheet: React.FC<FluidSheetProps> = ({
  visible,
  onClose,
  children,
  variant = 'bottom-sheet',
  testID,
  sheetStyle,
  dragEntireSheet = false,
}) => {
  const { tokens } = useMobileTheme();
  const reducedMotion = useReducedMotion();
  useMobileOverlayDepth(visible);

  const translateY = useSharedValue(SCREEN_HEIGHT);
  const progress = useSharedValue(0);

  useEffect(() => {
    let rafId = 0;
    if (visible) {
      if (reducedMotion) {
        translateY.value = 0;
        progress.value = 1;
      } else {
        translateY.value = SCREEN_HEIGHT * 0.45;
        progress.value = 0;
        rafId = requestAnimationFrame(() => {
          progress.value = withTiming(1, {
            duration: 240,
            easing: Easing.out(Easing.cubic),
          });
          translateY.value = withSpring(0, FINVAULT_SPRING);
        });
      }
    } else {
      cancelAnimation(translateY);
      cancelAnimation(progress);
      translateY.value = SCREEN_HEIGHT;
      progress.value = 0;
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      cancelAnimation(translateY);
      cancelAnimation(progress);
    };
  }, [visible, reducedMotion, translateY, progress]);

  const dismissWithVelocity = () => {
    if (reducedMotion) {
      onClose();
      return;
    }
    progress.value = withTiming(0, { duration: 180 });
    translateY.value = withTiming(
      SCREEN_HEIGHT,
      { duration: 200, easing: Easing.out(Easing.cubic) },
      (finished) => {
        if (finished) runOnJS(onClose)();
      },
    );
  };

  const panGesture = Gesture.Pan()
    .onUpdate((e) => {
      if (e.translationY >= 0) {
        translateY.value = e.translationY;
      } else {
        // Gentle upward rubber-band resistance
        translateY.value = -Math.min(22, (-e.translationY) * 0.18);
      }
    })
    .onEnd((e) => {
      if (e.translationY > 110 || e.velocityY > 650) {
        runOnJS(haptics.light)();
        progress.value = withTiming(0, { duration: 180 });
        translateY.value = withTiming(
          SCREEN_HEIGHT,
          { duration: 190, easing: Easing.out(Easing.cubic) },
          (finished) => {
            if (finished) runOnJS(onClose)();
          },
        );
      } else {
        translateY.value = withSpring(0, FINVAULT_SPRING);
      }
    });

  const backdropStyle = useAnimatedStyle(() => {
    const dragFade = interpolate(
      translateY.value,
      [0, 320],
      [1, 0.25],
      Extrapolation.CLAMP,
    );
    return {
      opacity: progress.value * dragFade,
    };
  });

  const sheetAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  if (!visible) return null;

  const isFull = variant === 'full-screen';

  const handleBar = (
    <GestureDetector gesture={panGesture}>
      <View style={styles.handleZone}>
        <View style={[styles.grabber, { backgroundColor: tokens.cardBorder }]} />
      </View>
    </GestureDetector>
  );

  const sheetContent = (
    <Animated.View
      testID={testID}
      style={[
        isFull ? styles.fullSheet : styles.bottomSheet,
        !isFull && {
          backgroundColor: tokens.card,
          borderColor: tokens.cardBorder,
        },
        sheetStyle,
        sheetAnimStyle,
      ]}
    >
      {!isFull && handleBar}
      {children}
    </Animated.View>
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={dismissWithVelocity}
    >
      <GestureHandlerRootView style={styles.flex1}>
        <View style={isFull ? styles.fullRoot : styles.backdropWrap}>
          <Animated.View style={[styles.backdrop, backdropStyle]}>
            {!isFull && (
              <Pressable style={styles.flex1} onPress={dismissWithVelocity} />
            )}
          </Animated.View>

          {dragEntireSheet && !isFull ? (
            <GestureDetector gesture={panGesture}>
              {sheetContent}
            </GestureDetector>
          ) : (
            sheetContent
          )}
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
};

export const FluidDragHandleBar: React.FC<{ onDismiss: () => void }> = ({
  onDismiss,
}) => {
  const { tokens } = useMobileTheme();
  const pan = Gesture.Pan()
    .onEnd((e) => {
      if (e.translationY > 75 || e.velocityY > 550) {
        runOnJS(haptics.light)();
        runOnJS(onDismiss)();
      }
    });

  return (
    <GestureDetector gesture={pan}>
      <View style={styles.fullHandleZone}>
        <View style={[styles.grabber, { backgroundColor: tokens.cardBorder }]} />
      </View>
    </GestureDetector>
  );
};

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  backdropWrap: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  fullRoot: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(17, 21, 19, 0.48)',
  },
  bottomSheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    overflow: 'hidden',
  },
  fullSheet: {
    flex: 1,
  },
  handleZone: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 4,
  },
  fullHandleZone: {
    alignItems: 'center',
    paddingTop: 6,
    paddingBottom: 2,
  },
  grabber: {
    width: 38,
    height: 4,
    borderRadius: 999,
    opacity: 0.75,
  },
});
