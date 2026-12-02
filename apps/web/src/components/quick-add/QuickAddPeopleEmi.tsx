'use client';

import React, { useMemo } from 'react';
import { Check, Laptop, Plus, Users } from 'lucide-react';
import {
  BankLogo,
  SegmentedEmiTrack,
  SlidingSegmentedControl,
  SmoothCollapsible,
  TactileSurface,
  TactileSwitch,
  formatCurrencyMinor,
  useFinVaultTheme,
  usePrivacyMode,
} from '@finvault/ui';
import { distributeSplitMinorUnits } from '@finvault/sync-engine/splits';
import type { TripSplitMethod } from '@finvault/db-types';
import type {
  SerializedAccount,
  SerializedContact,
  SerializedEmi,
  SerializedIOURecord,
  SerializedTrip,
} from '../../lib/money/serialization';

interface QuickAddPeopleSectionProps {
  subMode: 'split' | 'lend' | 'borrow' | 'settle';
  onSubModeChange: (m: 'split' | 'lend' | 'borrow' | 'settle') => void;
  amountMinor: bigint;
  contacts: SerializedContact[];
  selectedContactIds: string[];
  onToggleContact: (id: string) => void;
  selectedIouId: string;
  ious: SerializedIOURecord[];
  onSelectIou: (iou: SerializedIOURecord) => void;
  showNewPersonForm: boolean;
  onToggleNewPersonForm: () => void;
  newPersonName: string;
  onNewPersonNameChange: (v: string) => void;
  onCreatePerson: () => void;
  wallets: SerializedAccount[];
  selectedWalletId: string;
  onSelectWallet: (id: string) => void;
  splitMethod: TripSplitMethod;
  onSplitMethodChange: (m: TripSplitMethod) => void;
  trips: SerializedTrip[];
  selectedTripId: string;
  onSelectTrip: (id: string) => void;
  dueDate: string;
  onDueDateChange: (d: string) => void;
  description: string;
  onDescriptionChange: (d: string) => void;
  advancedOpen: boolean;
  onToggleAdvanced: () => void;
  currencyCode: string;
  numberFormat: 'en-IN' | 'en-US' | 'en-GB' | 'de-DE';
}

export const QuickAddPeopleSection: React.FC<QuickAddPeopleSectionProps> = ({
  subMode,
  onSubModeChange,
  amountMinor,
  contacts,
  selectedContactIds,
  onToggleContact,
  selectedIouId,
  ious,
  onSelectIou,
  showNewPersonForm,
  onToggleNewPersonForm,
  newPersonName,
  onNewPersonNameChange,
  onCreatePerson,
  wallets,
  selectedWalletId,
  onSelectWallet,
  splitMethod,
  onSplitMethodChange,
  trips,
  selectedTripId,
  onSelectTrip,
  dueDate,
  onDueDateChange,
  description,
  onDescriptionChange,
  advancedOpen,
  onToggleAdvanced,
  currencyCode,
  numberFormat,
}) => {
  const { tokens } = useFinVaultTheme();
  const { isPrivacyMasked } = usePrivacyMode();

  const fmt = (minor: bigint) =>
    formatCurrencyMinor(minor, { currencyCode, numberFormat, privacyMasked: isPrivacyMasked });

  const openIous = useMemo(
    () => ious.filter((i) => i.status !== 'SETTLED' && !i.is_deleted),
    [ious]
  );

  const selectedContacts = contacts.filter((c) => selectedContactIds.includes(c.id));

  const splitPreview = useMemo(() => {
    if (subMode !== 'split' || amountMinor <= 0n) return [];
    const others = selectedContacts.length > 0 ? selectedContacts : contacts.slice(0, 1);
    if (others.length === 0) return [];
    const participants = [
      { participantId: 'self', shares: 1n, percent: 50n, amountMinor: amountMinor / 2n },
      ...others.map((c) => ({
        participantId: c.id,
        shares: 1n,
        percent: 50n,
        amountMinor: 0n,
      })),
    ];
    // Safe fallback to equal distribution in preview when complex weights are pending input
    const methodToRun: TripSplitMethod =
      splitMethod === 'exact' || splitMethod === 'percent' ? 'equal' : splitMethod;
    try {
      const dist = distributeSplitMinorUnits({
        totalAmountMinor: amountMinor,
        method: methodToRun,
        participants,
      });
      return dist.shares.map((s) => ({
        id: s.participantId,
        label:
          s.participantId === 'self'
            ? 'You'
            : contacts.find((c) => c.id === s.participantId)?.name || 'Person',
        amountMinor: s.amountMinor,
      }));
    } catch {
      return [];
    }
  }, [subMode, amountMinor, selectedContacts, contacts, splitMethod]);

  return (
    <div className="space-y-3">
      {/* 4-option People sub-pill bar */}
      <SlidingSegmentedControl<'split' | 'lend' | 'borrow' | 'settle'>
        ariaLabel="People transaction mode"
        value={subMode}
        onChange={onSubModeChange}
        options={[
          { value: 'split', label: 'Split' },
          { value: 'lend', label: 'Lend' },
          { value: 'borrow', label: 'Borrow' },
          { value: 'settle', label: 'Settle' },
        ]}
      />

      {/* Active balance chips in Settle mode */}
      {subMode === 'settle' ? (
        <div className="space-y-1.5">
          <span className="text-xs font-medium" style={{ color: tokens.inkSecondary }}>
            Select Open Balance to Settle
          </span>
          {openIous.length === 0 ? (
            <p className="text-xs py-2" style={{ color: tokens.inkSecondary }}>
              All peer balances are settled.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {openIous.map((iou) => {
                const selected = selectedIouId === iou.id;
                const rem = BigInt(iou.remaining_balance_minor);
                const isLent = iou.direction === 'LENT';
                return (
                  <TactileSurface
                    key={iou.id}
                    onClick={() => onSelectIou(iou)}
                    className="rounded-xl px-3 py-2 text-left text-xs"
                    style={{
                      backgroundColor: selected ? tokens.activeTabCapsule : tokens.card,
                      border: `1px solid ${selected ? tokens.accent : tokens.cardBorder}`,
                      color: tokens.inkPrimary,
                    }}
                  >
                    <span className="font-semibold block">{iou.counterparty_name}</span>
                    <span
                      className="text-[11px] tabular-nums"
                      style={{ color: isLent ? tokens.accent : tokens.alertInk }}
                    >
                      {isLent ? 'Owes you ' : 'You owe '}
                      {fmt(rem)}
                    </span>
                  </TactileSurface>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium" style={{ color: tokens.inkSecondary }}>
              {subMode === 'split' ? 'Split with People (Paid by You)' : 'Person'}
            </span>
            <TactileSurface
              onClick={onToggleNewPersonForm}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor: tokens.recessed,
                border: `1px solid ${tokens.cardBorder}`,
                color: tokens.accent,
              }}
            >
              <Plus size={12} strokeWidth={2} />
              <span>New Person</span>
            </TactileSurface>
          </div>

          {showNewPersonForm && (
            <div
              className="flex items-center gap-2 rounded-xl p-2"
              style={{ backgroundColor: tokens.card, border: `1px solid ${tokens.cardBorder}` }}
            >
              <input
                type="text"
                placeholder="Person name"
                value={newPersonName}
                onChange={(e) => onNewPersonNameChange(e.target.value)}
                className="flex-1 bg-transparent text-xs px-2 py-1 focus:outline-none"
                style={{ color: tokens.inkPrimary }}
              />
              <TactileSurface
                onClick={onCreatePerson}
                className="rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
              >
                Add
              </TactileSurface>
            </div>
          )}

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {contacts
              .filter((c) => c.type === 'person')
              .map((c) => {
                const selected = selectedContactIds.includes(c.id);
                return (
                  <TactileSurface
                    key={c.id}
                    onClick={() => onToggleContact(c.id)}
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium"
                    style={{
                      backgroundColor: selected ? tokens.activeTabCapsule : tokens.card,
                      border: `1px solid ${selected ? tokens.accent : tokens.cardBorder}`,
                      color: tokens.inkPrimary,
                    }}
                  >
                    <Users size={13} strokeWidth={1.75} style={{ color: selected ? tokens.accent : tokens.inkSecondary }} />
                    <span>{c.name}</span>
                    {selected && <Check size={12} strokeWidth={2.2} style={{ color: tokens.accent }} />}
                  </TactileSurface>
                );
              })}
          </div>

          {splitPreview.length > 0 && (
            <div
              className="rounded-xl px-3 py-2 flex flex-wrap items-center gap-2 text-[11px] tabular-nums"
              style={{
                backgroundColor: tokens.heroWashStart,
                border: `1px solid ${tokens.heroBorder}`,
                color: tokens.inkPrimary,
              }}
            >
              <span className="font-semibold">Exact Split:</span>
              {splitPreview.map((s) => (
                <span key={s.id} className="rounded-full px-2 py-0.5" style={{ backgroundColor: tokens.card }}>
                  {s.label}: {fmt(s.amountMinor)}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Wallet Row */}
      <div className="space-y-1.5">
        <span className="text-xs font-medium" style={{ color: tokens.inkSecondary }}>
          Wallet
        </span>
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 [&::-webkit-scrollbar]:hidden">
          {wallets.map((w) => {
            const active = w.id === selectedWalletId;
            return (
              <TactileSurface
                key={w.id}
                onClick={() => onSelectWallet(w.id)}
                className="shrink-0 inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-medium"
                style={{
                  backgroundColor: active ? tokens.activeTabCapsule : tokens.card,
                  border: `1px solid ${active ? tokens.accent : tokens.cardBorder}`,
                  color: tokens.inkPrimary,
                }}
              >
                <BankLogo bankSlug={w.bank_slug} size={18} />
                <span>{w.name}</span>
              </TactileSurface>
            );
          })}
        </div>
      </div>

      {/* Note */}
      <input
        type="text"
        aria-label="People note"
        placeholder={subMode === 'settle' ? 'Settlement reference' : 'Dinner at Karavalli'}
        value={description}
        onChange={(e) => onDescriptionChange(e.target.value)}
        className="w-full rounded-[14px] px-3.5 py-2.5 text-sm focus:outline-none"
        style={{
          backgroundColor: tokens.card,
          border: `1px solid ${tokens.cardBorder}`,
          color: tokens.inkPrimary,
        }}
      />

      {/* Advanced for People */}
      <button
        type="button"
        onClick={onToggleAdvanced}
        aria-expanded={advancedOpen}
        className="w-full rounded-[14px] px-3.5 py-2 flex items-center justify-between text-xs font-medium"
        style={{ backgroundColor: tokens.recessed, color: tokens.inkSecondary }}
      >
        <span>Advanced • Split Method, Trip Bucket, Due Date</span>
        <span>{advancedOpen ? 'Hide' : 'Show'}</span>
      </button>

      <SmoothCollapsible open={advancedOpen}>
        <div
          className="rounded-2xl p-3 space-y-2.5 text-xs"
          style={{ backgroundColor: tokens.card, border: `1px solid ${tokens.cardBorder}` }}
        >
          {subMode === 'split' && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {(['equal', 'exact', 'percent', 'shares'] as TripSplitMethod[]).map((m) => (
                <TactileSurface
                  key={m}
                  onClick={() => onSplitMethodChange(m)}
                  className="rounded-full px-2.5 py-1 capitalize text-[11px] font-medium"
                  style={{
                    backgroundColor: splitMethod === m ? tokens.activeTabCapsule : tokens.recessed,
                    color: splitMethod === m ? tokens.accent : tokens.inkSecondary,
                  }}
                >
                  {m}
                </TactileSurface>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[11px]" style={{ color: tokens.inkSecondary }}>Trip Bucket</span>
              <select
                value={selectedTripId}
                onChange={(e) => onSelectTrip(e.target.value)}
                className="w-full rounded-xl px-2.5 py-1.5 text-xs"
                style={{
                  backgroundColor: tokens.recessed,
                  border: `1px solid ${tokens.cardBorder}`,
                  color: tokens.inkPrimary,
                }}
              >
                <option value="">None</option>
                {trips.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[11px]" style={{ color: tokens.inkSecondary }}>Due Date</span>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => onDueDateChange(e.target.value)}
                className="w-full rounded-xl px-2.5 py-1.5 text-xs tabular-nums"
                style={{
                  backgroundColor: tokens.recessed,
                  border: `1px solid ${tokens.cardBorder}`,
                  color: tokens.inkPrimary,
                }}
              />
            </label>
          </div>
        </div>
      </SmoothCollapsible>
    </div>
  );
};

interface QuickAddEmiSectionProps {
  emiSubMode: 'pay' | 'new';
  onEmiSubModeChange: (m: 'pay' | 'new') => void;
  emis: SerializedEmi[];
  selectedEmiId: string;
  onSelectEmi: (emi: SerializedEmi) => void;
  foreclose: boolean;
  onToggleForeclose: (next: boolean) => void;
  wallets: SerializedAccount[];
  selectedWalletId: string;
  onSelectWallet: (id: string) => void;
  newTitle: string;
  onNewTitleChange: (v: string) => void;
  tenureMonths: number;
  onTenureChange: (m: number) => void;
  interestRateBps: number;
  onInterestRateBpsChange: (bps: number) => void;
  amountMinor: bigint;
  currencyCode: string;
  numberFormat: 'en-IN' | 'en-US' | 'en-GB' | 'de-DE';
}

export const QuickAddEmiSection: React.FC<QuickAddEmiSectionProps> = ({
  emiSubMode,
  onEmiSubModeChange,
  emis,
  selectedEmiId,
  onSelectEmi,
  foreclose,
  onToggleForeclose,
  wallets,
  selectedWalletId,
  onSelectWallet,
  newTitle,
  onNewTitleChange,
  tenureMonths,
  onTenureChange,
  interestRateBps,
  onInterestRateBpsChange,
  amountMinor,
  currencyCode,
  numberFormat,
}) => {
  const { tokens } = useFinVaultTheme();
  const { isPrivacyMasked } = usePrivacyMode();

  const fmt = (minor: bigint) =>
    formatCurrencyMinor(minor, { currencyCode, numberFormat, privacyMasked: isPrivacyMasked });

  const activeEmis = emis.filter((e) => e.status === 'active');

  // Exact integer BigInt EMI preview calculation
  const monthsBn = BigInt(Math.max(1, tenureMonths));
  const bpsBn = BigInt(Math.max(0, interestRateBps));
  const interestMinor = (amountMinor * bpsBn * monthsBn) / 120000n;
  const estInstallmentMinor =
    amountMinor > 0n ? (amountMinor + interestMinor + monthsBn - 1n) / monthsBn : 0n;

  return (
    <div className="space-y-3">
      <SlidingSegmentedControl<'pay' | 'new'>
        ariaLabel="EMI action mode"
        value={emiSubMode}
        onChange={onEmiSubModeChange}
        options={[
          { value: 'pay', label: 'Pay EMI' },
          { value: 'new', label: 'New EMI' },
        ]}
      />

      {emiSubMode === 'pay' ? (
        <div className="space-y-2">
          <span className="text-xs font-medium" style={{ color: tokens.inkSecondary }}>
            Active EMIs
          </span>
          {activeEmis.length === 0 ? (
            <p className="text-xs py-2" style={{ color: tokens.inkSecondary }}>
              No active EMIs. Switch to New EMI to start tracking one.
            </p>
          ) : (
            <div className="space-y-2">
              {activeEmis.map((emi) => {
                const selected = emi.id === selectedEmiId;
                return (
                  <TactileSurface
                    key={emi.id}
                    onClick={() => onSelectEmi(emi)}
                    className="w-full rounded-2xl p-3 text-left space-y-2"
                    style={{
                      backgroundColor: selected ? tokens.activeTabCapsule : tokens.card,
                      border: `1px solid ${selected ? tokens.accent : tokens.cardBorder}`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-sm font-semibold" style={{ color: tokens.inkPrimary }}>
                        <Laptop size={15} strokeWidth={1.75} />
                        {emi.title}
                      </span>
                      <span className="text-sm font-bold tabular-nums" style={{ color: tokens.accent }}>
                        {fmt(BigInt(emi.installment_minor))} / mo
                      </span>
                    </div>
                    <SegmentedEmiTrack
                      totalInstallments={emi.total_installments}
                      paidInstallments={emi.paid_installments}
                    />
                  </TactileSurface>
                );
              })}

              {selectedEmiId && (
                <div
                  className="rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2"
                  style={{
                    backgroundColor: tokens.recessed,
                    border: `1px solid ${tokens.cardBorder}`,
                  }}
                >
                  <div>
                    <div className="text-xs font-semibold" style={{ color: tokens.inkPrimary }}>
                      Prepay / Close Full EMI
                    </div>
                    <div className="text-[11px]" style={{ color: tokens.inkSecondary }}>
                      Pay remaining balance and mark plan closed
                    </div>
                  </div>
                  <TactileSwitch
                    checked={foreclose}
                    onCheckedChange={onToggleForeclose}
                    ariaLabel="Prepay full EMI"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <input
            type="text"
            aria-label="EMI title"
            placeholder="MacBook Pro M4 / Bike Loan"
            value={newTitle}
            onChange={(e) => onNewTitleChange(e.target.value)}
            className="w-full rounded-[14px] px-3.5 py-2.5 text-sm focus:outline-none"
            style={{
              backgroundColor: tokens.card,
              border: `1px solid ${tokens.cardBorder}`,
              color: tokens.inkPrimary,
            }}
          />

          <div className="space-y-1.5">
            <span className="text-xs font-medium" style={{ color: tokens.inkSecondary }}>
              Tenure
            </span>
            <div className="grid grid-cols-4 gap-2">
              {[3, 6, 12, 24].map((m) => {
                const active = tenureMonths === m;
                return (
                  <TactileSurface
                    key={m}
                    onClick={() => onTenureChange(m)}
                    className="rounded-xl py-2 text-xs font-semibold tabular-nums"
                    style={{
                      backgroundColor: active ? tokens.activeTabCapsule : tokens.card,
                      border: `1px solid ${active ? tokens.accent : tokens.cardBorder}`,
                      color: active ? tokens.accent : tokens.inkPrimary,
                    }}
                  >
                    {m}m
                  </TactileSurface>
                );
              })}
            </div>
          </div>

          <div
            className="rounded-2xl p-3 flex items-center justify-between text-xs tabular-nums"
            style={{
              backgroundColor: tokens.heroWashStart,
              border: `1px solid ${tokens.heroBorder}`,
              color: tokens.inkPrimary,
            }}
          >
            <span>Estimated Monthly Installment</span>
            <span className="text-sm font-bold" style={{ color: tokens.accent }}>
              {fmt(estInstallmentMinor)}
            </span>
          </div>

          <label className="flex items-center justify-between text-xs" style={{ color: tokens.inkSecondary }}>
            <span>Annual Interest (bps, 100 = 1%)</span>
            <input
              type="number"
              min={0}
              max={5000}
              value={interestRateBps}
              onChange={(e) => onInterestRateBpsChange(Number(e.target.value || 0))}
              className="w-24 rounded-xl px-2.5 py-1 text-right text-xs tabular-nums"
              style={{
                backgroundColor: tokens.card,
                border: `1px solid ${tokens.cardBorder}`,
                color: tokens.inkPrimary,
              }}
            />
          </label>
        </div>
      )}

      {/* Payment Wallet */}
      <div className="space-y-1.5">
        <span className="text-xs font-medium" style={{ color: tokens.inkSecondary }}>
          {emiSubMode === 'pay' ? 'Pay From Wallet' : 'Linked Wallet'}
        </span>
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 [&::-webkit-scrollbar]:hidden">
          {wallets.map((w) => {
            const active = w.id === selectedWalletId;
            return (
              <TactileSurface
                key={w.id}
                onClick={() => onSelectWallet(w.id)}
                className="shrink-0 inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-medium"
                style={{
                  backgroundColor: active ? tokens.activeTabCapsule : tokens.card,
                  border: `1px solid ${active ? tokens.accent : tokens.cardBorder}`,
                  color: tokens.inkPrimary,
                }}
              >
                <BankLogo bankSlug={w.bank_slug} size={18} />
                <span>{w.name}</span>
              </TactileSurface>
            );
          })}
        </div>
      </div>
    </div>
  );
};
