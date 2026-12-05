import React, { useEffect } from 'react';
import Svg, { ClipPath, Defs, Line, Path, Pattern, Rect } from 'react-native-svg';
import Animated, {
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { computeLiquidFillJarMetrics } from '@finvault/ui/geometry';
import { useMobileTheme } from '../../providers/MobileThemeProvider';
import { FINVAULT_SPRING } from '../motion/physics';

const AnimatedRect = Animated.createAnimatedComponent(Rect);

interface LiquidFillJarProps {
  activeMinor: bigint | string;
  pausedMinor?: bigint | string;
  targetMinor?: bigint | string;
  jarType?: 'goal' | 'rolling';
  width?: number;
  height?: number;
}

export const LiquidFillJar: React.FC<LiquidFillJarProps> = ({
  activeMinor,
  pausedMinor = 0n,
  targetMinor = 0n,
  jarType = 'goal',
  width = 56,
  height = 72,
}) => {
  const { tokens } = useMobileTheme();
  const reducedMotion = useReducedMotion();
  const geom = computeLiquidFillJarMetrics({
    activeMinor,
    pausedMinor,
    targetMinor,
    jarType,
    innerHeight: height - 16,
  });

  const activeY = useSharedValue(geom.activeY);
  const activeH = useSharedValue(geom.activeHeight > 0 ? geom.activeHeight + 2 : 0);
  const pausedY = useSharedValue(geom.pausedY);
  const pausedH = useSharedValue(geom.hasPausedSlice ? geom.pausedHeight : 0);

  useEffect(() => {
    const nextAH = geom.activeHeight > 0 ? geom.activeHeight + 2 : 0;
    const nextPH = geom.hasPausedSlice ? geom.pausedHeight : 0;
    if (reducedMotion) {
      activeY.value = geom.activeY;
      activeH.value = nextAH;
      pausedY.value = geom.pausedY;
      pausedH.value = nextPH;
    } else {
      activeY.value = withSpring(geom.activeY, FINVAULT_SPRING);
      activeH.value = withSpring(nextAH, FINVAULT_SPRING);
      pausedY.value = withSpring(geom.pausedY, FINVAULT_SPRING);
      pausedH.value = withSpring(nextPH, FINVAULT_SPRING);
    }
  }, [
    geom.activeY,
    geom.activeHeight,
    geom.pausedY,
    geom.pausedHeight,
    geom.hasPausedSlice,
    reducedMotion,
    activeY,
    activeH,
    pausedY,
    pausedH,
  ]);

  const activeAnimatedProps = useAnimatedProps(() => ({
    y: activeY.value,
    height: Math.max(0, activeH.value),
  }));

  const pausedAnimatedProps = useAnimatedProps(() => ({
    y: pausedY.value,
    height: Math.max(0, pausedH.value),
  }));

  const clipId = `jar-clip-${jarType}`;
  const hatchId = `jar-hatch-${jarType}`;

  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <Defs>
        <ClipPath id={clipId}>
          <Rect x={2} y={4} width={width - 4} height={height - 6} rx={12} />
        </ClipPath>
        <Pattern id={hatchId} width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
          <Rect width="6" height="6" fill={tokens.alertBg} />
          <Line x1="0" y1="0" x2="0" y2="6" stroke={tokens.alert} strokeWidth="1.5" strokeOpacity={0.55} />
        </Pattern>
      </Defs>

      {/* Recessed jar interior */}
      <Rect
        x={2}
        y={4}
        width={width - 4}
        height={height - 6}
        rx={12}
        fill={tokens.recessed}
        stroke={tokens.cardBorder}
        strokeWidth={1.25}
      />

      {/* Clipped animated liquid fills */}
      <AnimatedRect
        clipPath={`url(#${clipId})`}
        x={2}
        width={width - 4}
        fill={tokens.accent}
        fillOpacity={0.85}
        animatedProps={activeAnimatedProps}
      />

      {geom.hasPausedSlice && (
        <AnimatedRect
          clipPath={`url(#${clipId})`}
          x={2}
          width={width - 4}
          fill={`url(#${hatchId})`}
          animatedProps={pausedAnimatedProps}
        />
      )}

      {/* Goal ceiling rim or Rolling open dashed rim */}
      {jarType === 'goal' ? (
        <Line x1={12} y1={4} x2={width - 12} y2={4} stroke={tokens.accent} strokeWidth={2.5} strokeLinecap="round" />
      ) : (
        <Path
          d={`M10 4 H${width - 10}`}
          stroke={tokens.inkSecondary}
          strokeWidth={1.5}
          strokeDasharray="3 3"
          strokeLinecap="round"
        />
      )}
    </Svg>
  );
};
