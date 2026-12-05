'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Activity, Home, Users, Wallet } from 'lucide-react';
import { WebSidebar, type WebSidebarNavItem } from '@finvault/ui';
import { CHOREOGRAPHY_TOKENS } from '@finvault/ui/motion';
import { gsap, shouldReduceMotion } from '../../lib/motion';
import { useFinVaultWorkspace } from '../providers/FinVaultWebProvider';
import { useMotionShell } from '../providers/MotionShellProvider';

const SIDEBAR_COLLAPSED_KEY = 'finvault-sidebar-collapsed';

interface DesktopSidebarProps {
  userEmail?: string;
}

const ROUTE_BY_TAB: Record<string, string> = {
  home: '/',
  activity: '/activity',
  wallet: '/wallet',
  contacts: '/contacts',
  settings: '/settings',
};

function resolveActiveTab(pathname: string): string {
  if (pathname === '/' || pathname === '') return 'home';
  if (
    pathname.startsWith('/activity') ||
    pathname.startsWith('/cash-flow') ||
    pathname.startsWith('/transactions')
  ) {
    return 'activity';
  }
  if (pathname.startsWith('/wallet')) return 'wallet';
  if (pathname.startsWith('/contacts') || pathname.startsWith('/ious')) return 'contacts';
  if (pathname.startsWith('/settings')) return 'settings';
  return 'home';
}

export const DesktopSidebar: React.FC<DesktopSidebarProps> = () => {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const { openQuickAdd, syncStatusLabel } = useFinVaultWorkspace();
  const motionShell = useMotionShell();

  const [collapsed, setCollapsed] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const prevActiveIdRef = useRef<string | null>(null);
  const prevPillBoxRef = useRef<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);

  // Hydrate persisted collapse state cleanly on client
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      setCollapsed(window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true');
    } catch {
      // Ignore storage failures
    }
  }, []);

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? 'true' : 'false');
        } catch {
          // Ignore storage failures
        }
      }
      return next;
    });
  };

  const activeId = resolveActiveTab(pathname);

  // Glide Soft Sage capsule cleanly between active sidebar destinations (Flip-style rect delta)
  useLayoutEffect(() => {
    const navEl = navRef.current;
    if (!navEl) return;
    const pillEl = navEl.querySelector<HTMLElement>('[data-active-pill="true"]');
    if (!pillEl) {
      prevActiveIdRef.current = activeId;
      prevPillBoxRef.current = null;
      return;
    }

    const navRect = navEl.getBoundingClientRect();
    const pillRect = pillEl.getBoundingClientRect();
    const nextBox = {
      left: pillRect.left - navRect.left,
      top: pillRect.top - navRect.top,
      width: pillRect.width,
      height: pillRect.height,
    };

    const prevBox = prevPillBoxRef.current;
    const prevId = prevActiveIdRef.current;

    if (
      prevBox &&
      prevId &&
      prevId !== activeId &&
      !shouldReduceMotion() &&
      nextBox.width > 0 &&
      nextBox.height > 0
    ) {
      gsap.fromTo(
        pillEl,
        {
          x: prevBox.left - nextBox.left,
          y: prevBox.top - nextBox.top,
          scaleX: prevBox.width / nextBox.width,
          scaleY: prevBox.height / nextBox.height,
          transformOrigin: 'top left',
        },
        {
          x: 0,
          y: 0,
          scaleX: 1,
          scaleY: 1,
          duration: CHOREOGRAPHY_TOKENS.durations.pillGlide / 1000,
          ease: CHOREOGRAPHY_TOKENS.eases.glide,
          clearProps: 'transform',
          overwrite: 'auto',
        },
      );
    }

    prevPillBoxRef.current = nextBox;
    prevActiveIdRef.current = activeId;
  }, [activeId, collapsed]);

  const items: WebSidebarNavItem[] = [
    {
      id: 'home',
      label: 'Home',
      icon: <Home size={18} strokeWidth={activeId === 'home' ? 2.1 : 1.75} aria-hidden="true" />,
      testID: 'sidebar-nav-home',
    },
    {
      id: 'activity',
      label: 'Activity',
      icon: (
        <Activity size={18} strokeWidth={activeId === 'activity' ? 2.1 : 1.75} aria-hidden="true" />
      ),
      testID: 'sidebar-nav-activity',
    },
    {
      id: 'wallet',
      label: 'Wallet',
      icon: (
        <Wallet size={18} strokeWidth={activeId === 'wallet' ? 2.1 : 1.75} aria-hidden="true" />
      ),
      testID: 'sidebar-nav-wallet',
    },
    {
      id: 'contacts',
      label: 'Contacts',
      icon: (
        <Users size={18} strokeWidth={activeId === 'contacts' ? 2.1 : 1.75} aria-hidden="true" />
      ),
      testID: 'sidebar-nav-contacts',
    },
  ];

  const syncSlot = (
    <div className="flex items-center gap-2 px-2 py-1 text-xs">
      <span
        className="w-2 h-2 rounded-full shrink-0"
        style={{ backgroundColor: '#2D6541' }}
        aria-hidden="true"
      />
      <span className="truncate opacity-80">{syncStatusLabel}</span>
    </div>
  );

  return (
    <WebSidebar
      items={items}
      activeId={activeId}
      collapsed={collapsed}
      onToggleCollapse={toggleCollapse}
      onOpenSearch={motionShell?.openQuickFinder}
      navRef={navRef}
      onSelect={(id) => {
        const href = ROUTE_BY_TAB[id];
        if (href && href !== pathname) {
          router.push(href);
        }
      }}
      onQuickAdd={() => openQuickAdd()}
      onOpenSettings={() => router.push('/settings')}
      syncStatusSlot={syncSlot}
    />
  );
};
