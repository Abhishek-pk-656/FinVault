'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Coffee, ShoppingBag, Store, Utensils, Wifi } from 'lucide-react';
import {
  CurrentMonthPulseChart,
  LivelyDoughnutChart,
  SlidingSegmentedControl,
  SpendingFlexibilityBar,
  TactileSurface,
  formatCurrencyMinor,
  livelyDataPalette,
  useFinVaultTheme,
  usePrivacyMode,
} from '@finvault/ui';
import { animateBarsRefill, animateStaggerGroups } from '../../lib/motion';
import { classifyTransaction } from '../../lib/export/exporters';
import { useFinVaultWorkspace } from '../providers/FinVaultWebProvider';

interface ActivityStatsTabProps {
  monthKey: string;
  onSelectCategoryInFeed: (categoryId: string) => void;
  onSeeAllExpensesInFeed: () => void;
}

const CHART_PALETTE = [
  livelyDataPalette.moss,
  livelyDataPalette.terracotta,
  livelyDataPalette.marigold,
  livelyDataPalette.teal,
  livelyDataPalette.plum,
];

function distributeWholePercents(amounts: ReadonlyArray<bigint>): number[] {
  const total = amounts.reduce((s, a) => s + (a > 0n ? a : 0n), 0n);
  if (total <= 0n || amounts.length === 0) return amounts.map(() => 0);

  const base = amounts.map((val, idx) => {
    const pos = val > 0n ? val : 0n;
    const num = pos * 100n;
    return { idx, q: num / total, rem: num % total };
  });

  const assigned = base.reduce((s, b) => s + b.q, 0n);
  let left = 100n - assigned;
  const order = [...base].sort((a, b) => (b.rem > a.rem ? 1 : b.rem < a.rem ? -1 : a.idx - b.idx));

  const out = base.map((b) => Number(b.q));
  for (let i = 0; i < order.length && left > 0n; i++) {
    out[order[i]!.idx]! += 1;
    left -= 1n;
  }
  return out;
}

function extractMerchantLabel(description: string): string {
  const splitEm = description.split('—')[0]?.trim();
  const splitDash = splitEm?.split(' - ')[0]?.trim();
  const cleaned = splitDash || description.trim() || 'Merchant';
  return cleaned.length > 22 ? `${cleaned.slice(0, 20)}..` : cleaned;
}

function renderMerchantIcon(name: string) {
  const lower = name.toLowerCase();
  if (lower.includes('swiggy') || lower.includes('zomato') || lower.includes('dining')) {
    return <Utensils size={16} strokeWidth={1.75} />;
  }
  if (lower.includes('coffee') || lower.includes('cafe') || lower.includes('third wave')) {
    return <Coffee size={16} strokeWidth={1.75} />;
  }
  if (lower.includes('amazon') || lower.includes('flipkart') || lower.includes('shop')) {
    return <ShoppingBag size={16} strokeWidth={1.75} />;
  }
  if (lower.includes('act') || lower.includes('jio') || lower.includes('airtel') || lower.includes('fiber')) {
    return <Wifi size={16} strokeWidth={1.75} />;
  }
  return <Store size={16} strokeWidth={1.75} />;
}

export const ActivityStatsTab: React.FC<ActivityStatsTabProps> = ({
  monthKey,
  onSelectCategoryInFeed,
  onSeeAllExpensesInFeed,
}) => {
  const { tokens } = useFinVaultTheme();
  const { isPrivacyMasked, privacyStyle } = usePrivacyMode();
  const { state, currencyCode, numberFormat } = useFinVaultWorkspace();

  const [breakdownMode, setBreakdownMode] = useState<'expense' | 'income'>('expense');
  const [trendMode, setTrendMode] = useState<'bars' | 'net'>('bars');
  const [activeSliceId, setActiveSliceId] = useState<string | null>(null);
  const statsContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const cleanGroups = animateStaggerGroups(statsContainerRef.current);
    const cleanBars = animateBarsRefill(statsContainerRef.current);
    return () => {
      cleanGroups();
      cleanBars();
    };
  }, [monthKey, breakdownMode, trendMode]);

  const fmt = (minor: bigint, compact = false, showSign = false) =>
    formatCurrencyMinor(minor, {
      currencyCode,
      numberFormat,
      compact,
      showSign,
      privacyMasked: isPrivacyMasked,
    });

  const catMap = useMemo(
    () => new Map(state.categories.map((c) => [c.id, c])),
    [state.categories]
  );

  // Month transactions for Stats aggregation
  const monthTxs = useMemo(() => {
    const inSelectedMonth = state.transactions.filter(
      (tx) => !tx.is_deleted && tx.transaction_date.slice(0, 7) === monthKey
    );
    if (inSelectedMonth.length > 0) return inSelectedMonth;
    return state.transactions.filter((tx) => !tx.is_deleted);
  }, [state.transactions, monthKey]);

  // Where It Went slices + Fixed vs Flexible totals + Top Merchants
  const {
    categoryBreakdown,
    fixedMinor,
    flexibleMinor,
    topMerchants,
  } = useMemo(() => {
    const byCategory = new Map<string, bigint>();
    const byMerchant = new Map<string, { name: string; total: bigint; count: number; isBill: boolean }>();
    let fixed = 0n;
    let flexible = 0n;

    for (const tx of monthTxs) {
      const info = classifyTransaction(tx, state);
      const isExpense = info.kind === 'EXPENSE';
      const isIncome = info.kind === 'INCOME';

      if (isExpense) {
        const cat = tx.category_id ? catMap.get(tx.category_id) : undefined;
        if (cat?.expense_nature === 'fixed') {
          fixed += info.amountMinor;
        } else {
          flexible += info.amountMinor;
        }

        const mName = extractMerchantLabel(tx.description);
        const curM = byMerchant.get(mName) ?? {
          name: mName,
          total: 0n,
          count: 0,
          isBill: tx.category_id === 'cat-bills' || tx.category_id === 'cat-rent',
        };
        curM.total += info.amountMinor;
        curM.count += 1;
        byMerchant.set(mName, curM);
      }

      if (
        (breakdownMode === 'expense' && isExpense) ||
        (breakdownMode === 'income' && isIncome)
      ) {
        const cid = tx.category_id || (isIncome ? 'cat-salary' : 'cat-other');
        byCategory.set(cid, (byCategory.get(cid) ?? 0n) + info.amountMinor);
      }
    }

    const sortedCategories = Array.from(byCategory.entries())
      .map(([id, amountMinor]) => {
        const cat = catMap.get(id);
        return {
          id,
          label: cat?.name ?? 'General',
          amountMinor,
          capMinor: cat?.monthly_cap_minor ? BigInt(cat.monthly_cap_minor) : null,
        };
      })
      .sort((a, b) => (a.amountMinor < b.amountMinor ? 1 : a.amountMinor > b.amountMinor ? -1 : 0));

    const pcts = distributeWholePercents(sortedCategories.map((c) => c.amountMinor));
    const enrichedSlices = sortedCategories.map((item, idx) => ({
      ...item,
      sharePct: pcts[idx] ?? 0,
      color: CHART_PALETTE[idx % CHART_PALETTE.length]!,
    }));

    const merchants = Array.from(byMerchant.values())
      .filter((m) => !m.name.toLowerCase().includes('salary'))
      .sort((a, b) => (a.total < b.total ? 1 : a.total > b.total ? -1 : 0))
      .slice(0, 4);

    return {
      categoryBreakdown: enrichedSlices,
      fixedMinor: fixed,
      flexibleMinor: flexible,
      topMerchants: merchants,
    };
  }, [monthTxs, state, catMap, breakdownMode]);

  // 6-Month average savings rate using pure BigInt integer math
  const avgSavingsRatePct = useMemo(() => {
    let sumIn = 0n;
    let sumOut = 0n;
    for (const pt of state.monthlyPulse) {
      sumIn += BigInt(pt.incomeMinor || '0');
      sumOut += BigInt(pt.expenseMinor || '0');
    }
    if (sumIn <= 0n || sumIn <= sumOut) return 0;
    const pct = ((sumIn - sumOut) * 100n) / sumIn;
    return Number(pct);
  }, [state.monthlyPulse]);

  const topMerchantMax = topMerchants[0]?.total ?? 1n;

  // Compute max abs net delta for Net Trend bar mode
  const maxAbsNet = useMemo(() => {
    let maxVal = 1n;
    for (const pt of state.monthlyPulse) {
      const diff = BigInt(pt.incomeMinor || '0') - BigInt(pt.expenseMinor || '0');
      const abs = diff < 0n ? -diff : diff;
      if (abs > maxVal) maxVal = abs;
    }
    return maxVal;
  }, [state.monthlyPulse]);

  return (
    <div ref={statsContainerRef} className="space-y-6">
      {/* ROW 1: 7 Cols ("Where It Went") + 5 Cols ("Top Merchants") */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Where It Went (7 cols) */}
        <section
          aria-label="Where It Went"
          data-motion-group="true"
          className="lg:col-span-7 h-full rounded-3xl p-6 flex flex-col justify-between gap-5"
          style={{
            backgroundColor: tokens.card,
            border: `1px solid ${tokens.cardBorder}`,
            boxShadow: tokens.ambientShadow,
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold" style={{ color: tokens.inkPrimary }}>
              Where It Went
            </h2>
            <div className="w-[152px]">
              <SlidingSegmentedControl<'expense' | 'income'>
                ariaLabel="Breakdown type"
                value={breakdownMode}
                onChange={setBreakdownMode}
                options={[
                  { value: 'expense', label: 'Expense' },
                  { value: 'income', label: 'Income' },
                ]}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center flex-1">
            <div className="sm:col-span-5 flex items-center justify-center">
              <LivelyDoughnutChart
                slices={categoryBreakdown.slice(0, 5)}
                activeSliceId={activeSliceId}
                onSelectSlice={(sliceId) => {
                  setActiveSliceId(sliceId);
                  if (sliceId) onSelectCategoryInFeed(sliceId);
                }}
                centerLabel={breakdownMode === 'expense' ? 'Total Spent' : 'Total Income'}
                currencyCode={currencyCode}
                numberFormat={numberFormat}
                privacyMasked={isPrivacyMasked}
                size={184}
              />
            </div>

            <ul className="sm:col-span-7 space-y-3.5">
              {categoryBreakdown.slice(0, 4).map((cat) => {
                const sharePct = cat.sharePct;
                const fillPctRaw = cat.capMinor && cat.capMinor > 0n
                  ? Number((cat.amountMinor * 100n) / cat.capMinor)
                  : sharePct;
                const barWidth = fillPctRaw > 100 ? 100 : fillPctRaw < 8 ? 8 : fillPctRaw;

                return (
                  <li key={cat.id}>
                    <button
                      type="button"
                      onClick={() => onSelectCategoryInFeed(cat.id)}
                      className="w-full text-left space-y-1.5 hover:opacity-85 transition-opacity duration-150"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: cat.color }}
                            aria-hidden="true"
                          />
                          <span
                            className="text-sm font-medium truncate"
                            style={{ color: tokens.inkPrimary }}
                          >
                            {cat.label}
                          </span>
                          <span
                            className="text-[11px] font-medium tabular-nums shrink-0"
                            style={{ color: tokens.inkSecondary }}
                          >
                            {sharePct}%
                            {cat.capMinor ? ` • Cap ${fmt(cat.capMinor, true)}` : ''}
                          </span>
                        </div>
                        <span
                          className="text-sm font-semibold tabular-nums shrink-0"
                          style={{ ...privacyStyle, color: tokens.inkPrimary }}
                        >
                          {fmt(cat.amountMinor)}
                        </span>
                      </div>
                      <div
                        className="w-full h-1.5 rounded-full overflow-hidden"
                        style={{ backgroundColor: tokens.recessed }}
                      >
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${barWidth}%`, backgroundColor: cat.color }}
                        />
                      </div>
                    </button>
                  </li>
                );
              })}

              {categoryBreakdown.length === 0 && (
                <p className="text-xs py-4" style={{ color: tokens.inkSecondary }}>
                  No {breakdownMode} entries logged for this period yet.
                </p>
              )}
            </ul>
          </div>
        </section>

        {/* Top Merchants (5 cols) */}
        <section
          aria-label="Top Merchants"
          data-motion-group="true"
          className="lg:col-span-5 h-full rounded-3xl p-6 flex flex-col justify-between gap-3"
          style={{
            backgroundColor: tokens.card,
            border: `1px solid ${tokens.cardBorder}`,
            boxShadow: tokens.ambientShadow,
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold" style={{ color: tokens.inkPrimary }}>
              Top Merchants
            </h2>
            <TactileSurface
              onClick={onSeeAllExpensesInFeed}
              className="text-xs font-semibold rounded px-1.5 py-0.5"
              style={{ color: tokens.accent }}
            >
              See All
            </TactileSurface>
          </div>

          <ul className="divide-y flex-1 flex flex-col justify-center" style={{ borderColor: tokens.divider }}>
            {topMerchants.map((merchant, idx) => {
              const color = CHART_PALETTE[(idx + 1) % CHART_PALETTE.length]!;
              const widthRaw =
                topMerchantMax > 0n ? Number((merchant.total * 100n) / topMerchantMax) : 20;
              const widthPct = widthRaw < 18 ? 18 : widthRaw > 100 ? 100 : widthRaw;
              const countLabel = merchant.isBill
                ? `${merchant.count} ${merchant.count === 1 ? 'bill' : 'bills'}`
                : `${merchant.count} ${merchant.count === 1 ? 'order' : 'orders'}`;

              return (
                <li
                  key={merchant.name}
                  className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: tokens.recessed,
                        color,
                      }}
                    >
                      {renderMerchantIcon(merchant.name)}
                    </div>
                    <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="text-sm font-medium truncate"
                          style={{ color: tokens.inkPrimary }}
                        >
                          {merchant.name}
                        </span>
                        <span
                          className="text-[11px] font-medium rounded-full px-2 py-0.5 shrink-0 tabular-nums"
                          style={{ backgroundColor: tokens.recessed, color: tokens.inkSecondary }}
                        >
                          {countLabel}
                        </span>
                      </div>
                      <div
                        className="w-full max-w-[144px] h-1 rounded-full overflow-hidden"
                        style={{ backgroundColor: tokens.recessed }}
                      >
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${widthPct}%`, backgroundColor: color }}
                        />
                      </div>
                    </div>
                  </div>
                  <span
                    className="text-sm font-semibold tabular-nums shrink-0"
                    style={{ ...privacyStyle, color: tokens.inkPrimary }}
                  >
                    {fmt(merchant.total)}
                  </span>
                </li>
              );
            })}

            {topMerchants.length === 0 && (
              <p className="text-xs py-6 text-center" style={{ color: tokens.inkSecondary }}>
                Top spending merchants will appear automatically as expenses are added.
              </p>
            )}
          </ul>
        </section>
      </div>

      {/* ROW 2: 4 Cols ("Spending Flexibility") + 8 Cols ("6-Month Cash Flow") */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Soft Sage Tonal Break: Spending Flexibility (4 cols) */}
        <section
          aria-label="Spending Flexibility"
          data-motion-group="true"
          className="lg:col-span-4 h-full rounded-3xl p-6 flex flex-col justify-between gap-4"
          style={{
            background: `linear-gradient(180deg, ${tokens.heroWashStart} 0%, ${tokens.heroWashEnd} 100%)`,
            border: `1px solid ${tokens.heroBorder}`,
            boxShadow: tokens.ambientShadow,
          }}
        >
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold" style={{ color: tokens.inkPrimary }}>
                Spending Flexibility
              </h2>
              <span
                className="text-xs font-medium tabular-nums shrink-0"
                style={{ ...privacyStyle, color: tokens.inkSecondary }}
              >
                {fmt(fixedMinor + flexibleMinor)} total
              </span>
            </div>
            <p className="text-xs" style={{ color: tokens.inkSecondary }}>
              Recurring obligations separated from discretionary lifestyle spend.
            </p>
          </div>

          <div className="space-y-3">
            <SpendingFlexibilityBar
              fixedMinor={fixedMinor}
              flexibleMinor={flexibleMinor}
              currencyCode={currencyCode}
              numberFormat={numberFormat}
              privacyMasked={isPrivacyMasked}
            />
            <div className="flex items-center justify-between text-[11px] pt-1" style={{ color: tokens.inkSecondary }}>
              <span>EMIs, Bills, Rent</span>
              <span>Dining, Travel, Shopping</span>
            </div>
          </div>

          <div
            className="rounded-2xl px-3.5 py-2.5 text-xs font-medium"
            style={{ backgroundColor: tokens.card, color: tokens.inkSecondary }}
          >
            {fixedMinor + flexibleMinor > 0n
              ? `Discretionary headroom is ${
                  distributeWholePercents([fixedMinor, flexibleMinor])[1]
                }% of monthly outflow.`
              : 'Log expenses to analyze fixed vs. flexible split.'}
          </div>
        </section>

        {/* 6-Month Cash Flow (8 cols) */}
        <section
          aria-label="6-Month Cash Flow"
          data-motion-group="true"
          className="lg:col-span-8 h-full rounded-3xl p-6 flex flex-col justify-between gap-4"
          style={{
            backgroundColor: tokens.card,
            border: `1px solid ${tokens.cardBorder}`,
            boxShadow: tokens.ambientShadow,
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold" style={{ color: tokens.inkPrimary }}>
              6-Month Cash Flow
            </h2>
            <div className="w-[128px]">
              <SlidingSegmentedControl<'bars' | 'net'>
                ariaLabel="Cash flow trend view"
                value={trendMode}
                onChange={setTrendMode}
                options={[
                  { value: 'bars', label: 'Bars' },
                  { value: 'net', label: 'Net' },
                ]}
              />
            </div>
          </div>

          {trendMode === 'bars' ? (
            <CurrentMonthPulseChart
              months={state.monthlyPulse}
              heightPx={152}
            />
          ) : (
            <div className="grid grid-cols-6 gap-3 items-end pt-3" style={{ minHeight: '152px' }}>
              {state.monthlyPulse.map((pt) => {
                const net = BigInt(pt.incomeMinor || '0') - BigInt(pt.expenseMinor || '0');
                const abs = net < 0n ? -net : net;
                const hPctRaw = maxAbsNet > 0n ? Number((abs * 100n) / maxAbsNet) : 20;
                const heightPx = ((hPctRaw < 18 ? 18 : hPctRaw) * 96) / 100;
                const positive = net >= 0n;

                return (
                  <div
                    key={pt.monthKey}
                    className="flex flex-col items-center gap-1.5 py-2 px-1 rounded-2xl"
                    style={{
                      backgroundColor: pt.isCurrent ? tokens.activeTabCapsule : 'transparent',
                    }}
                  >
                    <span
                      className="text-[11px] font-semibold tabular-nums"
                      style={{ ...privacyStyle, color: positive ? tokens.accent : tokens.alertInk }}
                    >
                      {fmt(net, true, true)}
                    </span>
                    <div className="h-[96px] flex items-end">
                      <span
                        data-motion-bar="true"
                        className="w-5 rounded-t-md"
                        style={{
                          height: `${heightPx}px`,
                          backgroundColor: positive ? tokens.accent : tokens.alert,
                        }}
                      />
                    </div>
                    <span
                      className="text-xs font-medium"
                      style={{ color: pt.isCurrent ? tokens.inkPrimary : tokens.inkSecondary }}
                    >
                      {pt.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div
            className="pt-3 flex items-center justify-between gap-2 flex-wrap"
            style={{ borderTop: `1px solid ${tokens.divider}` }}
          >
            <span className="text-xs font-medium tabular-nums" style={{ color: tokens.inkSecondary }}>
              Avg savings rate: {avgSavingsRatePct}% over the last 6 months.
            </span>
            <div className="flex items-center gap-4 shrink-0 text-xs" style={{ color: tokens.inkSecondary }}>
              {trendMode === 'bars' ? (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: livelyDataPalette.moss }}
                    />
                    <span>Income</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: livelyDataPalette.terracotta }}
                    />
                    <span>Expense</span>
                  </span>
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: tokens.accent }}
                    />
                    <span>Net Surplus</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: tokens.alert }}
                    />
                    <span>Deficit</span>
                  </span>
                </>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
