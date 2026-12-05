'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Laptop, Plus, X } from 'lucide-react';
import {
  SegmentedEmiTrack,
  TactileSurface,
  formatCurrencyMinor,
  parseDecimalToMinor,
  useFinVaultTheme,
  usePrivacyMode,
} from '@finvault/ui';
import { animateStaggerGroups } from '../../lib/motion';
import { RollingCurrency } from '../motion/RollingCurrency';
import { createEmiAction, payEmiAction } from '../../lib/supabase/actions';
import { useFinVaultWorkspace, type SerializedEmi } from '../providers/FinVaultWebProvider';

export const WalletEmisTab: React.FC = () => {
  const router = useRouter();
  const { tokens } = useFinVaultTheme();
  const { isPrivacyMasked, privacyStyle } = usePrivacyMode();
  const { state, updateState, currencyCode, numberFormat, openQuickAdd } =
    useFinVaultWorkspace();

  const [showNewEmi, setShowNewEmi] = useState(false);
  const [title, setTitle] = useState('');
  const [principalStr, setPrincipalStr] = useState('24000');
  const [tenure, setTenure] = useState(6);
  const [bps, setBps] = useState(0);
  const [walletId, setWalletId] = useState(
    state.accounts.find((a) => a.type === 'ASSET' && !a.is_archived)?.id ?? ''
  );
  const [isSaving, setIsSaving] = useState(false);

  const fmt = (minor: bigint) =>
    formatCurrencyMinor(minor, { currencyCode, numberFormat, privacyMasked: isPrivacyMasked });

  const activeEmis = state.emis.filter((e) => e.status === 'active');
  const closedEmis = state.emis.filter((e) => e.status !== 'active');

  const monthlyOutflowMinor = activeEmis.reduce(
    (sum, e) => sum + BigInt(e.installment_minor),
    0n
  );
  const remainingPrincipalMinor = activeEmis.reduce((sum, e) => {
    const remCount = BigInt(Math.max(0, e.total_installments - e.paid_installments));
    return sum + remCount * BigInt(e.installment_minor);
  }, 0n);

  const handleForeclose = async (emi: SerializedEmi) => {
    const remCount = BigInt(Math.max(1, emi.total_installments - emi.paid_installments));
    const payoffMinor = remCount * BigInt(emi.installment_minor);
    const payWalletId =
      emi.account_id || state.accounts.find((a) => a.type === 'ASSET' && !a.is_archived)?.id || '';
    if (!payWalletId) return;

    const res = await payEmiAction({
      emi_id: emi.id,
      emi_title: emi.title,
      wallet_account_id: payWalletId,
      amount_minor: payoffMinor.toString(),
      foreclose: true,
    });
    if (!res.success) return;

    if (state.isDemoMode) {
      const nowIso = new Date().toISOString();
      updateState((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) =>
          a.id === payWalletId
            ? { ...a, balance_minor: (BigInt(a.balance_minor) - payoffMinor).toString(), updated_at: nowIso }
            : a
        ),
        emis: prev.emis.map((e) =>
          e.id === emi.id
            ? { ...e, paid_installments: e.total_installments, status: 'foreclosed', updated_at: nowIso }
            : e
        ),
        lastSyncedAt: nowIso,
      }));
    } else {
      router.refresh();
    }
  };

  const handleCreateEmi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setIsSaving(true);
    const principalMinor = parseDecimalToMinor(principalStr, 2);
    if (principalMinor <= 0n) {
      setIsSaving(false);
      return;
    }

    try {
      const res = await createEmiAction({
        title: title.trim(),
        principal_minor: principalMinor.toString(),
        total_installments: tenure,
        interest_rate_bps: bps,
        account_id: walletId || null,
      });
      if (!res.success) return;

      if (state.isDemoMode) {
        const nowIso = new Date().toISOString();
        updateState((prev) => ({
          ...prev,
          emis: [
            ...prev.emis,
            {
              id: res.id || `emi-${Date.now()}`,
              user_id: prev.userId,
              title: title.trim(),
              account_id: walletId || null,
              contact_id: null,
              principal_minor: principalMinor.toString(),
              installment_minor: res.installment_minor || principalMinor.toString(),
              interest_rate_bps: bps,
              total_installments: tenure,
              paid_installments: 0,
              billing_day: Number(state.asOfDate.slice(8, 10)),
              next_due_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
              status: 'active',
              version: '1',
              created_at: nowIso,
              updated_at: nowIso,
              deleted_at: null,
            },
          ],
          lastSyncedAt: nowIso,
        }));
      } else {
        router.refresh();
      }
      setShowNewEmi(false);
      setTitle('');
    } finally {
      setIsSaving(false);
    }
  };

  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return animateStaggerGroups(wrapRef.current);
  }, []);

  return (
    <div ref={wrapRef} className="space-y-6">
      {/* Group 1: EMI Summary Card */}
      <section
        aria-label="EMI Summary"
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
            Monthly EMI Outflow
          </span>
          <TactileSurface
            data-testid="wallet-new-emi-button"
            onClick={() => setShowNewEmi(true)}
            className="inline-flex items-center gap-1 rounded-full px-3.5 py-1 text-xs font-semibold"
            style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
          >
            <Plus size={13} strokeWidth={2} />
            <span>New EMI</span>
          </TactileSurface>
        </div>

        <p
          className="text-[36px] leading-10 font-extrabold tracking-[-0.6px] tabular-nums"
          style={{ ...privacyStyle, color: tokens.inkPrimary }}
        >
          <RollingCurrency
            valueMinor={monthlyOutflowMinor}
            currencyCode={currencyCode}
            numberFormat={numberFormat}
            privacyMasked={isPrivacyMasked}
          />
        </p>

        <p className="text-xs font-medium tabular-nums" style={{ ...privacyStyle, color: tokens.inkSecondary }}>
          Remaining Principal{' '}
          <RollingCurrency
            valueMinor={remainingPrincipalMinor}
            currencyCode={currencyCode}
            numberFormat={numberFormat}
            privacyMasked={isPrivacyMasked}
          />{' '}
          • {activeEmis.length} active
        </p>
      </section>

      {/* Group 2: Active EMI Cards */}
      <section className="space-y-4">
        {activeEmis.length === 0 ? (
          <div
            className="rounded-3xl p-6 text-center text-sm"
            style={{
              backgroundColor: tokens.card,
              border: `1px solid ${tokens.cardBorder}`,
              color: tokens.inkSecondary,
            }}
          >
            No active EMIs right now.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeEmis.map((emi) => {
              const remInstallments = emi.total_installments - emi.paid_installments;
              return (
                <div
                  key={emi.id}
                  data-testid={`emi-card-${emi.id}`}
                  data-motion-group="true"
                  className="rounded-3xl p-5 space-y-4"
                  style={{
                    backgroundColor: tokens.card,
                    border: `1px solid ${tokens.cardBorder}`,
                    boxShadow: tokens.ambientShadow,
                  }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: tokens.recessed, color: tokens.inkPrimary }}
                      >
                        <Laptop size={18} strokeWidth={1.75} />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold truncate" style={{ color: tokens.inkPrimary }}>
                          {emi.title}
                        </h3>
                        <p className="text-xs tabular-nums" style={{ color: tokens.inkSecondary }}>
                          {emi.paid_installments} of {emi.total_installments} paid · Next{' '}
                          {emi.next_due_date.slice(5)}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0 tabular-nums">
                      <div className="text-base font-bold" style={{ ...privacyStyle, color: tokens.inkPrimary }}>
                        {fmt(BigInt(emi.installment_minor))}
                      </div>
                      <div className="text-[11px]" style={{ color: tokens.inkSecondary }}>
                        {remInstallments} left
                      </div>
                    </div>
                  </div>

                  <SegmentedEmiTrack
                    totalInstallments={emi.total_installments}
                    paidInstallments={emi.paid_installments}
                  />

                  <div className="flex items-center gap-2 pt-1">
                    <TactileSurface
                      onClick={() =>
                        openQuickAdd({
                          mode: 'emi',
                          emiId: emi.id,
                          walletId: emi.account_id || walletId,
                          amountMinor: emi.installment_minor,
                        })
                      }
                      className="flex-1 h-9 rounded-xl text-xs font-semibold"
                      style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
                    >
                      Pay Now
                    </TactileSurface>

                    <TactileSurface
                      onClick={() => void handleForeclose(emi)}
                      className="flex-1 h-9 rounded-xl text-xs font-medium"
                      style={{
                        backgroundColor: tokens.recessed,
                        border: `1px solid ${tokens.cardBorder}`,
                        color: tokens.inkPrimary,
                      }}
                    >
                      Prepay / Foreclose
                    </TactileSurface>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {closedEmis.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-semibold px-1" style={{ color: tokens.inkSecondary }}>
              Completed / Foreclosed ({closedEmis.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {closedEmis.map((emi) => (
                <div
                  key={emi.id}
                  className="rounded-2xl p-4 flex items-center justify-between text-xs"
                  style={{
                    backgroundColor: tokens.recessed,
                    border: `1px solid ${tokens.cardBorder}`,
                    color: tokens.inkSecondary,
                  }}
                >
                  <span className="font-semibold" style={{ color: tokens.inkPrimary }}>
                    {emi.title}
                  </span>
                  <span className="capitalize">
                    {emi.status} · {emi.total_installments}/{emi.total_installments}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* New EMI Modal */}
      {showNewEmi && (
        <div
          className="!mt-0 fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(17, 21, 19, 0.45)', backdropFilter: 'blur(6px)' }}
          role="dialog"
          aria-modal="true"
          aria-label="New EMI Plan"
        >
          <form
            onSubmit={(e) => void handleCreateEmi(e)}
            className="w-full max-w-md rounded-3xl p-6 space-y-4"
            style={{ backgroundColor: tokens.card, border: `1px solid ${tokens.cardBorder}` }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold" style={{ color: tokens.inkPrimary }}>
                Create EMI Plan
              </h3>
              <button type="button" onClick={() => setShowNewEmi(false)} aria-label="Close">
                <X size={18} style={{ color: tokens.inkSecondary }} />
              </button>
            </div>

            <input
              type="text"
              required
              placeholder="Title (e.g. Appliance EMI)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl px-3.5 py-2.5 text-sm"
              style={{
                backgroundColor: tokens.recessed,
                border: `1px solid ${tokens.cardBorder}`,
                color: tokens.inkPrimary,
              }}
            />

            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="space-y-1">
                <span style={{ color: tokens.inkSecondary }}>Principal (₹)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={principalStr}
                  onChange={(e) => setPrincipalStr(e.target.value)}
                  className="w-full rounded-xl px-3 py-2 tabular-nums"
                  style={{
                    backgroundColor: tokens.recessed,
                    border: `1px solid ${tokens.cardBorder}`,
                    color: tokens.inkPrimary,
                  }}
                />
              </label>
              <label className="space-y-1">
                <span style={{ color: tokens.inkSecondary }}>Tenure (Months)</span>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={tenure}
                  onChange={(e) => setTenure(Number(e.target.value || 6))}
                  className="w-full rounded-xl px-3 py-2 tabular-nums"
                  style={{
                    backgroundColor: tokens.recessed,
                    border: `1px solid ${tokens.cardBorder}`,
                    color: tokens.inkPrimary,
                  }}
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="space-y-1">
                <span style={{ color: tokens.inkSecondary }}>Interest (bps)</span>
                <input
                  type="number"
                  min={0}
                  value={bps}
                  onChange={(e) => setBps(Number(e.target.value || 0))}
                  className="w-full rounded-xl px-3 py-2 tabular-nums"
                  style={{
                    backgroundColor: tokens.recessed,
                    border: `1px solid ${tokens.cardBorder}`,
                    color: tokens.inkPrimary,
                  }}
                />
              </label>
              <label className="space-y-1">
                <span style={{ color: tokens.inkSecondary }}>Linked Wallet</span>
                <select
                  value={walletId}
                  onChange={(e) => setWalletId(e.target.value)}
                  className="w-full rounded-xl px-3 py-2"
                  style={{
                    backgroundColor: tokens.recessed,
                    border: `1px solid ${tokens.cardBorder}`,
                    color: tokens.inkPrimary,
                  }}
                >
                  {state.accounts
                    .filter((a) => a.type === 'ASSET' && !a.is_archived)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                </select>
              </label>
            </div>

            <TactileSurface
              type="submit"
              disabled={isSaving}
              className="w-full h-11 rounded-[14px] text-sm font-semibold"
              style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
            >
              {isSaving ? 'Saving...' : 'Create EMI'}
            </TactileSurface>
          </form>
        </div>
      )}
    </div>
  );
};
