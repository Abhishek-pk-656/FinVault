import React, { useMemo, useState } from 'react';
import {
  Alert,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Copy,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react-native';
import {
  computeSpendingFlexibilityMetrics,
  type DoughnutSliceInput,
} from '@finvault/ui/geometry';
import { FONT_FAMILIES, livelyDataPalette } from '../lib/theme/tokens';
import type { MobileTransaction } from '../lib/db/v1-repository';
import { classifyMobileTransaction } from '../lib/db/v1-repository';
import { useMobileTheme } from '../providers/MobileThemeProvider';
import { useMobilePrivacy } from '../providers/MobilePrivacyProvider';
import { useFinVaultMobile } from '../providers/FinVaultMobileProvider';
import { TactilePressable } from '../components/motion/TactilePressable';
import { SlidingSegmentBar } from '../components/motion/SlidingSegmentBar';
import { FluidSheet } from '../components/motion/FluidSheet';
import { RollingCurrencyText } from '../components/motion/RollingCurrencyText';
import { cardStaggerEnter } from '../components/motion/physics';
import { TopUtilityBar } from '../components/ui/TopUtilityBar';
import { CategoryIcon } from '../components/ui/CategoryIcon';
import { LivelyDoughnutChart } from '../components/ui/LivelyDoughnutChart';
import { SpendingFlexibilityBar } from '../components/ui/SpendingFlexibilityBar';
import { CurrentMonthPulseChart } from '../components/ui/CurrentMonthPulseChart';
import { haptics } from '../components/motion/haptics';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

function shiftMonthKey(monthKey: string, delta: -1 | 1): string {
  const y = parseInt(monthKey.slice(0, 4), 10) || 2026;
  const m = (parseInt(monthKey.slice(5, 7), 10) || 1) - 1 + delta;
  const targetYear = m < 0 ? y - 1 : m > 11 ? y + 1 : y;
  const targetMonth = ((m % 12) + 12) % 12;
  return `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthKey: string): string {
  const y = monthKey.slice(0, 4);
  const m = (parseInt(monthKey.slice(5, 7), 10) || 1) - 1;
  return `${MONTH_NAMES[m] ?? 'Jan'} ${y}`;
}

interface EnrichedTxRow {
  tx: MobileTransaction;
  kind: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  amountMinor: bigint;
  walletId: string;
  walletName: string;
  categoryName: string;
  iconName: string | null;
}

export const ActivityScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { tokens } = useMobileTheme();
  const reducedMotion = useReducedMotion();
  const { fmt, isPrivacyMasked } = useMobilePrivacy();
  const {
    snapshot,
    activityViewMode,
    setActivityViewMode,
    openQuickAdd,
    openSettings,
    mutateWorkspace,
  } = useFinVaultMobile();

  const currentMonthKey = useMemo(
    () => (snapshot?.asOfDate ?? new Date().toISOString().slice(0, 10)).slice(0, 7),
    [snapshot?.asOfDate]
  );

  // Feed Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [scopeThisMonth, setScopeThisMonth] = useState(true);
  const [filterAccountId, setFilterAccountId] = useState<string>('ALL');
  const [filterCategoryId, setFilterCategoryId] = useState<string>('ALL');

  // Stats State
  const [statsMonthKey, setStatsMonthKey] = useState<string>(currentMonthKey);
  const [activeSliceId, setActiveSliceId] = useState<string | null>(null);

  // Transaction Detail Modal
  const [selectedRow, setSelectedRow] = useState<EnrichedTxRow | null>(null);
  const [editDesc, setEditDesc] = useState('');
  const [editCatId, setEditCatId] = useState<string>('');
  const [editNotes, setEditNotes] = useState('');

  const categoryMap = useMemo(
    () => new Map((snapshot?.categories ?? []).map((c) => [c.id, c])),
    [snapshot?.categories]
  );

  const assetAndCardAccounts = useMemo(
    () =>
      (snapshot?.accounts ?? []).filter(
        (a) => !a.is_archived && (a.type === 'ASSET' || a.type === 'LIABILITY')
      ),
    [snapshot?.accounts]
  );

  const enrichedAll = useMemo<EnrichedTxRow[]>(() => {
    const accounts = snapshot?.accounts ?? [];
    return (snapshot?.transactions ?? [])
      .filter((t) => !t.is_deleted)
      .map((tx) => {
        const info = classifyMobileTransaction(tx, accounts);
        const cat = tx.category_id ? categoryMap.get(tx.category_id) : undefined;
        return {
          tx,
          kind: info.kind,
          amountMinor: info.amountMinor,
          walletId: info.primaryWalletId,
          walletName: info.walletName,
          categoryName: cat?.name ?? (info.kind === 'TRANSFER' ? 'Transfer' : 'General'),
          iconName: cat?.icon_name ?? (tx.is_refund ? 'rotate-ccw' : null),
        };
      });
  }, [snapshot?.transactions, snapshot?.accounts, categoryMap]);

  const filteredFeed = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedAll.filter((item) => {
      if (scopeThisMonth && !item.tx.transaction_date.startsWith(currentMonthKey)) {
        return false;
      }
      if (filterAccountId !== 'ALL' && item.walletId !== filterAccountId) {
        return false;
      }
      if (filterCategoryId !== 'ALL' && item.tx.category_id !== filterCategoryId) {
        return false;
      }
      if (q) {
        const hay = `${item.tx.description} ${item.categoryName} ${item.walletName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enrichedAll, scopeThisMonth, currentMonthKey, filterAccountId, filterCategoryId, searchQuery]);

  const feedTotals = useMemo(() => {
    let inflow = 0n;
    let outflow = 0n;
    for (const r of filteredFeed) {
      if (r.kind === 'INCOME') inflow += r.amountMinor;
      else if (r.kind === 'EXPENSE') outflow += r.amountMinor;
    }
    return { inflow, outflow, net: inflow - outflow };
  }, [filteredFeed]);

  const feedSections = useMemo(() => {
    const groups = new Map<string, EnrichedTxRow[]>();
    for (const item of filteredFeed) {
      const dateKey = item.tx.transaction_date;
      const arr = groups.get(dateKey);
      if (arr) arr.push(item);
      else groups.set(dateKey, [item]);
    }
    return Array.from(groups.entries()).map(([title, data]) => ({ title, data }));
  }, [filteredFeed]);

  // Stats computation for selected statsMonthKey
  const statsSummary = useMemo(() => {
    const monthRows = enrichedAll.filter((r) => r.tx.transaction_date.startsWith(statsMonthKey));
    const catTotals = new Map<string, { id: string; name: string; iconName: string | null; total: bigint }>();
    const merchantTotals = new Map<string, bigint>();
    let fixedMinor = 0n;
    let flexibleMinor = 0n;
    let totalSpentMinor = 0n;

    for (const r of monthRows) {
      if (r.kind !== 'EXPENSE') continue;
      totalSpentMinor += r.amountMinor;

      const catId = r.tx.category_id ?? 'uncategorized';
      const cat = r.tx.category_id ? categoryMap.get(r.tx.category_id) : undefined;
      const cur = catTotals.get(catId) ?? {
        id: catId,
        name: cat?.name ?? 'General',
        iconName: cat?.icon_name ?? null,
        total: 0n,
      };
      cur.total += r.amountMinor;
      catTotals.set(catId, cur);

      if (cat?.expense_nature === 'fixed') {
        fixedMinor += r.amountMinor;
      } else {
        flexibleMinor += r.amountMinor;
      }

      const merchantName = r.tx.description.split('(')[0]?.trim() || r.tx.description;
      merchantTotals.set(merchantName, (merchantTotals.get(merchantName) ?? 0n) + r.amountMinor);
    }

    const sortedCats = Array.from(catTotals.values()).sort((a, b) =>
      b.total > a.total ? 1 : b.total < a.total ? -1 : 0
    );

    const paletteColors = [
      livelyDataPalette.moss,
      livelyDataPalette.terracotta,
      livelyDataPalette.marigold,
      livelyDataPalette.teal,
      livelyDataPalette.plum,
    ] as const;
    const doughnutSlices: DoughnutSliceInput[] = sortedCats.slice(0, 5).map((c, idx) => ({
      id: c.id,
      label: c.name,
      amountMinor: c.total,
      color: paletteColors[idx % paletteColors.length]!,
    }));

    const otherTotal = sortedCats.slice(5).reduce((s, c) => s + c.total, 0n);
    if (otherTotal > 0n) {
      doughnutSlices.push({
        id: 'other',
        label: 'Other',
        amountMinor: otherTotal,
        color: '#7A837C',
      });
    }

    const topMerchants = Array.from(merchantTotals.entries())
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => (b.amount > a.amount ? 1 : b.amount < a.amount ? -1 : 0))
      .slice(0, 5);

    const flexMetrics = computeSpendingFlexibilityMetrics(fixedMinor, flexibleMinor);

    return {
      totalSpentMinor,
      sortedCats,
      doughnutSlices,
      topMerchants,
      fixedMinor,
      flexibleMinor,
      flexMetrics,
    };
  }, [enrichedAll, statsMonthKey, categoryMap]);

  const handleOpenRowDetail = (row: EnrichedTxRow) => {
    setSelectedRow(row);
    setEditDesc(row.tx.description);
    setEditCatId(row.tx.category_id ?? '');
    setEditNotes(row.tx.notes ?? '');
  };

  const handleSaveRowEdit = async () => {
    if (!selectedRow || !editDesc.trim()) return;
    await mutateWorkspace(async (repo) => {
      await repo.updateTransactionMetadata(selectedRow.tx.id, {
        description: editDesc.trim(),
        transactionDate: selectedRow.tx.transaction_date,
        categoryId: editCatId || null,
        notes: editNotes.trim() || null,
      });
    });
    haptics.success();
    setSelectedRow(null);
  };

  const handleDeleteRow = () => {
    if (!selectedRow) return;
    Alert.alert(
      'Delete & Reverse Entry?',
      `Posts an immutable double-entry reversal for ${selectedRow.tx.description}.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            const target = selectedRow.tx;
            void mutateWorkspace(async (repo, uid) => {
              await repo.deleteTransactionWithReversal(uid, target);
            }).then(() => {
              haptics.success();
              setSelectedRow(null);
            });
          },
        },
      ]
    );
  };

  return (
    <View testID="activity-screen" style={[styles.container, { backgroundColor: tokens.canvas }]}>
      {/* Visual Group 1: Top Utility Bar & Feed/Stats Switcher */}
      <TopUtilityBar
        title="Activity"
        headingTestID="activity-heading"
        onOpenSettings={openSettings}
      />

      <View style={styles.segmentWrap}>
        <SlidingSegmentBar
          value={activityViewMode}
          onChange={setActivityViewMode}
          options={[
            { value: 'feed', label: 'Feed', testID: 'activity-subtab-feed' },
            { value: 'stats', label: 'Stats', testID: 'activity-subtab-stats' },
          ]}
        />
      </View>

      {activityViewMode === 'feed' ? (
        <View style={styles.flex1}>
          {/* Visual Group 2: Search, Filter Chips & Live BigInt Subtotal Strip */}
          <View style={styles.feedControls}>
            <View style={[styles.searchBox, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}>
              <Search size={16} strokeWidth={1.75} color={tokens.inkQuiet} />
              <TextInput
                testID="activity-search-input"
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search merchant, category, wallet..."
                placeholderTextColor={tokens.inkQuiet}
                style={[styles.searchInput, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium }]}
              />
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsScroll}>
              <TactilePressable
                haptic="selection"
                onPress={() => setScopeThisMonth((v) => !v)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: scopeThisMonth ? tokens.activeTabCapsule : tokens.recessed,
                    borderColor: scopeThisMonth ? tokens.heroBorder : tokens.cardBorder,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    { color: scopeThisMonth ? tokens.accent : tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold },
                  ]}
                >
                  {scopeThisMonth ? 'This Month' : 'All Dates'}
                </Text>
              </TactilePressable>

              <TactilePressable
                haptic="selection"
                onPress={() => setFilterAccountId('ALL')}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: filterAccountId === 'ALL' ? tokens.activeTabCapsule : tokens.recessed,
                    borderColor: filterAccountId === 'ALL' ? tokens.heroBorder : tokens.cardBorder,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    { color: filterAccountId === 'ALL' ? tokens.accent : tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold },
                  ]}
                >
                  All Accounts
                </Text>
              </TactilePressable>

              {assetAndCardAccounts.map((acc) => {
                const active = filterAccountId === acc.id;
                return (
                  <TactilePressable
                    key={acc.id}
                    haptic="selection"
                    onPress={() => setFilterAccountId(active ? 'ALL' : acc.id)}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: active ? tokens.activeTabCapsule : tokens.recessed,
                        borderColor: active ? tokens.heroBorder : tokens.cardBorder,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        { color: active ? tokens.accent : tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold },
                      ]}
                    >
                      {acc.name}
                    </Text>
                  </TactilePressable>
                );
              })}

              {(snapshot?.categories ?? []).slice(0, 6).map((cat) => {
                const active = filterCategoryId === cat.id;
                return (
                  <TactilePressable
                    key={cat.id}
                    haptic="selection"
                    onPress={() => setFilterCategoryId(active ? 'ALL' : cat.id)}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: active ? tokens.activeTabCapsule : tokens.recessed,
                        borderColor: active ? tokens.heroBorder : tokens.cardBorder,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        { color: active ? tokens.accent : tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold },
                      ]}
                    >
                      {cat.name}
                    </Text>
                  </TactilePressable>
                );
              })}
            </ScrollView>

            {/* Live BigInt Subtotal Strip */}
            <View style={[styles.subtotalStrip, { backgroundColor: tokens.heroWashStart, borderColor: tokens.heroBorder }]}>
              <View>
                <Text style={[styles.subLabel, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                  Inflow
                </Text>
                <RollingCurrencyText
                  valueMinor={feedTotals.inflow}
                  showSign
                  style={[styles.subVal, { color: tokens.accent, fontFamily: FONT_FAMILIES.bold }]}
                />
              </View>
              <View>
                <Text style={[styles.subLabel, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                  Outflow
                </Text>
                <RollingCurrencyText
                  valueMinor={feedTotals.outflow}
                  style={[styles.subVal, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}
                />
              </View>
              <View>
                <Text style={[styles.subLabel, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                  Net
                </Text>
                <RollingCurrencyText
                  valueMinor={feedTotals.net}
                  showSign
                  style={[
                    styles.subVal,
                    { color: feedTotals.net >= 0n ? tokens.accent : tokens.alert, fontFamily: FONT_FAMILIES.bold },
                  ]}
                />
              </View>
            </View>
          </View>

          {/* Visual Group 3: Virtualized Day-Grouped Feed */}
          <SectionList
            sections={feedSections}
            keyExtractor={(item) => item.tx.id}
            removeClippedSubviews
            initialNumToRender={12}
            maxToRenderPerBatch={12}
            stickySectionHeadersEnabled={false}
            contentContainerStyle={[
              styles.feedListContent,
              { paddingBottom: 120 + insets.bottom },
            ]}
            renderSectionHeader={({ section: { title } }) => (
              <Text style={[styles.dayHeader, { color: tokens.inkQuiet, fontFamily: FONT_FAMILIES.bold }]}>
                {title}
              </Text>
            )}
            renderItem={({ item }) => {
              const isIncome = item.kind === 'INCOME';
              const isTransfer = item.kind === 'TRANSFER';
              const signedAmt = item.kind === 'EXPENSE' ? -item.amountMinor : item.amountMinor;

              return (
                <TactilePressable
                  haptic="light"
                  onPress={() => handleOpenRowDetail(item)}
                  style={[styles.txRowCard, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}
                >
                  <View style={[styles.txIconWrap, { backgroundColor: tokens.recessed }]}>
                    {isTransfer ? (
                      <ArrowLeftRight size={16} strokeWidth={1.75} color={tokens.inkSecondary} />
                    ) : (
                      <CategoryIcon iconName={item.iconName} size={16} color={isIncome ? tokens.accent : tokens.inkPrimary} />
                    )}
                  </View>

                  <View style={styles.txMid}>
                    <Text
                      numberOfLines={1}
                      style={[styles.txTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.semibold }]}
                    >
                      {item.tx.description}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[styles.txSub, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}
                    >
                      {item.categoryName} • {item.walletName}
                    </Text>
                  </View>

                  <Text
                    style={[
                      styles.txAmt,
                      {
                        color: isIncome ? tokens.accent : isTransfer ? tokens.inkSecondary : tokens.inkPrimary,
                        fontFamily: FONT_FAMILIES.bold,
                      },
                    ]}
                  >
                    {fmt(signedAmt, { showSign: item.kind !== 'TRANSFER' })}
                  </Text>
                </TactilePressable>
              );
            }}
            ListEmptyComponent={
              <View style={[styles.emptyCard, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}>
                <Text style={[styles.emptyText, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                  No transactions match the current filter.
                </Text>
              </View>
            }
          />
        </View>
      ) : (
        <ScrollView
          style={styles.flex1}
          contentContainerStyle={[styles.statsScroll, { paddingBottom: 120 + insets.bottom }]}
          showsVerticalScrollIndicator={false}
        >
          {/* Visual Group 2: Month Switcher & Interactive Doughnut */}
          <View style={[styles.monthBar, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}>
            <TactilePressable
              testID="stats-prev-month-btn"
              haptic="selection"
              onPress={() => {
                setActiveSliceId(null);
                setStatsMonthKey((m) => shiftMonthKey(m, -1));
              }}
              style={styles.monthArrow}
            >
              <ChevronLeft size={18} strokeWidth={1.75} color={tokens.inkPrimary} />
            </TactilePressable>

            <Text style={[styles.monthLabel, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
              {formatMonthLabel(statsMonthKey)}
            </Text>

            <TactilePressable
              testID="stats-next-month-btn"
              haptic="selection"
              onPress={() => {
                setActiveSliceId(null);
                setStatsMonthKey((m) => shiftMonthKey(m, 1));
              }}
              style={styles.monthArrow}
            >
              <ChevronRight size={18} strokeWidth={1.75} color={tokens.inkPrimary} />
            </TactilePressable>
          </View>

          <Animated.View
            entering={cardStaggerEnter(0, reducedMotion)}
            testID="stats-doughnut-card"
            style={[styles.cardBlock, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}
          >
            <View style={styles.doughnutCenterWrap}>
              <LivelyDoughnutChart
                slices={statsSummary.doughnutSlices}
                activeSliceId={activeSliceId}
                onSelectSlice={setActiveSliceId}
                size={186}
              />
            </View>

            <View style={styles.catList}>
              {statsSummary.doughnutSlices.map((slice) => {
                const isSelected = activeSliceId === slice.id;
                const val = BigInt(slice.amountMinor);
                const pctInt =
                  statsSummary.totalSpentMinor > 0n
                    ? Number((val * 100n) / statsSummary.totalSpentMinor)
                    : 0;
                return (
                  <TactilePressable
                    key={slice.id}
                    haptic="selection"
                    onPress={() => setActiveSliceId(isSelected ? null : slice.id)}
                    style={[
                      styles.catRow,
                      isSelected && { backgroundColor: tokens.heroWashStart, borderRadius: 10 },
                    ]}
                  >
                    <View style={styles.catLeft}>
                      <View style={[styles.catDot, { backgroundColor: slice.color }]} />
                      <Text style={[styles.catName, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.semibold }]}>
                        {slice.label}
                      </Text>
                    </View>
                    <Text style={[styles.catRight, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                      {isPrivacyMasked ? fmt(val) : `${fmt(val)} (${pctInt}%)`}
                    </Text>
                  </TactilePressable>
                );
              })}
            </View>
          </Animated.View>

          {/* Visual Group 3: Spending Flexibility + Top Merchants + 6-Month Cash Flow */}
          <Animated.View
            entering={cardStaggerEnter(1, reducedMotion)}
            style={[styles.heroBlock, { backgroundColor: tokens.heroWashStart, borderColor: tokens.heroBorder }]}
          >
            <Text style={[styles.sectionTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
              Spending Flexibility
            </Text>
            <SpendingFlexibilityBar
              fixedMinor={statsSummary.fixedMinor}
              flexibleMinor={statsSummary.flexibleMinor}
            />
          </Animated.View>

          <Animated.View
            entering={cardStaggerEnter(2, reducedMotion)}
            style={[styles.cardBlock, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}
          >
            <Text style={[styles.sectionTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
              Top Merchants
            </Text>
            {statsSummary.topMerchants.length === 0 ? (
              <Text style={[styles.emptyText, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                No merchant spend logged in {formatMonthLabel(statsMonthKey)}.
              </Text>
            ) : (
              statsSummary.topMerchants.map((m) => {
                const maxAmt = statsSummary.topMerchants[0]?.amount ?? 1n;
                const widthPct = maxAmt > 0n ? Number((m.amount * 100n) / maxAmt) : 0;
                return (
                  <View key={m.name} style={styles.merchantRow}>
                    <View style={styles.merchantTop}>
                      <Text style={[styles.merchantName, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.semibold }]}>
                        {m.name}
                      </Text>
                      <Text style={[styles.merchantAmt, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                        {fmt(m.amount)}
                      </Text>
                    </View>
                    <View style={[styles.barTrack, { backgroundColor: tokens.recessed }]}>
                      <View
                        style={[
                          styles.barFill,
                          { width: `${Math.max(8, widthPct)}%`, backgroundColor: tokens.accent },
                        ]}
                      />
                    </View>
                  </View>
                );
              })
            )}
          </Animated.View>

          <Animated.View
            entering={cardStaggerEnter(3, reducedMotion)}
            style={[styles.cardBlock, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}
          >
            <Text style={[styles.sectionTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
              6-Month Cash Flow
            </Text>
            <CurrentMonthPulseChart months={snapshot?.monthlyPulse ?? []} heightPx={96} />
          </Animated.View>
        </ScrollView>
      )}

      {/* Velocity-Aware Transaction Detail / Edit / Reverse Sheet */}
      <FluidSheet
        visible={Boolean(selectedRow)}
        onClose={() => setSelectedRow(null)}
        dragEntireSheet
        sheetStyle={[
          styles.sheetCard,
          { backgroundColor: tokens.card, borderColor: tokens.cardBorder, paddingBottom: Math.max(insets.bottom, 20) },
        ]}
      >
            {selectedRow && (
              <>
                <View style={styles.sheetHead}>
                  <Text style={[styles.sheetTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                    Transaction Details
                  </Text>
                  <TactilePressable onPress={() => setSelectedRow(null)}>
                    <X size={20} strokeWidth={1.75} color={tokens.inkSecondary} />
                  </TactilePressable>
                </View>

                <TextInput
                  value={editDesc}
                  onChangeText={setEditDesc}
                  placeholder="Description"
                  placeholderTextColor={tokens.inkQuiet}
                  style={[styles.input, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium }]}
                />

                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>
                  {(snapshot?.categories ?? []).map((c) => {
                    const active = editCatId === c.id;
                    return (
                      <TactilePressable
                        key={c.id}
                        onPress={() => setEditCatId(c.id)}
                        style={[
                          styles.filterChip,
                          {
                            backgroundColor: active ? tokens.activeTabCapsule : tokens.recessed,
                            borderColor: active ? tokens.heroBorder : tokens.cardBorder,
                          },
                        ]}
                      >
                        <Text style={[styles.filterChipText, { color: active ? tokens.accent : tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold }]}>
                          {c.name}
                        </Text>
                      </TactilePressable>
                    );
                  })}
                </ScrollView>

                <TextInput
                  value={editNotes}
                  onChangeText={setEditNotes}
                  placeholder="Optional notes"
                  placeholderTextColor={tokens.inkQuiet}
                  style={[styles.input, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium }]}
                />

                <TactilePressable
                  haptic="medium"
                  onPress={() => void handleSaveRowEdit()}
                  style={[styles.primaryBtn, { backgroundColor: tokens.accent }]}
                >
                  <Text style={[styles.primaryBtnText, { color: tokens.onAccent, fontFamily: FONT_FAMILIES.bold }]}>
                    Save Changes
                  </Text>
                </TactilePressable>

                <View style={styles.actionRow}>
                  <TactilePressable
                    onPress={() => {
                      const row = selectedRow;
                      const amtWhole = (row.amountMinor / 100n).toString();
                      setSelectedRow(null);
                      openQuickAdd({
                        mode: row.kind === 'INCOME' ? 'income' : 'expense',
                        amountMinor: amtWhole,
                        walletId: row.walletId,
                        categoryId: row.tx.category_id ?? undefined,
                        description: row.tx.description,
                      });
                    }}
                    style={[styles.flex1, styles.secondaryActionBtn, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder }]}
                  >
                    <Copy size={14} strokeWidth={1.75} color={tokens.inkPrimary} />
                    <Text style={[styles.secondaryActionText, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.semibold }]}>
                      Duplicate
                    </Text>
                  </TactilePressable>

                  <TactilePressable
                    onPress={() => {
                      const row = selectedRow;
                      const amtWhole = (row.amountMinor / 100n).toString();
                      setSelectedRow(null);
                      openQuickAdd({
                        mode: 'income',
                        isRefund: true,
                        amountMinor: amtWhole,
                        walletId: row.walletId,
                        description: `Refund: ${row.tx.description}`,
                      });
                    }}
                    style={[styles.flex1, styles.secondaryActionBtn, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder }]}
                  >
                    <RotateCcw size={14} strokeWidth={1.75} color={tokens.accent} />
                    <Text style={[styles.secondaryActionText, { color: tokens.accent, fontFamily: FONT_FAMILIES.semibold }]}>
                      Refund
                    </Text>
                  </TactilePressable>

                  <TactilePressable
                    onPress={handleDeleteRow}
                    style={[styles.secondaryActionBtn, { backgroundColor: tokens.alertBg, borderColor: tokens.alertBg }]}
                  >
                    <Trash2 size={14} strokeWidth={1.75} color={tokens.alert} />
                    <Text style={[styles.secondaryActionText, { color: tokens.alert, fontFamily: FONT_FAMILIES.semibold }]}>
                      Reverse
                    </Text>
                  </TactilePressable>
                </View>
              </>
            )}
      </FluidSheet>
    </View>
  );
};

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  container: { flex: 1 },
  segmentWrap: {
    paddingHorizontal: 18,
    paddingBottom: 10,
  },
  feedControls: {
    paddingHorizontal: 18,
    gap: 10,
    marginBottom: 8,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    padding: 0,
  },
  chipsScroll: {
    flexGrow: 0,
  },
  filterChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 8,
  },
  filterChipText: {
    fontSize: 12,
  },
  subtotalStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  subLabel: {
    fontSize: 10,
  },
  subVal: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  feedListContent: {
    paddingHorizontal: 18,
    gap: 8,
  },
  dayHeader: {
    fontSize: 11,
    letterSpacing: 0.6,
    marginTop: 10,
    marginBottom: 4,
  },
  txRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 11,
  },
  txIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txMid: {
    flex: 1,
    minWidth: 0,
  },
  txTitle: {
    fontSize: 14,
  },
  txSub: {
    fontSize: 11,
    marginTop: 2,
  },
  txAmt: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  statsScroll: {
    paddingHorizontal: 18,
    gap: 14,
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  monthArrow: {
    padding: 6,
  },
  monthLabel: {
    fontSize: 14,
  },
  cardBlock: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  heroBlock: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  doughnutCenterWrap: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  catList: {
    gap: 6,
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  catLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  catDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  catName: {
    fontSize: 13,
  },
  catRight: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  sectionTitle: {
    fontSize: 15,
  },
  merchantRow: {
    gap: 5,
  },
  merchantTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  merchantName: {
    fontSize: 13,
  },
  merchantAmt: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  barTrack: {
    height: 7,
    borderRadius: 999,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 999,
  },
  emptyCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    marginTop: 8,
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 21, 19, 0.48)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 18,
    gap: 12,
  },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheetTitle: {
    fontSize: 18,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  primaryBtn: {
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryBtnText: {
    fontSize: 14,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  secondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  secondaryActionText: {
    fontSize: 12,
  },
});
