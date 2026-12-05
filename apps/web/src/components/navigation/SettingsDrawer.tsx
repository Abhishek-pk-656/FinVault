'use client';

import React, { useEffect, useRef, useState } from 'react';
import { LogOut, ShieldCheck, X } from 'lucide-react';
import {
  SlidingSegmentedControl,
  SUPPORTED_CURRENCIES,
  TactileSurface,
  TactileSwitch,
  getEffectiveDuration,
  useFinVaultTheme,
  usePrefersReducedMotion,
  usePrivacyMode,
  type ThemeMode,
} from '@finvault/ui';
import { animateOverlayEnter } from '../../lib/motion';
import { useOverlayDepth } from '../providers/MotionShellProvider';
import { useFinVaultWorkspace } from '../providers/FinVaultWebProvider';
import { signOutAction, updateUserSettingsAction } from '../../lib/supabase/actions';

export const SettingsDrawer: React.FC = () => {
  const {
    state,
    updateState,
    isSettingsOpen,
    closeSettings,
    currencyCode,
    numberFormat,
  } = useFinVaultWorkspace();
  const { tokens, themeMode, setThemeMode } = useFinVaultTheme();
  const { isPrivacyMasked, setPrivacyMasked } = usePrivacyMode();
  const reduced = usePrefersReducedMotion();
  const duration = getEffectiveDuration('sheet', reduced);
  const [signingOut, setSigningOut] = useState(false);

  const backdropRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  useOverlayDepth(isSettingsOpen);

  useEffect(() => {
    if (!isSettingsOpen) return;
    return animateOverlayEnter(panelRef.current, backdropRef.current, { centered: true });
  }, [isSettingsOpen]);

  if (!isSettingsOpen) return null;

  const handleCurrencyChange = async (code: string) => {
    const match = SUPPORTED_CURRENCIES.find((c) => c.code === code);
    const nextFmt = match?.defaultNumberFormat ?? 'en-IN';
    updateState((prev) => ({
      ...prev,
      userSettings: {
        ...prev.userSettings,
        currency_code: code,
        number_format: nextFmt,
      },
    }));
    await updateUserSettingsAction({ currency_code: code, number_format: nextFmt });
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOutAction();
      document.cookie = 'finvault-demo=; path=/; max-age=0; SameSite=Lax';
      window.location.href = '/login';
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div
      ref={backdropRef}
      className="!mt-0 fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{
        backgroundColor: 'rgba(17, 21, 19, 0.45)',
        backdropFilter: 'blur(6px)',
        transitionProperty: 'opacity',
        transitionDuration: `${duration}ms`,
      }}
      role="dialog"
      aria-modal="true"
      aria-label="FinVault Preferences"
    >
      <div
        ref={panelRef}
        className="w-full max-w-md rounded-3xl p-6 space-y-5"
        style={{
          backgroundColor: tokens.card,
          border: `1px solid ${tokens.cardBorder}`,
          boxShadow: tokens.ambientShadow,
        }}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold" style={{ color: tokens.inkPrimary }}>
              Preferences
            </h2>
            <p className="text-xs" style={{ color: tokens.inkSecondary }}>
              {state.userEmail} {state.isDemoMode ? '• Local Demo' : ''}
            </p>
          </div>
          <TactileSurface
            onClick={closeSettings}
            aria-label="Close preferences"
            className="w-9 h-9 rounded-full inline-flex items-center justify-center"
            style={{ backgroundColor: tokens.recessed, color: tokens.inkPrimary }}
          >
            <X size={16} strokeWidth={1.75} />
          </TactileSurface>
        </div>

        {/* Theme Mode */}
        <div className="space-y-2">
          <span className="text-xs font-medium" style={{ color: tokens.inkSecondary }}>
            Appearance (Organic Paper / Warm Dark)
          </span>
          <SlidingSegmentedControl<ThemeMode>
            ariaLabel="Theme preference"
            value={themeMode}
            onChange={(m) => setThemeMode(m)}
            options={[
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
              { value: 'system', label: 'System' },
            ]}
          />
        </div>

        {/* Privacy Mode */}
        <div
          className="flex items-center justify-between rounded-2xl p-3.5"
          style={{ backgroundColor: tokens.recessed, border: `1px solid ${tokens.cardBorder}` }}
        >
          <div>
            <p className="text-sm font-medium" style={{ color: tokens.inkPrimary }}>
              Privacy Masking
            </p>
            <p className="text-xs" style={{ color: tokens.inkSecondary }}>
              Blur monetary figures globally across views
            </p>
          </div>
          <TactileSwitch
            ariaLabel="Toggle default privacy masking"
            checked={isPrivacyMasked}
            onCheckedChange={setPrivacyMasked}
          />
        </div>

        {/* Currency Selector */}
        <div className="space-y-2">
          <span className="text-xs font-medium" style={{ color: tokens.inkSecondary }}>
            Display Currency ({numberFormat})
          </span>
          <div className="grid grid-cols-3 gap-2">
            {SUPPORTED_CURRENCIES.map((c) => {
              const active = currencyCode === c.code;
              return (
                <TactileSurface
                  key={c.code}
                  onClick={() => void handleCurrencyChange(c.code)}
                  className="rounded-xl py-2 text-xs font-semibold tabular-nums"
                  style={{
                    backgroundColor: active ? tokens.activeTabCapsule : tokens.recessed,
                    border: `1px solid ${active ? tokens.heroBorder : tokens.cardBorder}`,
                    color: active ? tokens.accent : tokens.inkPrimary,
                  }}
                >
                  {c.symbol} {c.code}
                </TactileSurface>
              );
            })}
          </div>
        </div>

        {/* Trust & Sign Out */}
        <div
          className="pt-3 flex items-center justify-between border-t"
          style={{ borderColor: tokens.divider }}
        >
          <span className="inline-flex items-center gap-1.5 text-xs" style={{ color: tokens.inkSecondary }}>
            <ShieldCheck size={14} strokeWidth={1.75} style={{ color: tokens.accent }} />
            Double-entry verified
          </span>
          <TactileSurface
            onClick={() => void handleSignOut()}
            disabled={signingOut}
            className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
            style={{
              backgroundColor: tokens.alertBg,
              color: tokens.alertInk,
            }}
          >
            <LogOut size={14} strokeWidth={1.75} />
            <span>{signingOut ? 'Signing out...' : 'Sign Out'}</span>
          </TactileSurface>
        </div>
      </div>
    </div>
  );
};
