'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeftRight, Banknote, Check, ChevronRight, Plus, Wrench, X } from 'lucide-react';
import {
  AccountLabelPill,
  BANK_METADATA,
  BankLogo,
  CardVaultPocket,
  ProportionalLiquidityRibbon,
  TactileSurface,
  formatCurrencyMinor,
  parseDecimalToMinor,
  useFinVaultTheme,
  usePrivacyMode,
} from '@finvault/ui';
import type { AccountType } from '@finvault/db-types';
import { animateStaggerGroups } from '../../lib/motion';
import { RollingCurrency } from '../motion/RollingCurrency';
import {
  fixAccountBalanceAction,
  upsertAccountAction,
} from '../../lib/supabase/actions';
import { classifyTransaction } from '../../lib/export/exporters';
import { useFinVaultWorkspace, type SerializedAccount } from '../providers/FinVaultWebProvider';

interface WalletAccountsTabProps {
  onOpenVault: () => void;
}

function minorToDecimalInput(minor: bigint): string {
  const neg = minor < 0n;
  const abs = neg ? -minor : minor;
  const whole = abs / 100n;
  const frac = abs % 100n;
  const str = frac === 0n ? whole.toString() : `${whole}.${frac.toString().padStart(2, '0')}`;
  return neg ? `-${str}` : str;
}

export const WalletAccountsTab: React.FC<WalletAccountsTabProps> = ({ onOpenVault }) => {
  const router = useRouter();
  const { tokens } = useFinVaultTheme();
  const { isPrivacyMasked, privacyStyle } = usePrivacyMode();
  const { state, updateState, liquidity, safeToSpend, currencyCode, numberFormat, openQuickAdd } =
    useFinVaultWorkspace();

  const [showAddAccount, setShowAddAccount] = useState(false);
  const [newName, setNewName] = useState('');
  const [newKind, setNewKind] = useState<'bank' | 'cash' | 'credit'>('bank');
  const [newCustomLabel, setNewCustomLabel] = useState('Primary');
  const [newBankSlug, setNewBankSlug] = useState('hdfc');
  const [newOpeningBalance, setNewOpeningBalance] = useState('0');
  const [newDueDay, setNewDueDay] = useState('5');
  const [isSavingAcc, setIsSavingAcc] = useState(false);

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

  const [selectedAccId, setSelectedAccId] = useState<string>(liquidAccounts[0]?.id ?? '');
  const activeAcc =
    liquidAccounts.find((a) => a.id === selectedAccId) ?? liquidAccounts[0] ?? null;

  // Sync inspector inputs when switching selected account
  const [inspectorAccId, setInspectorAccId] = useState<string>('');
  const [editLabel, setEditLabel] = useState<string>(activeAcc?.custom_label ?? '');
  const [reconcileInput, setReconcileInput] = useState<string>(
    activeAcc ? minorToDecimalInput(BigInt(activeAcc.balance_minor)) : '0'
  );
  const [isFixing, setIsFixing] = useState(false);
  const [fixSavedFeedback, setFixSavedFeedback] = useState(false);

  const selectAccountForInspector = (acc: SerializedAccount) => {
    setSelectedAccId(acc.id);
    setInspectorAccId(acc.id);
    setEditLabel(acc.custom_label ?? '');
    setReconcileInput(minorToDecimalInput(BigInt(acc.balance_minor)));
    setFixSavedFeedback(false);
  };

  const inspectedAccount =
    liquidAccounts.find((a) => a.id === inspectorAccId) ?? activeAcc;

  const fmt = (minor: bigint) =>
    formatCurrencyMinor(minor, { currencyCode, numberFormat, privacyMasked: isPrivacyMasked });

  const bankAccounts = liquidAccounts.filter(
    (a) => a.type === 'ASSET' && !a.name.toLowerCase().includes('cash')
  );
  const cashAndCredit = liquidAccounts.filter(
    (a) =>
      (a.type === 'ASSET' && a.name.toLowerCase().includes('cash')) ||
      a.type === 'LIABILITY'
  );

  const cardDuesMinor = state.accounts
    .filter(
      (a) =>
        a.type === 'LIABILITY' &&
        (a.custom_label?.toLowerCase().includes('credit') || a.name.toLowerCase().includes('card'))
    )
    .reduce((sum, a) => sum + BigInt(a.balance_minor), 0n);

  const recentForInspected = useMemo(() => {
    if (!inspectedAccount) return [];
    return state.transactions
      .filter((tx) => {
        if (tx.is_deleted) return false;
        return (tx.entries ?? []).some((e) => e.account_id === inspectedAccount.id);
      })
      .slice(0, 4);
  }, [inspectedAccount, state.transactions]);

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setIsSavingAcc(true);
    const accType: AccountType = newKind === 'credit' ? 'LIABILITY' : 'ASSET';
    const openingMinor = parseDecimalToMinor(newOpeningBalance, 2);

    try {
      const res = await upsertAccountAction({
        name: newName.trim(),
        type: accType,
        custom_label: newCustomLabel.trim() || (newKind === 'credit' ? 'Credit Card' : 'Primary'),
        bank_slug: newKind === 'cash' ? null : newBankSlug,
        opening_balance_minor: openingMinor.toString(),
        due_day: newKind === 'credit' ? Number(newDueDay || 5) : null,
      });
      if (!res.success) return;

      if (state.isDemoMode) {
        const nowIso = new Date().toISOString();
        const newId = res.id || `acc-${Date.now()}`;
        updateState((prev) => ({
          ...prev,
          accounts: [
            ...prev.accounts,
            {
              id: newId,
              user_id: prev.userId,
              name: newName.trim(),
              type: accType,
              currency: currencyCode,
              balance_minor: openingMinor.toString(),
              is_archived: false,
              custom_label: newCustomLabel.trim() || null,
              bank_slug: newKind === 'cash' ? null : newBankSlug,
              credit_limit_minor: null,
              statement_day: null,
              due_day: newKind === 'credit' ? Number(newDueDay || 5) : null,
              display_order: prev.accounts.length + 1,
              created_at: nowIso,
              updated_at: nowIso,
              version: '1',
            },
          ],
          lastSyncedAt: nowIso,
        }));
      } else {
        router.refresh();
      }
      setShowAddAccount(false);
      setNewName('');
      setNewOpeningBalance('0');
    } finally {
      setIsSavingAcc(false);
    }
  };

  const handleSaveDetailAndFixBalance = async () => {
    if (!inspectedAccount) return;
    setIsFixing(true);
    setFixSavedFeedback(false);
    try {
      if (editLabel.trim() !== (inspectedAccount.custom_label ?? '')) {
        await upsertAccountAction({
          id: inspectedAccount.id,
          name: inspectedAccount.name,
          type: inspectedAccount.type,
          custom_label: editLabel.trim() || null,
          bank_slug: inspectedAccount.bank_slug ?? null,
        });
      }

      const targetMinor = parseDecimalToMinor(reconcileInput, 2);
      if (targetMinor.toString() !== inspectedAccount.balance_minor) {
        await fixAccountBalanceAction({
          account_id: inspectedAccount.id,
          account_type: inspectedAccount.type,
          current_balance_minor: inspectedAccount.balance_minor,
          target_balance_minor: targetMinor.toString(),
        });
      }

      if (state.isDemoMode) {
        const nowIso = new Date().toISOString();
        updateState((prev) => ({
          ...prev,
          accounts: prev.accounts.map((a) =>
            a.id === inspectedAccount.id
              ? {
                  ...a,
                  custom_label: editLabel.trim() || null,
                  balance_minor: targetMinor.toString(),
                  updated_at: nowIso,
                }
              : a
          ),
          lastSyncedAt: nowIso,
        }));
      } else {
        router.refresh();
      }
      setFixSavedFeedback(true);
    } finally {
      setIsFixing(false);
    }
  };

  const renderUniformAccountRow = (acc: SerializedAccount) => {
    const isCard = acc.type === 'LIABILITY';
    const isCash = acc.name.toLowerCase().includes('cash');
    const bal = BigInt(acc.balance_minor);
    const liq = liquidity[acc.id];
    const free = liq?.freeBalance ?? bal;
    const isNeg = !isCard && free < 0n;
    const isSelected = inspectedAccount?.id === acc.id;

    return (
      <button
        key={acc.id}
        type="button"
        onClick={() => selectAccountForInspector(acc)}
        className="w-full py-3.5 px-2 -mx-2 rounded-2xl flex items-center justify-between gap-3 text-left transition-colors duration-150"
        style={{
          backgroundColor: isSelected ? tokens.activeTabCapsule : 'transparent',
        }}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {isCash ? (
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
              style={{ backgroundColor: tokens.recessed, color: tokens.inkPrimary }}
            >
              <Banknote size={16} strokeWidth={1.75} />
            </div>
          ) : (
            <BankLogo bankSlug={acc.bank_slug} size={32} />
          )}

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-sm font-semibold truncate" style={{ color: tokens.inkPrimary }}>
                {acc.name}
              </span>
              {acc.custom_label && <AccountLabelPill label={acc.custom_label} />}
            </div>

            {!isCard && (
              <ProportionalLiquidityRibbon
                size="mini"
                freeMinor={free > 0n ? free : 0n}
                jarsMinor={liq?.jarReserved ?? 0n}
                cardReserveMinor={liq?.cardBillReserve ?? 0n}
                shortfallMinor={isNeg ? -free : 0n}
                className="max-w-[140px]"
              />
            )}
          </div>
        </div>

        <div className="text-right shrink-0 tabular-nums">
          <div className="text-sm font-bold" style={{ ...privacyStyle, color: tokens.inkPrimary }}>
            {isCard ? `${fmt(bal)} due` : fmt(bal)}
          </div>
          {isCard ? (
            <div className="text-[11px]" style={{ color: tokens.inkSecondary }}>
              {acc.due_day ? `Due day ${acc.due_day}` : 'Card statement'}
            </div>
          ) : (
            <div
              className="text-[11px] font-semibold"
              style={{ ...privacyStyle, color: isNeg ? tokens.alertInk : tokens.inkSecondary }}
            >
              Free {fmt(free)}
            </div>
          )}
        </div>
      </button>
    );
  };

  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return animateStaggerGroups(wrapRef.current);
  }, []);

  return (
    <div ref={wrapRef} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT 7 COLS: Portfolio Summary & Uniform Account Rows */}
      <div className="lg:col-span-7 space-y-6">
        <section
          aria-label="Total Liquid Summary"
          data-motion-group="true"
          className="rounded-3xl p-5 sm:p-6 space-y-2.5"
          style={{
            background: `linear-gradient(180deg, ${tokens.heroWashStart} 0%, ${tokens.heroWashEnd} 100%)`,
            border: `1px solid ${tokens.heroBorder}`,
            boxShadow: tokens.ambientShadow,
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold" style={{ color: tokens.inkSecondary }}>
              Total Liquid
            </span>
            <TactileSurface
              data-testid="wallet-add-account-button"
              onClick={() => setShowAddAccount(true)}
              className="inline-flex items-center gap-1 rounded-full px-3.5 py-1 text-xs font-semibold"
              style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
            >
              <Plus size={13} strokeWidth={2} />
              <span>Add Account</span>
            </TactileSurface>
          </div>

          <p
            className="text-[36px] leading-10 font-extrabold tracking-[-0.6px] tabular-nums"
            style={{ ...privacyStyle, color: tokens.inkPrimary }}
          >
            <RollingCurrency
              valueMinor={safeToSpend.totalRealBalanceMinor}
              currencyCode={currencyCode}
              numberFormat={numberFormat}
              privacyMasked={isPrivacyMasked}
            />
          </p>

          <div className="flex items-center gap-2 flex-wrap text-xs font-semibold tabular-nums">
            <span style={{ ...privacyStyle, color: tokens.accent }}>
              Free to Spend{' '}
              <RollingCurrency
                valueMinor={safeToSpend.safeToSpendMinor}
                currencyCode={currencyCode}
                numberFormat={numberFormat}
                privacyMasked={isPrivacyMasked}
              />
            </span>
            <span style={{ color: tokens.inkQuiet }}>•</span>
            <span style={{ ...privacyStyle, color: tokens.inkSecondary }}>
              Card Dues{' '}
              <RollingCurrency
                valueMinor={cardDuesMinor}
                currencyCode={currencyCode}
                numberFormat={numberFormat}
                privacyMasked={isPrivacyMasked}
              />
            </span>
          </div>
        </section>

        <section className="space-y-5" data-motion-group="true">
          <div className="space-y-2">
            <h2 className="text-xs font-semibold px-1" style={{ color: tokens.inkSecondary }}>
              Bank Accounts
            </h2>
            <div
              className="rounded-3xl px-4 py-1 divide-y"
              style={{
                backgroundColor: tokens.card,
                border: `1px solid ${tokens.cardBorder}`,
                boxShadow: tokens.ambientShadow,
              }}
            >
              {bankAccounts.map(renderUniformAccountRow)}
            </div>
          </div>

          <div className="space-y-2">
            <h2 className="text-xs font-semibold px-1" style={{ color: tokens.inkSecondary }}>
              Cash &amp; Credit Cards
            </h2>
            <div
              className="rounded-3xl px-4 py-1 divide-y"
              style={{
                backgroundColor: tokens.card,
                border: `1px solid ${tokens.cardBorder}`,
                boxShadow: tokens.ambientShadow,
              }}
            >
              {cashAndCredit.map(renderUniformAccountRow)}
            </div>
          </div>
        </section>
      </div>

      {/* RIGHT 5 COLS: Sticky Card Vault Sleeve & Inline Quick Account Inspector */}
      <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-6">
        <section aria-label="Secure Card Vault" className="space-y-2">
          <h2 className="text-xs font-semibold px-1" style={{ color: tokens.inkSecondary }}>
            Secure Card Vault
          </h2>
          <CardVaultPocket
            cards={state.vaultSecrets.map((s) => ({
              id: s.id,
              label: s.label,
              last4: s.last4,
            }))}
            onUnlock={onOpenVault}
            subtitle={`${state.vaultSecrets.length} cards stored • AES-256 encrypted`}
          />
        </section>

        {inspectedAccount && (
          <section
            aria-label="Quick Account Inspector"
            className="rounded-3xl p-5 space-y-4"
            style={{
              backgroundColor: tokens.card,
              border: `1px solid ${tokens.cardBorder}`,
              boxShadow: tokens.ambientShadow,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <BankLogo bankSlug={inspectedAccount.bank_slug} size={28} />
                <div className="min-w-0">
                  <h3
                    className="text-sm font-semibold truncate"
                    style={{ color: tokens.inkPrimary }}
                  >
                    {inspectedAccount.name}
                  </h3>
                  <p className="text-[11px]" style={{ color: tokens.inkSecondary }}>
                    Quick Account Inspector
                  </p>
                </div>
              </div>
              <TactileSurface
                onClick={() =>
                  openQuickAdd({
                    mode: 'transfer',
                    walletId: inspectedAccount.type === 'ASSET' ? inspectedAccount.id : undefined,
                    toWalletId:
                      inspectedAccount.type === 'LIABILITY' ? inspectedAccount.id : undefined,
                  })
                }
                className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold"
                style={{
                  backgroundColor: tokens.activeTabCapsule,
                  color: tokens.accent,
                }}
              >
                <ArrowLeftRight size={12} />
                <span>{inspectedAccount.type === 'LIABILITY' ? 'Pay Card' : 'Transfer'}</span>
              </TactileSurface>
            </div>

            <div
              className="rounded-2xl p-3 grid grid-cols-2 gap-3 text-xs tabular-nums"
              style={{ backgroundColor: tokens.recessed }}
            >
              <div>
                <span style={{ color: tokens.inkSecondary }}>Ledger Balance</span>
                <div className="text-sm font-bold mt-0.5" style={{ ...privacyStyle, color: tokens.inkPrimary }}>
                  {fmt(BigInt(inspectedAccount.balance_minor))}
                </div>
              </div>
              <div>
                <span style={{ color: tokens.inkSecondary }}>
                  {inspectedAccount.type === 'LIABILITY' ? 'Due Day' : 'Free to Spend'}
                </span>
                <div className="text-sm font-bold mt-0.5" style={{ ...privacyStyle, color: tokens.accent }}>
                  {inspectedAccount.type === 'LIABILITY'
                    ? `Day ${inspectedAccount.due_day ?? 5}`
                    : fmt(liquidity[inspectedAccount.id]?.freeBalance ?? BigInt(inspectedAccount.balance_minor))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1 text-xs">
                <span style={{ color: tokens.inkSecondary }}>Label Pill</span>
                <input
                  type="text"
                  value={editLabel}
                  onChange={(e) => setEditLabel(e.target.value)}
                  placeholder="Primary, Savings..."
                  className="w-full rounded-xl px-3 py-2 text-xs"
                  style={{
                    backgroundColor: tokens.recessed,
                    border: `1px solid ${tokens.cardBorder}`,
                    color: tokens.inkPrimary,
                  }}
                />
              </label>

              <label className="block space-y-1 text-xs">
                <span className="inline-flex items-center gap-1" style={{ color: tokens.inkSecondary }}>
                  <Wrench size={11} /> Fix Balance
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label="Fix account balance"
                  value={reconcileInput}
                  onChange={(e) => setReconcileInput(e.target.value)}
                  className="w-full rounded-xl px-3 py-2 text-xs font-semibold tabular-nums"
                  style={{
                    backgroundColor: tokens.recessed,
                    border: `1px solid ${tokens.cardBorder}`,
                    color: tokens.inkPrimary,
                  }}
                />
              </label>
            </div>

            <TactileSurface
              onClick={() => void handleSaveDetailAndFixBalance()}
              disabled={isFixing}
              className="w-full h-10 rounded-[14px] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
            >
              <Check size={14} />
              <span>
                {isFixing
                  ? 'Reconciling...'
                  : fixSavedFeedback
                    ? 'Saved & Reconciled'
                    : 'Save Label & Fix Balance'}
              </span>
            </TactileSurface>

            {/* Filtered Recent History for Selected Account */}
            <div className="pt-2 space-y-2" style={{ borderTop: `1px solid ${tokens.divider}` }}>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold" style={{ color: tokens.inkSecondary }}>
                  Recent in {inspectedAccount.name}
                </span>
                <Link
                  href={`/activity?account=${encodeURIComponent(inspectedAccount.id)}`}
                  className="inline-flex items-center gap-0.5 font-semibold"
                  style={{ color: tokens.accent }}
                >
                  <span>Full Feed</span>
                  <ChevronRight size={13} />
                </Link>
              </div>
              {recentForInspected.length === 0 ? (
                <p className="text-xs py-1" style={{ color: tokens.inkQuiet }}>
                  No recent transactions on this account.
                </p>
              ) : (
                <ul className="divide-y" style={{ borderColor: tokens.divider }}>
                  {recentForInspected.map((tx) => {
                    const info = classifyTransaction(tx, state);
                    return (
                      <li key={tx.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-medium truncate" style={{ color: tokens.inkPrimary }}>
                            {tx.description}
                          </div>
                          <div className="text-[11px] tabular-nums" style={{ color: tokens.inkQuiet }}>
                            {tx.transaction_date}
                          </div>
                        </div>
                        <span
                          className="font-semibold tabular-nums shrink-0"
                          style={{
                            ...privacyStyle,
                            color: info.kind === 'INCOME' ? tokens.accent : tokens.inkPrimary,
                          }}
                        >
                          {formatCurrencyMinor(
                            info.kind === 'EXPENSE' ? -info.amountMinor : info.amountMinor,
                            { currencyCode, numberFormat, showSign: true, privacyMasked: isPrivacyMasked }
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>
        )}
      </div>

      {/* Add Account Modal */}
      {showAddAccount && (
        <div
          className="!mt-0 fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(17, 21, 19, 0.45)', backdropFilter: 'blur(6px)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Add Wallet Account"
        >
          <form
            onSubmit={(e) => void handleAddAccount(e)}
            className="w-full max-w-md rounded-3xl p-6 space-y-4"
            style={{ backgroundColor: tokens.card, border: `1px solid ${tokens.cardBorder}` }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold" style={{ color: tokens.inkPrimary }}>
                Add Wallet or Card
              </h3>
              <button type="button" onClick={() => setShowAddAccount(false)} aria-label="Close">
                <X size={18} style={{ color: tokens.inkSecondary }} />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(['bank', 'cash', 'credit'] as const).map((k) => (
                <TactileSurface
                  key={k}
                  onClick={() => {
                    setNewKind(k);
                    setNewCustomLabel(
                      k === 'credit' ? 'Credit Card' : k === 'cash' ? 'Daily' : 'Primary'
                    );
                  }}
                  className="rounded-xl py-2 text-xs font-semibold capitalize"
                  style={{
                    backgroundColor: newKind === k ? tokens.activeTabCapsule : tokens.recessed,
                    color: newKind === k ? tokens.accent : tokens.inkSecondary,
                  }}
                >
                  {k === 'credit' ? 'Credit Card' : k}
                </TactileSurface>
              ))}
            </div>

            <input
              type="text"
              required
              placeholder="Account Name (e.g. Kotak 811)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full rounded-xl px-3.5 py-2.5 text-sm"
              style={{
                backgroundColor: tokens.recessed,
                border: `1px solid ${tokens.cardBorder}`,
                color: tokens.inkPrimary,
              }}
            />

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-xs">
                <span style={{ color: tokens.inkSecondary }}>Custom Label</span>
                <input
                  type="text"
                  placeholder="Primary, Savings, Daily..."
                  value={newCustomLabel}
                  onChange={(e) => setNewCustomLabel(e.target.value)}
                  className="w-full rounded-xl px-3 py-2 text-sm"
                  style={{
                    backgroundColor: tokens.recessed,
                    border: `1px solid ${tokens.cardBorder}`,
                    color: tokens.inkPrimary,
                  }}
                />
              </label>

              {newKind !== 'cash' && (
                <label className="space-y-1 text-xs">
                  <span style={{ color: tokens.inkSecondary }}>Bank</span>
                  <select
                    value={newBankSlug}
                    onChange={(e) => setNewBankSlug(e.target.value)}
                    className="w-full rounded-xl px-3 py-2 text-sm"
                    style={{
                      backgroundColor: tokens.recessed,
                      border: `1px solid ${tokens.cardBorder}`,
                      color: tokens.inkPrimary,
                    }}
                  >
                    {Object.entries(BANK_METADATA).map(([slug, meta]) => (
                      <option key={slug} value={slug}>
                        {meta.displayName}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-xs">
                <span style={{ color: tokens.inkSecondary }}>
                  {newKind === 'credit' ? 'Current Statement Due' : 'Opening Balance'}
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={newOpeningBalance}
                  onChange={(e) => setNewOpeningBalance(e.target.value)}
                  className="w-full rounded-xl px-3 py-2 text-sm tabular-nums"
                  style={{
                    backgroundColor: tokens.recessed,
                    border: `1px solid ${tokens.cardBorder}`,
                    color: tokens.inkPrimary,
                  }}
                />
              </label>
              {newKind === 'credit' && (
                <label className="space-y-1 text-xs">
                  <span style={{ color: tokens.inkSecondary }}>Due Day (1–28)</span>
                  <input
                    type="number"
                    min={1}
                    max={28}
                    value={newDueDay}
                    onChange={(e) => setNewDueDay(e.target.value)}
                    className="w-full rounded-xl px-3 py-2 text-sm tabular-nums"
                    style={{
                      backgroundColor: tokens.recessed,
                      border: `1px solid ${tokens.cardBorder}`,
                      color: tokens.inkPrimary,
                    }}
                  />
                </label>
              )}
            </div>

            <TactileSurface
              type="submit"
              disabled={isSavingAcc}
              className="w-full h-11 rounded-[14px] text-sm font-semibold"
              style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
            >
              {isSavingAcc ? 'Saving...' : 'Create Account'}
            </TactileSurface>
          </form>
        </div>
      )}
    </div>
  );
};
