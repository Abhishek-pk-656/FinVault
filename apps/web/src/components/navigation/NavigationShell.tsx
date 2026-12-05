'use client';

import React, { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { useFinVaultTheme } from '@finvault/ui';
import {
  animatePageEnter,
  animateShellRecession,
  getRouteDirection,
} from '../../lib/motion';
import { useMotionShell } from '../providers/MotionShellProvider';
import { DesktopSidebar } from './DesktopSidebar';
import { MobileTabBar } from './MobileTabBar';
import { TopBar } from './TopBar';
import { SettingsDrawer } from './SettingsDrawer';
import { QuickAddOverlay } from '../quick-add/QuickAddOverlay';
import { QuickFinder } from './QuickFinder';

interface NavigationShellProps {
  children: React.ReactNode;
  userEmail?: string;
}

export const NavigationShell: React.FC<NavigationShellProps> = ({
  children,
  userEmail = 'user@finvault.local',
}) => {
  const pathname = usePathname() || '/';
  const { tokens } = useFinVaultTheme();
  const isLoginPage = pathname === '/login';
  const motionShell = useMotionShell();

  const shellSurfaceRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const lastPathRef = useRef<string | null>(null);

  // Directional page enter + stagger groups on real client route changes (StrictMode & Suspense hydration safe)
  useEffect(() => {
    if (isLoginPage) return;
    const prev = lastPathRef.current;
    if (!prev || prev === pathname) {
      lastPathRef.current = pathname;
      return;
    }
    const direction = getRouteDirection(prev, pathname);
    lastPathRef.current = pathname;
    return animatePageEnter(mainRef.current, direction);
  }, [pathname, isLoginPage]);

  // Subtle background shell recession whenever any overlay/drawer/finder is active
  const overlayCount = motionShell?.activeOverlayCount ?? 0;
  useEffect(() => {
    if (isLoginPage) return;
    animateShellRecession(shellSurfaceRef.current, overlayCount > 0);
  }, [overlayCount, isLoginPage]);

  if (isLoginPage) {
    return (
      <div
        className="min-h-screen"
        style={{ backgroundColor: tokens.canvas, color: tokens.inkPrimary }}
      >
        {children}
      </div>
    );
  }

  return (
    <div
      className="min-h-screen overflow-x-clip"
      style={{ backgroundColor: tokens.canvas, color: tokens.inkPrimary }}
    >
      <div
        ref={shellSurfaceRef}
        data-testid="shell-surface"
        className="min-h-screen flex origin-top"
        style={{ backgroundColor: tokens.canvas, color: tokens.inkPrimary }}
      >
        {/* Collapsible Desktop Sidebar (240px <-> 72px on >= md) */}
        <div className="hidden md:block shrink-0 z-30">
          <DesktopSidebar userEmail={userEmail} />
        </div>

        {/* Main Content Area */}
        <div className="flex-1 min-w-0 flex flex-col min-h-screen">
          <TopBar userEmail={userEmail} />
          <main
            ref={mainRef}
            key={pathname}
            className="flex-1 max-w-[1120px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-2 pb-[110px] md:pb-8"
          >
            {children}
          </main>
        </div>
      </div>

      {/* Mobile Floating Frosted Bottom Dock (< md, positioned outside recessed surface so fixed coords remain viewport-locked) */}
      <div className="md:hidden fixed bottom-3 inset-x-0 px-3 z-40 pointer-events-none">
        <div className="pointer-events-auto">
          <MobileTabBar />
        </div>
      </div>

      {/* Global Quick Add Full-Screen Overlay, Preferences Drawer & Cmd+K Finder */}
      <QuickAddOverlay />
      <SettingsDrawer />
      <QuickFinder />
    </div>
  );
};
