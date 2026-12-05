'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  ThemeProvider,
  PrivacyModeProvider,
  useFinVaultTheme,
  usePrivacyMode,
  type ThemeMode,
} from '@finvault/ui';
import {
  calculateAccountLiquidity,
  calculateJarPriorityStates,
  calculateSafeToSpend,
  type AccountLiquiditySummary,
  type JarPriorityState,
  type SafeToSpendSummary,
} from '@finvault/sync-engine/liquidity';
import type {
  SerializedV1CockpitState,
  SerializedAccount,
  SerializedSinkingFund,
  SerializedSinkingFundAllocation,
  SerializedCardBillReserve,
  SerializedIOURecord,
  SerializedContact,
  SerializedEmi,
  SerializedVaultSecret,
  SerializedTransaction,
} from '../../lib/money/serialization';
import { updateUserSettingsAction } from '../../lib/supabase/actions';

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
  isRefund?: boolean;
  recurringBillId?: string;
  emiId?: string;
  peopleSubMode?: 'split' | 'lend' | 'borrow' | 'settle';
  contactId?: string;
  iouId?: string;
}

interface WorkspaceContextValue {
  state: SerializedV1CockpitState;
  updateState: (updater: (prev: SerializedV1CockpitState) => SerializedV1CockpitState) => void;
  liquidity: Record<string, AccountLiquiditySummary>;
  jarStates: JarPriorityState[];
  safeToSpend: SafeToSpendSummary;
  currencyCode: string;
  numberFormat: 'en-IN' | 'en-US' | 'en-GB' | 'de-DE';
  isQuickAddOpen: boolean;
  quickAddDraft: QuickAddDraft | null;
  openQuickAdd: (draft?: QuickAddDraft) => void;
  closeQuickAdd: () => void;
  isSettingsOpen: boolean;
  openSettings: () => void;
  closeSettings: () => void;
  syncStatusLabel: string;
  setSyncStatusLabel: (label: string) => void;
}

const DEMO_STORAGE_KEY = 'finvault-demo-v1-state-v1';
const THEME_STORAGE_KEY = 'finvault-theme-mode';

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function computeDerivedMetrics(state: SerializedV1CockpitState) {
  const liquidityResult = calculateAccountLiquidity({
    accounts: state.accounts,
    allocations: state.allocations,
    cardBillReserves: state.cardBillReserves,
    recurringBills: state.recurringBills,
    emis: state.emis,
    asOfDate: state.asOfDate,
    upcomingWindowDays: 14,
  });

  const jarStates = calculateJarPriorityStates({
    accounts: state.accounts,
    jars: state.jars,
    allocations: state.allocations,
    cardBillReserves: state.cardBillReserves,
  });

  const safeToSpend = calculateSafeToSpend({
    accounts: state.accounts,
    jars: state.jars,
    allocations: state.allocations,
    cardBillReserves: state.cardBillReserves,
    recurringBills: state.recurringBills,
    emis: state.emis,
    asOfDate: state.asOfDate,
    upcomingWindowDays: 14,
  });

  return {
    liquidity: liquidityResult.byAccount,
    jarStates,
    safeToSpend,
  };
}

export const FinVaultWebProvider: React.FC<{
  initialState: SerializedV1CockpitState;
  children: React.ReactNode;
}> = ({ initialState, children }) => {
  const [state, setState] = useState<SerializedV1CockpitState>(initialState);
  const [themeMode, setThemeModeState] = useState<ThemeMode>(
    initialState.userSettings?.theme_mode ?? 'light'
  );
  const [privacyMasked, setPrivacyMaskedState] = useState<boolean>(
    Boolean(initialState.userSettings?.default_privacy_mode)
  );
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [quickAddDraft, setQuickAddDraft] = useState<QuickAddDraft | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [syncStatusLabel, setSyncStatusLabel] = useState(
    initialState.isDemoMode ? 'Synced • Local' : 'Synced'
  );

  // Sync server RSC refreshes cleanly when Supabase mode mutates data
  useEffect(() => {
    if (!initialState.isDemoMode) {
      setState(initialState);
    }
  }, [initialState]);

  // Restore saved local demo state & persisted theme preference
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY) as ThemeMode | null;
      if (savedTheme === 'light' || savedTheme === 'dark' || savedTheme === 'system') {
        setThemeModeState(savedTheme);
      }
      if (initialState.isDemoMode) {
        const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as SerializedV1CockpitState;
          if (parsed && Array.isArray(parsed.accounts) && parsed.accounts.length > 0) {
            setState(parsed);
          }
        }
      }
    } catch {
      // Ignore storage read errors cleanly
    }
  }, [initialState.isDemoMode]);

  const updateState = useCallback(
    (updater: (prev: SerializedV1CockpitState) => SerializedV1CockpitState) => {
      setState((prev) => {
        const next = updater(prev);
        if (typeof window !== 'undefined' && next.isDemoMode) {
          try {
            window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(next));
          } catch {
            // Ignore quota errors
          }
        }
        return next;
      });
    },
    []
  );

  const handleThemeChange = useCallback(
    (nextMode: ThemeMode) => {
      setThemeModeState(nextMode);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(THEME_STORAGE_KEY, nextMode);
        } catch {
          // Ignore storage error
        }
      }
      setState((prev) => ({
        ...prev,
        userSettings: { ...prev.userSettings, theme_mode: nextMode },
      }));
      void updateUserSettingsAction({ theme_mode: nextMode });
    },
    []
  );

  const handlePrivacyChange = useCallback((nextMasked: boolean) => {
    setPrivacyMaskedState(nextMasked);
    setState((prev) => ({
      ...prev,
      userSettings: { ...prev.userSettings, default_privacy_mode: nextMasked },
    }));
    void updateUserSettingsAction({ default_privacy_mode: nextMasked });
  }, []);

  const openQuickAdd = useCallback((draft?: QuickAddDraft) => {
    setQuickAddDraft(draft ?? null);
    setIsQuickAddOpen(true);
  }, []);

  const closeQuickAdd = useCallback(() => {
    setIsQuickAddOpen(false);
    setQuickAddDraft(null);
  }, []);

  const derived = useMemo(() => computeDerivedMetrics(state), [state]);

  const currencyCode = state.userSettings?.currency_code || 'INR';
  const rawFormat = state.userSettings?.number_format;
  const numberFormat: 'en-IN' | 'en-US' | 'en-GB' | 'de-DE' =
    rawFormat === 'en-US' || rawFormat === 'en-GB' || rawFormat === 'de-DE' ? rawFormat : 'en-IN';

  const contextValue = useMemo<WorkspaceContextValue>(
    () => ({
      state,
      updateState,
      liquidity: derived.liquidity,
      jarStates: derived.jarStates,
      safeToSpend: derived.safeToSpend,
      currencyCode,
      numberFormat,
      isQuickAddOpen,
      quickAddDraft,
      openQuickAdd,
      closeQuickAdd,
      isSettingsOpen,
      openSettings: () => setIsSettingsOpen(true),
      closeSettings: () => setIsSettingsOpen(false),
      syncStatusLabel,
      setSyncStatusLabel,
    }),
    [
      state,
      updateState,
      derived,
      currencyCode,
      numberFormat,
      isQuickAddOpen,
      quickAddDraft,
      openQuickAdd,
      closeQuickAdd,
      isSettingsOpen,
      syncStatusLabel,
    ]
  );

  return (
    <ThemeProvider controlledMode={themeMode} onModeChange={handleThemeChange}>
      <PrivacyModeProvider
        controlledMasked={privacyMasked}
        onMaskedChange={handlePrivacyChange}
      >
        <WorkspaceContext.Provider value={contextValue}>
          <MotionShellProvider>{children}</MotionShellProvider>
        </WorkspaceContext.Provider>
      </PrivacyModeProvider>
    </ThemeProvider>
  );
};

export function useFinVaultWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useFinVaultWorkspace must be used inside FinVaultWebProvider');
  }
  return ctx;
}

import { MotionShellProvider } from './MotionShellProvider';

export {
  useFinVaultTheme,
  usePrivacyMode,
  type SerializedAccount,
  type SerializedSinkingFund,
  type SerializedSinkingFundAllocation,
  type SerializedCardBillReserve,
  type SerializedIOURecord,
  type SerializedContact,
  type SerializedEmi,
  type SerializedVaultSecret,
  type SerializedTransaction,
};
