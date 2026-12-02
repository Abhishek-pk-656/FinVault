import React from 'react';
import Svg, { ClipPath, Defs, Line, Path, Pattern, Rect } from 'react-native-svg';
import { computeLiquidFillJarMetrics } from '@finvault/ui/geometry';
import { useMobileTheme } from '../../providers/MobileThemeProvider';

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
  const geom = computeLiquidFillJarMetrics({
    activeMinor,
    pausedMinor,
    targetMinor,
    jarType,
    innerHeight: height - 16,
  });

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

      {/* Clipped liquid fills */}
      {geom.activeHeight > 0 && (
        <Rect
          clipPath={`url(#${clipId})`}
          x={2}
          y={geom.activeY}
          width={width - 4}
          height={geom.activeHeight + 2}
          fill={tokens.accent}
          fillOpacity={0.85}
        />
      )}

      {geom.hasPausedSlice && geom.pausedHeight > 0 && (
        <Rect
          clipPath={`url(#${clipId})`}
          x={2}
          y={geom.pausedY}
          width={width - 4}
          height={geom.pausedHeight}
          fill={`url(#${hatchId})`}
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
