import React from 'react';
import { Plus, Settings } from 'lucide-react';
import { useFinVaultTheme } from '../theme/ThemeProvider';
import { getEffectiveDuration, MOTION_TOKENS, type HapticFeedbackKind } from '../motion/tokens';
import { usePrefersReducedMotion } from '../motion/useReducedMotion';
import { TactileSurface } from '../motion/TactileSurface';

export interface WebSidebarNavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  testID?: string;
}

export interface WebSidebarProps {
  items: ReadonlyArray<WebSidebarNavItem>;
  activeId: string;
  onSelect: (id: string) => void;
  onQuickAdd: () => void;
  onOpenSettings?: () => void;
  syncStatusSlot?: React.ReactNode;
  brandTitle?: string;
  onHaptic?: (kind: HapticFeedbackKind) => void;
  className?: string;
}

/**
 * WebSidebar
 * Fixed 240px desktop sidebar with FinVault brand emblem, prominent + Quick Add CTA,
 * Soft Sage active pill (#DCE9D9 / #26372C), and pinned Sync Status + Settings footer.
 */
export const WebSidebar: React.FC<WebSidebarProps> = ({
  items,
  activeId,
  onSelect,
  onQuickAdd,
  onOpenSettings,
  syncStatusSlot,
  brandTitle = 'FinVault',
  onHaptic,
  className = '',
}) => {
  const { tokens } = useFinVaultTheme();
  const reducedMotion = usePrefersReducedMotion();
  const tabDuration = getEffectiveDuration('tab', reducedMotion);

  return (
    <aside
      className={`w-[240px] shrink-0 min-h-screen flex flex-col justify-between p-5 ${className}`}
      style={{
        backgroundColor: tokens.card,
        borderRight: `1px solid ${tokens.cardBorder}`,
      }}
    >
      <div className="flex flex-col gap-5">
        {/* Brand Emblem */}
        <div className="flex items-center gap-2.5 px-1">
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
            <rect width="28" height="28" rx="8" fill={tokens.accent} />
            <path
              d="M9 17.5C9 12.8056 12.8056 9 17.5 9H19V10.5C19 15.1944 15.1944 19 10.5 19H9V17.5Z"
              stroke={tokens.onAccent}
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
          </svg>
          <span className="text-lg font-semibold tracking-tight" style={{ color: tokens.inkPrimary }}>
            {brandTitle}
          </span>
        </div>

        {/* Prominent + Quick Add CTA */}
        <TactileSurface
          hapticType="medium"
          onHaptic={onHaptic}
          onClick={onQuickAdd}
          className="w-full py-2.5 px-4 rounded-[14px] inline-flex items-center justify-center gap-2 text-sm font-semibold focus-visible:outline-none"
          style={{
            backgroundColor: tokens.accent,
            color: tokens.onAccent,
            boxShadow: tokens.ambientShadow,
          }}
        >
          <Plus size={16} strokeWidth={2.25} aria-hidden="true" />
          <span>Quick Add</span>
        </TactileSurface>

        {/* 4 Navigation Items */}
        <nav aria-label="Sidebar navigation" className="flex flex-col gap-1">
          {items.map((item) => {
            const isActive = item.id === activeId;
            return (
              <TactileSurface
                key={item.id}
                hapticType="selection"
                onHaptic={onHaptic}
                onClick={() => onSelect(item.id)}
                aria-current={isActive ? 'page' : undefined}
                data-testid={item.testID}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm focus-visible:outline-none text-left"
                style={{
                  backgroundColor: isActive ? tokens.activeTabCapsule : 'transparent',
                  color: isActive ? tokens.inkPrimary : tokens.inkSecondary,
                  fontWeight: isActive ? 700 : 500,
                  transitionProperty: 'background-color, color, transform',
                  transitionDuration: `${tabDuration}ms`,
                  transitionTimingFunction: MOTION_TOKENS.easing.standard,
                }}
              >
                <span style={{ color: isActive ? tokens.accent : tokens.inkSecondary }}>
                  {item.icon}
                </span>
                <span className="truncate">{item.label}</span>
              </TactileSurface>
            );
          })}
        </nav>
      </div>

      {/* Pinned Sync Status & Settings Footer */}
      <div
        className="flex flex-col gap-2 pt-4"
        style={{ borderTop: `1px solid ${tokens.divider}` }}
      >
        {syncStatusSlot}
        {onOpenSettings && (
          <TactileSurface
            hapticType="selection"
            onHaptic={onHaptic}
            onClick={onOpenSettings}
            aria-current={activeId === 'settings' ? 'page' : undefined}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm focus-visible:outline-none text-left"
            style={{
              backgroundColor: activeId === 'settings' ? tokens.activeTabCapsule : 'transparent',
              color: activeId === 'settings' ? tokens.inkPrimary : tokens.inkSecondary,
              fontWeight: activeId === 'settings' ? 700 : 500,
            }}
          >
            <Settings
              size={16}
              strokeWidth={activeId === 'settings' ? 2.2 : 1.75}
              style={{ color: activeId === 'settings' ? tokens.accent : tokens.inkSecondary }}
              aria-hidden="true"
            />
            <span>Settings</span>
          </TactileSurface>
        )}
      </div>
    </aside>
  );
};
