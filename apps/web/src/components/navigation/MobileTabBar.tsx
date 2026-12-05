'use client';

import React, { useLayoutEffect, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Activity, Home, Users, Wallet } from 'lucide-react';
import { FloatingFrostedDock, type DockNavItem } from '@finvault/ui';
import { CHOREOGRAPHY_TOKENS } from '@finvault/ui/motion';
import { gsap, shouldReduceMotion } from '../../lib/motion';
import { useFinVaultWorkspace } from '../providers/FinVaultWebProvider';

const ROUTE_BY_TAB: Record<string, string> = {
  home: '/',
  activity: '/activity',
  wallet: '/wallet',
  contacts: '/contacts',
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
  return 'home';
}

export const MobileTabBar: React.FC = () => {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const { openQuickAdd } = useFinVaultWorkspace();

  const dockWrapRef = useRef<HTMLDivElement>(null);
  const prevActiveIdRef = useRef<string | null>(null);
  const prevPillBoxRef = useRef<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);

  const activeId = resolveActiveTab(pathname);

  useLayoutEffect(() => {
    const wrapEl = dockWrapRef.current;
    if (!wrapEl) return;
    const pillEl = wrapEl.querySelector<HTMLElement>('[data-dock-pill="true"]');
    if (!pillEl) {
      prevActiveIdRef.current = activeId;
      prevPillBoxRef.current = null;
      return;
    }

    const wrapRect = wrapEl.getBoundingClientRect();
    const pillRect = pillEl.getBoundingClientRect();
    const nextBox = {
      left: pillRect.left - wrapRect.left,
      top: pillRect.top - wrapRect.top,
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
  }, [activeId]);

  const items: DockNavItem[] = [
    {
      id: 'home',
      label: 'Home',
      icon: <Home size={18} strokeWidth={activeId === 'home' ? 2.2 : 1.75} aria-hidden="true" />,
      testID: 'dock-nav-home',
    },
    {
      id: 'activity',
      label: 'Activity',
      icon: (
        <Activity size={18} strokeWidth={activeId === 'activity' ? 2.2 : 1.75} aria-hidden="true" />
      ),
      testID: 'dock-nav-activity',
    },
    {
      id: 'wallet',
      label: 'Wallet',
      icon: (
        <Wallet size={18} strokeWidth={activeId === 'wallet' ? 2.2 : 1.75} aria-hidden="true" />
      ),
      testID: 'dock-nav-wallet',
    },
    {
      id: 'contacts',
      label: 'Contacts',
      icon: (
        <Users size={18} strokeWidth={activeId === 'contacts' ? 2.2 : 1.75} aria-hidden="true" />
      ),
      testID: 'dock-nav-contacts',
    },
  ];

  return (
    <div
      ref={dockWrapRef}
      className="md:hidden fixed bottom-4 left-3 right-3 z-40 pointer-events-auto"
    >
      <FloatingFrostedDock
        items={items}
        activeId={activeId}
        onSelect={(id) => {
          const href = ROUTE_BY_TAB[id];
          if (href && href !== pathname) {
            router.push(href);
          }
        }}
        onQuickAdd={() => openQuickAdd()}
      />
    </div>
  );
};
