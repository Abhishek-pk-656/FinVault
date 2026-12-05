'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Briefcase,
  HeartPulse,
  Home,
  Laptop,
  LayoutGrid,
  Plane,
  Receipt,
  RotateCcw,
  Search,
  ShoppingBag,
  ShoppingBasket,
  Tag,
  TrainFront,
  Utensils,
  X,
} from 'lucide-react';
import {
  TactileSurface,
  formatCurrencyMinor,
  useFinVaultTheme,
  usePrivacyMode,
} from '@finvault/ui';
import { classifyTransaction } from '../../lib/export/exporters';
import { RollingCurrency } from '../motion/RollingCurrency';
import {
  useFinVaultWorkspace,
  type SerializedTransaction,
} from '../providers/FinVaultWebProvider';
import { TransactionDetailPanel } from './TransactionDetailPanel';

interface ActivityFeedTabProps {
  monthKey: string; // 'YYYY-MM'
  scopeAllMonths: boolean;
  onToggleScopeAll: (all: boolean) => void;
  accountFilter: string;
  onAccountFilterChange: (id: string) => void;
  categoryFilter: string;
  onCategoryFilterChange: (id: string) => void;
  typeFilter: 'all' | 'expense' | 'income' | 'transfer' | 'refund';
  onTypeFilterChange: (t: 'all' | 'expense' | 'income' | 'transfer' | 'refund') => void;
}

const CategoryBadgeIcon: React.FC<{ iconName?: string | null; kind: string }> = ({
  iconName,
  kind,
}) => {
  if (kind === 'TRANSFER') return <ArrowLeftRight size={16} strokeWidth={1.75} />;
  switch (iconName) {
    case 'utensils':
      return <Utensils size={16} strokeWidth={1.75} />;
    case 'shopping-basket':
      return <ShoppingBasket size={16} strokeWidth={1.75} />;
    case 'train-front':
      return <TrainFront size={16} strokeWidth={1.75} />;
    case 'plane':
      return <Plane size={16} strokeWidth={1.75} />;
    case 'receipt':
      return <Receipt size={16} strokeWidth={1.75} />;
    case 'shopping-bag':
      return <ShoppingBag size={16} strokeWidth={1.75} />;
    case 'heart-pulse':
      return <HeartPulse size={16} strokeWidth={1.75} />;
    case 'home':
      return <Home size={16} strokeWidth={1.75} />;
    case 'briefcase':
      return <Briefcase size={16} strokeWidth={1.75} />;
    case 'laptop':
      return <Laptop size={16} strokeWidth={1.75} />;
    case 'rotate-ccw':
      return <RotateCcw size={16} strokeWidth={1.75} />;
    case 'layout-grid':
      return <LayoutGrid size={16} strokeWidth={1.75} />;
    default:
      return <Tag size={16} strokeWidth={1.75} />;
  }
};

function formatDayHeading(dateIso: string, todayIso: string): string {
  if (dateIso === todayIso) return 'Today';
  const todayMs = new Date(`${todayIso}T00:00:00.000Z`).getTime();
  const yesterdayIso = new Date(todayMs - 86400000).toISOString().slice(0, 10);
  if (dateIso === yesterdayIso) return 'Yesterday';
  try {
    return new Date(`${dateIso}T00:00:00.000Z`).toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
  } catch {
    return dateIso;
  }
}

export const ActivityFeedTab: React.FC<ActivityFeedTabProps> = ({
  monthKey,
  scopeAllMonths,
  onToggleScopeAll,
  accountFilter,
  onAccountFilterChange,
  categoryFilter,
  onCategoryFilterChange,
  typeFilter,
  onTypeFilterChange,
}) => {
  const { tokens } = useFinVaultTheme();
  const { isPrivacyMasked, privacyStyle } = usePrivacyMode();
  const { state, currencyCode, numberFormat } = useFinVaultWorkspace();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTxId, setSelectedTxId] = useState<string>('');
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  const fmt = (minor: bigint, showSign = false) =>
    formatCurrencyMinor(minor, {
      currencyCode,
      numberFormat,
      showSign,
      privacyMasked: isPrivacyMasked,
    });

  const catMap = useMemo(
    () => new Map(state.categories.map((c) => [c.id, c])),
    [state.categories]
  );

  const liquidAccounts = useMemo(
    () =>
      state.accounts.filter(
        (a) =>
          !a.is_archived &&
          (a.type === 'ASSET' || a.type === 'LIABILITY') &&
          !a.name.toLowerCase().includes('clearing')
      ),
    [state.accounts]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.transactions
      .filter((tx) => {
        if (tx.is_deleted) return false;
        if (!scopeAllMonths && tx.transaction_date.slice(0, 7) !== monthKey) return false;
        if (categoryFilter && tx.category_id !== categoryFilter) return false;
        if (accountFilter) {
          const hasAcc = (tx.entries ?? []).some((e) => e.account_id === accountFilter);
          if (!hasAcc) return false;
        }
        const info = classifyTransaction(tx, state);
        if (typeFilter === 'expense' && info.kind !== 'EXPENSE') return false;
        if (typeFilter === 'income' && info.kind !== 'INCOME') return false;
        if (typeFilter === 'transfer' && info.kind !== 'TRANSFER') return false;
        if (typeFilter === 'refund' && !tx.is_refund) return false;

        if (q) {
          const catName = tx.category_id ? catMap.get(tx.category_id)?.name ?? '' : '';
          const hay = `${tx.description} ${tx.notes ?? ''} ${catName} ${info.walletName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (a.transaction_date < b.transaction_date ? 1 : a.transaction_date > b.transaction_date ? -1 : 0));
  }, [
    state,
    scopeAllMonths,
    monthKey,
    categoryFilter,
    accountFilter,
    typeFilter,
    searchQuery,
    catMap,
  ]);

  const subtotal = useMemo(() => {
    let inflow = 0n;
    let outflow = 0n;
    for (const tx of filtered) {
      const info = classifyTransaction(tx, state);
      if (info.kind === 'INCOME') inflow += info.amountMinor;
      if (info.kind === 'EXPENSE') outflow += info.amountMinor;
    }
    return { count: filtered.length, inflow, outflow, net: inflow - outflow };
  }, [filtered, state]);

  const dayGroups = useMemo(() => {
    const groups: Array<{ dateIso: string; items: SerializedTransaction[] }> = [];
    const byDate = new Map<string, SerializedTransaction[]>();
    for (const tx of filtered) {
      const arr = byDate.get(tx.transaction_date) ?? [];
      arr.push(tx);
      byDate.set(tx.transaction_date, arr);
    }
    for (const [dateIso, items] of byDate.entries()) {
      groups.push({ dateIso, items });
    }
    return groups;
  }, [filtered]);

  const selectedTx =
    filtered.find((t) => t.id === selectedTxId) ?? filtered[0] ?? null;

  const activeCategoryObj = categoryFilter ? catMap.get(categoryFilter) : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT 8 COLS: Search, Filters, Subtotal & Day-Grouped Stream */}
      <div className="lg:col-span-8 space-y-4">
        {/* Search & Filter Toolbar */}
        <section
          aria-label="Feed Filters"
          className="rounded-3xl p-4 space-y-3"
          style={{
            backgroundColor: tokens.card,
            border: `1px solid ${tokens.cardBorder}`,
            boxShadow: tokens.ambientShadow,
          }}
        >
          <div
            className="rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5"
            style={{
              backgroundColor: tokens.recessed,
              border: `1px solid ${tokens.cardBorder}`,
            }}
          >
            <Search size={15} strokeWidth={1.75} style={{ color: tokens.inkSecondary }} />
            <input
              type="search"
              aria-label="Search transactions"
              placeholder="Search merchant, description, or #tags..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-transparent text-sm focus:outline-none"
              style={{ color: tokens.inkPrimary }}
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery('')}
              >
                <X size={14} style={{ color: tokens.inkSecondary }} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <TactileSurface
              onClick={() => onToggleScopeAll(!scopeAllMonths)}
              className="rounded-full px-3 py-1 text-xs font-semibold"
              style={{
                backgroundColor: !scopeAllMonths ? tokens.activeTabCapsule : tokens.recessed,
                border: `1px solid ${!scopeAllMonths ? tokens.heroBorder : tokens.cardBorder}`,
                color: !scopeAllMonths ? tokens.accent : tokens.inkSecondary,
              }}
            >
              {scopeAllMonths ? 'All Dates' : 'This Month'}
            </TactileSurface>

            <select
              aria-label="Filter by account"
              value={accountFilter}
              onChange={(e) => onAccountFilterChange(e.target.value)}
              className="rounded-full px-3 py-1 text-xs font-medium focus:outline-none"
              style={{
                backgroundColor: accountFilter ? tokens.activeTabCapsule : tokens.recessed,
                border: `1px solid ${accountFilter ? tokens.heroBorder : tokens.cardBorder}`,
                color: tokens.inkPrimary,
              }}
            >
              <option value="">All Accounts</option>
              {liquidAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => onCategoryFilterChange(e.target.value)}
              className="rounded-full px-3 py-1 text-xs font-medium focus:outline-none"
              style={{
                backgroundColor: categoryFilter ? tokens.activeTabCapsule : tokens.recessed,
                border: `1px solid ${categoryFilter ? tokens.heroBorder : tokens.cardBorder}`,
                color: tokens.inkPrimary,
              }}
            >
              <option value="">All Categories</option>
              {state.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by type"
              value={typeFilter}
              onChange={(e) =>
                onTypeFilterChange(
                  e.target.value as 'all' | 'expense' | 'income' | 'transfer' | 'refund'
                )
              }
              className="rounded-full px-3 py-1 text-xs font-medium focus:outline-none"
              style={{
                backgroundColor: typeFilter !== 'all' ? tokens.activeTabCapsule : tokens.recessed,
                border: `1px solid ${typeFilter !== 'all' ? tokens.heroBorder : tokens.cardBorder}`,
                color: tokens.inkPrimary,
              }}
            >
              <option value="all">All Types</option>
              <option value="expense">Expenses</option>
              <option value="income">Income</option>
              <option value="transfer">Transfers</option>
              <option value="refund">Refunds</option>
            </select>

            {activeCategoryObj && (
              <TactileSurface
                onClick={() => onCategoryFilterChange('')}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
                style={{
                  backgroundColor: tokens.activeTabCapsule,
                  color: tokens.accent,
                }}
              >
                <span>{activeCategoryObj.name}</span>
                <X size={11} />
              </TactileSurface>
            )}
          </div>
        </section>

        {/* Live BigInt Subtotal Strip */}
        <section
          aria-label="Filtered Subtotal"
          className="rounded-2xl px-4 py-2.5 flex items-center justify-between flex-wrap gap-2 text-xs tabular-nums"
          style={{
            background: `linear-gradient(180deg, ${tokens.heroWashStart} 0%, ${tokens.heroWashEnd} 100%)`,
            border: `1px solid ${tokens.heroBorder}`,
          }}
        >
          <span className="font-semibold" style={{ color: tokens.inkPrimary }}>
            {subtotal.count} {subtotal.count === 1 ? 'transaction' : 'transactions'}
          </span>
          <div className="flex items-center gap-3 flex-wrap">
            <span style={{ ...privacyStyle, color: tokens.accent }}>
              In{' '}
              <RollingCurrency
                valueMinor={subtotal.inflow}
                currencyCode={currencyCode}
                numberFormat={numberFormat}
                showSign
                privacyMasked={isPrivacyMasked}
              />
            </span>
            <span style={{ color: tokens.inkQuiet }}>•</span>
            <span style={{ ...privacyStyle, color: tokens.inkPrimary }}>
              Out{' '}
              <RollingCurrency
                valueMinor={-subtotal.outflow}
                currencyCode={currencyCode}
                numberFormat={numberFormat}
                showSign
                privacyMasked={isPrivacyMasked}
              />
            </span>
            <span style={{ color: tokens.inkQuiet }}>•</span>
            <span className="font-bold" style={{ ...privacyStyle, color: tokens.inkPrimary }}>
              Net{' '}
              <RollingCurrency
                valueMinor={subtotal.net}
                currencyCode={currencyCode}
                numberFormat={numberFormat}
                showSign
                privacyMasked={isPrivacyMasked}
              />
            </span>
          </div>
        </section>

        {/* Chronological Day-Grouped Stream */}
        {dayGroups.length === 0 ? (
          <div
            className="rounded-3xl p-8 text-center space-y-2"
            style={{
              backgroundColor: tokens.card,
              border: `1px solid ${tokens.cardBorder}`,
            }}
          >
            <p className="text-sm font-semibold" style={{ color: tokens.inkPrimary }}>
              No matching transactions
            </p>
            <p className="text-xs" style={{ color: tokens.inkSecondary }}>
              Try switching to All Dates or clearing category and search filters.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {dayGroups.map((group) => (
              <div key={group.dateIso} className="space-y-1.5">
                <h2
                  className="text-xs font-semibold px-1"
                  style={{ color: tokens.inkSecondary }}
                >
                  {formatDayHeading(group.dateIso, state.asOfDate)}
                </h2>
                <div
                  className="rounded-3xl px-4 py-1 divide-y"
                  style={{
                    backgroundColor: tokens.card,
                    border: `1px solid ${tokens.cardBorder}`,
                    boxShadow: tokens.ambientShadow,
                  }}
                >
                  {group.items.map((tx) => {
                    const info = classifyTransaction(tx, state);
                    const cat = tx.category_id ? catMap.get(tx.category_id) : undefined;
                    const isSelected = selectedTx?.id === tx.id;
                    const amtFormatted = fmt(
                      info.kind === 'EXPENSE' ? -info.amountMinor : info.amountMinor,
                      info.kind !== 'TRANSFER'
                    );

                    return (
                      <button
                        key={tx.id}
                        type="button"
                        onClick={() => {
                          setSelectedTxId(tx.id);
                          setMobileDetailOpen(true);
                        }}
                        className="w-full py-3 px-2 -mx-2 rounded-2xl flex items-center justify-between gap-3 text-left transition-colors duration-150"
                        style={{
                          backgroundColor: isSelected ? tokens.activeTabCapsule : 'transparent',
                        }}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div
                            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: tokens.recessed,
                              color: info.kind === 'INCOME' ? tokens.accent : tokens.inkPrimary,
                            }}
                          >
                            <CategoryBadgeIcon iconName={cat?.icon_name} kind={info.kind} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div
                              className="text-sm font-medium truncate"
                              style={{ color: tokens.inkPrimary }}
                            >
                              {tx.description}
                            </div>
                            <div
                              className="text-[11px] truncate"
                              style={{ color: tokens.inkSecondary }}
                            >
                              {info.walletName}
                              {cat ? ` · ${cat.name}` : ''}
                              {tx.is_refund ? ' · Refund' : ''}
                            </div>
                          </div>
                        </div>

                        <span
                          className="text-sm font-semibold tabular-nums shrink-0"
                          style={{
                            ...privacyStyle,
                            color: info.kind === 'INCOME' ? tokens.accent : tokens.inkPrimary,
                          }}
                        >
                          {amtFormatted}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* RIGHT 4 COLS (Desktop Sticky Detail Panel) */}
      <div className="hidden lg:block lg:col-span-4 lg:sticky lg:top-6">
        <TransactionDetailPanel transaction={selectedTx} />
      </div>

      {/* Mobile Detail Modal */}
      {mobileDetailOpen && selectedTx && (
        <div
          className="!mt-0 fixed inset-0 z-50 lg:hidden flex items-end sm:items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(17, 21, 19, 0.45)', backdropFilter: 'blur(6px)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Transaction Detail"
        >
          <div className="w-full max-w-md">
            <TransactionDetailPanel
              transaction={selectedTx}
              onDeselectMobile={() => setMobileDetailOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
};
