'use client';

import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import {
  SlidingSegmentedControl,
  TactileSurface,
  useFinVaultTheme,
} from '@finvault/ui';
import { useFinVaultWorkspace } from '../providers/FinVaultWebProvider';
import { ActivityFeedTab } from './ActivityFeedTab';
import { ActivityStatsTab } from './ActivityStatsTab';
import { ExportDataModal } from '../settings/ExportDataModal';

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

function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const y = Number(monthKey.slice(0, 4));
  const m = Number(monthKey.slice(5, 7)) - 1 + deltaMonths;
  const dt = new Date(Date.UTC(y, m, 1));
  return dt.toISOString().slice(0, 7);
}

function formatMonthLabel(monthKey: string): string {
  const y = monthKey.slice(0, 4);
  const mIdx = Number(monthKey.slice(5, 7)) - 1;
  return `${MONTH_FULL[mIdx] ?? 'January'} ${y}`;
}

export const ActivityPageClient: React.FC = () => {
  const searchParams = useSearchParams();
  const { tokens } = useFinVaultTheme();
  const { state } = useFinVaultWorkspace();

  const initialTab = searchParams.get('tab') === 'stats' ? 'stats' : 'feed';
  const initialAccount = searchParams.get('account') ?? '';
  const initialCategory = searchParams.get('category') ?? '';

  const [tab, setTab] = useState<'feed' | 'stats'>(initialTab);
  const [monthKey, setMonthKey] = useState<string>(state.asOfDate.slice(0, 7));
  const [scopeAllMonths, setScopeAllMonths] = useState(false);
  const [accountFilter, setAccountFilter] = useState(initialAccount);
  const [categoryFilter, setCategoryFilter] = useState(initialCategory);
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'income' | 'transfer' | 'refund'>('all');
  const [exportOpen, setExportOpen] = useState(false);

  const monthLabel = useMemo(() => formatMonthLabel(monthKey), [monthKey]);

  return (
    <div className="space-y-6">
      {/* Sub-Header Controls Bar */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="w-[176px]">
          <SlidingSegmentedControl<'feed' | 'stats'>
            ariaLabel="Activity view switcher"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'feed', label: 'Feed' },
              { value: 'stats', label: 'Stats' },
            ]}
          />
        </div>

        <div className="flex items-center gap-2.5">
          {/* Month Selector Pill */}
          <div
            className="inline-flex items-center gap-3 rounded-full px-3.5 py-2"
            style={{
              backgroundColor: tokens.card,
              border: `1px solid ${tokens.cardBorder}`,
              boxShadow: tokens.ambientShadow,
            }}
          >
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => {
                setScopeAllMonths(false);
                setMonthKey((prev) => shiftMonthKey(prev, -1));
              }}
              className="hover:opacity-75 transition-opacity duration-150"
              style={{ color: tokens.inkSecondary }}
            >
              <ChevronLeft size={16} strokeWidth={1.75} />
            </button>
            <span
              className="text-xs font-semibold tabular-nums min-w-[104px] text-center"
              style={{ color: tokens.inkPrimary }}
            >
              {monthLabel}
            </span>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => {
                setScopeAllMonths(false);
                setMonthKey((prev) => shiftMonthKey(prev, 1));
              }}
              className="hover:opacity-75 transition-opacity duration-150"
              style={{ color: tokens.inkSecondary }}
            >
              <ChevronRight size={16} strokeWidth={1.75} />
            </button>
          </div>

          {/* Export Button */}
          <TactileSurface
            data-testid="activity-export-button"
            onClick={() => setExportOpen(true)}
            aria-label="Export statements"
            className="h-10 rounded-full px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold"
            style={{
              backgroundColor: tokens.card,
              border: `1px solid ${tokens.cardBorder}`,
              color: tokens.inkPrimary,
              boxShadow: tokens.ambientShadow,
            }}
          >
            <Download size={14} strokeWidth={1.75} />
            <span>Export</span>
          </TactileSurface>
        </div>
      </div>

      {tab === 'feed' ? (
        <ActivityFeedTab
          monthKey={monthKey}
          scopeAllMonths={scopeAllMonths}
          onToggleScopeAll={setScopeAllMonths}
          accountFilter={accountFilter}
          onAccountFilterChange={setAccountFilter}
          categoryFilter={categoryFilter}
          onCategoryFilterChange={setCategoryFilter}
          typeFilter={typeFilter}
          onTypeFilterChange={setTypeFilter}
        />
      ) : (
        <ActivityStatsTab
          monthKey={monthKey}
          onSelectCategoryInFeed={(catId) => {
            setCategoryFilter(catId);
            setTypeFilter('all');
            setTab('feed');
          }}
          onSeeAllExpensesInFeed={() => {
            setTypeFilter('expense');
            setCategoryFilter('');
            setTab('feed');
          }}
        />
      )}

      <ExportDataModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        defaultAccountId={accountFilter}
        defaultCategoryId={categoryFilter}
      />
    </div>
  );
};
