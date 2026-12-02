'use client';

import React, { useState } from 'react';
import { Moon, ShieldCheck, Sun } from 'lucide-react';
import { TactileSurface, useFinVaultTheme } from '@finvault/ui';
import { createClient } from '../../lib/supabase/client';

export default function LoginPage() {
  const { tokens, resolvedTheme, toggleTheme } = useFinVaultTheme();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });

      if (signInError) {
        setError(signInError.message);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to initialize Google authentication.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDemoSignIn = () => {
    document.cookie = 'finvault-demo=true; path=/; max-age=86400; SameSite=Lax';
    window.location.href = '/';
  };

  return (
    <div
      className="min-h-screen relative flex flex-col items-center justify-center p-6 overflow-hidden"
      style={{
        backgroundColor: tokens.canvas,
        color: tokens.inkPrimary,
      }}
    >
      {/* Subtle Upper Soft Sage Radial Wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[360px]"
        style={{
          background: `radial-gradient(ellipse 85% 70% at 50% 0%, ${tokens.heroWashStart} 0%, transparent 75%)`,
          opacity: resolvedTheme === 'dark' ? 0.65 : 0.9,
        }}
      />

      {/* Quiet Top-Right Light/Dark Toggle */}
      <div className="absolute top-5 right-5 z-10">
        <TactileSurface
          data-testid="login-theme-toggle"
          onClick={toggleTheme}
          aria-label="Switch color theme"
          className="w-10 h-10 rounded-full inline-flex items-center justify-center"
          style={{
            backgroundColor: tokens.card,
            border: `1px solid ${tokens.cardBorder}`,
            color: tokens.inkSecondary,
            boxShadow: tokens.ambientShadow,
          }}
        >
          {resolvedTheme === 'dark' ? (
            <Sun size={17} strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Moon size={17} strokeWidth={1.75} aria-hidden="true" />
          )}
        </TactileSurface>
      </div>

      {/* Minimalist Authentication Card */}
      <main className="relative z-10 w-full max-w-[380px] flex flex-col items-center text-center gap-8">
        {/* Centered 64px FinVault Leaf-Vault Emblem */}
        <div className="flex flex-col items-center gap-4">
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center"
            style={{
              backgroundColor: tokens.heroWashStart,
              border: `1px solid ${tokens.heroBorder}`,
              boxShadow: tokens.ambientShadow,
            }}
          >
            <svg width="34" height="34" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <path
                d="M7 25V14a9 9 0 0 1 18 0v11"
                stroke={tokens.accent}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path d="M5 25h22" stroke={tokens.accent} strokeWidth="2" strokeLinecap="round" />
              <path
                d="M16 21c0-4.8 2.4-8 5.8-9.5-1 4.3-2.9 7.1-5.8 9.5Z"
                fill={tokens.accent}
                fillOpacity="0.2"
                stroke={tokens.accent}
                strokeWidth="1.75"
                strokeLinejoin="round"
              />
              <path
                d="M16 21c-1.9-2.1-3.3-4.5-3.8-7.1 2.3.8 3.8 3 3.8 7.1Z"
                stroke={tokens.accent}
                strokeWidth="1.75"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          <div className="space-y-1.5">
            <h1
              className="text-[32px] leading-9 font-bold tracking-[-0.6px]"
              style={{ color: tokens.inkPrimary }}
            >
              FinVault
            </h1>
            <p className="text-sm font-medium" style={{ color: tokens.inkSecondary }}>
              Private personal finance, synced seamlessly.
            </p>
          </div>
        </div>

        {/* Auth Action Stack */}
        <div
          className="w-full rounded-3xl p-6 space-y-3"
          style={{
            backgroundColor: tokens.card,
            border: `1px solid ${tokens.cardBorder}`,
            boxShadow: tokens.ambientShadow,
          }}
        >
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl text-xs font-medium text-left"
              style={{
                backgroundColor: tokens.alertBg,
                color: tokens.alertInk,
                border: `1px solid ${tokens.alert}`,
              }}
            >
              {error}
            </div>
          )}

          {/* Tactile Ivory Continue with Google CTA */}
          <TactileSurface
            data-testid="google-signin-button"
            onClick={() => void handleGoogleSignIn()}
            disabled={isLoading}
            className="w-full h-12 rounded-[14px] px-4 inline-flex items-center justify-center gap-3 text-sm font-semibold focus-visible:outline-none"
            style={{
              backgroundColor: tokens.card,
              border: `1px solid ${tokens.cardBorder}`,
              color: tokens.inkPrimary,
              boxShadow: '0 4px 12px -4px rgba(24, 33, 28, 0.08)',
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3.01h3.88c2.27-2.09 3.58-5.17 3.58-8.84z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.96-1.07 7.94-2.9l-3.88-3.01c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.29V6.61H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1z"
              />
              <path
                fill="#EA4335"
                d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.25 2.69 1.28 6.61l4 3.1c.95-2.84 3.6-4.95 6.72-4.95z"
              />
            </svg>
            <span>{isLoading ? 'Redirecting to Google...' : 'Continue with Google'}</span>
          </TactileSurface>

          {/* Local Demo Entry */}
          <TactileSurface
            data-testid="demo-signin-button"
            onClick={handleDemoSignIn}
            className="w-full h-11 rounded-[14px] px-4 inline-flex items-center justify-center text-xs font-semibold focus-visible:outline-none"
            style={{
              backgroundColor: tokens.recessed,
              border: `1px solid ${tokens.cardBorder}`,
              color: tokens.inkSecondary,
            }}
          >
            Launch Local Cockpit Demo
          </TactileSurface>
        </div>

        {/* Quiet Trust Footer */}
        <footer
          className="inline-flex items-center gap-2 text-xs font-medium"
          style={{ color: tokens.inkQuiet }}
        >
          <ShieldCheck size={15} strokeWidth={1.75} style={{ color: tokens.accent }} aria-hidden="true" />
          <span>Offline-first SQLite • AES-256 encrypted vault</span>
        </footer>
      </main>
    </div>
  );
}
