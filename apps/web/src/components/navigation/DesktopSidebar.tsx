'use client';

import React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Home, Activity, Wallet, Users } from 'lucide-react';
import { WebSidebar, useFinVaultTheme, type WebSidebarNavItem } from '@finvault/ui';
import { useFinVaultWorkspace } from '../providers/FinVaultWebProvider';

interface DesktopSidebarProps {
  userEmail?: string;
}

function resolveActiveTabId(pathname: string): string {
  if (pathname === '/') return 'home';
  if (pathname.startsWith('/wallet')) return 'wallet';
  if (pathname.startsWith('/settings')) return 'settings';
  if (pathname.startsWith('/ious') || pathname.startsWith('/contacts')) return 'contacts';
  if (
    pathname.startsWith('/transactions') ||
    pathname.startsWith('/cash-flow') ||
    pathname.startsWith('/activity')
  ) {
    return 'activity';
  }
  return 'home';
}

const ROUTE_BY_ID: Record<string, string> = {
  home: '/',
  activity: '/activity',
  wallet: '/wallet',
  contacts: '/contacts',
};

export const DesktopSidebar: React.FC<DesktopSidebarProps> = () => {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const { tokens } = useFinVaultTheme();
  const { openQuickAdd, syncStatusLabel } = useFinVaultWorkspace();

  const activeId = resolveActiveTabId(pathname);

  const items: WebSidebarNavItem[] = [
    {
      id: 'home',
      label: 'Home',
      icon: <Home size={18} strokeWidth={activeId === 'home' ? 2.2 : 1.75} />,
      testID: 'sidebar-nav-home',
    },
    {
      id: 'activity',
      label: 'Activity',
      icon: <Activity size={18} strokeWidth={activeId === 'activity' ? 2.2 : 1.75} />,
      testID: 'sidebar-nav-activity',
    },
    {
      id: 'wallet',
      label: 'Wallet',
      icon: <Wallet size={18} strokeWidth={activeId === 'wallet' ? 2.2 : 1.75} />,
      testID: 'sidebar-nav-wallet',
    },
    {
      id: 'contacts',
      label: 'Contacts',
      icon: <Users size={18} strokeWidth={activeId === 'contacts' ? 2.2 : 1.75} />,
      testID: 'sidebar-nav-contacts',
    },
  ];

  const handleSelect = (id: string) => {
    const dest = ROUTE_BY_ID[id];
    if (dest) router.push(dest);
  };

  const syncStatusSlot = (
    <div
      className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 w-fit"
      style={{
        backgroundColor: tokens.recessed,
        border: `1px solid ${tokens.cardBorder}`,
      }}
    >
      <span
        className="w-1.5 h-1.5 rounded-full shrink-0"
        style={{ backgroundColor: tokens.accent }}
        aria-hidden="true"
      />
      <span
        className="text-[11px] font-medium tabular-nums"
        style={{ color: tokens.inkPrimary }}
      >
        {syncStatusLabel}
      </span>
    </div>
  );

  return (
    <WebSidebar
      items={items}
      activeId={activeId}
      onSelect={handleSelect}
      onQuickAdd={() => openQuickAdd()}
      onOpenSettings={() => router.push('/settings')}
      syncStatusSlot={syncStatusSlot}
      className="sticky top-0 h-screen"
    />
  );
};
