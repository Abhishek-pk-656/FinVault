import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CreditCard,
  Laptop,
  Receipt,
  X,
} from 'lucide-react-native';
import { useMobileTheme } from '../providers/MobileThemeProvider';
import { useMobilePrivacy } from '../providers/MobilePrivacyProvider';
import { useFinVaultMobile } from '../providers/FinVaultMobileProvider';
import { FONT_FAMILIES } from '../lib/theme/tokens';
import { TopUtilityBar } from '../components/ui/TopUtilityBar';
import { ProportionalLiquidityRibbon } from '../components/ui/ProportionalLiquidityRibbon';
import { CurrentMonthPulseChart } from '../components/ui/CurrentMonthPulseChart';
import { SegmentedEmiTrack } from '../components/ui/SegmentedEmiTrack';
import { BankLogo } from '../components/ui/BankLogo';
import { AccountLabelPill } from '../components/ui/AccountLabelPill';
import { TactilePressable } from '../components/motion/TactilePressable';
import { SmoothCollapsible } from '../components/motion/SmoothCollapsible';
import { FluidSheet } from '../components/motion/FluidSheet';
import { RollingCurrencyText } from '../components/motion/RollingCurrencyText';
import { cardStaggerEnter } from '../components/motion/physics';

const FULL_MONTHS = [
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

export const HomeScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { tokens } = useMobileTheme();
  const reducedMotion = useReducedMotion();
  const { fmt, fmtUnmasked } = useMobilePrivacy();
  const {
    snapshot,
    liquidity,
    safeToSpend,
    setActiveTab,
    setActivityViewMode,
    setWalletTabMode,
    openQuickAdd,
    openSettings,
  } = useFinVaultMobile();

  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const [expandedWalletId, setExpandedWalletId] = useState<string | null>(null);

  const currentMonthPulse = snapshot?.monthlyPulse[snapshot.monthlyPulse.length - 1];
  const monthIdx = snapshot ? Number(snapshot.asOfDate.slice(5, 7)) - 1 : 0;
  const monthTitle = `${FULL_MONTHS[monthIdx] ?? 'This Month'} Pulse`;

  const monthIncome = currentMonthPulse?.incomeMinor ?? 0n;
  const monthExpense = currentMonthPulse?.expenseMinor ?? 0n;
  const monthSaved = monthIncome - monthExpense;
  const savingsPct =
    monthIncome > 0n && monthSaved > 0n ? Number((monthSaved * 100n) / monthIncome) : 0;

  const assetWallets = useMemo(
    () =>
      (snapshot?.accounts ?? []).filter(
        (a) =>
          a.type === 'ASSET' &&
          !a.is_archived &&
          !a.name.toLowerCase().includes('clearing')
      ),
    [snapshot?.accounts]
  );

  const upcomingItems = useMemo(() => {
    if (!snapshot) return [];
    const items: Array<{
      id: string;
      kind: 'bill' | 'emi' | 'card';
      title: string;
      subtitle: string;
      amountMinor: bigint;
      paidCount?: number;
      totalCount?: number;
      onPay: () => void;
    }> = [];

    for (const bill of snapshot.recurringBills) {
      if (!bill.is_active) continue;
      items.push({
        id: `bill-${bill.id}`,
        kind: 'bill',
        title: bill.title,
        subtitle: `Due ${bill.next_due_date}`,
        amountMinor: bill.amount_minor,
        onPay: () =>
          openQuickAdd({
            mode: 'expense',
            amountMinor: bill.amount_minor.toString(),
            walletId: bill.account_id ?? undefined,
            categoryId: bill.category_id ?? undefined,
            description: bill.title,
          }),
      });
    }

    for (const emi of snapshot.emis) {
      if (emi.status !== 'active') continue;
      items.push({
        id: `emi-${emi.id}`,
        kind: 'emi',
        title: emi.title,
        subtitle: `${emi.paid_installments}/${emi.total_installments} paid`,
        amountMinor: emi.installment_minor,
        paidCount: emi.paid_installments,
        totalCount: emi.total_installments,
        onPay: () =>
          openQuickAdd({
            mode: 'emi',
            emiId: emi.id,
            amountMinor: emi.installment_minor.toString(),
            walletId: emi.account_id ?? undefined,
          }),
      });
    }

    for (const acc of snapshot.accounts) {
      if (acc.type === 'LIABILITY' && acc.balance_minor > 0n && !acc.is_archived) {
        items.push({
          id: `card-${acc.id}`,
          kind: 'card',
          title: acc.name,
          subtitle: acc.due_day ? `Due day ${acc.due_day}` : 'Card statement due',
          amountMinor: acc.balance_minor,
          onPay: () =>
            openQuickAdd({
              mode: 'transfer',
              toWalletId: acc.id,
              amountMinor: acc.balance_minor.toString(),
              description: `Pay ${acc.name}`,
            }),
        });
      }
    }

    return items.slice(0, 4);
  }, [snapshot, openQuickAdd]);

  const accountsDippedCount = Object.values(liquidity).filter(
    (l) => l.accountType === 'ASSET' && l.freeBalance < 0n
  ).length;

  if (!snapshot) {
    return (
      <View testID="home-screen" style={[styles.screen, { backgroundColor: tokens.canvas }]}>
        <TopUtilityBar title="Home" headingTestID="home-heading" onOpenSettings={openSettings} />
      </View>
    );
  }

  return (
    <View testID="home-screen" style={[styles.screen, { backgroundColor: tokens.canvas }]}>
      <TopUtilityBar title="Home" headingTestID="home-heading" onOpenSettings={openSettings} />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Visual Group 1: Hero Safe-to-Spend Card */}
        <Animated.View entering={cardStaggerEnter(0, reducedMotion)}>
        <TactilePressable
          testID="hero-safe-to-spend-card"
          haptic="light"
          onPress={() => setBreakdownOpen(true)}
          style={[
            styles.heroCard,
            {
              backgroundColor: tokens.heroWashStart,
              borderColor: tokens.heroBorder,
            },
          ]}
        >
          <View style={styles.heroHeader}>
            <Text style={[styles.heroLabel, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold }]}>
              Safe to Spend
            </Text>
            <View style={styles.breakdownTrigger}>
              <Text style={[styles.breakdownText, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                Breakdown
              </Text>
              <ChevronRight size={14} strokeWidth={1.75} color={tokens.inkSecondary} />
            </View>
          </View>

          <RollingCurrencyText
            testID="home-safe-to-spend-amount"
            valueMinor={safeToSpend.safeToSpendMinor}
            style={[
              styles.heroAmount,
              { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.extrabold },
            ]}
          />

          <ProportionalLiquidityRibbon
            freeMinor={safeToSpend.safeToSpendMinor > 0n ? safeToSpend.safeToSpendMinor : 0n}
            jarsMinor={safeToSpend.totalJarActiveMinor}
            cardReserveMinor={safeToSpend.totalCardBillReserveMinor}
            dueSoonMinor={safeToSpend.totalUpcomingDueMinor}
          />

          <Text style={[styles.heroMeta, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
            Liquid {fmt(safeToSpend.totalRealBalanceMinor, { compact: true })} • Jars{' '}
            {fmt(safeToSpend.totalJarActiveMinor, { compact: true })} • Due{' '}
            {fmt(safeToSpend.totalUpcomingDueMinor, { compact: true })}
          </Text>

          {accountsDippedCount > 0 && (
            <View style={[styles.dipPill, { backgroundColor: tokens.alertBg }]}>
              <AlertTriangle size={13} strokeWidth={1.75} color={tokens.alertInk} />
              <Text style={[styles.dipText, { color: tokens.alertInk, fontFamily: FONT_FAMILIES.semibold }]}>
                {accountsDippedCount} wallet dipped into Jars
              </Text>
            </View>
          )}
        </TactilePressable>
        </Animated.View>

        {/* Visual Group 2: Monthly Pulse (Current-Month Spotlight) */}
        <Animated.View
          entering={cardStaggerEnter(1, reducedMotion)}
          testID="monthly-pulse-card"
          style={[
            styles.card,
            { backgroundColor: tokens.card, borderColor: tokens.cardBorder },
          ]}
        >
          <View style={styles.cardHeader}>
            <View style={styles.pulseTitleRow}>
              <Text style={[styles.cardTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                {monthTitle}
              </Text>
              <View style={[styles.currentPill, { backgroundColor: tokens.activeTabCapsule }]}>
                <View style={[styles.currentDot, { backgroundColor: tokens.accent }]} />
                <Text style={[styles.currentText, { color: tokens.accent, fontFamily: FONT_FAMILIES.semibold }]}>
                  Current
                </Text>
              </View>
            </View>

            <TactilePressable
              testID="home-full-stats-btn"
              haptic="selection"
              onPress={() => {
                setActivityViewMode('stats');
                setActiveTab('activity');
              }}
            >
              <Text style={[styles.linkAction, { color: tokens.accent, fontFamily: FONT_FAMILIES.semibold }]}>
                Full Stats
              </Text>
            </TactilePressable>
          </View>

          <View style={styles.pulseMetricsRow}>
            <View>
              <Text style={[styles.savedFigure, { color: tokens.accent, fontFamily: FONT_FAMILIES.bold }]}>
                Saved {fmt(monthSaved)}
              </Text>
              <Text style={[styles.savedSub, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                {savingsPct}% of income
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[styles.inOutText, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.semibold }]}>
                In {fmt(monthIncome)}
              </Text>
              <Text style={[styles.inOutSub, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                Out {fmt(monthExpense)}
              </Text>
            </View>
          </View>

          <CurrentMonthPulseChart months={snapshot.monthlyPulse} heightPx={86} />
        </Animated.View>

        {/* Visual Group 3: Upcoming (14 Days) Bills & EMIs */}
        <Animated.View
          entering={cardStaggerEnter(2, reducedMotion)}
          testID="upcoming-bills-card"
          style={[
            styles.card,
            { backgroundColor: tokens.card, borderColor: tokens.cardBorder },
          ]}
        >
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
              Upcoming (14 Days)
            </Text>
            <TactilePressable
              haptic="selection"
              onPress={() => {
                setWalletTabMode('emis');
                setActiveTab('wallet');
              }}
            >
              <Text style={[styles.linkAction, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold }]}>
                Manage
              </Text>
            </TactilePressable>
          </View>

          {upcomingItems.length === 0 ? (
            <Text style={[styles.emptyCopy, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
              No pending bills, EMIs, or card statements in the next 14 days.
            </Text>
          ) : (
            <View style={styles.upcomingList}>
              {upcomingItems.map((item, idx) => (
                <View
                  key={item.id}
                  style={[
                    styles.upcomingRow,
                    idx > 0 && { borderTopWidth: 1, borderTopColor: tokens.divider },
                  ]}
                >
                  <View style={styles.upcomingLeft}>
                    <View style={[styles.upcomingIcon, { backgroundColor: tokens.recessed }]}>
                      {item.kind === 'emi' ? (
                        <Laptop size={15} strokeWidth={1.75} color={tokens.inkPrimary} />
                      ) : item.kind === 'card' ? (
                        <CreditCard size={15} strokeWidth={1.75} color={tokens.inkPrimary} />
                      ) : (
                        <Receipt size={15} strokeWidth={1.75} color={tokens.inkPrimary} />
                      )}
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text numberOfLines={1} style={[styles.rowTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.semibold }]}>
                        {item.title}
                      </Text>
                      {item.totalCount ? (
                        <SegmentedEmiTrack
                          compact
                          totalInstallments={item.totalCount}
                          paidInstallments={item.paidCount ?? 0}
                        />
                      ) : (
                        <Text numberOfLines={1} style={[styles.rowSub, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                          {item.subtitle}
                        </Text>
                      )}
                    </View>
                  </View>

                  <View style={styles.upcomingRight}>
                    <Text style={[styles.rowAmount, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.semibold }]}>
                      {fmt(item.amountMinor)}
                    </Text>
                    <TactilePressable
                      haptic="medium"
                      onPress={item.onPay}
                      style={[
                        styles.payPill,
                        { backgroundColor: tokens.card, borderColor: tokens.cardBorder },
                      ]}
                    >
                      <Text style={[styles.payPillText, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                        Pay
                      </Text>
                    </TactilePressable>
                  </View>
                </View>
              ))}
            </View>
          )}
        </Animated.View>
      </ScrollView>

      {/* Velocity-Aware Liquidity Breakdown Bottom Sheet */}
      <FluidSheet
        visible={breakdownOpen}
        onClose={() => setBreakdownOpen(false)}
        sheetStyle={[
          styles.sheetContainer,
          {
            backgroundColor: tokens.canvas,
            borderColor: tokens.cardBorder,
            paddingBottom: Math.max(insets.bottom, 16) + 12,
          },
        ]}
      >
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                Fund Distribution
              </Text>
              <TactilePressable haptic="selection" onPress={() => setBreakdownOpen(false)}>
                <X size={20} strokeWidth={1.75} color={tokens.inkSecondary} />
              </TactilePressable>
            </View>

            <ScrollView contentContainerStyle={styles.sheetScroll} showsVerticalScrollIndicator={false}>
              <View
                style={[
                  styles.sheetHero,
                  { backgroundColor: tokens.heroWashStart, borderColor: tokens.heroBorder },
                ]}
              >
                <Text style={[styles.sheetHeroAmt, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.extrabold }]}>
                  {fmtUnmasked(safeToSpend.safeToSpendMinor)} Free
                </Text>
                <ProportionalLiquidityRibbon
                  freeMinor={safeToSpend.safeToSpendMinor > 0n ? safeToSpend.safeToSpendMinor : 0n}
                  jarsMinor={safeToSpend.totalJarActiveMinor}
                  cardReserveMinor={safeToSpend.totalCardBillReserveMinor}
                  dueSoonMinor={safeToSpend.totalUpcomingDueMinor}
                />
              </View>

              {assetWallets.map((w) => {
                const liq = liquidity[w.id];
                const free = liq?.freeBalance ?? w.balance_minor;
                const expanded = expandedWalletId === w.id;
                const isDip = free < 0n;

                return (
                  <View
                    key={w.id}
                    style={[
                      styles.walletBreakCard,
                      { backgroundColor: tokens.card, borderColor: tokens.cardBorder },
                    ]}
                  >
                    <TactilePressable
                      haptic="selection"
                      onPress={() => setExpandedWalletId(expanded ? null : w.id)}
                      style={styles.walletBreakHeader}
                    >
                      <View style={styles.walletBreakLeft}>
                        <BankLogo bankSlug={w.bank_slug} isCash={w.name.toLowerCase().includes('cash')} size={28} />
                        <View>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Text style={[styles.rowTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                              {w.name}
                            </Text>
                            {w.custom_label && <AccountLabelPill label={w.custom_label} />}
                          </View>
                          <Text
                            style={[
                              styles.rowSub,
                              {
                                color: isDip ? tokens.alertInk : tokens.accent,
                                fontFamily: FONT_FAMILIES.semibold,
                              },
                            ]}
                          >
                            Free {fmt(free)}
                          </Text>
                        </View>
                      </View>
                      {expanded ? (
                        <ChevronUp size={16} color={tokens.inkSecondary} />
                      ) : (
                        <ChevronDown size={16} color={tokens.inkSecondary} />
                      )}
                    </TactilePressable>

                    <SmoothCollapsible open={expanded} style={styles.walletBreakDetail}>
                      <View style={styles.detailLine}>
                        <Text style={{ color: tokens.inkSecondary, fontSize: 12 }}>Real Ledger</Text>
                        <Text style={{ color: tokens.inkPrimary, fontSize: 12, fontFamily: FONT_FAMILIES.semibold }}>
                          {fmt(w.balance_minor)}
                        </Text>
                      </View>
                      <View style={styles.detailLine}>
                        <Text style={{ color: tokens.inkSecondary, fontSize: 12 }}>Jar Reserved</Text>
                        <Text style={{ color: tokens.inkPrimary, fontSize: 12, fontFamily: FONT_FAMILIES.semibold }}>
                          {fmt(liq?.jarReserved ?? 0n)}
                        </Text>
                      </View>
                      <View style={styles.detailLine}>
                        <Text style={{ color: tokens.inkSecondary, fontSize: 12 }}>Card Reserve &amp; Bills</Text>
                        <Text style={{ color: tokens.inkPrimary, fontSize: 12, fontFamily: FONT_FAMILIES.semibold }}>
                          {fmt((liq?.cardBillReserve ?? 0n) + (liq?.upcomingDue ?? 0n))}
                        </Text>
                      </View>
                    </SmoothCollapsible>
                  </View>
                );
              })}
            </ScrollView>

            <View style={styles.sheetFooter}>
              <TactilePressable
                haptic="medium"
                onPress={() => {
                  setBreakdownOpen(false);
                  setWalletTabMode('accounts');
                  setActiveTab('wallet');
                }}
                style={[styles.footerBtn, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder }]}
              >
                <Text style={{ color: tokens.inkPrimary, fontSize: 13, fontFamily: FONT_FAMILIES.bold }}>
                  Manage Wallets
                </Text>
              </TactilePressable>
              <TactilePressable
                haptic="medium"
                onPress={() => {
                  setBreakdownOpen(false);
                  setWalletTabMode('jars');
                  setActiveTab('wallet');
                }}
                style={[styles.footerBtn, { backgroundColor: tokens.accent, borderColor: tokens.accent }]}
              >
                <Text style={{ color: tokens.onAccent, fontSize: 13, fontFamily: FONT_FAMILIES.bold }}>
                  Manage Jars
                </Text>
              </TactilePressable>
            </View>
      </FluidSheet>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 118,
    gap: 16,
  },
  heroCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    gap: 12,
    elevation: 2,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroLabel: {
    fontSize: 13,
  },
  breakdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  breakdownText: {
    fontSize: 12,
  },
  heroAmount: {
    fontSize: 40,
    lineHeight: 46,
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
  },
  heroMeta: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  dipPill: {
    alignSelf: 'flex-start',
    borderRadius: 9999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dipText: {
    fontSize: 11,
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    gap: 14,
    elevation: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pulseTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    fontSize: 16,
  },
  currentPill: {
    borderRadius: 9999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  currentDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  currentText: {
    fontSize: 10,
  },
  linkAction: {
    fontSize: 13,
  },
  pulseMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  savedFigure: {
    fontSize: 20,
    fontVariant: ['tabular-nums'],
  },
  savedSub: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  inOutText: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  inOutSub: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  emptyCopy: {
    fontSize: 12,
    paddingVertical: 6,
  },
  upcomingList: {
    gap: 2,
  },
  upcomingRow: {
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  upcomingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  upcomingIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: {
    fontSize: 14,
  },
  rowSub: {
    fontSize: 11,
  },
  upcomingRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rowAmount: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  payPill: {
    borderRadius: 9999,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  payPillText: {
    fontSize: 11,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 21, 19, 0.45)',
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    maxHeight: '86%',
    paddingTop: 18,
    paddingHorizontal: 16,
    gap: 14,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheetTitle: {
    fontSize: 18,
  },
  sheetScroll: {
    gap: 10,
    paddingBottom: 10,
  },
  sheetHero: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  sheetHeroAmt: {
    fontSize: 24,
    fontVariant: ['tabular-nums'],
  },
  walletBreakCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  walletBreakHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  walletBreakLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  walletBreakDetail: {
    paddingTop: 10,
    marginTop: 10,
    gap: 6,
  },
  detailLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  sheetFooter: {
    flexDirection: 'row',
    gap: 10,
  },
  footerBtn: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
