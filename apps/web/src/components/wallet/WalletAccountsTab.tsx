'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Banknote, Check, Plus, Wrench, X } from 'lucide-react';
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
import {
  fixAccountBalanceAction,
  upsertAccountAction,
} from '../../lib/supabase/actions';
import { useFinVaultWorkspace, type SerializedAccount } from '../providers/FinVaultWebProvider';

interface WalletAccountsTabProps {
  onOpenVault: () => void;
}

export const WalletAccountsTab: React.FC<WalletAccountsTabProps> = ({ onOpenVault }) => {
  const router = useRouter();
  const { tokens } = useFinVaultTheme();
  const { isPrivacyMasked, privacyStyle } = usePrivacyMode();
  const { state, updateState, liquidity, safeToSpend, currencyCode, numberFormat } =
    useFinVaultWorkspace();

  const [showAddAccount, setShowAddAccount] = useState(false);
  const [newName, setNewName] = useState('');
  const [newKind, setNewKind] = useState<'bank' | 'cash' | 'credit'>('bank');
  const [newCustomLabel, setNewCustomLabel] = useState('Primary');
  const [newBankSlug, setNewBankSlug] = useState('hdfc');
  const [newOpeningBalance, setNewOpeningBalance] = useState('0');
  const [newDueDay, setNewDueDay] = useState('5');
  const [isSavingAcc, setIsSavingAcc] = useState(false);

  // Account Detail / Fix Balance drawer
  const [detailAcc, setDetailAcc] = useState<SerializedAccount | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [reconcileInput, setReconcileInput] = useState('');
  const [isFixing, setIsFixing] = useState(false);

  const fmt = (minor: bigint) =>
    formatCurrencyMinor(minor, { currencyCode, numberFormat, privacyMasked: isPrivacyMasked });

  const bankAccounts = state.accounts.filter(
    (a) =>
      a.type === 'ASSET' &&
      !a.is_archived &&
      !a.name.toLowerCase().includes('clearing') &&
      !a.name.toLowerCase().includes('cash')
  );
  const cashAndCredit = state.accounts.filter(
    (a) =>
      !a.is_archived &&
      ((a.type === 'ASSET' && a.name.toLowerCase().includes('cash')) ||
        (a.type === 'LIABILITY' &&
          (a.custom_label?.toLowerCase().includes('credit') || a.name.toLowerCase().includes('card'))))
  );

  const cardDuesMinor = state.accounts
    .filter(
      (a) =>
        a.type === 'LIABILITY' &&
        (a.custom_label?.toLowerCase().includes('credit') || a.name.toLowerCase().includes('card'))
    )
    .reduce((sum, a) => sum + BigInt(a.balance_minor), 0n);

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
        updateState((prev) => ({
          ...prev,
          accounts: [
            ...prev.accounts,
            {
              id: res.id || `acc-${Date.now()}`,
              user_id: prev.userId,
              name: newName.trim(),
              type: accType,
              currency: 'INR',
              balance_minor: openingMinor.toString(),
              is_archived: false,
              custom_label:
                newCustomLabel.trim() || (newKind === 'credit' ? 'Credit Card' : 'Primary'),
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
    if (!detailAcc) return;
    setIsFixing(true);
    try {
      if (editLabel.trim() !== (detailAcc.custom_label ?? '')) {
        await upsertAccountAction({
          id: detailAcc.id,
          name: detailAcc.name,
          type: detailAcc.type,
          custom_label: editLabel.trim() || null,
          bank_slug: detailAcc.bank_slug ?? null,
        });
      }

      const targetMinor = parseDecimalToMinor(reconcileInput, 2);
      if (targetMinor.toString() !== detailAcc.balance_minor) {
        await fixAccountBalanceAction({
          account_id: detailAcc.id,
          account_type: detailAcc.type,
          current_balance_minor: detailAcc.balance_minor,
          target_balance_minor: targetMinor.toString(),
        });
      }

      if (state.isDemoMode) {
        const nowIso = new Date().toISOString();
        updateState((prev) => ({
          ...prev,
          accounts: prev.accounts.map((a) =>
            a.id === detailAcc.id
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
      setDetailAcc(null);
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

    return (
      <button
        key={acc.id}
        type="button"
        onClick={() => {
          setDetailAcc(acc);
          setEditLabel(acc.custom_label ?? '');
          const whole = bal / 100n;
          const frac = bal % 100n;
          setReconcileInput(
            frac === 0n ? whole.toString() : `${whole}.${frac.toString().padStart(2, '0')}`
          );
        }}
        className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:opacity-85 transition-opacity duration-150"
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

  return (
    <div className="space-y-6">
      {/* Group 1: Soft Sage Portfolio Summary */}
      <section
        aria-label="Total Liquid Summary"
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
          {fmt(safeToSpend.totalRealBalanceMinor)}
        </p>

        <div className="flex items-center gap-2 flex-wrap text-xs font-semibold tabular-nums">
          <span style={{ ...privacyStyle, color: tokens.accent }}>
            Free to Spend {fmt(safeToSpend.safeToSpendMinor)}
          </span>
          <span style={{ color: tokens.inkQuiet }}>•</span>
          <span style={{ ...privacyStyle, color: tokens.inkSecondary }}>
            Card Dues {fmt(cardDuesMinor)}
          </span>
        </div>
      </section>

      {/* Group 2: Uniform Account Rows */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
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

      {/* Group 3: Signature Card Vault Sleeve */}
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
                  className="w-full rounded-xl px-3 py-2 text-xs"
                  style={{
                    backgroundColor: tokens.recessed,
                    border: `1px solid ${tokens.cardBorder}`,
                    color: tokens.inkPrimary,
                  }}
                />
              </label>

              {newKind !== 'cash' && (
                <label className="space-y-1 text-xs">
                  <span style={{ color: tokens.inkSecondary }}>Bank Issuer</span>
                  <select
                    value={newBankSlug}
                    onChange={(e) => setNewBankSlug(e.target.value)}
                    className="w-full rounded-xl px-3 py-2 text-xs"
                    style={{
                      backgroundColor: tokens.recessed,
                      border: `1px solid ${tokens.cardBorder}`,
                      color: tokens.inkPrimary,
                    }}
                  >
                    {Object.values(BANK_METADATA).map((b) => (
                      <option key={b.slug} value={b.slug}>
                        {b.shortCode} Bank
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-xs">
                <span style={{ color: tokens.inkSecondary }}>
                  {newKind === 'credit' ? 'Current Due (₹)' : 'Opening Balance (₹)'}
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={newOpeningBalance}
                  onChange={(e) => setNewOpeningBalance(e.target.value)}
                  className="w-full rounded-xl px-3 py-2 text-xs tabular-nums"
                  style={{
                    backgroundColor: tokens.recessed,
                    border: `1px solid ${tokens.cardBorder}`,
                    color: tokens.inkPrimary,
                  }}
                />
              </label>
              {newKind === 'credit' && (
                <label className="space-y-1 text-xs">
                  <span style={{ color: tokens.inkSecondary }}>Due Day (1–31)</span>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={newDueDay}
                    onChange={(e) => setNewDueDay(e.target.value)}
                    className="w-full rounded-xl px-3 py-2 text-xs tabular-nums"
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

      {/* Account Detail & 1-Tap Fix Balance Reconciliation Drawer */}
      {detailAcc && (
        <div
          className="!mt-0 fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(17, 21, 19, 0.45)', backdropFilter: 'blur(6px)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Account Detail and Reconciliation"
        >
          <div
            className="w-full max-w-md rounded-3xl p-6 space-y-4"
            style={{ backgroundColor: tokens.card, border: `1px solid ${tokens.cardBorder}` }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <BankLogo bankSlug={detailAcc.bank_slug} size={28} />
                <h3 className="text-base font-semibold" style={{ color: tokens.inkPrimary }}>
                  {detailAcc.name}
                </h3>
              </div>
              <button type="button" onClick={() => setDetailAcc(null)} aria-label="Close detail">
                <X size={18} style={{ color: tokens.inkSecondary }} />
              </button>
            </div>

            <div
              className="rounded-2xl p-3.5 grid grid-cols-2 gap-3 text-xs tabular-nums"
              style={{ backgroundColor: tokens.recessed }}
            >
              <div>
                <span style={{ color: tokens.inkSecondary }}>Current Ledger</span>
                <div className="text-base font-bold mt-0.5" style={{ color: tokens.inkPrimary }}>
                  {fmt(BigInt(detailAcc.balance_minor))}
                </div>
              </div>
              <div>
                <span style={{ color: tokens.inkSecondary }}>Free to Spend</span>
                <div className="text-base font-bold mt-0.5" style={{ color: tokens.accent }}>
                  {fmt(liquidity[detailAcc.id]?.freeBalance ?? BigInt(detailAcc.balance_minor))}
                </div>
              </div>
            </div>

            <label className="block space-y-1 text-xs">
              <span style={{ color: tokens.inkSecondary }}>Custom Label Pill</span>
              <input
                type="text"
                value={editLabel}
                onChange={(e) => setEditLabel(e.target.value)}
                placeholder="Primary, Savings, Loans..."
                className="w-full rounded-xl px-3.5 py-2 text-sm"
                style={{
                  backgroundColor: tokens.recessed,
                  border: `1px solid ${tokens.cardBorder}`,
                  color: tokens.inkPrimary,
                }}
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="inline-flex items-center gap-1" style={{ color: tokens.inkSecondary }}>
                <Wrench size={12} /> Fix Balance (Actual Bank Statement Balance ₹)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={reconcileInput}
                onChange={(e) => setReconcileInput(e.target.value)}
                className="w-full rounded-xl px-3.5 py-2 text-sm font-semibold tabular-nums"
                style={{
                  backgroundColor: tokens.recessed,
                  border: `1px solid ${tokens.cardBorder}`,
                  color: tokens.inkPrimary,
                }}
              />
            </label>

            <TactileSurface
              onClick={() => void handleSaveDetailAndFixBalance()}
              disabled={isFixing}
              className="w-full h-11 rounded-[14px] text-sm font-semibold inline-flex items-center justify-center gap-1.5"
              style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
            >
              <Check size={15} />
              <span>{isFixing ? 'Reconciling...' : 'Save Label & Fix Balance'}</span>
            </TactileSurface>
          </div>
        </div>
      )}
    </div>
  );
};
