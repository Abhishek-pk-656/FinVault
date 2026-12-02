'use client';

import React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Home, Activity, Wallet, Users } from 'lucide-react';
import { FloatingFrostedDock, type DockNavItem } from '@finvault/ui';
import { useFinVaultWorkspace } from '../providers/FinVaultWebProvider';

function resolveActiveTabId(pathname: string): string {
  if (pathname === '/') return 'home';
  if (pathname.startsWith('/wallet')) return 'wallet';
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

export const MobileTabBar: React.FC = () => {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const { openQuickAdd } = useFinVaultWorkspace();

  const activeId = resolveActiveTabId(pathname);

  const items: DockNavItem[] = [
    {
      id: 'home',
      label: 'Home',
      icon: <Home size={19} strokeWidth={activeId === 'home' ? 2.2 : 1.75} />,
      testID: 'dock-nav-home',
    },
    {
      id: 'activity',
      label: 'Activity',
      icon: <Activity size={19} strokeWidth={activeId === 'activity' ? 2.2 : 1.75} />,
      testID: 'dock-nav-activity',
    },
    {
      id: 'wallet',
      label: 'Wallet',
      icon: <Wallet size={19} strokeWidth={activeId === 'wallet' ? 2.2 : 1.75} />,
      testID: 'dock-nav-wallet',
    },
    {
      id: 'contacts',
      label: 'Contacts',
      icon: <Users size={19} strokeWidth={activeId === 'contacts' ? 2.2 : 1.75} />,
      testID: 'dock-nav-contacts',
    },
  ];

  const handleSelect = (id: string) => {
    const dest = ROUTE_BY_ID[id];
    if (dest) router.push(dest);
  };

  return (
    <FloatingFrostedDock
      items={items}
      activeId={activeId}
      onSelect={handleSelect}
      onQuickAdd={() => openQuickAdd()}
    />
  );
};
