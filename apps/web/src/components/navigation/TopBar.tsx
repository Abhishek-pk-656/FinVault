'use client';

import React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Eye, EyeOff, Moon, Search, Sun } from 'lucide-react';
import { TactileSurface, useFinVaultTheme, usePrivacyMode } from '@finvault/ui';
import { useFinVaultWorkspace } from '../providers/FinVaultWebProvider';
import { useMotionShell } from '../providers/MotionShellProvider';

const PAGE_TITLES: Record<string, string> = {
  '/': 'Home',
  '/wallet': 'Wallet',
  '/activity': 'Activity',
  '/contacts': 'Contacts',
  '/settings': 'Settings',
  '/cash-flow': 'Activity',
  '/transactions': 'Activity',
  '/ious': 'Contacts',
  '/login': 'Sign In',
};

function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'FV';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? 'F'}${parts[parts.length - 1]![0] ?? 'V'}`.toUpperCase();
}

function formatReadableDate(iso: string): string {
  try {
    const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
    return d.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return iso;
  }
}

export const TopBar: React.FC<{ userEmail?: string }> = () => {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const { resolvedTheme, toggleTheme, tokens } = useFinVaultTheme();
  const { isPrivacyMasked, togglePrivacyMode } = usePrivacyMode();
  const { state, syncStatusLabel } = useFinVaultWorkspace();
  const motionShell = useMotionShell();

  const title = PAGE_TITLES[pathname] || 'FinVault';
  const dateLabel = formatReadableDate(state.asOfDate);
  const initials = computeInitials(state.userName || state.userEmail);

  return (
    <header className="w-full max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-3 flex items-center justify-between gap-2 sm:gap-4">
      <div className="flex items-baseline gap-2.5 sm:gap-3 min-w-0">
        <h1
          className="text-[24px] sm:text-[32px] leading-tight font-bold tracking-[-0.5px] whitespace-nowrap"
          style={{ color: tokens.inkPrimary }}
        >
          {title}
        </h1>
        <span
          className="hidden sm:inline text-sm font-medium truncate"
          style={{ color: tokens.inkSecondary }}
        >
          {dateLabel}
        </span>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* Sync badge visible on compact mobile screens */}
        <div
          className="md:hidden inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[11px] font-medium tabular-nums"
          style={{
            backgroundColor: tokens.card,
            border: `1px solid ${tokens.cardBorder}`,
            color: tokens.inkPrimary,
          }}
        >
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{ backgroundColor: tokens.accent }}
            aria-hidden="true"
          />
          <span>{syncStatusLabel.split(' ')[0]}</span>
        </div>

        {/* Quick Finder (Cmd+K) Trigger */}
        {motionShell && (
          <TactileSurface
            data-testid="topbar-search-trigger"
            onClick={motionShell.openQuickFinder}
            aria-label="Open Quick Finder (Cmd+K)"
            title="Quick Finder (⌘K)"
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full inline-flex items-center justify-center focus-visible:outline-none"
            style={{
              backgroundColor: tokens.card,
              border: `1px solid ${tokens.cardBorder}`,
              color: tokens.inkSecondary,
              boxShadow: tokens.ambientShadow,
            }}
          >
            <Search size={16} strokeWidth={1.75} aria-hidden="true" />
          </TactileSurface>
        )}

        {/* Privacy Eye Toggle */}
        <TactileSurface
          data-testid="privacy-toggle"
          onClick={togglePrivacyMode}
          aria-pressed={isPrivacyMasked}
          aria-label="Toggle privacy mode"
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-full inline-flex items-center justify-center focus-visible:outline-none"
          style={{
            backgroundColor: isPrivacyMasked ? tokens.activeTabCapsule : tokens.card,
            border: `1px solid ${isPrivacyMasked ? tokens.heroBorder : tokens.cardBorder}`,
            color: isPrivacyMasked ? tokens.accent : tokens.inkSecondary,
            boxShadow: tokens.ambientShadow,
          }}
        >
          {isPrivacyMasked ? (
            <EyeOff size={16} strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Eye size={16} strokeWidth={1.75} aria-hidden="true" />
          )}
        </TactileSurface>

        {/* Light / Dark Cross-Fade Switch */}
        <TactileSurface
          data-testid="theme-toggle"
          onClick={toggleTheme}
          aria-pressed={resolvedTheme === 'dark'}
          aria-label="Switch color theme"
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-full inline-flex items-center justify-center focus-visible:outline-none"
          style={{
            backgroundColor: tokens.card,
            border: `1px solid ${tokens.cardBorder}`,
            color: tokens.inkSecondary,
            boxShadow: tokens.ambientShadow,
          }}
        >
          {resolvedTheme === 'dark' ? (
            <Sun size={16} strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Moon size={16} strokeWidth={1.75} aria-hidden="true" />
          )}
        </TactileSurface>

        {/* User Monogram Avatar (navigates to /settings) */}
        <button
          type="button"
          onClick={() => router.push('/settings')}
          title={state.userEmail}
          aria-label={`Open settings (${state.userEmail})`}
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-full inline-flex items-center justify-center text-xs font-semibold tracking-tight transition-opacity duration-150 hover:opacity-90"
          style={{
            backgroundColor: tokens.heroWashStart,
            border: `1px solid ${tokens.heroBorder}`,
            color: tokens.accent,
          }}
        >
          {initials}
        </button>
      </div>
    </header>
  );
};
