import React, { useState } from 'react';
import { getEffectiveDuration, MOTION_TOKENS, type HapticFeedbackKind } from './tokens';
import { usePrefersReducedMotion } from './useReducedMotion';

export interface TactileSurfaceProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  hapticType?: HapticFeedbackKind;
  onHaptic?: (kind: HapticFeedbackKind) => void;
  pressedBackgroundColor?: string;
}

/**
 * TactileSurface
 * Immediate 90ms press-down scale (0.975) + subtle tonal press shift with crisp release
 * and optional haptic callback hook for native Expo wiring.
 */
export const TactileSurface = React.forwardRef<HTMLButtonElement, TactileSurfaceProps>(
  (
    {
      children,
      hapticType = 'selection',
      onHaptic,
      pressedBackgroundColor,
      style,
      disabled,
      onPointerDown,
      onPointerUp,
      onPointerLeave,
      onPointerCancel,
      onKeyDown,
      onKeyUp,
      type = 'button',
      ...props
    },
    ref
  ) => {
    const [isPressed, setIsPressed] = useState(false);
    const reducedMotion = usePrefersReducedMotion();
    const duration = getEffectiveDuration('press', reducedMotion);

    const triggerPress = () => {
      if (disabled) return;
      setIsPressed(true);
      onHaptic?.(hapticType);
    };

    const releasePress = () => setIsPressed(false);

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled}
        onPointerDown={(e) => {
          triggerPress();
          onPointerDown?.(e);
        }}
        onPointerUp={(e) => {
          releasePress();
          onPointerUp?.(e);
        }}
        onPointerLeave={(e) => {
          releasePress();
          onPointerLeave?.(e);
        }}
        onPointerCancel={(e) => {
          releasePress();
          onPointerCancel?.(e);
        }}
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            triggerPress();
          }
          onKeyDown?.(e);
        }}
        onKeyUp={(e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            releasePress();
          }
          onKeyUp?.(e);
        }}
        style={{
          ...style,
          backgroundColor:
            isPressed && pressedBackgroundColor
              ? pressedBackgroundColor
              : style?.backgroundColor,
          transform:
            isPressed && !reducedMotion && !disabled
              ? `scale(${MOTION_TOKENS.pressScale})`
              : 'scale(1)',
          transitionProperty: 'transform, background-color, opacity, border-color, color',
          transitionDuration: `${duration}ms`,
          transitionTimingFunction: MOTION_TOKENS.easing.standard,
        }}
        {...props}
      >
        {children}
      </button>
    );
  }
);
TactileSurface.displayName = 'TactileSurface';
