'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeftRight, ChevronDown, ChevronRight, X } from 'lucide-react';
import {
  AccountLabelPill,
  BankLogo,
  ProportionalLiquidityRibbon,
  SmoothCollapsible,
  TactileSurface,
  formatCurrencyMinor,
  getEffectiveDuration,
  useFinVaultTheme,
  usePrefersReducedMotion,
  usePrivacyMode,
} from '@finvault/ui';
import { animateOverlayEnter } from '../../lib/motion';
import { useOverlayDepth } from '../providers/MotionShellProvider';
import { useFinVaultWorkspace } from '../providers/FinVaultWebProvider';

interface LiquidityBreakdownSheetProps {
  open: boolean;
  onClose: () => void;
}

export const LiquidityBreakdownSheet: React.FC<LiquidityBreakdownSheetProps> = ({
  open,
  onClose,
}) => {
  const router = useRouter();
  const { tokens } = useFinVaultTheme();
  const { isPrivacyMasked, privacyStyle } = usePrivacyMode();
  const {
    state,
    liquidity,
    jarStates,
    safeToSpend,
    currencyCode,
    numberFormat,
    openQuickAdd,
  } = useFinVaultWorkspace();
  const reduced = usePrefersReducedMotion();
  const sheetDuration = getEffectiveDuration('sheet', reduced);

  const liquidAssets = state.accounts.filter(
    (a) => a.type === 'ASSET' && !a.is_archived && !a.name.toLowerCase().includes('clearing')
  );

  const firstShortfallId = liquidAssets.find((a) => (liquidity[a.id]?.freeBalance ?? 0n) < 0n)?.id ?? liquidAssets[0]?.id ?? '';
  const [expandedId, setExpandedId] = useState<string>(firstShortfallId);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useOverlayDepth(open);

  useEffect(() => {
    if (!open || !mounted) return;
    return animateOverlayEnter(sheetRef.current, backdropRef.current);
  }, [open, mounted]);

  if (!open || !mounted || typeof document === 'undefined') return null;

  const fmt = (minor: bigint) =>
    formatCurrencyMinor(minor, {
      currencyCode,
      numberFormat,
      privacyMasked: isPrivacyMasked,
    });

  const healthyDonor = liquidAssets.find(
    (a) => (liquidity[a.id]?.freeBalance ?? 0n) > 0n
  );

  const jarAllocationMap = new Map<
    string,
    Array<{ jarName: string; active: bigint; paused: bigint }>
  >();
  for (const j of jarStates) {
    for (const alloc of j.allocations) {
      const list = jarAllocationMap.get(alloc.accountId) ?? [];
      list.push({
        jarName: j.name || 'Jar',
        active: alloc.activeMinor,
        paused: alloc.pausedMinor,
      });
      jarAllocationMap.set(alloc.accountId, list);
    }
  }

  return createPortal(
    <div
      ref={backdropRef}
      className="!mt-0 fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
      style={{
        backgroundColor: 'rgba(17, 21, 19, 0.45)',
        backdropFilter: 'blur(6px)',
        transitionProperty: 'opacity',
        transitionDuration: `${sheetDuration}ms`,
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Liquidity Breakdown Sheet"
      data-testid="liquidity-breakdown-sheet"
    >
      <div
        ref={sheetRef}
        className="w-full sm:max-w-[540px] max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl overflow-hidden"
        style={{
          backgroundColor: tokens.canvas,
          border: `1px solid ${tokens.cardBorder}`,
          boxShadow: tokens.ambientShadow,
        }}
      >
        {/* Header */}
        <div
          className="px-5 py-4 flex items-center justify-between border-b shrink-0"
          style={{
            backgroundColor: tokens.card,
            borderColor: tokens.cardBorder,
          }}
        >
          <div>
            <h2 className="text-lg font-semibold" style={{ color: tokens.inkPrimary }}>
              Liquidity Breakdown
            </h2>
            <p className="text-xs" style={{ color: tokens.inkSecondary }}>
              Unencumbered cash after Jars, Card Reserves & upcoming dues
            </p>
          </div>
          <TactileSurface
            data-testid="close-liquidity-sheet"
            onClick={onClose}
            aria-label="Close liquidity breakdown"
            className="w-9 h-9 rounded-full inline-flex items-center justify-center"
            style={{ backgroundColor: tokens.recessed, color: tokens.inkPrimary }}
          >
            <X size={16} strokeWidth={1.75} />
          </TactileSurface>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Consolidated Stacked Distribution */}
          <div
            className="rounded-3xl p-5 space-y-3"
            style={{
              background: `linear-gradient(180deg, ${tokens.heroWashStart} 0%, ${tokens.heroWashEnd} 100%)`,
              border: `1px solid ${tokens.heroBorder}`,
            }}
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-medium" style={{ color: tokens.inkSecondary }}>
                Safe to Spend Total
              </span>
              <span className="text-xs tabular-nums" style={{ ...privacyStyle, color: tokens.inkSecondary }}>
                Real {fmt(safeToSpend.totalRealBalanceMinor)}
              </span>
            </div>

            <div
              className="text-[34px] leading-10 font-extrabold tabular-nums tracking-[-0.6px]"
              style={{ ...privacyStyle, color: tokens.inkPrimary }}
            >
              {fmt(safeToSpend.safeToSpendMinor)}
            </div>

            <ProportionalLiquidityRibbon
              freeMinor={safeToSpend.safeToSpendMinor}
              jarsMinor={safeToSpend.totalJarActiveMinor}
              cardReserveMinor={safeToSpend.totalCardBillReserveMinor}
              dueSoonMinor={safeToSpend.totalUpcomingDueMinor}
              shortfallMinor={safeToSpend.netFreeMinor < 0n ? -safeToSpend.netFreeMinor : 0n}
            />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px] tabular-nums">
              <div className="rounded-xl px-2.5 py-1.5" style={{ backgroundColor: tokens.card }}>
                <span className="block" style={{ color: tokens.inkQuiet }}>Free</span>
                <span className="font-semibold" style={{ ...privacyStyle, color: tokens.accent }}>
                  {fmt(safeToSpend.safeToSpendMinor)}
                </span>
              </div>
              <div className="rounded-xl px-2.5 py-1.5" style={{ backgroundColor: tokens.card }}>
                <span className="block" style={{ color: tokens.inkQuiet }}>Jars Active</span>
                <span className="font-semibold" style={{ ...privacyStyle, color: tokens.inkPrimary }}>
                  {fmt(safeToSpend.totalJarActiveMinor)}
                </span>
              </div>
              <div className="rounded-xl px-2.5 py-1.5" style={{ backgroundColor: tokens.card }}>
                <span className="block" style={{ color: tokens.inkQuiet }}>Card Reserve</span>
                <span className="font-semibold" style={{ ...privacyStyle, color: tokens.inkPrimary }}>
                  {fmt(safeToSpend.totalCardBillReserveMinor)}
                </span>
              </div>
              <div className="rounded-xl px-2.5 py-1.5" style={{ backgroundColor: tokens.card }}>
                <span className="block" style={{ color: tokens.inkQuiet }}>Due Soon</span>
                <span className="font-semibold" style={{ ...privacyStyle, color: tokens.inkPrimary }}>
                  {fmt(safeToSpend.totalUpcomingDueMinor)}
                </span>
              </div>
            </div>
          </div>

          {/* Per-Wallet Expandable Cards */}
          <div className="space-y-3">
            {liquidAssets.map((acc) => {
              const summary = liquidity[acc.id];
              const realBal = summary?.realBalance ?? BigInt(acc.balance_minor);
              const freeBal = summary?.freeBalance ?? realBal;
              const isShortfall = freeBal < 0n;
              const isOpen = expandedId === acc.id;
              const jarAllocations = jarAllocationMap.get(acc.id) ?? [];

              return (
                <div
                  key={acc.id}
                  className="rounded-3xl p-4 space-y-3"
                  style={{
                    backgroundColor: tokens.card,
                    border: `1px solid ${isShortfall ? tokens.alert : tokens.cardBorder}`,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? '' : acc.id)}
                    aria-expanded={isOpen}
                    className="w-full flex items-center justify-between gap-3 text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <BankLogo bankSlug={acc.bank_slug} size={32} />
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-semibold truncate" style={{ color: tokens.inkPrimary }}>
                            {acc.name}
                          </span>
                          {acc.custom_label && <AccountLabelPill label={acc.custom_label} />}
                        </div>
                        <ProportionalLiquidityRibbon
                          size="mini"
                          freeMinor={freeBal > 0n ? freeBal : 0n}
                          jarsMinor={summary?.jarReserved ?? 0n}
                          cardReserveMinor={summary?.cardBillReserve ?? 0n}
                          shortfallMinor={isShortfall ? -freeBal : 0n}
                          className="max-w-[140px]"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right tabular-nums">
                        <div className="text-sm font-bold" style={{ ...privacyStyle, color: tokens.inkPrimary }}>
                          {fmt(realBal)}
                        </div>
                        <div
                          className="text-[11px] font-semibold"
                          style={{
                            ...privacyStyle,
                            color: isShortfall ? tokens.alertInk : tokens.accent,
                          }}
                        >
                          Free {fmt(freeBal)}
                        </div>
                      </div>
                      <ChevronDown
                        size={16}
                        strokeWidth={1.75}
                        style={{
                          color: tokens.inkSecondary,
                          transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                          transitionProperty: 'transform',
                          transitionDuration: '150ms',
                        }}
                      />
                    </div>
                  </button>

                  <SmoothCollapsible open={isOpen}>
                    <div
                      className="pt-3 mt-1 border-t space-y-3"
                      style={{ borderColor: tokens.divider }}
                    >
                      <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                        <div>
                          <span className="block text-[11px]" style={{ color: tokens.inkQuiet }}>
                            Jars Tagged
                          </span>
                          <span className="font-semibold" style={{ ...privacyStyle, color: tokens.inkPrimary }}>
                            {fmt(summary?.jarReserved ?? 0n)}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[11px]" style={{ color: tokens.inkQuiet }}>
                            Card Reserve
                          </span>
                          <span className="font-semibold" style={{ ...privacyStyle, color: tokens.inkPrimary }}>
                            {fmt(summary?.cardBillReserve ?? 0n)}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[11px]" style={{ color: tokens.inkQuiet }}>
                            Upcoming 14d
                          </span>
                          <span className="font-semibold" style={{ ...privacyStyle, color: tokens.inkPrimary }}>
                            {fmt(summary?.upcomingDue ?? 0n)}
                          </span>
                        </div>
                      </div>

                      {jarAllocations.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {jarAllocations.map((ja) => (
                            <span
                              key={`${acc.id}-${ja.jarName}`}
                              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium tabular-nums"
                              style={{
                                backgroundColor: ja.paused > 0n ? tokens.alertBg : tokens.recessed,
                                color: ja.paused > 0n ? tokens.alertInk : tokens.inkSecondary,
                              }}
                            >
                              {ja.jarName} · {fmt(ja.active)}
                              {ja.paused > 0n ? ` (${fmt(ja.paused)} paused)` : ''}
                            </span>
                          ))}
                        </div>
                      )}

                      {isShortfall && (
                        <div
                          className="rounded-2xl p-3 flex items-center justify-between gap-2"
                          style={{
                            backgroundColor: tokens.alertBg,
                            border: `1px solid ${tokens.alert}`,
                          }}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <AlertTriangle size={15} strokeWidth={1.75} style={{ color: tokens.alertInk }} />
                            <span className="text-xs font-medium" style={{ color: tokens.alertInk }}>
                              Shortfall of {fmt(-freeBal)} paused lower-priority Jars.
                            </span>
                          </div>
                          {healthyDonor && (
                            <TactileSurface
                              onClick={() => {
                                onClose();
                                openQuickAdd({
                                  mode: 'transfer',
                                  walletId: healthyDonor.id,
                                  toWalletId: acc.id,
                                  amountMinor: (-freeBal).toString(),
                                  description: `Rebalance ${acc.name}`,
                                });
                              }}
                              className="shrink-0 inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold"
                              style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
                            >
                              <ArrowLeftRight size={12} strokeWidth={1.75} />
                              <span>Rebalance</span>
                            </TactileSurface>
                          )}
                        </div>
                      )}
                    </div>
                  </SmoothCollapsible>
                </div>
              );
            })}
          </div>
        </div>

        {/* Sticky Footer */}
        <div
          className="px-5 py-3.5 flex items-center gap-3 border-t shrink-0"
          style={{
            backgroundColor: tokens.frostedChrome,
            backdropFilter: 'blur(12px)',
            borderColor: tokens.cardBorder,
          }}
        >
          <TactileSurface
            onClick={() => {
              onClose();
              router.push('/wallet?tab=accounts');
            }}
            className="flex-1 h-11 rounded-[14px] text-xs font-semibold inline-flex items-center justify-center gap-1"
            style={{
              backgroundColor: tokens.recessed,
              border: `1px solid ${tokens.cardBorder}`,
              color: tokens.inkPrimary,
            }}
          >
            <span>Manage Wallets</span>
            <ChevronRight size={14} strokeWidth={1.75} />
          </TactileSurface>
          <TactileSurface
            onClick={() => {
              onClose();
              router.push('/wallet?tab=jars');
            }}
            className="flex-1 h-11 rounded-[14px] text-xs font-semibold inline-flex items-center justify-center gap-1"
            style={{
              backgroundColor: tokens.accent,
              color: tokens.onAccent,
            }}
          >
            <span>Manage Jars</span>
            <ChevronRight size={14} strokeWidth={1.75} />
          </TactileSurface>
        </div>
      </div>
    </div>,
    document.body
  );
};
