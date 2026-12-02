'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Luggage,
  PiggyBank,
  Plus,
} from 'lucide-react';
import {
  SlidingSegmentedControl,
  TactileSurface,
  formatCurrencyMinor,
  useFinVaultTheme,
  usePrivacyMode,
} from '@finvault/ui';
import { simplifyGroupDebts } from '@finvault/sync-engine/splits';
import { classifyTransaction } from '../../lib/export/exporters';
import type { SerializedTrip } from '../../lib/money/serialization';
import { useFinVaultWorkspace } from '../providers/FinVaultWebProvider';

interface TripBucketSpaceProps {
  trip: SerializedTrip;
  onBackMobile?: () => void;
}

export const TripBucketSpace: React.FC<TripBucketSpaceProps> = ({ trip, onBackMobile }) => {
  const { tokens } = useFinVaultTheme();
  const { isPrivacyMasked, privacyStyle } = usePrivacyMode();
  const { state, updateState, currencyCode, numberFormat, openQuickAdd } =
    useFinVaultWorkspace();

  const [subTab, setSubTab] = useState<'expenses' | 'balances'>('expenses');
  const [copiedSummary, setCopiedSummary] = useState(false);

  const fmt = (minor: bigint, showSign = false) =>
    formatCurrencyMinor(minor, {
      currencyCode,
      numberFormat,
      showSign,
      privacyMasked: isPrivacyMasked,
    });

  const linkedJar = state.jars.find((j) => j.id === trip.linked_jar_id);

  const participants = useMemo(
    () => state.tripParticipants.filter((p) => p.trip_id === trip.id && !p.deleted_at),
    [state.tripParticipants, trip.id]
  );

  const participantMap = useMemo(
    () => new Map(participants.map((p) => [p.id, p])),
    [participants]
  );

  const tripSplits = useMemo(
    () => state.tripSplits.filter((s) => s.trip_id === trip.id && !s.deleted_at),
    [state.tripSplits, trip.id]
  );

  const tripTransactions = useMemo(
    () =>
      state.transactions
        .filter((t) => !t.is_deleted && t.trip_id === trip.id)
        .sort((a, b) => (a.transaction_date < b.transaction_date ? 1 : -1)),
    [state.transactions, trip.id]
  );

  const { totalSpendMinor, yourShareMinor, yourNetMinor, transfers } = useMemo(() => {
    const netMap = new Map<string, bigint>();
    for (const p of participants) netMap.set(p.id, 0n);

    let total = 0n;
    let myShare = 0n;
    const selfPart = participants.find((p) => p.is_self);

    for (const s of tripSplits) {
      const paid = BigInt(s.paid_minor || '0');
      const owed = BigInt(s.owed_minor || '0');
      netMap.set(s.participant_id, (netMap.get(s.participant_id) ?? 0n) + (paid - owed));
      total += paid;
      if (selfPart && s.participant_id === selfPart.id) {
        myShare += owed;
      }
    }

    const balanceInputs = participants.map((p) => ({
      participantId: p.id,
      netBalanceMinor: netMap.get(p.id) ?? 0n,
    }));

    const sumBalances = balanceInputs.reduce((acc, b) => acc + b.netBalanceMinor, 0n);
    const simplified =
      balanceInputs.length >= 2 && sumBalances === 0n
        ? simplifyGroupDebts({ balances: balanceInputs })
        : [];

    const myNet = selfPart ? (netMap.get(selfPart.id) ?? 0n) : 0n;
    return {
      totalSpendMinor: total,
      yourShareMinor: myShare,
      yourNetMinor: myNet,
      transfers: simplified,
    };
  }, [tripSplits, participants]);

  const handleCopyTripWhatsapp = async () => {
    const lines = [
      `FinVault Trip Split — ${trip.name}`,
      `Total Group Spend: ${formatCurrencyMinor(totalSpendMinor, { currencyCode, numberFormat })}`,
      `Your Share: ${formatCurrencyMinor(yourShareMinor, { currencyCode, numberFormat })}`,
      '',
      ...(transfers.length === 0
        ? ['All group balances are settled.']
        : [
            'Suggested Settlements:',
            ...transfers.map((tr) => {
              const fromName = participantMap.get(tr.fromParticipantId)?.display_name ?? 'Member';
              const toName = participantMap.get(tr.toParticipantId)?.display_name ?? 'Member';
              return `• ${fromName} pays ${toName} ${formatCurrencyMinor(tr.amountMinor, {
                currencyCode,
                numberFormat,
              })}`;
            }),
          ]),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleMarkSettled = (fromParticipantId: string, toParticipantId: string, amountMinor: bigint) => {
    const nowIso = new Date().toISOString();
    const txId = `tx-trip-settle-${Date.now()}`;
    updateState((prev) => ({
      ...prev,
      tripSplits: [
        ...prev.tripSplits,
        {
          id: `ts-settle-from-${Date.now()}`,
          user_id: prev.userId,
          trip_id: trip.id,
          transaction_id: txId,
          participant_id: fromParticipantId,
          paid_minor: amountMinor.toString(),
          owed_minor: '0',
          split_method: 'exact',
          version: '1',
          created_at: nowIso,
          updated_at: nowIso,
          deleted_at: null,
        },
        {
          id: `ts-settle-to-${Date.now()}`,
          user_id: prev.userId,
          trip_id: trip.id,
          transaction_id: txId,
          participant_id: toParticipantId,
          paid_minor: '0',
          owed_minor: amountMinor.toString(),
          split_method: 'exact',
          version: '1',
          created_at: nowIso,
          updated_at: nowIso,
          deleted_at: null,
        },
      ],
      lastSyncedAt: nowIso,
    }));
  };

  return (
    <section
      aria-label={`Trip ${trip.name}`}
      className="rounded-3xl overflow-hidden flex flex-col"
      style={{
        backgroundColor: tokens.card,
        border: `1px solid ${tokens.cardBorder}`,
        boxShadow: tokens.ambientShadow,
      }}
    >
      {/* Header */}
      <div
        className="p-5 flex items-center justify-between gap-3 flex-wrap"
        style={{ borderBottom: `1px solid ${tokens.divider}` }}
      >
        <div className="flex items-center gap-3 min-w-0">
          {onBackMobile && (
            <button
              type="button"
              onClick={onBackMobile}
              aria-label="Back to contacts list"
              className="lg:hidden p-1.5 rounded-full"
              style={{ backgroundColor: tokens.recessed, color: tokens.inkPrimary }}
            >
              <ArrowLeft size={16} />
            </button>
          )}
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: tokens.activeTabCapsule, color: tokens.accent }}
          >
            <Luggage size={18} strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-bold truncate" style={{ color: tokens.inkPrimary }}>
                {trip.name}
              </h2>
              {linkedJar && (
                <Link
                  href="/wallet?tab=jars"
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                  style={{ backgroundColor: tokens.activeTabCapsule, color: tokens.accent }}
                >
                  <PiggyBank size={11} />
                  <span>Jar: {linkedJar.name}</span>
                </Link>
              )}
            </div>
            <div className="flex items-center gap-1.5 mt-1">
              {participants.map((p) => (
                <span
                  key={p.id}
                  className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium"
                  style={{ backgroundColor: tokens.recessed, color: tokens.inkSecondary }}
                >
                  {p.display_name}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <TactileSurface
            onClick={() => void handleCopyTripWhatsapp()}
            className="rounded-full px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1"
            style={{
              backgroundColor: tokens.recessed,
              border: `1px solid ${tokens.cardBorder}`,
              color: tokens.inkPrimary,
            }}
          >
            {copiedSummary ? <Check size={12} style={{ color: tokens.accent }} /> : <Copy size={12} />}
            <span>{copiedSummary ? 'Copied' : 'WhatsApp'}</span>
          </TactileSurface>

          <TactileSurface
            onClick={() =>
              openQuickAdd({
                mode: 'expense',
                tripId: trip.id,
                jarId: trip.linked_jar_id ?? undefined,
                categoryId: 'cat-travel',
              })
            }
            className="rounded-full px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1"
            style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
          >
            <Plus size={13} />
            <span>Add Expense</span>
          </TactileSurface>
        </div>
      </div>

      {/* Hero Metrics Strip */}
      <div className="p-5 pb-3 space-y-3">
        <div
          className="rounded-2xl p-4 grid grid-cols-3 gap-3 tabular-nums"
          style={{
            background: `linear-gradient(180deg, ${tokens.heroWashStart} 0%, ${tokens.heroWashEnd} 100%)`,
            border: `1px solid ${tokens.heroBorder}`,
          }}
        >
          <div>
            <span className="text-[11px] font-medium" style={{ color: tokens.inkSecondary }}>
              Total Spend
            </span>
            <div className="text-base sm:text-lg font-extrabold" style={{ ...privacyStyle, color: tokens.inkPrimary }}>
              {fmt(totalSpendMinor)}
            </div>
          </div>
          <div>
            <span className="text-[11px] font-medium" style={{ color: tokens.inkSecondary }}>
              Your Share
            </span>
            <div className="text-base sm:text-lg font-extrabold" style={{ ...privacyStyle, color: tokens.inkPrimary }}>
              {fmt(yourShareMinor)}
            </div>
          </div>
          <div>
            <span className="text-[11px] font-medium" style={{ color: tokens.inkSecondary }}>
              Your Net
            </span>
            <div
              className="text-base sm:text-lg font-extrabold"
              style={{
                ...privacyStyle,
                color: yourNetMinor >= 0n ? tokens.accent : tokens.alertInk,
              }}
            >
              {fmt(yourNetMinor, true)}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="w-[210px]">
            <SlidingSegmentedControl<'expenses' | 'balances'>
              ariaLabel="Trip sections"
              value={subTab}
              onChange={setSubTab}
              options={[
                { value: 'expenses', label: 'Expenses' },
                { value: 'balances', label: `Balances (${transfers.length})` },
              ]}
            />
          </div>

          <TactileSurface
            onClick={() => setSubTab('balances')}
            className="text-xs font-semibold px-2 py-1 rounded"
            style={{ color: tokens.accent }}
          >
            Settle Balances
          </TactileSurface>
        </div>
      </div>

      {/* Sub-Tab Content */}
      <div className="px-5 pb-5 space-y-3">
        {subTab === 'expenses' ? (
          tripTransactions.length === 0 ? (
            <p className="text-xs py-6 text-center" style={{ color: tokens.inkSecondary }}>
              No expenses tagged to {trip.name} yet. Tap Add Expense above to track trip spend.
            </p>
          ) : (
            <ul className="divide-y" style={{ borderColor: tokens.divider }}>
              {tripTransactions.map((tx) => {
                const info = classifyTransaction(tx, state);
                const splitsForTx = tripSplits.filter((s) => s.transaction_id === tx.id);
                const payers = splitsForTx
                  .filter((s) => BigInt(s.paid_minor) > 0n)
                  .map((s) => participantMap.get(s.participant_id)?.display_name ?? 'Member');

                return (
                  <li key={tx.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate" style={{ color: tokens.inkPrimary }}>
                        {tx.description}
                      </div>
                      <div className="text-[11px]" style={{ color: tokens.inkSecondary }}>
                        {tx.transaction_date}
                        {payers.length > 0 ? ` • Paid by ${payers.join(', ')}` : ` • ${info.walletName}`}
                      </div>
                    </div>
                    <span
                      className="text-sm font-bold tabular-nums shrink-0"
                      style={{ ...privacyStyle, color: tokens.inkPrimary }}
                    >
                      {fmt(info.amountMinor)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )
        ) : transfers.length === 0 ? (
          <div
            className="rounded-2xl p-6 text-center space-y-1"
            style={{ backgroundColor: tokens.recessed }}
          >
            <p className="text-sm font-semibold" style={{ color: tokens.accent }}>
              All Trip Balances Settled
            </p>
            <p className="text-xs" style={{ color: tokens.inkSecondary }}>
              Zero pending transfers remain across {participants.length} participants.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {transfers.map((tr) => {
              const fromName = participantMap.get(tr.fromParticipantId)?.display_name ?? 'Member';
              const toName = participantMap.get(tr.toParticipantId)?.display_name ?? 'Member';
              return (
                <div
                  key={`${tr.fromParticipantId}-${tr.toParticipantId}`}
                  className="rounded-2xl p-3.5 flex items-center justify-between gap-3 flex-wrap"
                  style={{
                    backgroundColor: tokens.recessed,
                    border: `1px solid ${tokens.cardBorder}`,
                  }}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <span style={{ color: tokens.inkPrimary }}>{fromName}</span>
                    <ArrowRight size={14} style={{ color: tokens.inkSecondary }} />
                    <span style={{ color: tokens.accent }}>{toName}</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span
                      className="text-sm font-extrabold tabular-nums"
                      style={{ ...privacyStyle, color: tokens.inkPrimary }}
                    >
                      {fmt(tr.amountMinor)}
                    </span>
                    <TactileSurface
                      onClick={() =>
                        handleMarkSettled(tr.fromParticipantId, tr.toParticipantId, tr.amountMinor)
                      }
                      className="rounded-full px-3 py-1 text-xs font-semibold"
                      style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
                    >
                      Mark Settled
                    </TactileSurface>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
