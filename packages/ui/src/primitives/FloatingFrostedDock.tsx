import React from 'react';
import { Plus } from 'lucide-react';
import { useFinVaultTheme } from '../theme/ThemeProvider';
import { getEffectiveDuration, MOTION_TOKENS, type HapticFeedbackKind } from '../motion/tokens';
import { usePrefersReducedMotion } from '../motion/useReducedMotion';
import { TactileSurface } from '../motion/TactileSurface';

export interface DockNavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  testID?: string;
}

export interface FloatingFrostedDockProps {
  items: ReadonlyArray<DockNavItem>;
  activeId: string;
  onSelect: (id: string) => void;
  onQuickAdd: () => void;
  quickAddLabel?: string;
  onHaptic?: (kind: HapticFeedbackKind) => void;
  className?: string;
}

/**
 * FloatingFrostedDock
 * Translucent frosted capsule dock with sliding Soft Sage active pill (#DCE9D9 / #26372C),
 * bold icon & label, and enlarged 58px circular Botanical Moss '+' button sculpted
 * 10px above dock center with a 4px canvas halo ring and 90ms tactile press.
 */
export const FloatingFrostedDock: React.FC<FloatingFrostedDockProps> = ({
  items,
  activeId,
  onSelect,
  onQuickAdd,
  quickAddLabel = 'Quick Add transaction',
  onHaptic,
  className = '',
}) => {
  const { tokens } = useFinVaultTheme();
  const reducedMotion = usePrefersReducedMotion();
  const tabDuration = getEffectiveDuration('tab', reducedMotion);

  const leftItems = items.slice(0, 2);
  const rightItems = items.slice(2, 4);

  const renderTab = (item: DockNavItem) => {
    const isActive = item.id === activeId;
    return (
      <TactileSurface
        key={item.id}
        hapticType="selection"
        onHaptic={onHaptic}
        onClick={() => onSelect(item.id)}
        aria-current={isActive ? 'page' : undefined}
        data-testid={item.testID}
        className="relative flex flex-col items-center justify-center gap-0.5 py-1.5 px-2.5 rounded-2xl min-w-[60px] focus-visible:outline-none"
        style={{
          color: isActive ? tokens.accent : tokens.inkSecondary,
          transitionProperty: 'color, transform',
          transitionDuration: `${tabDuration}ms`,
          transitionTimingFunction: MOTION_TOKENS.easing.standard,
        }}
      >
        {isActive && (
          <span
            aria-hidden="true"
            data-dock-pill="true"
            className="pointer-events-none absolute inset-0 rounded-2xl"
            style={{ backgroundColor: tokens.activeTabCapsule }}
          />
        )}
        <span
          className="relative z-10 inline-flex items-center justify-center"
          style={{ strokeWidth: isActive ? 2.2 : 1.75 }}
        >
          {item.icon}
        </span>
        <span
          className="relative z-10 text-[11px] leading-[14px]"
          style={{
            fontWeight: isActive ? 700 : 500,
            color: isActive ? tokens.inkPrimary : tokens.inkSecondary,
          }}
        >
          {item.label}
        </span>
      </TactileSurface>
    );
  };

  return (
    <nav
      aria-label="Primary navigation"
      className={`relative w-full max-w-[366px] mx-auto rounded-[24px] px-2.5 py-1.5 grid grid-cols-5 items-center ${className}`}
      style={{
        backgroundColor: tokens.frostedChrome,
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        border: `1px solid ${tokens.cardBorder}`,
        boxShadow: tokens.ambientShadow,
      }}
    >
      <div className="col-span-2 flex items-center justify-around">
        {leftItems.map(renderTab)}
      </div>

      {/* Centered 58px Sculpted Botanical Moss '+' Button (+10px lift, 4px canvas halo) */}
      <div className="col-span-1 flex items-center justify-center">
        <TactileSurface
          hapticType="medium"
          onHaptic={onHaptic}
          onClick={onQuickAdd}
          aria-label={quickAddLabel}
          className="w-[58px] h-[58px] -translate-y-[10px] rounded-full flex items-center justify-center focus-visible:outline-none"
          style={{
            backgroundColor: tokens.accent,
            color: tokens.onAccent,
            border: `4px solid ${tokens.canvas}`,
            boxShadow: '0 8px 20px -4px rgba(45, 101, 65, 0.42)',
          }}
        >
          <Plus size={24} strokeWidth={2.25} aria-hidden="true" />
        </TactileSurface>
      </div>

      <div className="col-span-2 flex items-center justify-around">
        {rightItems.map(renderTab)}
      </div>
    </nav>
  );
};
