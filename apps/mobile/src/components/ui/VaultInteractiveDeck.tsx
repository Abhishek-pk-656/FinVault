import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  Extrapolation,
  cancelAnimation,
  interpolate,
  runOnJS,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { ChevronLeft, ChevronRight, Copy, Eye, EyeOff, RotateCw } from 'lucide-react-native';
import type { VaultSecret } from '@finvault/db-types';
import type { VaultCardPlaintextPayload } from '../../lib/crypto/vault';
import { FONT_FAMILIES } from '../../lib/theme/tokens';
import { useMobileTheme } from '../../providers/MobileThemeProvider';
import { FINVAULT_SPRING } from '../motion/physics';
import { TactilePressable } from '../motion/TactilePressable';
import { haptics } from '../motion/haptics';
import { PhysicalCard } from './PhysicalCard';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface VaultInteractiveDeckProps {
  cards: VaultSecret[];
  decryptedMap: Record<string, VaultCardPlaintextPayload>;
  revealedIds: Record<string, boolean>;
  onToggleReveal: (card: VaultSecret) => void;
  onCopyNumber: (card: VaultSecret) => void;
}

const RING_R = 14;
const RING_C = 2 * Math.PI * RING_R;

/**
 * 500ms press-and-hold radial SVG reveal button powered by Reanimated useAnimatedProps
 * + Gesture.LongPress(500), plus immediate Gesture.Tap fallback for accessibility/Maestro.
 */
const HoldToRevealBadge: React.FC<{
  testID?: string;
  isRevealed: boolean;
  onTrigger: () => void;
}> = ({ testID = 'vault-hold-reveal-btn', isRevealed, onTrigger }) => {
  const reducedMotion = useReducedMotion();
  const holdProgress = useSharedValue(0);
  const completedHold = useSharedValue(false);

  useEffect(() => {
    return () => {
      cancelAnimation(holdProgress);
    };
  }, [holdProgress]);

  const animatedCircleProps = useAnimatedProps(() => ({
    strokeDashoffset: RING_C * (1 - holdProgress.value),
  }));

  const triggerWithHaptic = () => {
    haptics.success();
    onTrigger();
  };

  const triggerTapFallback = () => {
    haptics.selection();
    onTrigger();
  };

  const longPressGesture = Gesture.LongPress()
    .minDuration(500)
    .onBegin(() => {
      completedHold.value = false;
      if (reducedMotion) {
        holdProgress.value = 1;
      } else {
        holdProgress.value = withTiming(1, {
          duration: 500,
          easing: Easing.linear,
        });
      }
    })
    .onStart(() => {
      completedHold.value = true;
      holdProgress.value = 0;
      runOnJS(triggerWithHaptic)();
    })
    .onFinalize(() => {
      holdProgress.value = withTiming(0, { duration: 120 });
    });

  const tapGesture = Gesture.Tap().onEnd((_e, success) => {
    if (success && !completedHold.value) {
      runOnJS(triggerTapFallback)();
    }
  });

  const composed = Gesture.Exclusive(longPressGesture, tapGesture);

  return (
    <GestureDetector gesture={composed}>
      <View
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={isRevealed ? 'Hide credentials' : 'Reveal credentials'}
        style={styles.holdBtn}
      >
        <Svg width={34} height={34} viewBox="0 0 34 34" style={StyleSheet.absoluteFill}>
          <Circle
            cx={17}
            cy={17}
            r={RING_R}
            fill="none"
            stroke="rgba(241,237,228,0.22)"
            strokeWidth={2}
          />
          <AnimatedCircle
            cx={17}
            cy={17}
            r={RING_R}
            fill="none"
            stroke="#F5F2EB"
            strokeWidth={2.25}
            strokeLinecap="round"
            strokeDasharray={RING_C}
            rotation={-90}
            origin="17, 17"
            animatedProps={animatedCircleProps}
          />
        </Svg>
        {isRevealed ? (
          <EyeOff size={15} strokeWidth={1.75} color="#EAE5DA" />
        ) : (
          <Eye size={15} strokeWidth={1.75} color="#EAE5DA" />
        )}
      </View>
    </GestureDetector>
  );
};

export const VaultInteractiveDeck: React.FC<VaultInteractiveDeckProps> = ({
  cards,
  decryptedMap,
  revealedIds,
  onToggleReveal,
  onCopyNumber,
}) => {
  const { tokens } = useMobileTheme();
  const reducedMotion = useReducedMotion();

  const [activeIndex, setActiveIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  const dragX = useSharedValue(0);
  const flipDeg = useSharedValue(0);

  useEffect(() => {
    if (activeIndex >= cards.length) {
      setActiveIndex(0);
    }
    setIsFlipped(false);
    flipDeg.value = 0;
    return () => {
      cancelAnimation(dragX);
      cancelAnimation(flipDeg);
    };
  }, [cards.length, activeIndex, dragX, flipDeg]);

  const orderedCards = useMemo(() => {
    if (cards.length === 0) return [];
    const safeIdx = activeIndex % cards.length;
    return [...cards.slice(safeIdx), ...cards.slice(0, safeIdx)];
  }, [cards, activeIndex]);

  const topCard = orderedCards[0];
  const behindCards = orderedCards.slice(1, 3);

  const cycleCard = (delta: 1 | -1) => {
    if (cards.length <= 1) return;
    haptics.light();
    setIsFlipped(false);
    flipDeg.value = 0;
    setActiveIndex((prev) => (prev + delta + cards.length) % cards.length);
  };

  const toggleFlip = () => {
    haptics.selection();
    const nextFlipped = !isFlipped;
    setIsFlipped(nextFlipped);
    if (reducedMotion) {
      flipDeg.value = nextFlipped ? 180 : 0;
    } else {
      flipDeg.value = withSpring(nextFlipped ? 180 : 0, FINVAULT_SPRING);
    }
  };

  const panGesture = Gesture.Pan()
    .enabled(cards.length > 1)
    .activeOffsetX([-12, 12])
    .onUpdate((e) => {
      dragX.value = e.translationX;
    })
    .onEnd((e) => {
      if (Math.abs(e.translationX) > 75 || Math.abs(e.velocityX) > 550) {
        const dir = e.translationX >= 0 ? 1 : -1;
        if (reducedMotion) {
          dragX.value = 0;
          runOnJS(cycleCard)(dir > 0 ? -1 : 1);
          return;
        }
        dragX.value = withTiming(
          dir * 380,
          { duration: 180, easing: Easing.out(Easing.cubic) },
          (finished) => {
            if (finished) {
              dragX.value = 0;
              runOnJS(cycleCard)(dir > 0 ? -1 : 1);
            }
          },
        );
      } else {
        dragX.value = withSpring(0, FINVAULT_SPRING);
      }
    });

  const topContainerAnimStyle = useAnimatedStyle(() => {
    const rotateDeg = interpolate(
      dragX.value,
      [-160, 0, 160],
      [-7, 0, 7],
      Extrapolation.CLAMP,
    );
    return {
      transform: [{ translateX: dragX.value }, { rotateZ: `${rotateDeg}deg` }],
    };
  });

  const frontFaceAnimStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 1000 }, { rotateY: `${flipDeg.value}deg` }],
  }));

  const backFaceAnimStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 1000 }, { rotateY: `${flipDeg.value + 180}deg` }],
  }));

  const nextBehindAnimStyle = useAnimatedStyle(() => {
    const progress = interpolate(
      Math.abs(dragX.value),
      [0, 140],
      [0, 1],
      Extrapolation.CLAMP,
    );
    const scale = interpolate(progress, [0, 1], [0.94, 1], Extrapolation.CLAMP);
    const translateY = interpolate(progress, [0, 1], [12, 0], Extrapolation.CLAMP);
    return {
      transform: [{ translateY }, { scale }],
    };
  });

  if (!topCard) {
    return (
      <View
        style={[
          styles.emptyCard,
          { backgroundColor: tokens.card, borderColor: tokens.cardBorder },
        ]}
      >
        <Text
          style={[
            styles.emptyText,
            { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium },
          ]}
        >
          No encrypted cards in this category yet. Tap Add Card to store credentials safely offline.
        </Text>
      </View>
    );
  }

  const topPlain = decryptedMap[topCard.id];
  const isTopRevealed = Boolean(revealedIds[topCard.id] && topPlain);
  const backBg =
    topCard.card_type === 'credit'
      ? '#1F2D27'
      : topCard.card_type === 'debit'
        ? '#2B3A32'
        : '#26342D';

  return (
    <View style={styles.deckOuter}>
      <View
        style={[
          styles.stackStage,
          { paddingBottom: behindCards.length > 0 ? behindCards.length * 12 : 0 },
        ]}
      >
        {/* Behind Cards */}
        {behindCards
          .slice()
          .reverse()
          .map((behind, revIdx) => {
            const depth = behindCards.length - revIdx;
            const isFirstBehind = depth === 1;
            const behindContent = (
              <PhysicalCard
                label={behind.label}
                cardType={behind.card_type}
                bankSlug={behind.bank_slug}
                network={behind.network}
                last4={behind.last4}
              />
            );

            if (isFirstBehind) {
              return (
                <Animated.View
                  key={behind.id}
                  pointerEvents="none"
                  importantForAccessibility="no-hide-descendants"
                  style={[
                    styles.behindLayer,
                    { zIndex: 9, opacity: 0.86 },
                    nextBehindAnimStyle,
                  ]}
                >
                  {behindContent}
                </Animated.View>
              );
            }

            return (
              <View
                key={behind.id}
                pointerEvents="none"
                importantForAccessibility="no-hide-descendants"
                style={[
                  styles.behindLayer,
                  {
                    zIndex: 8,
                    opacity: 0.64,
                    transform: [{ translateY: depth * 12 }, { scale: 1 - depth * 0.055 }],
                  },
                ]}
              >
                {behindContent}
              </View>
            );
          })}

        {/* Active Swipeable & 3D Flippable Card */}
        <GestureDetector gesture={panGesture}>
          <Animated.View
            testID="vault-card-0"
            style={[styles.frontWrap, topContainerAnimStyle]}
          >
            {/* Front 3D Face */}
            <Animated.View
              pointerEvents={isFlipped ? 'none' : 'auto'}
              importantForAccessibility={isFlipped ? 'no-hide-descendants' : 'auto'}
              style={[styles.face, frontFaceAnimStyle]}
            >
              <PhysicalCard
                label={topCard.label}
                cardType={topCard.card_type}
                bankSlug={topCard.bank_slug}
                network={topCard.network}
                last4={topCard.last4}
                masked={!isTopRevealed}
                revealedNumber={topPlain?.accountNumber || topPlain?.fullNumber}
                revealedExpiry={topPlain?.expiry}
                revealedCvv={topPlain?.cvv}
                holderName={topPlain?.holderName}
                ifsc={topPlain?.ifsc}
                onCopyNumber={() => onCopyNumber(topCard)}
                headerRightSlot={
                  <View style={styles.rightControls}>
                    <HoldToRevealBadge
                      testID="vault-hold-reveal-btn"
                      isRevealed={isTopRevealed}
                      onTrigger={() => onToggleReveal(topCard)}
                    />
                    <TactilePressable
                      testID="vault-flip-btn"
                      haptic="selection"
                      onPress={toggleFlip}
                      accessibilityLabel="Flip card to security back"
                      style={styles.iconBtn}
                    >
                      <RotateCw size={15} strokeWidth={1.75} color="#EAE5DA" />
                    </TactilePressable>
                  </View>
                }
              />
            </Animated.View>

            {/* Back 3D Face */}
            <Animated.View
              pointerEvents={isFlipped ? 'auto' : 'none'}
              importantForAccessibility={isFlipped ? 'auto' : 'no-hide-descendants'}
              style={[
                styles.face,
                styles.backCard,
                { backgroundColor: backBg, borderColor: 'rgba(255,255,255,0.14)' },
                backFaceAnimStyle,
              ]}
            >
              <View style={styles.backHeader}>
                <Text
                  style={[
                    styles.backTitle,
                    { fontFamily: FONT_FAMILIES.semibold },
                  ]}
                >
                  {topCard.label} • Security Back
                </Text>
                <TactilePressable
                  testID="vault-flip-front-btn"
                  haptic="selection"
                  onPress={toggleFlip}
                  style={styles.flipPill}
                >
                  <RotateCw size={12} strokeWidth={1.75} color="#F5F2EB" />
                  <Text
                    style={[
                      styles.flipPillText,
                      { fontFamily: FONT_FAMILIES.bold },
                    ]}
                  >
                    Front
                  </Text>
                </TactilePressable>
              </View>

              <View style={styles.magStripe} />

              <View style={styles.sigStrip}>
                <Text
                  numberOfLines={1}
                  style={[styles.sigName, { fontFamily: FONT_FAMILIES.semibold }]}
                >
                  {topPlain?.holderName || 'FINVAULT HOLDER'}
                </Text>
                <Text style={[styles.sigCvv, { fontFamily: FONT_FAMILIES.mono }]}>
                  CVV {isTopRevealed ? topPlain?.cvv || '---' : '•••'}
                </Text>
              </View>

              <View style={styles.backFoot}>
                <Text style={[styles.backMeta, { fontFamily: FONT_FAMILIES.mono }]}>
                  {topCard.card_type === 'bank_info' && topPlain?.ifsc
                    ? `IFSC ${isTopRevealed ? topPlain.ifsc : '••••••'}`
                    : `EXP ${isTopRevealed ? topPlain?.expiry || '--/--' : '••/••'}`}
                </Text>
                <View style={styles.rightControls}>
                  <HoldToRevealBadge
                    testID="vault-back-hold-reveal-btn"
                    isRevealed={isTopRevealed}
                    onTrigger={() => onToggleReveal(topCard)}
                  />
                  <TactilePressable
                    haptic="light"
                    onPress={() => onCopyNumber(topCard)}
                    style={styles.iconBtn}
                  >
                    <Copy size={14} strokeWidth={1.75} color="#EAE5DA" />
                  </TactilePressable>
                </View>
              </View>
            </Animated.View>
          </Animated.View>
        </GestureDetector>
      </View>

      {/* Deck Controls & Gesture Hint */}
      <View style={styles.deckFooter}>
        <Text
          style={[
            styles.hintText,
            { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium },
          ]}
        >
          {cards.length > 1
            ? 'Swipe deck sideways • Hold 0.5s or tap Eye to reveal'
            : 'Tap Rotate to flip • Hold 0.5s or tap Eye to reveal'}
        </Text>

        {cards.length > 1 && (
          <View style={styles.stepperRow}>
            <TactilePressable
              testID="vault-deck-prev-btn"
              onPress={() => cycleCard(-1)}
              style={[
                styles.stepBtn,
                { backgroundColor: tokens.card, borderColor: tokens.cardBorder },
              ]}
            >
              <ChevronLeft size={14} strokeWidth={1.75} color={tokens.inkPrimary} />
            </TactilePressable>
            <Text
              style={[
                styles.stepCount,
                { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold },
              ]}
            >
              {(activeIndex % cards.length) + 1}/{cards.length}
            </Text>
            <TactilePressable
              testID="vault-deck-next-btn"
              onPress={() => cycleCard(1)}
              style={[
                styles.stepBtn,
                { backgroundColor: tokens.card, borderColor: tokens.cardBorder },
              ]}
            >
              <ChevronRight size={14} strokeWidth={1.75} color={tokens.inkPrimary} />
            </TactilePressable>
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  deckOuter: {
    gap: 12,
  },
  stackStage: {
    position: 'relative',
  },
  behindLayer: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
  },
  frontWrap: {
    position: 'relative',
    zIndex: 20,
    aspectRatio: 1.586,
    width: '100%',
  },
  face: {
    ...StyleSheet.absoluteFillObject,
    backfaceVisibility: 'hidden',
  },
  backCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
    justifyContent: 'space-between',
    elevation: 4,
  },
  backHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  backTitle: {
    color: '#C0CEC5',
    fontSize: 12,
  },
  flipPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  flipPillText: {
    color: '#F5F2EB',
    fontSize: 11,
  },
  magStripe: {
    height: 30,
    marginHorizontal: -18,
    backgroundColor: 'rgba(17, 21, 19, 0.85)',
  },
  sigStrip: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: 'rgba(245, 242, 235, 0.92)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sigName: {
    color: '#18211C',
    fontSize: 11,
    flex: 1,
  },
  sigCvv: {
    color: '#18211C',
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  backFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backMeta: {
    color: '#DCE9D9',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  rightControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  holdBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deckFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  hintText: {
    fontSize: 11,
    flex: 1,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCount: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  emptyCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
  },
  emptyText: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
});
