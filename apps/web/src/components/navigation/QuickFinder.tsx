'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  ArrowLeftRight,
  CalendarClock,
  CreditCard,
  Home,
  PiggyBank,
  Plus,
  Search,
  Settings,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { formatCurrencyMinor, useFinVaultTheme, usePrivacyMode } from '@finvault/ui';
import { animateOverlayEnter } from '../../lib/motion';
import { useFinVaultWorkspace, type QuickAddMode } from '../providers/FinVaultWebProvider';
import { useMotionShell, useOverlayDepth } from '../providers/MotionShellProvider';

interface FinderEntry {
  id: string;
  group: 'Pages' | 'Quick Add' | 'Wallets' | 'Jars' | 'People & Trips';
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  run: () => void;
}

export const QuickFinder: React.FC = () => {
  const router = useRouter();
  const { tokens } = useFinVaultTheme();
  const { isPrivacyMasked } = usePrivacyMode();
  const { state, currencyCode, numberFormat, openQuickAdd } = useFinVaultWorkspace();
  const shell = useMotionShell();

  const isOpen = Boolean(shell?.isQuickFinderOpen);
  const closeFinder = shell?.closeQuickFinder ?? (() => {});
  useOverlayDepth(isOpen);

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      setSelectedIndex(0);
      return;
    }
    const cleanup = animateOverlayEnter(panelRef.current, backdropRef.current, { centered: true });
    const t = setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    return () => {
      clearTimeout(t);
      cleanup();
    };
  }, [isOpen]);

  const entries = useMemo<FinderEntry[]>(() => {
    const go = (href: string) => () => {
      closeFinder();
      router.push(href);
    };
    const launchQa = (mode: QuickAddMode) => () => {
      closeFinder();
      openQuickAdd({ mode });
    };

    const pageItems: FinderEntry[] = [
      {
        id: 'page-home',
        group: 'Pages',
        title: 'Home Cockpit',
        subtitle: 'Safe-to-Spend hero, monthly pulse, upcoming bills',
        icon: <Home size={15} strokeWidth={1.75} />,
        run: go('/'),
      },
      {
        id: 'page-activity',
        group: 'Pages',
        title: 'Activity & Stats',
        subtitle: 'Ledger timeline, editorial category stats, 6-month flow',
        icon: <Activity size={15} strokeWidth={1.75} />,
        run: go('/activity'),
      },
      {
        id: 'page-wallet',
        group: 'Pages',
        title: 'Wallet & Card Vault',
        subtitle: 'Accounts, encrypted cards, priority jars, EMI plans',
        icon: <Wallet size={15} strokeWidth={1.75} />,
        run: go('/wallet'),
      },
      {
        id: 'page-contacts',
        group: 'Pages',
        title: 'Contacts & Shared Trips',
        subtitle: 'IOU ledgers, shared trip buckets, settlements',
        icon: <Users size={15} strokeWidth={1.75} />,
        run: go('/contacts'),
      },
      {
        id: 'page-settings',
        group: 'Pages',
        title: 'Settings & Export Studio',
        subtitle: 'Theme, privacy defaults, backup & multi-format exports',
        icon: <Settings size={15} strokeWidth={1.75} />,
        run: go('/settings'),
      },
    ];

    const qaItems: FinderEntry[] = [
      {
        id: 'qa-expense',
        group: 'Quick Add',
        title: 'Record Expense',
        subtitle: 'Open Quick Add in Expense mode',
        icon: <Plus size={15} strokeWidth={1.75} />,
        run: launchQa('expense'),
      },
      {
        id: 'qa-income',
        group: 'Quick Add',
        title: 'Record Income',
        subtitle: 'Log salary, freelance, or cash inflow',
        icon: <Plus size={15} strokeWidth={1.75} />,
        run: launchQa('income'),
      },
      {
        id: 'qa-transfer',
        group: 'Quick Add',
        title: 'Transfer Between Accounts',
        subtitle: 'Move money safely across wallets',
        icon: <ArrowLeftRight size={15} strokeWidth={1.75} />,
        run: launchQa('transfer'),
      },
      {
        id: 'qa-people',
        group: 'Quick Add',
        title: 'Split / Lend / Borrow',
        subtitle: 'Post an IOU or trip split transaction',
        icon: <Users size={15} strokeWidth={1.75} />,
        run: launchQa('people'),
      },
      {
        id: 'qa-emi',
        group: 'Quick Add',
        title: 'Pay or Foreclose EMI',
        subtitle: 'Record monthly installment or prepay schedule',
        icon: <CalendarClock size={15} strokeWidth={1.75} />,
        run: launchQa('emi'),
      },
    ];

    const walletItems: FinderEntry[] = state.accounts
      .filter((a) => !a.is_archived && !a.name.toLowerCase().includes('clearing'))
      .filter((a) => a.type === 'ASSET' || a.type === 'LIABILITY')
      .map((acc) => ({
        id: `wallet-${acc.id}`,
        group: 'Wallets',
        title: acc.name,
        subtitle: `${acc.custom_label || acc.type} • ${formatCurrencyMinor(BigInt(acc.balance_minor), {
          currencyCode,
          numberFormat,
          privacyMasked: isPrivacyMasked,
        })}`,
        icon: <CreditCard size={15} strokeWidth={1.75} />,
        run: go('/wallet'),
      }));

    const jarItems: FinderEntry[] = state.jars.map((jar) => ({
      id: `jar-${jar.id}`,
      group: 'Jars',
      title: jar.name,
      subtitle: `Priority ${jar.priority_order ?? 1} • Target ${formatCurrencyMinor(BigInt(jar.target_amount_minor || '0'), {
        currencyCode,
        numberFormat,
        privacyMasked: isPrivacyMasked,
      })}`,
      icon: <PiggyBank size={15} strokeWidth={1.75} />,
      run: go('/wallet?tab=jars'),
    }));

    const contactItems: FinderEntry[] = state.contacts
      .filter((c) => !c.deleted_at)
      .map((c) => ({
        id: `contact-${c.id}`,
        group: 'People & Trips',
        title: c.name,
        subtitle: c.type === 'business' ? 'Merchant / Business' : 'Person contact',
        icon: <Users size={15} strokeWidth={1.75} />,
        run: go('/contacts'),
      }));

    const tripItems: FinderEntry[] = state.trips
      .filter((t) => t.status !== 'archived')
      .map((t) => ({
        id: `trip-${t.id}`,
        group: 'People & Trips',
        title: t.name,
        subtitle: t.status === 'settled' ? 'Settled trip bucket' : 'Active trip bucket',
        icon: <Users size={15} strokeWidth={1.75} />,
        run: go('/contacts'),
      }));

    return [...pageItems, ...qaItems, ...walletItems, ...jarItems, ...contactItems, ...tripItems];
  }, [state, currencyCode, numberFormat, isPrivacyMasked, closeFinder, openQuickAdd, router]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries.slice(0, 14);
    return entries.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.subtitle.toLowerCase().includes(q) ||
        e.group.toLowerCase().includes(q),
    );
  }, [entries, query]);

  useEffect(() => {
    if (selectedIndex >= filtered.length) {
      setSelectedIndex(0);
    }
  }, [filtered.length, selectedIndex]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeFinder();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0,
        );
      } else if (e.key === 'Enter' && filtered[selectedIndex]) {
        e.preventDefault();
        filtered[selectedIndex]!.run();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, filtered, selectedIndex, closeFinder]);

  if (!isOpen) return null;

  return (
    <div
      ref={backdropRef}
      data-testid="quick-finder-modal"
      role="dialog"
      aria-modal="true"
      aria-label="FinVault Quick Finder"
      onClick={(e) => {
        if (e.target === backdropRef.current) closeFinder();
      }}
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4"
      style={{
        backgroundColor: 'rgba(17, 21, 19, 0.44)',
        backdropFilter: 'blur(6px)',
      }}
    >
      <div
        ref={panelRef}
        className="w-full max-w-[560px] rounded-[24px] overflow-hidden"
        style={{
          backgroundColor: tokens.card,
          border: `1px solid ${tokens.cardBorder}`,
          boxShadow: tokens.ambientShadow,
        }}
      >
        {/* Search Input Header */}
        <div
          className="flex items-center gap-3 px-4 py-3.5"
          style={{ borderBottom: `1px solid ${tokens.divider}` }}
        >
          <Search size={17} strokeWidth={1.75} style={{ color: tokens.accent }} aria-hidden="true" />
          <input
            ref={inputRef}
            data-testid="quick-finder-input"
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Jump to pages, wallets, jars, contacts, or Quick Add..."
            aria-label="Search FinVault commands"
            className="flex-1 bg-transparent text-sm focus:outline-none"
            style={{ color: tokens.inkPrimary }}
          />
          <button
            type="button"
            onClick={closeFinder}
            data-testid="quick-finder-close"
            aria-label="Close Quick Finder"
            className="w-7 h-7 rounded-full inline-flex items-center justify-center"
            style={{ backgroundColor: tokens.recessed, color: tokens.inkSecondary }}
          >
            <X size={14} strokeWidth={1.75} />
          </button>
        </div>

        {/* Results List */}
        <div ref={listRef} className="max-h-[360px] overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs" style={{ color: tokens.inkSecondary }}>
              No matching pages, wallets, jars, or actions.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const active = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`quick-finder-item-${item.id}`}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={item.run}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors duration-100"
                  style={{
                    backgroundColor: active ? tokens.activeTabCapsule : 'transparent',
                    color: tokens.inkPrimary,
                  }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: active ? tokens.card : tokens.recessed,
                        color: active ? tokens.accent : tokens.inkSecondary,
                        border: `1px solid ${tokens.cardBorder}`,
                      }}
                    >
                      {item.icon}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate" style={{ color: tokens.inkPrimary }}>
                        {item.title}
                      </p>
                      <p className="text-xs truncate" style={{ color: tokens.inkSecondary }}>
                        {item.subtitle}
                      </p>
                    </div>
                  </div>
                  <span
                    className="text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0"
                    style={{
                      backgroundColor: tokens.recessed,
                      color: tokens.inkSecondary,
                    }}
                  >
                    {item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Keyboard Hint Footer */}
        <div
          className="flex items-center justify-between px-4 py-2 text-[11px]"
          style={{
            backgroundColor: tokens.recessed,
            borderTop: `1px solid ${tokens.divider}`,
            color: tokens.inkSecondary,
          }}
        >
          <span>Up/Down to navigate • Enter to open</span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  );
};
