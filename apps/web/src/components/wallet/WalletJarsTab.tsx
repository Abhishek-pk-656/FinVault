'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, ArrowUpRight, PauseCircle, Plus, ShoppingBag, X } from 'lucide-react';
import {
  LiquidFillJar,
  SlidingSegmentedControl,
  TactileSurface,
  formatCurrencyMinor,
  parseDecimalToMinor,
  useFinVaultTheme,
  usePrivacyMode,
} from '@finvault/ui';
import type { JarPriorityState } from '@finvault/sync-engine/liquidity';
import type { JarType } from '@finvault/db-types';
import { animateStaggerGroups } from '../../lib/motion';
import { RollingCurrency } from '../motion/RollingCurrency';
import {
  createJarAction,
  reorderJarsAction,
  topUpJarAction,
  withdrawFromJarAction,
} from '../../lib/supabase/actions';
import { useFinVaultWorkspace } from '../providers/FinVaultWebProvider';

export const WalletJarsTab: React.FC = () => {
  const router = useRouter();
  const { tokens } = useFinVaultTheme();
  const { isPrivacyMasked, privacyStyle } = usePrivacyMode();
  const { state, updateState, jarStates, currencyCode, numberFormat, openQuickAdd } =
    useFinVaultWorkspace();

  const assetAccounts = state.accounts.filter(
    (a) => a.type === 'ASSET' && !a.is_archived && !a.name.toLowerCase().includes('clearing')
  );

  const [showNewJar, setShowNewJar] = useState(false);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<JarType>('goal');
  const [newTarget, setNewTarget] = useState('10000');
  const [newInitialAlloc, setNewInitialAlloc] = useState('0');
  const [newSourceAccId, setNewSourceAccId] = useState(assetAccounts[0]?.id ?? '');
  const [isSaving, setIsSaving] = useState(false);

  const [addFundsJarId, setAddFundsJarId] = useState<string | null>(null);
  const [addFundsAccId, setAddFundsAccId] = useState(assetAccounts[0]?.id ?? '');
  const [addFundsAmt, setAddFundsAmt] = useState('1000');

  const [detailJar, setDetailJar] = useState<JarPriorityState | null>(null);
  const [withdrawAmt, setWithdrawAmt] = useState('500');
  const [withdrawAccId, setWithdrawAccId] = useState(assetAccounts[0]?.id ?? '');
  const [isWithdrawing, setIsWithdrawing] = useState(false);

  const fmt = (minor: bigint) =>
    formatCurrencyMinor(minor, { currencyCode, numberFormat, privacyMasked: isPrivacyMasked });

  const totalActiveMinor = jarStates.reduce((s, j) => s + j.activeMinor, 0n);
  const totalPausedMinor = jarStates.reduce((s, j) => s + j.pausedMinor, 0n);

  const handleReorder = async (idx: number, delta: -1 | 1) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= jarStates.length) return;
    const ids = jarStates.map((j) => j.jarId);
    const swap = ids[targetIdx]!;
    ids[targetIdx] = ids[idx]!;
    ids[idx] = swap;

    await reorderJarsAction(ids);
    updateState((prev) => ({
      ...prev,
      jars: prev.jars.map((j) => ({
        ...j,
        priority_order: ids.indexOf(j.id) + 1,
      })),
    }));
    if (!state.isDemoMode) router.refresh();
  };

  const handleCreateJar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setIsSaving(true);
    const targetMinor = parseDecimalToMinor(newTarget, 2);
    const initMinor = parseDecimalToMinor(newInitialAlloc, 2);
    try {
      const res = await createJarAction({
        name: newName.trim(),
        jar_type: newType,
        target_amount_minor: (targetMinor > 0n ? targetMinor : 100000n).toString(),
        initial_allocation_minor: initMinor.toString(),
        source_account_id: newSourceAccId || null,
      });
      if (!res.success) return;

      if (state.isDemoMode) {
        const nowIso = new Date().toISOString();
        const jarId = res.id || `jar-${Date.now()}`;
        updateState((prev) => ({
          ...prev,
          jars: [
            ...prev.jars,
            {
              id: jarId,
              user_id: prev.userId,
              name: newName.trim(),
              target_amount_minor: (targetMinor > 0n ? targetMinor : 100000n).toString(),
              allocated_amount_minor: initMinor.toString(),
              target_date: null,
              currency: 'INR',
              is_completed: false,
              jar_type: newType,
              priority_order: prev.jars.length + 1,
              icon_name: 'piggy-bank',
              topped_up_minor: initMinor.toString(),
              spent_minor: '0',
              created_at: nowIso,
              updated_at: nowIso,
              version: '1',
            },
          ],
          allocations:
            initMinor > 0n && newSourceAccId
              ? [
                  ...prev.allocations,
                  {
                    id: `alloc-${Date.now()}`,
                    user_id: prev.userId,
                    jar_id: jarId,
                    account_id: newSourceAccId,
                    allocated_minor: initMinor.toString(),
                    version: '1',
                    created_at: nowIso,
                    updated_at: nowIso,
                    deleted_at: null,
                  },
                ]
              : prev.allocations,
          lastSyncedAt: nowIso,
        }));
      } else {
        router.refresh();
      }
      setShowNewJar(false);
      setNewName('');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddFunds = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addFundsJarId || !addFundsAccId) return;
    const addMinor = parseDecimalToMinor(addFundsAmt, 2);
    if (addMinor <= 0n) return;

    const res = await topUpJarAction({
      jar_id: addFundsJarId,
      account_id: addFundsAccId,
      amount_minor: addMinor.toString(),
    });
    if (!res.success) return;

    if (state.isDemoMode) {
      const nowIso = new Date().toISOString();
      updateState((prev) => {
        const hasAlloc = prev.allocations.some(
          (a) => a.jar_id === addFundsJarId && a.account_id === addFundsAccId && !a.deleted_at
        );
        return {
          ...prev,
          jars: prev.jars.map((j) =>
            j.id === addFundsJarId
              ? {
                  ...j,
                  allocated_amount_minor: (BigInt(j.allocated_amount_minor) + addMinor).toString(),
                  topped_up_minor: (BigInt(j.topped_up_minor) + addMinor).toString(),
                  updated_at: nowIso,
                }
              : j
          ),
          allocations: hasAlloc
            ? prev.allocations.map((a) =>
                a.jar_id === addFundsJarId && a.account_id === addFundsAccId
                  ? { ...a, allocated_minor: (BigInt(a.allocated_minor) + addMinor).toString() }
                  : a
              )
            : [
                ...prev.allocations,
                {
                  id: `alloc-${Date.now()}`,
                  user_id: prev.userId,
                  jar_id: addFundsJarId,
                  account_id: addFundsAccId,
                  allocated_minor: addMinor.toString(),
                  version: '1',
                  created_at: nowIso,
                  updated_at: nowIso,
                  deleted_at: null,
                },
              ],
          lastSyncedAt: nowIso,
        };
      });
    } else {
      router.refresh();
    }
    setAddFundsJarId(null);
  };

  const handleWithdrawToFree = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailJar || !withdrawAccId) return;
    const subMinor = parseDecimalToMinor(withdrawAmt, 2);
    if (subMinor <= 0n) return;
    setIsWithdrawing(true);
    try {
      const res = await withdrawFromJarAction({
        jar_id: detailJar.jarId,
        account_id: withdrawAccId,
        amount_minor: subMinor.toString(),
      });
      if (!res.success) return;

      if (state.isDemoMode) {
        const nowIso = new Date().toISOString();
        updateState((prev) => {
          let rem = subMinor;
          const allocations = prev.allocations.map((al) => {
            if (al.jar_id !== detailJar.jarId || al.deleted_at || rem <= 0n) return al;
            const cur = BigInt(al.allocated_minor);
            const take = cur > rem ? rem : cur;
            rem -= take;
            return { ...al, allocated_minor: (cur - take).toString(), updated_at: nowIso };
          });
          return {
            ...prev,
            jars: prev.jars.map((j) => {
              if (j.id !== detailJar.jarId) return j;
              const cur = BigInt(j.allocated_amount_minor);
              const next = cur > subMinor ? cur - subMinor : 0n;
              return { ...j, allocated_amount_minor: next.toString(), updated_at: nowIso };
            }),
            allocations,
            lastSyncedAt: nowIso,
          };
        });
      } else {
        router.refresh();
      }
      setDetailJar(null);
    } finally {
      setIsWithdrawing(false);
    }
  };

  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return animateStaggerGroups(wrapRef.current);
  }, []);

  return (
    <div ref={wrapRef} className="space-y-6">
      {/* Group 1: Jars Summary */}
      <section
        aria-label="Jars Summary"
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
            Total in Jars (Active)
          </span>
          <TactileSurface
            data-testid="wallet-new-jar-button"
            onClick={() => setShowNewJar(true)}
            className="inline-flex items-center gap-1 rounded-full px-3.5 py-1 text-xs font-semibold"
            style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
          >
            <Plus size={13} strokeWidth={2} />
            <span>New Jar</span>
          </TactileSurface>
        </div>

        <p
          className="text-[36px] leading-10 font-extrabold tracking-[-0.6px] tabular-nums"
          style={{ ...privacyStyle, color: tokens.inkPrimary }}
        >
          <RollingCurrency
            valueMinor={totalActiveMinor}
            currencyCode={currencyCode}
            numberFormat={numberFormat}
            privacyMasked={isPrivacyMasked}
          />
        </p>

        {totalPausedMinor > 0n && (
          <div
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium tabular-nums"
            style={{ backgroundColor: tokens.alertBg, color: tokens.alertInk }}
          >
            <PauseCircle size={13} strokeWidth={1.75} />
            <span>{fmt(totalPausedMinor)} temporarily paused from low wallet Free</span>
          </div>
        )}
      </section>

      {/* Group 2: Priority-Ordered Liquid-Fill Jar Cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {jarStates.map((js, idx) => {
          const raw = state.jars.find((j) => j.id === js.jarId);
          const targetMinor = BigInt(raw?.target_amount_minor ?? '0');

          return (
            <div
              key={js.jarId}
              data-testid={`jar-card-${js.jarId}`}
              data-motion-group="true"
              className="rounded-3xl p-5 flex flex-col justify-between gap-4"
              style={{
                backgroundColor: tokens.card,
                border: `1px solid ${js.pausedMinor > 0n ? tokens.alert : tokens.cardBorder}`,
                boxShadow: tokens.ambientShadow,
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setDetailJar(js)}
                  className="flex items-center gap-3.5 text-left min-w-0 flex-1"
                >
                  <LiquidFillJar
                    activeMinor={js.activeMinor}
                    pausedMinor={js.pausedMinor}
                    targetMinor={targetMinor}
                    jarType={raw?.jar_type ?? 'goal'}
                  />
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-semibold tabular-nums" style={{ color: tokens.inkQuiet }}>
                        #{idx + 1}
                      </span>
                      <span className="text-base font-semibold truncate" style={{ color: tokens.inkPrimary }}>
                        {raw?.name ?? js.name ?? 'Jar'}
                      </span>
                      {raw?.jar_type === 'rolling' && (
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                          style={{ backgroundColor: tokens.recessed, color: tokens.inkSecondary }}
                        >
                          Rolling
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold tabular-nums" style={{ ...privacyStyle, color: tokens.accent }}>
                      {fmt(js.activeMinor)} active
                      {targetMinor > 0n && (
                        <span className="font-normal text-xs" style={{ color: tokens.inkSecondary }}>
                          {' '}
                          / {fmt(targetMinor)}
                        </span>
                      )}
                    </div>
                    {js.pausedMinor > 0n && (
                      <div className="text-[11px] font-semibold tabular-nums" style={{ color: tokens.alertInk }}>
                        {fmt(js.pausedMinor)} paused
                      </div>
                    )}
                  </div>
                </button>

                {/* Priority Order Reorder Controls */}
                <div className="flex flex-col gap-1 shrink-0">
                  <TactileSurface
                    aria-label={`Move ${raw?.name || 'Jar'} up in priority`}
                    disabled={idx === 0}
                    onClick={() => void handleReorder(idx, -1)}
                    className="w-7 h-7 rounded-lg inline-flex items-center justify-center disabled:opacity-30"
                    style={{ backgroundColor: tokens.recessed, color: tokens.inkPrimary }}
                  >
                    <ArrowUp size={13} strokeWidth={2} />
                  </TactileSurface>
                  <TactileSurface
                    aria-label={`Move ${raw?.name || 'Jar'} down in priority`}
                    disabled={idx === jarStates.length - 1}
                    onClick={() => void handleReorder(idx, 1)}
                    className="w-7 h-7 rounded-lg inline-flex items-center justify-center disabled:opacity-30"
                    style={{ backgroundColor: tokens.recessed, color: tokens.inkPrimary }}
                  >
                    <ArrowDown size={13} strokeWidth={2} />
                  </TactileSurface>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t" style={{ borderColor: tokens.divider }}>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {js.allocations.map((al) => {
                    const acc = state.accounts.find((a) => a.id === al.accountId);
                    return (
                      <span
                        key={`${js.jarId}-${al.accountId}`}
                        className="rounded-full px-2.5 py-0.5 text-[11px] tabular-nums"
                        style={{
                          backgroundColor: al.pausedMinor > 0n ? tokens.alertBg : tokens.recessed,
                          color: al.pausedMinor > 0n ? tokens.alertInk : tokens.inkSecondary,
                        }}
                      >
                        {acc?.name ?? 'Wallet'}: {fmt(al.allocatedMinor)}
                      </span>
                    );
                  })}
                </div>

                <TactileSurface
                  onClick={() => setAddFundsJarId(js.jarId)}
                  className="rounded-full px-3 py-1 text-[11px] font-semibold"
                  style={{ backgroundColor: tokens.activeTabCapsule, color: tokens.accent }}
                >
                  + Add Funds
                </TactileSurface>
              </div>
            </div>
          );
        })}
      </section>

      {/* New Jar Modal */}
      {showNewJar && (
        <div
          className="!mt-0 fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(17, 21, 19, 0.45)', backdropFilter: 'blur(6px)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Create New Jar"
        >
          <form
            onSubmit={(e) => void handleCreateJar(e)}
            className="w-full max-w-md rounded-3xl p-6 space-y-4"
            style={{ backgroundColor: tokens.card, border: `1px solid ${tokens.cardBorder}` }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold" style={{ color: tokens.inkPrimary }}>
                Create Jar
              </h3>
              <button type="button" onClick={() => setShowNewJar(false)} aria-label="Close">
                <X size={18} style={{ color: tokens.inkSecondary }} />
              </button>
            </div>

            <SlidingSegmentedControl<JarType>
              ariaLabel="Jar Type"
              value={newType}
              onChange={setNewType}
              options={[
                { value: 'goal', label: 'Savings Goal' },
                { value: 'rolling', label: 'Rolling Envelope' },
              ]}
            />

            <input
              type="text"
              required
              placeholder="Jar name (e.g. Europe Trip, Health Reserve)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full rounded-xl px-3.5 py-2.5 text-sm"
              style={{
                backgroundColor: tokens.recessed,
                border: `1px solid ${tokens.cardBorder}`,
                color: tokens.inkPrimary,
              }}
            />

            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="space-y-1">
                <span style={{ color: tokens.inkSecondary }}>Target (₹)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={newTarget}
                  onChange={(e) => setNewTarget(e.target.value)}
                  className="w-full rounded-xl px-3 py-2 tabular-nums"
                  style={{
                    backgroundColor: tokens.recessed,
                    border: `1px solid ${tokens.cardBorder}`,
                    color: tokens.inkPrimary,
                  }}
                />
              </label>
              <label className="space-y-1">
                <span style={{ color: tokens.inkSecondary }}>Initial Allocate (₹)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={newInitialAlloc}
                  onChange={(e) => setNewInitialAlloc(e.target.value)}
                  className="w-full rounded-xl px-3 py-2 tabular-nums"
                  style={{
                    backgroundColor: tokens.recessed,
                    border: `1px solid ${tokens.cardBorder}`,
                    color: tokens.inkPrimary,
                  }}
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span style={{ color: tokens.inkSecondary }}>Store inside Wallet</span>
              <select
                value={newSourceAccId}
                onChange={(e) => setNewSourceAccId(e.target.value)}
                className="w-full rounded-xl px-3 py-2 text-xs"
                style={{
                  backgroundColor: tokens.recessed,
                  border: `1px solid ${tokens.cardBorder}`,
                  color: tokens.inkPrimary,
                }}
              >
                {assetAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>

            <TactileSurface
              type="submit"
              disabled={isSaving}
              className="w-full h-11 rounded-[14px] text-sm font-semibold"
              style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
            >
              {isSaving ? 'Creating...' : 'Create Jar'}
            </TactileSurface>
          </form>
        </div>
      )}

      {/* Add Funds Modal */}
      {addFundsJarId && (
        <div
          className="!mt-0 fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(17, 21, 19, 0.45)', backdropFilter: 'blur(6px)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Add Funds to Jar"
        >
          <form
            onSubmit={(e) => void handleAddFunds(e)}
            className="w-full max-w-sm rounded-3xl p-6 space-y-4"
            style={{ backgroundColor: tokens.card, border: `1px solid ${tokens.cardBorder}` }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold" style={{ color: tokens.inkPrimary }}>
                Tag Cash to Jar
              </h3>
              <button type="button" onClick={() => setAddFundsJarId(null)} aria-label="Close">
                <X size={18} style={{ color: tokens.inkSecondary }} />
              </button>
            </div>

            <label className="block space-y-1 text-xs">
              <span style={{ color: tokens.inkSecondary }}>From Wallet</span>
              <select
                value={addFundsAccId}
                onChange={(e) => setAddFundsAccId(e.target.value)}
                className="w-full rounded-xl px-3 py-2"
                style={{
                  backgroundColor: tokens.recessed,
                  border: `1px solid ${tokens.cardBorder}`,
                  color: tokens.inkPrimary,
                }}
              >
                {assetAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1 text-xs">
              <span style={{ color: tokens.inkSecondary }}>Amount to Tag (₹)</span>
              <input
                type="text"
                inputMode="decimal"
                value={addFundsAmt}
                onChange={(e) => setAddFundsAmt(e.target.value)}
                className="w-full rounded-xl px-3 py-2 text-sm font-semibold tabular-nums"
                style={{
                  backgroundColor: tokens.recessed,
                  border: `1px solid ${tokens.cardBorder}`,
                  color: tokens.inkPrimary,
                }}
              />
            </label>

            <TactileSurface
              type="submit"
              className="w-full h-11 rounded-[14px] text-sm font-semibold"
              style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
            >
              Confirm Allocation
            </TactileSurface>
          </form>
        </div>
      )}

      {/* Jar Detail Drawer (Saved / Topped Up / Total Spent / Remaining) */}
      {detailJar && (
        <div
          className="!mt-0 fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(17, 21, 19, 0.45)', backdropFilter: 'blur(6px)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Jar Breakdown Detail"
        >
          <div
            className="w-full max-w-md rounded-3xl p-6 space-y-4"
            style={{ backgroundColor: tokens.card, border: `1px solid ${tokens.cardBorder}` }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold" style={{ color: tokens.inkPrimary }}>
                {state.jars.find((j) => j.id === detailJar.jarId)?.name || 'Jar Detail'}
              </h3>
              <button type="button" onClick={() => setDetailJar(null)} aria-label="Close">
                <X size={18} style={{ color: tokens.inkSecondary }} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs tabular-nums">
              <div className="rounded-2xl p-3" style={{ backgroundColor: tokens.recessed }}>
                <span style={{ color: tokens.inkSecondary }}>Saved (Active)</span>
                <div className="text-base font-bold mt-0.5" style={{ color: tokens.accent }}>
                  {fmt(detailJar.activeMinor)}
                </div>
              </div>
              <div className="rounded-2xl p-3" style={{ backgroundColor: tokens.recessed }}>
                <span style={{ color: tokens.inkSecondary }}>Topped Up Total</span>
                <div className="text-base font-bold mt-0.5" style={{ color: tokens.inkPrimary }}>
                  {fmt(detailJar.toppedUpMinor)}
                </div>
              </div>
              <div className="rounded-2xl p-3" style={{ backgroundColor: tokens.recessed }}>
                <span style={{ color: tokens.inkSecondary }}>Total Spent</span>
                <div className="text-base font-bold mt-0.5" style={{ color: tokens.inkPrimary }}>
                  {fmt(detailJar.spentMinor)}
                </div>
              </div>
              <div className="rounded-2xl p-3" style={{ backgroundColor: tokens.recessed }}>
                <span style={{ color: tokens.inkSecondary }}>Paused / Remaining</span>
                <div
                  className="text-base font-bold mt-0.5"
                  style={{
                    color: detailJar.pausedMinor > 0n ? tokens.alertInk : tokens.inkPrimary,
                  }}
                >
                  {fmt(detailJar.pausedMinor)} / {fmt(detailJar.remainingActiveMinor)}
                </div>
              </div>
            </div>

            <TactileSurface
              onClick={() => {
                const jid = detailJar.jarId;
                setDetailJar(null);
                openQuickAdd({ mode: 'expense', jarId: jid });
              }}
              className="w-full h-11 rounded-[14px] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
            >
              <ShoppingBag size={14} />
              <span>Spend from Jar</span>
              <ArrowUpRight size={13} />
            </TactileSurface>

            <form
              onSubmit={(e) => void handleWithdrawToFree(e)}
              className="pt-3 space-y-2.5"
              style={{ borderTop: `1px solid ${tokens.divider}` }}
            >
              <span className="text-xs font-semibold block" style={{ color: tokens.inkSecondary }}>
                Withdraw to Free Cash
              </span>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={withdrawAccId}
                  onChange={(e) => setWithdrawAccId(e.target.value)}
                  className="rounded-xl px-2.5 py-2 text-xs"
                  style={{
                    backgroundColor: tokens.recessed,
                    border: `1px solid ${tokens.cardBorder}`,
                    color: tokens.inkPrimary,
                  }}
                >
                  {assetAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label="Withdraw amount"
                  value={withdrawAmt}
                  onChange={(e) => setWithdrawAmt(e.target.value)}
                  className="rounded-xl px-3 py-2 text-xs font-semibold tabular-nums"
                  style={{
                    backgroundColor: tokens.recessed,
                    border: `1px solid ${tokens.cardBorder}`,
                    color: tokens.inkPrimary,
                  }}
                />
              </div>
              <TactileSurface
                type="submit"
                disabled={isWithdrawing}
                className="w-full h-10 rounded-[14px] text-xs font-semibold"
                style={{
                  backgroundColor: tokens.recessed,
                  border: `1px solid ${tokens.cardBorder}`,
                  color: tokens.inkPrimary,
                }}
              >
                {isWithdrawing ? 'Releasing...' : 'Withdraw to Free'}
              </TactileSurface>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
