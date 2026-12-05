import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  calculateAccountLiquidity,
  calculateJarPriorityStates,
  calculateSafeToSpend,
  type AccountLiquiditySummary,
  type JarPriorityState,
  type SafeToSpendSummary,
} from '@finvault/sync-engine/liquidity';
import type { NumberFormatLocale } from '@finvault/ui/currency';
import {
  type FinVaultMobileRepository,
  type MobileWorkspaceSnapshot,
} from '../lib/db/v1-repository';
import { useFinVaultDatabase } from './DatabaseProvider';
import { useAuth } from './AuthProvider';
import { useSyncStatus } from './SyncProvider';
import { useMobileTheme } from './MobileThemeProvider';
import { useMobilePrivacy } from './MobilePrivacyProvider';
import type { MobileTabKey } from '../components/ui/FloatingFrostedDock';

export type QuickAddMode = 'expense' | 'income' | 'transfer' | 'people' | 'emi';

export interface QuickAddDraft {
  mode?: QuickAddMode;
  amountMinor?: string;
  walletId?: string;
  toWalletId?: string;
  categoryId?: string;
  description?: string;
  jarId?: string;
  tripId?: string;
  contactId?: string;
  iouId?: string;
  emiId?: string;
  isRefund?: boolean;
  peopleSubMode?: 'split' | 'lend' | 'borrow' | 'settle';
}

interface FinVaultMobileContextValue {
  snapshot: MobileWorkspaceSnapshot | null;
  loading: boolean;
  liquidity: Record<string, AccountLiquiditySummary>;
  jarStates: JarPriorityState[];
  safeToSpend: SafeToSpendSummary;
  activeTab: MobileTabKey;
  setActiveTab: (tab: MobileTabKey) => void;
  activityViewMode: 'feed' | 'stats';
  setActivityViewMode: (m: 'feed' | 'stats') => void;
  walletTabMode: 'accounts' | 'jars' | 'emis';
  setWalletTabMode: (m: 'accounts' | 'jars' | 'emis') => void;
  isQuickAddOpen: boolean;
  quickAddDraft: QuickAddDraft | null;
  openQuickAdd: (draft?: QuickAddDraft) => void;
  closeQuickAdd: () => void;
  isVaultOpen: boolean;
  openVault: () => void;
  closeVault: () => void;
  isSettingsOpen: boolean;
  openSettings: () => void;
  closeSettings: () => void;
  hasActiveOverlay: boolean;
  acquireOverlayDepth: () => () => void;
  refreshWorkspace: () => Promise<void>;
  mutateWorkspace: (fn: (repo: FinVaultMobileRepository, userId: string) => Promise<void>) => Promise<void>;
}

const FinVaultMobileContext = createContext<FinVaultMobileContextValue | null>(null);

export const FinVaultMobileProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { repository, isReady, isProvisioned } = useFinVaultDatabase();
  const { userId } = useAuth();
  const { notifyLocalMutation, dataRevision } = useSyncStatus();
  const { hydrateThemeMode } = useMobileTheme();
  const { setCurrencyPrefs, setPrivacyMasked } = useMobilePrivacy();

  const [snapshot, setSnapshot] = useState<MobileWorkspaceSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const hydratedPrefsRef = useRef<string | null>(null);

  const [activeTab, setActiveTab] = useState<MobileTabKey>('home');
  const [activityViewMode, setActivityViewMode] = useState<'feed' | 'stats'>('feed');
  const [walletTabMode, setWalletTabMode] = useState<'accounts' | 'jars' | 'emis'>('accounts');

  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [quickAddDraft, setQuickAddDraft] = useState<QuickAddDraft | null>(null);
  const [isVaultOpen, setIsVaultOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [overlayTokens] = useState(() => new Set<symbol>());
  const [extraOverlayCount, setExtraOverlayCount] = useState(0);

  const acquireOverlayDepth = useCallback(() => {
    const sym = Symbol('sheet');
    overlayTokens.add(sym);
    setExtraOverlayCount(overlayTokens.size);
    return () => {
      if (overlayTokens.delete(sym)) {
        setExtraOverlayCount(overlayTokens.size);
      }
    };
  }, [overlayTokens]);

  const hasActiveOverlay =
    isQuickAddOpen || isVaultOpen || isSettingsOpen || extraOverlayCount > 0;

  const refreshWorkspace = useCallback(async () => {
    if (!repository || !isReady || !isProvisioned) return;
    try {
      const data = await repository.loadSnapshot(userId);
      setSnapshot(data);

      if (hydratedPrefsRef.current !== userId) {
        hydratedPrefsRef.current = userId;
        hydrateThemeMode(data.userSettings.theme_mode || 'light');
        const fmt = data.userSettings.number_format;
        const safeFmt: NumberFormatLocale =
          fmt === 'en-US' || fmt === 'en-GB' || fmt === 'de-DE' ? fmt : 'en-IN';
        setCurrencyPrefs(data.userSettings.currency_code || 'INR', safeFmt);
        setPrivacyMasked(Boolean(data.userSettings.default_privacy_mode));
      }
    } finally {
      setLoading(false);
    }
  }, [repository, isReady, isProvisioned, userId, hydrateThemeMode, setCurrencyPrefs, setPrivacyMasked]);

  useEffect(() => {
    void refreshWorkspace();
  }, [refreshWorkspace, dataRevision]);

  const mutateWorkspace = useCallback(
    async (fn: (repo: FinVaultMobileRepository, uid: string) => Promise<void>) => {
      if (!repository) throw new Error('SQLite repository is not ready');
      await fn(repository, userId);
      await refreshWorkspace();
      await notifyLocalMutation();
    },
    [repository, userId, refreshWorkspace, notifyLocalMutation]
  );

  const derived = useMemo(() => {
    if (!snapshot) {
      return {
        liquidity: {} as Record<string, AccountLiquiditySummary>,
        jarStates: [] as JarPriorityState[],
        safeToSpend: {
          totalRealBalanceMinor: 0n,
          totalJarReservedMinor: 0n,
          totalJarActiveMinor: 0n,
          totalJarPausedMinor: 0n,
          totalCardBillReserveMinor: 0n,
          totalUpcomingDueMinor: 0n,
          netFreeMinor: 0n,
          safeToSpendMinor: 0n,
          ribbon: [],
          pausedSliceMinor: 0n,
        } satisfies SafeToSpendSummary,
      };
    }

    const liqRes = calculateAccountLiquidity({
      accounts: snapshot.accounts,
      allocations: snapshot.allocations,
      cardBillReserves: snapshot.cardBillReserves,
      recurringBills: snapshot.recurringBills,
      emis: snapshot.emis,
      asOfDate: snapshot.asOfDate,
      upcomingWindowDays: 14,
    });

    const jarStates = calculateJarPriorityStates({
      accounts: snapshot.accounts,
      jars: snapshot.jars,
      allocations: snapshot.allocations,
      cardBillReserves: snapshot.cardBillReserves,
    });

    const safeToSpend = calculateSafeToSpend({
      accounts: snapshot.accounts,
      jars: snapshot.jars,
      allocations: snapshot.allocations,
      cardBillReserves: snapshot.cardBillReserves,
      recurringBills: snapshot.recurringBills,
      emis: snapshot.emis,
      asOfDate: snapshot.asOfDate,
      upcomingWindowDays: 14,
    });

    return {
      liquidity: liqRes.byAccount,
      jarStates,
      safeToSpend,
    };
  }, [snapshot]);

  const openQuickAdd = useCallback((draft?: QuickAddDraft) => {
    setQuickAddDraft(draft ?? null);
    setIsQuickAddOpen(true);
  }, []);

  const closeQuickAdd = useCallback(() => {
    setIsQuickAddOpen(false);
    setQuickAddDraft(null);
  }, []);

  const value = useMemo<FinVaultMobileContextValue>(
    () => ({
      snapshot,
      loading,
      liquidity: derived.liquidity,
      jarStates: derived.jarStates,
      safeToSpend: derived.safeToSpend,
      activeTab,
      setActiveTab,
      activityViewMode,
      setActivityViewMode,
      walletTabMode,
      setWalletTabMode,
      isQuickAddOpen,
      quickAddDraft,
      openQuickAdd,
      closeQuickAdd,
      isVaultOpen,
      openVault: () => setIsVaultOpen(true),
      closeVault: () => setIsVaultOpen(false),
      isSettingsOpen,
      openSettings: () => setIsSettingsOpen(true),
      closeSettings: () => setIsSettingsOpen(false),
      hasActiveOverlay,
      acquireOverlayDepth,
      refreshWorkspace,
      mutateWorkspace,
    }),
    [
      snapshot,
      loading,
      derived,
      activeTab,
      activityViewMode,
      walletTabMode,
      isQuickAddOpen,
      quickAddDraft,
      openQuickAdd,
      closeQuickAdd,
      isVaultOpen,
      isSettingsOpen,
      hasActiveOverlay,
      acquireOverlayDepth,
      refreshWorkspace,
      mutateWorkspace,
    ]
  );

  return (
    <FinVaultMobileContext.Provider value={value}>
      {children}
    </FinVaultMobileContext.Provider>
  );
};

export function useFinVaultMobile(): FinVaultMobileContextValue {
  const ctx = useContext(FinVaultMobileContext);
  if (!ctx) {
    throw new Error('useFinVaultMobile must be used inside FinVaultMobileProvider');
  }
  return ctx;
}

export function useMobileOverlayDepth(open: boolean): void {
  const ctx = useContext(FinVaultMobileContext);
  const acquire = ctx?.acquireOverlayDepth;
  useEffect(() => {
    if (!open || !acquire) return;
    return acquire();
  }, [open, acquire]);
}
