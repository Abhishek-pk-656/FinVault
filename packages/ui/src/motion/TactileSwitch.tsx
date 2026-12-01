import React from 'react';
import { useFinVaultTheme } from '../theme/ThemeProvider';
import { getEffectiveDuration, MOTION_TOKENS, type HapticFeedbackKind } from './tokens';
import { usePrefersReducedMotion } from './useReducedMotion';

export interface TactileSwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
  onHaptic?: (kind: HapticFeedbackKind) => void;
  id?: string;
}

export const TactileSwitch: React.FC<TactileSwitchProps> = ({
  checked,
  onCheckedChange,
  ariaLabel,
  disabled = false,
  onHaptic,
  id,
}) => {
  const { tokens } = useFinVaultTheme();
  const reducedMotion = usePrefersReducedMotion();
  const duration = getEffectiveDuration('toggle', reducedMotion);

  const toggle = () => {
    if (disabled) return;
    onHaptic?.('selection');
    onCheckedChange(!checked);
  };

  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={toggle}
      className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none"
      style={{
        backgroundColor: checked ? tokens.accent : tokens.tabTrack,
        border: `1px solid ${checked ? tokens.accent : tokens.cardBorder}`,
        transitionProperty: 'background-color, border-color',
        transitionDuration: `${duration}ms`,
        transitionTimingFunction: MOTION_TOKENS.easing.standard,
      }}
    >
      <span
        aria-hidden="true"
        className="inline-block h-5 w-5 rounded-full"
        style={{
          backgroundColor: checked ? tokens.onAccent : tokens.card,
          boxShadow: '0 2px 4px rgba(24, 33, 28, 0.14)',
          transform: checked ? 'translateX(20px)' : 'translateX(0px)',
          transitionProperty: 'transform, background-color',
          transitionDuration: `${duration}ms`,
          transitionTimingFunction: MOTION_TOKENS.easing.standard,
        }}
      />
    </button>
  );
};
