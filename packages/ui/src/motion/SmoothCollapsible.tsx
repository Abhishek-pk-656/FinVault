import React from 'react';
import { getEffectiveDuration, MOTION_TOKENS } from './tokens';
import { usePrefersReducedMotion } from './useReducedMotion';

export interface SmoothCollapsibleProps {
  open: boolean;
  children: React.ReactNode;
  className?: string;
}

/**
 * SmoothCollapsible
 * 160ms GPU-friendly expand/collapse container for Quick Add's Advanced drawer
 * and expandable Liquidity breakdown rows.
 */
export const SmoothCollapsible: React.FC<SmoothCollapsibleProps> = ({
  open,
  children,
  className = '',
}) => {
  const reducedMotion = usePrefersReducedMotion();
  const duration = getEffectiveDuration('theme', reducedMotion);

  return (
    <div
      aria-hidden={!open}
      className={`grid ${className}`}
      style={{
        gridTemplateRows: open ? '1fr' : '0fr',
        opacity: open ? 1 : 0,
        transform: open ? 'translateY(0px)' : 'translateY(-4px)',
        transitionProperty: 'grid-template-rows, opacity, transform',
        transitionDuration: `${duration}ms`,
        transitionTimingFunction: open
          ? MOTION_TOKENS.easing.standard
          : MOTION_TOKENS.easing.exit,
      }}
    >
      <div className="overflow-hidden min-h-0">{children}</div>
    </div>
  );
};
