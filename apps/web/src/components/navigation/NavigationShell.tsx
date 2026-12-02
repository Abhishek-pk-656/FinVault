'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { useFinVaultTheme } from '@finvault/ui';
import { DesktopSidebar } from './DesktopSidebar';
import { MobileTabBar } from './MobileTabBar';
import { TopBar } from './TopBar';
import { SettingsDrawer } from './SettingsDrawer';
import { QuickAddOverlay } from '../quick-add/QuickAddOverlay';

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
      className="min-h-screen flex"
      style={{ backgroundColor: tokens.canvas, color: tokens.inkPrimary }}
    >
      {/* Desktop Sidebar (240px fixed on >= md) */}
      <div className="hidden md:block shrink-0 z-30">
        <DesktopSidebar userEmail={userEmail} />
      </div>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <TopBar userEmail={userEmail} />
        <main className="flex-1 max-w-[1120px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-2 pb-[110px] md:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Floating Frosted Bottom Dock (< md) */}
      <div className="md:hidden fixed bottom-3 inset-x-0 px-3 z-40 pointer-events-none">
        <div className="pointer-events-auto">
          <MobileTabBar />
        </div>
      </div>

      {/* Global Quick Add Full-Screen Overlay & Preferences Drawer */}
      <QuickAddOverlay />
      <SettingsDrawer />
    </div>
  );
};
