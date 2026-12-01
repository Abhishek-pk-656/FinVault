import React from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import {
  getEffectiveDuration,
  MOTION_TOKENS,
  type HapticFeedbackKind,
} from '../motion/tokens';
import { usePrefersReducedMotion } from '../motion/useReducedMotion';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  hapticType?: HapticFeedbackKind;
  onHaptic?: (kind: HapticFeedbackKind) => void;
}

/**
 * FinVault Tactile Button Primitive
 * Preserves legacy API while adopting Organic Paper Light/Dark CSS variable tokens,
 * 12px control radius (rounded-xl), 90ms press scale (0.975), and optional haptic hook.
 */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      isLoading = false,
      hapticType = 'selection',
      onHaptic,
      onPointerDown,
      style,
      disabled,
      children,
      ...props
    },
    ref
  ) => {
    const reducedMotion = usePrefersReducedMotion();
    const pressDuration = getEffectiveDuration('press', reducedMotion);

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        onPointerDown={(e) => {
          if (!disabled && !isLoading) {
            onHaptic?.(hapticType);
          }
          onPointerDown?.(e);
        }}
        style={{
          transitionDuration: `${pressDuration}ms`,
          transitionTimingFunction: MOTION_TOKENS.easing.standard,
          ...style,
        }}
        className={cn(
          'inline-flex items-center justify-center font-medium transition-all ease-out active:scale-[0.975] select-none border',
          'focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--fv-accent,#2D6541)] focus-visible:ring-offset-1',
          'disabled:opacity-50 disabled:pointer-events-none disabled:cursor-not-allowed',
          'rounded-xl',
          size === 'sm' && 'px-3 py-1.5 text-xs',
          size === 'md' && 'px-5 py-2.5 text-sm',
          size === 'lg' && 'px-6 py-3 text-base',
          variant === 'primary' &&
            'bg-[var(--fv-accent,#2D6541)] text-[var(--fv-on-accent,#FCFBF8)] border-transparent hover:opacity-95',
          variant === 'secondary' &&
            'bg-[var(--fv-pill,#DCE9D9)] text-[var(--fv-ink,#18211C)] border-[var(--fv-hero-border,#CEDAC9)] hover:opacity-90',
          variant === 'outline' &&
            'bg-transparent text-[var(--fv-ink,#18211C)] border-[var(--fv-border,#E5E0D5)] hover:bg-black/5',
          variant === 'ghost' &&
            'bg-transparent text-[var(--fv-ink-sec,#5B655D)] border-transparent hover:bg-black/5',
          variant === 'danger' &&
            'bg-[var(--fv-alert,#B55829)] text-[#FCFBF8] border-transparent hover:opacity-95',
          className
        )}
        {...props}
      >
        {isLoading ? (
          <span className="flex items-center gap-2">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
            <span>Loading...</span>
          </span>
        ) : (
          children
        )}
      </button>
    );
  }
);
Button.displayName = 'Button';
