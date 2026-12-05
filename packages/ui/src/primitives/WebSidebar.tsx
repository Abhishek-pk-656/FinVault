import React from 'react';
import { PanelLeftClose, PanelLeftOpen, Plus, Search, Settings } from 'lucide-react';
import { useFinVaultTheme } from '../theme/ThemeProvider';
import {
  CHOREOGRAPHY_TOKENS,
  getEffectiveChoreographyDuration,
  getEffectiveDuration,
  MOTION_TOKENS,
  type HapticFeedbackKind,
} from '../motion/tokens';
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
  onOpenSearch?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  navRef?: React.RefObject<HTMLElement>;
  syncStatusSlot?: React.ReactNode;
  brandTitle?: string;
  onHaptic?: (kind: HapticFeedbackKind) => void;
  className?: string;
}

/**
 * WebSidebar
 * Collapsible 240px <-> 72px desktop sidebar with FinVault brand emblem, prominent + Quick Add CTA,
 * optional Cmd+K Finder trigger, Soft Sage active pill (#DCE9D9 / #26372C), and pinned Sync Status + Settings footer.
 */
export const WebSidebar: React.FC<WebSidebarProps> = ({
  items,
  activeId,
  onSelect,
  onQuickAdd,
  onOpenSettings,
  onOpenSearch,
  collapsed = false,
  onToggleCollapse,
  navRef,
  syncStatusSlot,
  brandTitle = 'FinVault',
  onHaptic,
  className = '',
}) => {
  const { tokens } = useFinVaultTheme();
  const reducedMotion = usePrefersReducedMotion();
  const tabDuration = getEffectiveDuration('tab', reducedMotion);
  const collapseDuration = getEffectiveChoreographyDuration('sidebarCollapse', reducedMotion);

  return (
    <aside
      data-testid="web-sidebar"
      data-collapsed={collapsed ? 'true' : 'false'}
      className={`shrink-0 min-h-screen flex flex-col justify-between ${
        collapsed ? 'w-[72px] px-2.5 py-5' : 'w-[240px] p-5'
      } ${className}`}
      style={{
        backgroundColor: tokens.card,
        borderRight: `1px solid ${tokens.cardBorder}`,
        transitionProperty: 'width, padding',
        transitionDuration: `${collapseDuration}ms`,
        transitionTimingFunction: CHOREOGRAPHY_TOKENS.eases.cssSpringGlide,
      }}
    >
      <div className="flex flex-col gap-4">
        {/* Brand Emblem & Optional Collapse Toggle */}
        <div
          className={`flex items-center ${
            collapsed ? 'flex-col gap-2.5' : 'justify-between gap-2 px-1'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true" className="shrink-0">
              <rect width="28" height="28" rx="8" fill={tokens.accent} />
              <path
                d="M9 17.5C9 12.8056 12.8056 9 17.5 9H19V10.5C19 15.1944 15.1944 19 10.5 19H9V17.5Z"
                stroke={tokens.onAccent}
                strokeWidth="1.75"
                strokeLinejoin="round"
              />
            </svg>
            {!collapsed && (
              <span className="text-lg font-semibold tracking-tight truncate" style={{ color: tokens.inkPrimary }}>
                {brandTitle}
              </span>
            )}
          </div>
          {onToggleCollapse && (
            <TactileSurface
              data-testid="sidebar-collapse-toggle"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!collapsed}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              onClick={onToggleCollapse}
              onHaptic={onHaptic}
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 focus-visible:outline-none"
              style={{
                backgroundColor: tokens.recessed,
                color: tokens.inkSecondary,
              }}
            >
              {collapsed ? (
                <PanelLeftOpen size={15} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <PanelLeftClose size={15} strokeWidth={1.75} aria-hidden="true" />
              )}
            </TactileSurface>
          )}
        </div>

        {/* Prominent + Quick Add CTA */}
        <TactileSurface
          hapticType="medium"
          onHaptic={onHaptic}
          onClick={onQuickAdd}
          aria-label="Quick Add"
          title={collapsed ? 'Quick Add' : undefined}
          className={`w-full rounded-[14px] inline-flex items-center justify-center gap-2 text-sm font-semibold focus-visible:outline-none ${
            collapsed ? 'py-2.5 px-2' : 'py-2.5 px-4'
          }`}
          style={{
            backgroundColor: tokens.accent,
            color: tokens.onAccent,
            boxShadow: tokens.ambientShadow,
          }}
        >
          <Plus size={16} strokeWidth={2.25} aria-hidden="true" className="shrink-0" />
          {!collapsed && <span>Quick Add</span>}
        </TactileSurface>

        {/* Quick Finder (Cmd+K) Trigger */}
        {onOpenSearch && (
          <TactileSurface
            data-testid="sidebar-search-trigger"
            onClick={onOpenSearch}
            onHaptic={onHaptic}
            aria-label="Quick Finder (Cmd+K)"
            title={collapsed ? 'Quick Finder (⌘K)' : undefined}
            className={`w-full rounded-xl flex items-center text-xs font-medium focus-visible:outline-none ${
              collapsed ? 'justify-center py-2 px-2' : 'justify-between px-3 py-2'
            }`}
            style={{
              backgroundColor: tokens.recessed,
              color: tokens.inkSecondary,
              border: `1px solid ${tokens.cardBorder}`,
            }}
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <Search size={14} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
              {!collapsed && <span className="truncate">Quick jump...</span>}
            </span>
            {!collapsed && (
              <kbd
                className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
                style={{
                  backgroundColor: tokens.card,
                  color: tokens.inkSecondary,
                  border: `1px solid ${tokens.cardBorder}`,
                }}
              >
                ⌘K
              </kbd>
            )}
          </TactileSurface>
        )}

        {/* 4 Navigation Items */}
        <nav ref={navRef} aria-label="Sidebar navigation" className="relative flex flex-col gap-1">
          {items.map((item) => {
            const isActive = item.id === activeId;
            return (
              <TactileSurface
                key={item.id}
                hapticType="selection"
                onHaptic={onHaptic}
                onClick={() => onSelect(item.id)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={item.label}
                title={collapsed ? item.label : undefined}
                data-testid={item.testID}
                data-nav-id={item.id}
                className={`relative w-full flex items-center rounded-xl text-sm focus-visible:outline-none ${
                  collapsed ? 'justify-center px-2 py-2.5' : 'gap-3 px-3 py-2.5 text-left'
                }`}
                style={{
                  color: isActive ? tokens.inkPrimary : tokens.inkSecondary,
                  fontWeight: isActive ? 700 : 500,
                  transitionProperty: 'color, transform',
                  transitionDuration: `${tabDuration}ms`,
                  transitionTimingFunction: MOTION_TOKENS.easing.standard,
                }}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    data-active-pill="true"
                    data-flip-id="sidebar-active-pill"
                    className="pointer-events-none absolute inset-0 rounded-xl"
                    style={{ backgroundColor: tokens.activeTabCapsule }}
                  />
                )}
                <span
                  className="relative z-10 inline-flex items-center justify-center shrink-0"
                  style={{ color: isActive ? tokens.accent : tokens.inkSecondary }}
                >
                  {item.icon}
                </span>
                {!collapsed && <span className="relative z-10 truncate">{item.label}</span>}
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
        {!collapsed && syncStatusSlot}
        {onOpenSettings && (
          <TactileSurface
            hapticType="selection"
            onHaptic={onHaptic}
            onClick={onOpenSettings}
            aria-current={activeId === 'settings' ? 'page' : undefined}
            aria-label="Settings"
            title={collapsed ? 'Settings' : undefined}
            className={`relative w-full flex items-center rounded-xl text-sm focus-visible:outline-none ${
              collapsed ? 'justify-center px-2 py-2' : 'gap-2.5 px-3 py-2 text-left'
            }`}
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
              className="shrink-0"
            />
            {!collapsed && <span>Settings</span>}
          </TactileSurface>
        )}
      </div>
    </aside>
  );
};
