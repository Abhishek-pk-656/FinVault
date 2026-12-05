'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  ChevronRight,
  Laptop,
  Lock,
  Receipt,
  ShieldAlert,
} from 'lucide-react';
import {
  AccountLabelPill,
  BankLogo,
  CurrentMonthPulseChart,
  ProportionalLiquidityRibbon,
  SegmentedEmiTrack,
  TactileSurface,
  formatCurrencyMinor,
  useFinVaultTheme,
  usePrivacyMode,
} from '@finvault/ui';
import { animateBarsRefill } from '../../lib/motion';
import { RollingCurrency } from '../motion/RollingCurrency';
import { useFinVaultWorkspace } from '../providers/FinVaultWebProvider';
import { LiquidityBreakdownSheet } from './LiquidityBreakdownSheet';

const MONTH_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

interface UpcomingDueItem {
  id: string;
  kind: 'bill' | 'emi' | 'card';
  title: string;
  subtitle: string;
  amountMinor: bigint;
  accountId: string;
  dueDate: string;
  paidInstallments?: number;
  totalInstallments?: number;
  bankSlug?: string | null;
}

export const HomeCockpitClient: React.FC = () => {
  const { tokens } = useFinVaultTheme();
  const { isPrivacyMasked, privacyStyle } = usePrivacyMode();
  const {
    state,
    liquidity,
    safeToSpend,
    currencyCode,
    numberFormat,
    openQuickAdd,
  } = useFinVaultWorkspace();
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const pulseSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    return animateBarsRefill(pulseSectionRef.current);
  }, [state.monthlyPulse]);

  const fmt = (minor: bigint) =>
    formatCurrencyMinor(minor, {
      currencyCode,
      numberFormat,
      privacyMasked: isPrivacyMasked,
    });

  // 1. Shortfall wallet check
  const shortfallCount = state.accounts.filter(
    (a) => a.type === 'ASSET' && !a.is_archived && (liquidity[a.id]?.freeBalance ?? 0n) < 0n
  ).length;

  // 2. Current Month Pulse Calculations (pure BigInt)
  const pulse = state.monthlyPulse;
  const currentPoint = pulse[pulse.length - 1];
  const prevPoint = pulse[pulse.length - 2];
  const currentInMinor = BigInt(currentPoint?.incomeMinor ?? '0');
  const currentOutMinor = BigInt(currentPoint?.expenseMinor ?? '0');
  const savedMinor = currentInMinor - currentOutMinor;
  const savingsPctInt =
    currentInMinor > 0n
      ? ((savedMinor > 0n ? savedMinor : 0n) * 100n) / currentInMinor
      : 0n;
  const monthIdx = Number(state.asOfDate.slice(5, 7)) - 1;
  const monthTitle = `${MONTH_FULL[monthIdx] ?? 'Current'} Pulse`;

  const prevOutMinor = BigInt(prevPoint?.expenseMinor ?? '0');
  const spendDeltaMinor = prevOutMinor - currentOutMinor;

  // 3. Upcoming 14 Days Items
  const upcomingItems: UpcomingDueItem[] = [];
  for (const bill of state.recurringBills) {
    if (!bill.is_active) continue;
    upcomingItems.push({
      id: bill.id,
      kind: 'bill',
      title: bill.title,
      subtitle: `Due ${bill.next_due_date.slice(5)}`,
      amountMinor: BigInt(bill.amount_minor),
      accountId: bill.account_id || state.accounts.find((a) => a.type === 'ASSET')?.id || '',
      dueDate: bill.next_due_date,
    });
  }
  for (const emi of state.emis) {
    if (emi.status !== 'active') continue;
    upcomingItems.push({
      id: emi.id,
      kind: 'emi',
      title: emi.title,
      subtitle: `${emi.paid_installments}/${emi.total_installments} paid`,
      amountMinor: BigInt(emi.installment_minor),
      accountId: emi.account_id || state.accounts.find((a) => a.type === 'ASSET')?.id || '',
      dueDate: emi.next_due_date,
      paidInstallments: emi.paid_installments,
      totalInstallments: emi.total_installments,
    });
  }
  for (const acc of state.accounts) {
    const bal = BigInt(acc.balance_minor);
    if (acc.type === 'LIABILITY' && acc.custom_label?.toLowerCase().includes('credit') && bal > 0n) {
      upcomingItems.push({
        id: acc.id,
        kind: 'card',
        title: acc.name,
        subtitle: acc.due_day ? `Due day ${acc.due_day}` : 'Card statement due',
        amountMinor: bal,
        accountId: acc.id,
        dueDate: state.asOfDate,
        bankSlug: acc.bank_slug,
      });
    }
  }
  upcomingItems.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  // 4. Snapshot wallets (top 3 display wallets: assets + credit cards)
  const snapshotAccounts = state.accounts
    .filter(
      (a) =>
        !a.is_archived &&
        !a.name.toLowerCase().includes('clearing') &&
        (a.type === 'ASSET' ||
          (a.type === 'LIABILITY' &&
            (a.custom_label?.toLowerCase().includes('credit') || a.name.toLowerCase().includes('card'))))
    )
    .slice(0, 3);

  const primaryAssetId =
    state.accounts.find((a) => a.type === 'ASSET' && !a.is_archived)?.id ?? '';

  return (
    <>
      {/* Balanced Asymmetric 12-Column Grid (Desktop: 7 Cols Left / 5 Cols Right; Mobile: 3 Visual Groups) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT PRIMARY COLUMN (7 Cols) */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          {/* Group 1: Hero Safe-to-Spend Card */}
          <section
            aria-label="Safe to Spend"
            data-testid="hero-safe-to-spend-card"
            data-motion-group="true"
            className="rounded-3xl p-5 sm:p-6 flex flex-col gap-4 cursor-pointer"
            onClick={() => setBreakdownOpen(true)}
            style={{
              background: `linear-gradient(180deg, ${tokens.heroWashStart} 0%, ${tokens.heroWashEnd} 100%)`,
              border: `1px solid ${tokens.heroBorder}`,
              boxShadow: `inset 0 1px 0 rgba(255,255,255,0.45), ${tokens.ambientShadow}`,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold" style={{ color: tokens.inkSecondary }}>
                Safe to Spend
              </span>
              <button
                type="button"
                data-testid="full-breakdown-button"
                onClick={(e) => {
                  e.stopPropagation();
                  setBreakdownOpen(true);
                }}
                className="inline-flex items-center gap-0.5 text-xs font-semibold hover:opacity-75 transition-opacity duration-150"
                style={{ color: tokens.inkSecondary }}
              >
                <span>Full Breakdown</span>
                <ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 flex-wrap">
              <p
                data-testid="hero-safe-to-spend-amount"
                className="text-[40px] sm:text-[46px] leading-[48px] font-extrabold tracking-[-0.8px] tabular-nums"
                style={{ ...privacyStyle, color: tokens.inkPrimary }}
              >
                <RollingCurrency
                  valueMinor={safeToSpend.safeToSpendMinor}
                  currencyCode={currencyCode}
                  numberFormat={numberFormat}
                  privacyMasked={isPrivacyMasked}
                />
              </p>

              {shortfallCount > 0 && (
                <span
                  data-testid="shortfall-alert-pill"
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold"
                  style={{
                    backgroundColor: tokens.alertBg,
                    color: tokens.alertInk,
                  }}
                >
                  <AlertTriangle size={13} strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    {shortfallCount} {shortfallCount === 1 ? 'wallet' : 'wallets'} dipped into Jars
                  </span>
                </span>
              )}
            </div>

            <div className="flex flex-col gap-2.5 pt-1">
              <ProportionalLiquidityRibbon
                freeMinor={safeToSpend.safeToSpendMinor}
                jarsMinor={safeToSpend.totalJarActiveMinor}
                cardReserveMinor={safeToSpend.totalCardBillReserveMinor}
                dueSoonMinor={safeToSpend.totalUpcomingDueMinor}
                shortfallMinor={safeToSpend.netFreeMinor < 0n ? -safeToSpend.netFreeMinor : 0n}
              />
              <p
                className="text-xs font-medium tabular-nums"
                style={{ ...privacyStyle, color: tokens.inkSecondary }}
              >
                Liquid {fmt(safeToSpend.totalRealBalanceMinor)} · Jars{' '}
                {fmt(safeToSpend.totalJarActiveMinor)} · Due {fmt(safeToSpend.totalUpcomingDueMinor)}
              </p>
            </div>
          </section>

          {/* Group 2: Monthly Pulse (Current-Month Spotlight) */}
          <section
            ref={pulseSectionRef}
            aria-label={monthTitle}
            data-testid="monthly-pulse-card"
            data-motion-group="true"
            className="rounded-3xl p-5 sm:p-6 flex flex-col gap-5"
            style={{
              backgroundColor: tokens.card,
              border: `1px solid ${tokens.cardBorder}`,
              boxShadow: tokens.ambientShadow,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-base sm:text-lg font-semibold whitespace-nowrap" style={{ color: tokens.inkPrimary }}>
                  {monthTitle}
                </h2>
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: tokens.activeTabCapsule,
                    color: tokens.accent,
                  }}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: tokens.accent }}
                    aria-hidden="true"
                  />
                  <span>Current</span>
                </span>
              </div>

              <Link
                href="/cash-flow"
                className="inline-flex items-center gap-1 text-[13px] font-semibold whitespace-nowrap shrink-0 hover:opacity-80 transition-opacity duration-150"
                style={{ color: tokens.accent }}
              >
                <span>Open Stats</span>
                <ArrowRight size={13} strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>

            <div
              className="flex items-baseline justify-between gap-4 pb-3 border-b flex-wrap"
              style={{ borderColor: tokens.divider }}
            >
              <span
                className="text-[22px] leading-7 font-semibold tabular-nums"
                style={{
                  ...privacyStyle,
                  color: savedMinor >= 0n ? tokens.accent : tokens.alertInk,
                }}
              >
                Saved{' '}
                <RollingCurrency
                  valueMinor={savedMinor}
                  currencyCode={currencyCode}
                  numberFormat={numberFormat}
                  privacyMasked={isPrivacyMasked}
                />{' '}
                ({savingsPctInt.toString()}%)
              </span>
              <div className="flex items-center gap-5 text-sm font-medium tabular-nums">
                <span style={{ ...privacyStyle, color: tokens.inkPrimary }}>
                  In{' '}
                  <RollingCurrency
                    valueMinor={currentInMinor}
                    currencyCode={currencyCode}
                    numberFormat={numberFormat}
                    privacyMasked={isPrivacyMasked}
                  />
                </span>
                <span style={{ ...privacyStyle, color: tokens.inkSecondary }}>
                  Out{' '}
                  <RollingCurrency
                    valueMinor={currentOutMinor}
                    currencyCode={currencyCode}
                    numberFormat={numberFormat}
                    privacyMasked={isPrivacyMasked}
                  />
                </span>
              </div>
            </div>

            <CurrentMonthPulseChart
              months={pulse.map((p) => ({
                label: p.label,
                incomeMinor: p.incomeMinor,
                expenseMinor: p.expenseMinor,
                isCurrent: p.isCurrent,
              }))}
            />

            <p
              className="text-xs font-medium tabular-nums"
              style={{ ...privacyStyle, color: tokens.inkSecondary }}
            >
              {prevOutMinor === 0n
                ? 'Logging your current monthly cash-flow trend.'
                : spendDeltaMinor >= 0n
                  ? `${fmt(spendDeltaMinor)} less spent than last month.`
                  : `${fmt(-spendDeltaMinor)} more spent than last month.`}
            </p>
          </section>
        </div>

        {/* RIGHT SECONDARY COLUMN (5 Cols — Group 3 Action Rail) */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          {/* Upcoming (14 Days) Bills & EMIs */}
          <section
            aria-label="Upcoming bills and EMIs"
            data-testid="upcoming-bills-card"
            data-motion-group="true"
            className="rounded-3xl p-5 flex flex-col gap-3"
            style={{
              backgroundColor: tokens.card,
              border: `1px solid ${tokens.cardBorder}`,
              boxShadow: tokens.ambientShadow,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock size={16} strokeWidth={1.75} style={{ color: tokens.accent }} aria-hidden="true" />
                <h2 className="text-base font-semibold" style={{ color: tokens.inkPrimary }}>
                  Upcoming (14 Days)
                </h2>
              </div>
              <Link
                href="/wallet?tab=emis"
                className="text-[13px] font-medium hover:opacity-80"
                style={{ color: tokens.inkSecondary }}
              >
                Manage
              </Link>
            </div>

            {upcomingItems.length === 0 ? (
              <p className="text-xs py-3" style={{ color: tokens.inkSecondary }}>
                No upcoming bills or EMIs due in the next 14 days.
              </p>
            ) : (
              <ul className="divide-y" style={{ borderColor: tokens.divider }}>
                {upcomingItems.slice(0, 4).map((item) => (
                  <li
                    key={`${item.kind}-${item.id}`}
                    className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                    style={{ borderColor: tokens.divider }}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div
                        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: tokens.recessed, color: tokens.inkPrimary }}
                      >
                        {item.kind === 'emi' ? (
                          <Laptop size={16} strokeWidth={1.75} aria-hidden="true" />
                        ) : item.kind === 'card' ? (
                          <BankLogo bankSlug={item.bankSlug} size={22} />
                        ) : (
                          <Receipt size={16} strokeWidth={1.75} aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-sm font-medium truncate" style={{ color: tokens.inkPrimary }}>
                          {item.title}
                        </div>
                        {item.kind === 'emi' && item.totalInstallments ? (
                          <SegmentedEmiTrack
                            totalInstallments={item.totalInstallments}
                            paidInstallments={item.paidInstallments ?? 0}
                            className="max-w-[120px]"
                          />
                        ) : (
                          <div className="text-[11px]" style={{ color: tokens.inkSecondary }}>
                            {item.subtitle}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className="text-sm font-semibold tabular-nums"
                        style={{ ...privacyStyle, color: tokens.inkPrimary }}
                      >
                        {fmt(item.amountMinor)}
                      </span>
                      <TactileSurface
                        onClick={() => {
                          if (item.kind === 'emi') {
                            openQuickAdd({
                              mode: 'emi',
                              emiId: item.id,
                              walletId: item.accountId,
                              amountMinor: item.amountMinor.toString(),
                            });
                          } else if (item.kind === 'card') {
                            openQuickAdd({
                              mode: 'transfer',
                              walletId: primaryAssetId,
                              toWalletId: item.accountId,
                              amountMinor: item.amountMinor.toString(),
                              description: `Pay ${item.title} bill`,
                            });
                          } else {
                            openQuickAdd({
                              mode: 'expense',
                              walletId: item.accountId,
                              amountMinor: item.amountMinor.toString(),
                              description: item.title,
                              recurringBillId: item.id,
                            });
                          }
                        }}
                        className="rounded-full px-3 py-1 text-[11px] font-semibold"
                        style={{
                          backgroundColor: tokens.card,
                          border: `1px solid ${tokens.cardBorder}`,
                          color: tokens.inkPrimary,
                        }}
                      >
                        Pay
                      </TactileSurface>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Wallets & Card Vault Snapshot */}
          <section
            aria-label="Wallets Snapshot"
            data-testid="wallets-snapshot-card"
            data-motion-group="true"
            className="rounded-3xl p-5 flex flex-col gap-3"
            style={{
              backgroundColor: tokens.card,
              border: `1px solid ${tokens.cardBorder}`,
              boxShadow: tokens.ambientShadow,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold" style={{ color: tokens.inkPrimary }}>
                Wallets
              </h2>
              <Link
                href="/wallet"
                className="inline-flex items-center gap-1 text-[13px] font-semibold hover:opacity-80"
                style={{ color: tokens.accent }}
              >
                <span>Open Wallet</span>
                <ArrowRight size={13} strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>

            <ul className="divide-y" style={{ borderColor: tokens.divider }}>
              {snapshotAccounts.map((acc) => {
                const bal = BigInt(acc.balance_minor);
                const liq = liquidity[acc.id];
                const isCard = acc.type === 'LIABILITY';
                const free = liq?.freeBalance ?? bal;
                const isNeg = !isCard && free < 0n;

                return (
                  <li
                    key={acc.id}
                    className="py-2.5 first:pt-1 last:pb-1 flex items-center justify-between gap-2"
                    style={{ borderColor: tokens.divider }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <BankLogo bankSlug={acc.bank_slug} size={24} />
                      <span className="text-sm font-medium truncate" style={{ color: tokens.inkPrimary }}>
                        {acc.name}
                      </span>
                      {acc.custom_label && <AccountLabelPill label={acc.custom_label} />}
                    </div>

                    <div className="text-right shrink-0 tabular-nums">
                      <div className="text-sm font-semibold" style={{ ...privacyStyle, color: tokens.inkPrimary }}>
                        {isCard ? `${fmt(bal)} due` : fmt(bal)}
                      </div>
                      {!isCard && (
                        <div
                          className="text-[11px] font-medium"
                          style={{
                            ...privacyStyle,
                            color: isNeg ? tokens.alertInk : tokens.inkSecondary,
                          }}
                        >
                          {isNeg && <ShieldAlert size={11} className="inline mr-1" />}
                          Free {fmt(free)}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* Compact Dark-Forest Card Vault Shortcut */}
            <div
              className="rounded-[14px] px-4 py-3 flex items-center justify-between gap-2 mt-1"
              style={{
                background: `linear-gradient(135deg, ${tokens.cardCharcoal} 0%, ${tokens.cardCharcoalSheen} 100%)`,
              }}
            >
              <div className="flex items-center gap-2 text-[#F5F2EB]">
                <Lock size={15} strokeWidth={1.75} className="text-[#CEDAC9] shrink-0" aria-hidden="true" />
                <span className="text-xs font-medium tabular-nums">
                  Card Vault · {state.vaultSecrets.length}{' '}
                  {state.vaultSecrets.length === 1 ? 'card' : 'cards'}
                </span>
              </div>

              <Link
                href="/wallet#vault"
                data-testid="home-vault-unlock-link"
                className="rounded-full bg-[#F5F2EB]/15 border border-[#F5F2EB]/25 px-3 py-1 text-[11px] font-semibold text-[#F5F2EB] hover:bg-[#F5F2EB]/25 transition-colors duration-150"
              >
                Unlock
              </Link>
            </div>
          </section>
        </div>
      </div>

      <LiquidityBreakdownSheet open={breakdownOpen} onClose={() => setBreakdownOpen(false)} />
    </>
  );
};
