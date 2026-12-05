import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  PauseCircle,
  Plus,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react-native';
import type { Account, AccountType, Emi, JarType } from '@finvault/db-types';
import { parseDecimalToMinor } from '@finvault/ui/money';
import { FONT_FAMILIES } from '../lib/theme/tokens';
import { useMobileTheme } from '../providers/MobileThemeProvider';
import { useMobilePrivacy } from '../providers/MobilePrivacyProvider';
import { useFinVaultMobile } from '../providers/FinVaultMobileProvider';
import { TactilePressable } from '../components/motion/TactilePressable';
import { SlidingSegmentBar } from '../components/motion/SlidingSegmentBar';
import { FluidSheet } from '../components/motion/FluidSheet';
import { RollingCurrencyText } from '../components/motion/RollingCurrencyText';
import { cardStaggerEnter } from '../components/motion/physics';
import { TopUtilityBar } from '../components/ui/TopUtilityBar';
import { BankLogo } from '../components/ui/BankLogo';
import { AccountLabelPill } from '../components/ui/AccountLabelPill';
import { ProportionalLiquidityRibbon } from '../components/ui/ProportionalLiquidityRibbon';
import { CardVaultPocket } from '../components/ui/CardVaultPocket';
import { LiquidFillJar } from '../components/ui/LiquidFillJar';
import { SegmentedEmiTrack } from '../components/ui/SegmentedEmiTrack';
import { haptics } from '../components/motion/haptics';

const LABEL_PRESETS = ['Primary', 'Savings', 'Daily', 'Loans', 'Credit Card'] as const;
const BANK_SLUGS = ['hdfc', 'icici', 'sbi', 'axis', 'kotak', 'other'] as const;

export const WalletScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);
  const { tokens } = useMobileTheme();
  const reducedMotion = useReducedMotion();
  const { fmt } = useMobilePrivacy();
  const {
    snapshot,
    liquidity,
    jarStates,
    safeToSpend,
    walletTabMode,
    setWalletTabMode,
    openVault,
    openQuickAdd,
    openSettings,
    mutateWorkspace,
  } = useFinVaultMobile();

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [walletTabMode]);

  // Account Detail & Fix Balance Modal
  const [selectedAccount, setSelectedAccount] = useState<Account | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [fixBalanceStr, setFixBalanceStr] = useState('');

  // Add Account Modal
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [newAccName, setNewAccName] = useState('');
  const [newAccType, setNewAccType] = useState<AccountType>('ASSET');
  const [newAccLabel, setNewAccLabel] = useState('Savings');
  const [newAccBankSlug, setNewAccBankSlug] = useState('hdfc');
  const [newAccBalStr, setNewAccBalStr] = useState('');
  const [newAccDueDay, setNewAccDueDay] = useState('22');

  // Jar Modals
  const [showAddJar, setShowAddJar] = useState(false);
  const [newJarName, setNewJarName] = useState('');
  const [newJarType, setNewJarType] = useState<JarType>('goal');
  const [newJarTargetStr, setNewJarTargetStr] = useState('');
  const [newJarInitStr, setNewJarInitStr] = useState('');
  const [newJarSourceAccId, setNewJarSourceAccId] = useState('');

  const [selectedJarId, setSelectedJarId] = useState<string | null>(null);
  const [jarActionAmountStr, setJarActionAmountStr] = useState('');
  const [jarActionAccId, setJarActionAccId] = useState('');

  // Add EMI Modal
  const [showAddEmi, setShowAddEmi] = useState(false);
  const [newEmiTitle, setNewEmiTitle] = useState('');
  const [newEmiPrincipalStr, setNewEmiPrincipalStr] = useState('');
  const [newEmiInstallmentsStr, setNewEmiInstallmentsStr] = useState('12');
  const [newEmiRatePctStr, setNewEmiRatePctStr] = useState('0');

  const assetAccounts = useMemo(
    () => (snapshot?.accounts ?? []).filter((a) => !a.is_archived && a.type === 'ASSET'),
    [snapshot]
  );

  const liabilityAccounts = useMemo(
    () => (snapshot?.accounts ?? []).filter((a) => !a.is_archived && a.type === 'LIABILITY'),
    [snapshot]
  );

  const visibleAccounts = useMemo(
    () => [...assetAccounts, ...liabilityAccounts],
    [assetAccounts, liabilityAccounts]
  );

  const totalCardDuesMinor = useMemo(
    () =>
      liabilityAccounts.reduce(
        (acc, a) => acc + (a.balance_minor < 0n ? -a.balance_minor : a.balance_minor),
        0n
      ),
    [liabilityAccounts]
  );

  const jarById = useMemo(
    () => new Map((snapshot?.jars ?? []).map((j) => [j.id, j])),
    [snapshot]
  );

  const selectedJarState = useMemo(
    () => jarStates.find((j) => j.jarId === selectedJarId) ?? null,
    [jarStates, selectedJarId]
  );

  const activeEmis = useMemo(
    () => (snapshot?.emis ?? []).filter((e) => e.status === 'active'),
    [snapshot]
  );

  const closedEmis = useMemo(
    () => (snapshot?.emis ?? []).filter((e) => e.status !== 'active'),
    [snapshot]
  );

  const totalEmiMonthlyMinor = useMemo(
    () => activeEmis.reduce((acc, e) => acc + e.installment_minor, 0n),
    [activeEmis]
  );

  const totalEmiRemainingMinor = useMemo(
    () =>
      activeEmis.reduce((acc, e) => {
        const remCount = BigInt(Math.max(0, e.total_installments - e.paid_installments));
        return acc + remCount * e.installment_minor;
      }, 0n),
    [activeEmis]
  );

  const totalJarsSavedMinor = useMemo(
    () => jarStates.reduce((acc, j) => acc + j.totalAllocatedMinor, 0n),
    [jarStates]
  );

  const totalJarsPausedMinor = useMemo(
    () => jarStates.reduce((acc, j) => acc + j.pausedMinor, 0n),
    [jarStates]
  );

  const handleOpenAccount = (acc: Account) => {
    setSelectedAccount(acc);
    setEditLabel(acc.custom_label || '');
    const absMinor = acc.balance_minor < 0n ? -acc.balance_minor : acc.balance_minor;
    const whole = (absMinor / 100n).toString();
    const frac = (absMinor % 100n).toString().padStart(2, '0');
    setFixBalanceStr(frac === '00' ? whole : `${whole}.${frac}`);
  };

  const handleSaveAccountEdits = async () => {
    if (!selectedAccount) return;
    try {
      const targetMinorAbs = fixBalanceStr.trim() ? parseDecimalToMinor(fixBalanceStr.trim()) : 0n;
      const targetMinor = selectedAccount.type === 'LIABILITY' ? -targetMinorAbs : targetMinorAbs;

      await mutateWorkspace(async (repo, uid) => {
        if ((editLabel.trim() || '') !== (selectedAccount.custom_label || '')) {
          await repo.upsertAccount(uid, {
            id: selectedAccount.id,
            name: selectedAccount.name,
            type: selectedAccount.type,
            customLabel: editLabel.trim() || undefined,
            bankSlug: selectedAccount.bank_slug ?? undefined,
          });
        }
        if (targetMinor !== selectedAccount.balance_minor) {
          await repo.fixAccountBalance(uid, selectedAccount, targetMinor);
        }
      });
      haptics.success();
      setSelectedAccount(null);
    } catch (err) {
      haptics.error();
      Alert.alert('Account Update Error', err instanceof Error ? err.message : 'Unable to save');
    }
  };

  const handleCreateAccount = async () => {
    if (!newAccName.trim()) {
      Alert.alert('Name Required', 'Enter an account or card name.');
      return;
    }
    try {
      const balAbs = newAccBalStr.trim() ? parseDecimalToMinor(newAccBalStr.trim()) : 0n;
      const openingMinor = newAccType === 'LIABILITY' ? -balAbs : balAbs;
      const dueDayNum = parseInt(newAccDueDay, 10);

      await mutateWorkspace(async (repo, uid) => {
        await repo.upsertAccount(uid, {
          name: newAccName.trim(),
          type: newAccType,
          customLabel: newAccLabel,
          bankSlug: newAccBankSlug,
          openingBalanceMinor: openingMinor,
          dueDay: newAccType === 'LIABILITY' && Number.isFinite(dueDayNum) ? dueDayNum : undefined,
        });
      });

      haptics.success();
      setShowAddAccount(false);
      setNewAccName('');
      setNewAccBalStr('');
    } catch (err) {
      haptics.error();
      Alert.alert('Create Account Error', err instanceof Error ? err.message : 'Unable to save');
    }
  };

  const handleCreateJar = async () => {
    if (!newJarName.trim()) {
      Alert.alert('Name Required', 'Enter a savings or rolling jar name.');
      return;
    }
    try {
      const targetMinor = newJarTargetStr.trim() ? parseDecimalToMinor(newJarTargetStr.trim()) : 0n;
      const initMinor = newJarInitStr.trim() ? parseDecimalToMinor(newJarInitStr.trim()) : 0n;
      const srcAcc = newJarSourceAccId || assetAccounts[0]?.id || null;

      await mutateWorkspace(async (repo, uid) => {
        await repo.createJar(uid, {
          name: newJarName.trim(),
          jarType: newJarType,
          targetMinor,
          initialAllocMinor: initMinor,
          sourceAccountId: srcAcc,
        });
      });

      haptics.success();
      setShowAddJar(false);
      setNewJarName('');
      setNewJarTargetStr('');
      setNewJarInitStr('');
    } catch (err) {
      haptics.error();
      Alert.alert('Jar Error', err instanceof Error ? err.message : 'Unable to create jar');
    }
  };

  const handleMoveJarPriority = async (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= jarStates.length) return;
    const ids = jarStates.map((j) => j.jarId);
    const temp = ids[index]!;
    ids[index] = ids[nextIdx]!;
    ids[nextIdx] = temp;
    haptics.selection();
    await mutateWorkspace(async (repo) => {
      await repo.reorderJars(ids);
    });
  };

  const handleJarFundMutation = async (mode: 'topup' | 'withdraw') => {
    if (!selectedJarState) return;
    try {
      const minor = parseDecimalToMinor(jarActionAmountStr.trim() || '0');
      if (minor <= 0n) {
        Alert.alert('Amount Required', 'Enter a positive amount.');
        return;
      }
      const accId = jarActionAccId || assetAccounts[0]?.id;
      if (!accId) {
        Alert.alert('No Asset Account', 'Create an asset account first.');
        return;
      }

      await mutateWorkspace(async (repo, uid) => {
        if (mode === 'topup') {
          await repo.topUpJar(uid, selectedJarState.jarId, accId, minor);
        } else {
          await repo.withdrawFromJar(selectedJarState.jarId, accId, minor);
        }
      });

      haptics.success();
      setJarActionAmountStr('');
    } catch (err) {
      haptics.error();
      Alert.alert('Jar Error', err instanceof Error ? err.message : 'Action failed');
    }
  };

  const handleCreateEmi = async () => {
    if (!newEmiTitle.trim()) {
      Alert.alert('Title Required', 'Enter an EMI title.');
      return;
    }
    try {
      const principalMinor = parseDecimalToMinor(newEmiPrincipalStr.trim() || '0');
      const totalInstallments = Math.max(1, parseInt(newEmiInstallmentsStr, 10) || 12);
      const cleanRateDigits = newEmiRatePctStr.replace(/\D/g, '');
      const interestRateBps = cleanRateDigits ? parseInt(cleanRateDigits, 10) * 100 : 0;

      if (principalMinor <= 0n) {
        Alert.alert('Principal Required', 'Enter principal amount greater than 0.');
        return;
      }

      await mutateWorkspace(async (repo, uid) => {
        await repo.createEmi(uid, {
          title: newEmiTitle.trim(),
          principalMinor,
          totalInstallments,
          interestRateBps,
          accountId: assetAccounts[0]?.id ?? null,
        });
      });

      haptics.success();
      setShowAddEmi(false);
      setNewEmiTitle('');
      setNewEmiPrincipalStr('');
    } catch (err) {
      haptics.error();
      Alert.alert('EMI Error', err instanceof Error ? err.message : 'Unable to save EMI');
    }
  };

  const handleForecloseEmi = (emi: Emi) => {
    const remCount = BigInt(Math.max(1, emi.total_installments - emi.paid_installments));
    const payoffMinor = emi.installment_minor * remCount;
    const payWalletId = assetAccounts[0]?.id;
    if (!payWalletId) {
      Alert.alert('No Asset Account', 'Add a bank wallet first to pay off an EMI.');
      return;
    }

    Alert.alert(
      `Prepay & Close ${emi.title}?`,
      `Pay remaining ${fmt(payoffMinor)} now and release monthly commitment.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Close EMI',
          style: 'default',
          onPress: () => {
            void mutateWorkspace(async (repo, uid) => {
              await repo.payEmi(uid, {
                emi,
                walletAccountId: payWalletId,
                amountMinor: payoffMinor,
                foreclose: true,
              });
            }).then(() => haptics.success());
          },
        },
      ]
    );
  };

  return (
    <View testID="wallet-screen" style={[styles.container, { backgroundColor: tokens.canvas }]}>
      {/* Visual Group 1: Top Utility Header & Segmented Sub-Tab */}
      <TopUtilityBar
        title="Wallet"
        headingTestID="wallet-heading"
        onOpenSettings={openSettings}
      />

      <View style={styles.segmentWrap}>
        <SlidingSegmentBar
          value={walletTabMode}
          onChange={setWalletTabMode}
          options={[
            { value: 'accounts', label: 'Accounts', testID: 'wallet-subtab-accounts' },
            { value: 'jars', label: 'Jars', testID: 'wallet-subtab-jars' },
            { value: 'emis', label: 'EMIs', testID: 'wallet-subtab-emis' },
          ]}
        />
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.flex1}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: 120 + insets.bottom },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {walletTabMode === 'accounts' && (
          <>
            {/* Visual Group 2: Soft Sage Portfolio Summary */}
            <Animated.View
              entering={cardStaggerEnter(0, reducedMotion)}
              style={[
                styles.heroCard,
                {
                  backgroundColor: tokens.heroWashStart,
                  borderColor: tokens.heroBorder,
                },
              ]}
            >
              <View style={styles.heroHeaderRow}>
                <View>
                  <Text style={[styles.heroEyebrow, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold }]}>
                    TOTAL LIQUID ASSETS
                  </Text>
                  <RollingCurrencyText
                    valueMinor={safeToSpend.totalRealBalanceMinor}
                    style={[styles.heroAmount, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.extrabold }]}
                  />
                </View>

                <TactilePressable
                  testID="wallet-add-account-btn"
                  haptic="medium"
                  onPress={() => setShowAddAccount(true)}
                  style={[styles.heroAddBtn, { backgroundColor: tokens.accent }]}
                >
                  <Plus size={14} strokeWidth={2} color={tokens.onAccent} />
                  <Text style={[styles.heroAddText, { color: tokens.onAccent, fontFamily: FONT_FAMILIES.bold }]}>
                    Add
                  </Text>
                </TactilePressable>
              </View>

              <View style={[styles.heroMetricsRow, { borderTopColor: tokens.heroBorder }]}>
                <View>
                  <Text style={[styles.metricLabel, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                    Free to Spend
                  </Text>
                  <RollingCurrencyText
                    valueMinor={safeToSpend.safeToSpendMinor}
                    style={[styles.metricVal, { color: tokens.accent, fontFamily: FONT_FAMILIES.bold }]}
                  />
                </View>
                <View>
                  <Text style={[styles.metricLabel, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                    Card Dues
                  </Text>
                  <RollingCurrencyText
                    valueMinor={totalCardDuesMinor}
                    style={[styles.metricVal, { color: tokens.alert, fontFamily: FONT_FAMILIES.bold }]}
                  />
                </View>
              </View>
            </Animated.View>

            {/* Uniform Account List */}
            <Animated.View
              entering={cardStaggerEnter(1, reducedMotion)}
              style={[styles.listCard, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}
            >
              {visibleAccounts.map((acc, idx) => {
                const liq = liquidity[acc.id];
                const isCard = acc.type === 'LIABILITY';
                const realBal = isCard ? (acc.balance_minor < 0n ? -acc.balance_minor : acc.balance_minor) : acc.balance_minor;
                const freeBal = liq?.freeBalance ?? acc.balance_minor;

                return (
                  <TactilePressable
                    key={acc.id}
                    testID={`wallet-account-row-${idx}`}
                    haptic="light"
                    onPress={() => handleOpenAccount(acc)}
                    style={[
                      styles.accountRow,
                      idx > 0 && { borderTopWidth: 1, borderTopColor: tokens.divider },
                    ]}
                  >
                    <BankLogo bankSlug={acc.bank_slug} isCash={acc.name.toLowerCase().includes('cash')} size={34} />

                    <View style={styles.accountMid}>
                      <View style={styles.accountTitleLine}>
                        <Text
                          numberOfLines={1}
                          style={[styles.accountName, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.semibold }]}
                        >
                          {acc.name}
                        </Text>
                        {acc.custom_label ? <AccountLabelPill label={acc.custom_label} /> : null}
                      </View>
                      {!isCard && liq ? (
                        <View style={styles.miniRibbonWrap}>
                          <ProportionalLiquidityRibbon
                            size="mini"
                            freeMinor={liq.freeBalance}
                            jarsMinor={liq.jarReserved}
                            cardReserveMinor={liq.cardBillReserve}
                            dueSoonMinor={liq.upcomingDue}
                          />
                        </View>
                      ) : (
                        <Text style={[styles.accountSub, { color: tokens.inkQuiet, fontFamily: FONT_FAMILIES.medium }]}>
                          {acc.due_day ? `Due day ${acc.due_day}` : 'Credit line'}
                        </Text>
                      )}
                    </View>

                    <View style={styles.accountRight}>
                      <Text
                        style={[
                          styles.accountBal,
                          {
                            color: isCard ? tokens.alert : tokens.inkPrimary,
                            fontFamily: FONT_FAMILIES.bold,
                          },
                        ]}
                      >
                        {fmt(realBal)}
                      </Text>
                      <Text style={[styles.accountFree, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                        {isCard ? 'Due' : `Free ${fmt(freeBal, { compact: true })}`}
                      </Text>
                    </View>
                  </TactilePressable>
                );
              })}
            </Animated.View>

            {/* Visual Group 3: Physical Card Vault Pocket */}
            <CardVaultPocket
              cards={(snapshot?.vaultSecrets ?? []).map((v) => ({
                id: v.id,
                label: v.label,
                last4: v.last4,
              }))}
              onUnlock={openVault}
              testID="card-vault-unlock-btn"
            />
          </>
        )}

        {walletTabMode === 'jars' && (
          <>
            <Animated.View
              entering={cardStaggerEnter(0, reducedMotion)}
              style={[styles.heroCard, { backgroundColor: tokens.heroWashStart, borderColor: tokens.heroBorder }]}
            >
              <View style={styles.heroHeaderRow}>
                <View>
                  <Text style={[styles.heroEyebrow, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold }]}>
                    RING-FENCED SAVINGS JARS
                  </Text>
                  <RollingCurrencyText
                    valueMinor={totalJarsSavedMinor}
                    style={[styles.heroAmount, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.extrabold }]}
                  />
                </View>
                <TactilePressable
                  testID="wallet-new-jar-btn"
                  haptic="medium"
                  onPress={() => {
                    setNewJarSourceAccId(assetAccounts[0]?.id ?? '');
                    setShowAddJar(true);
                  }}
                  style={[styles.heroAddBtn, { backgroundColor: tokens.accent }]}
                >
                  <Plus size={14} strokeWidth={2} color={tokens.onAccent} />
                  <Text style={[styles.heroAddText, { color: tokens.onAccent, fontFamily: FONT_FAMILIES.bold }]}>
                    New Jar
                  </Text>
                </TactilePressable>
              </View>
              {totalJarsPausedMinor > 0n && (
                <View style={[styles.pausedNotice, { backgroundColor: tokens.alertBg }]}>
                  <PauseCircle size={14} strokeWidth={1.75} color={tokens.alert} />
                  <Text style={[styles.pausedNoticeText, { color: tokens.alert, fontFamily: FONT_FAMILIES.semibold }]}>
                    {fmt(totalJarsPausedMinor)} auto-paused to absorb account deficits
                  </Text>
                </View>
              )}
            </Animated.View>

            <View style={styles.cardsColumn}>
              {jarStates.map((j, idx) => {
                const rawJar = jarById.get(j.jarId);
                const targetMinor = rawJar?.target_amount_minor ?? 0n;
                const jarType = rawJar?.jar_type ?? 'goal';
                const spentMinor = rawJar?.spent_minor ?? 0n;
                return (
                  <TactilePressable
                    key={j.jarId}
                    testID={`jar-card-${idx}`}
                    haptic="light"
                    onPress={() => {
                      setSelectedJarId(j.jarId);
                      setJarActionAccId(assetAccounts[0]?.id ?? '');
                    }}
                    style={[styles.jarCard, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}
                  >
                    <LiquidFillJar
                      activeMinor={j.activeMinor}
                      pausedMinor={j.pausedMinor}
                      targetMinor={targetMinor}
                      jarType={jarType}
                      width={52}
                      height={68}
                    />

                    <View style={styles.jarBody}>
                      <View style={styles.jarTopRow}>
                        <Text
                          numberOfLines={1}
                          style={[styles.jarTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}
                        >
                          #{idx + 1} {j.name || rawJar?.name || 'Jar'}
                        </Text>
                        <View style={styles.jarBadgeRow}>
                          {j.isPaused && (
                            <View style={[styles.badgePill, { backgroundColor: tokens.alertBg }]}>
                              <Text style={[styles.badgeText, { color: tokens.alert, fontFamily: FONT_FAMILIES.semibold }]}>
                                Paused
                              </Text>
                            </View>
                          )}
                          <View style={[styles.badgePill, { backgroundColor: tokens.recessed }]}>
                            <Text style={[styles.badgeText, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold }]}>
                              {jarType === 'rolling' ? 'Rolling' : 'Goal'}
                            </Text>
                          </View>
                        </View>
                      </View>

                      <Text style={[styles.jarAmounts, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                        {fmt(j.activeMinor)}{' '}
                        {targetMinor > 0n && (
                          <Text style={[styles.jarTarget, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                            of {fmt(targetMinor)}
                          </Text>
                        )}
                      </Text>

                      {spentMinor > 0n && (
                        <Text style={[styles.jarSub, { color: tokens.inkQuiet, fontFamily: FONT_FAMILIES.medium }]}>
                          Spent {fmt(spentMinor)} from this jar
                        </Text>
                      )}
                    </View>

                    <View style={styles.reorderCol}>
                      <TactilePressable
                        onPress={() => void handleMoveJarPriority(idx, -1)}
                        disabled={idx === 0}
                        accessibilityLabel="Raise jar priority"
                        style={[styles.orderBtn, { opacity: idx === 0 ? 0.3 : 1 }]}
                      >
                        <ArrowUp size={15} strokeWidth={1.75} color={tokens.inkSecondary} />
                      </TactilePressable>
                      <TactilePressable
                        onPress={() => void handleMoveJarPriority(idx, 1)}
                        disabled={idx === jarStates.length - 1}
                        accessibilityLabel="Lower jar priority"
                        style={[styles.orderBtn, { opacity: idx === jarStates.length - 1 ? 0.3 : 1 }]}
                      >
                        <ArrowDown size={15} strokeWidth={1.75} color={tokens.inkSecondary} />
                      </TactilePressable>
                    </View>
                  </TactilePressable>
                );
              })}
            </View>
          </>
        )}

        {walletTabMode === 'emis' && (
          <>
            <Animated.View
              entering={cardStaggerEnter(0, reducedMotion)}
              style={[styles.heroCard, { backgroundColor: tokens.heroWashStart, borderColor: tokens.heroBorder }]}
            >
              <View style={styles.heroHeaderRow}>
                <View>
                  <Text style={[styles.heroEyebrow, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold }]}>
                    ACTIVE MONTHLY EMIS
                  </Text>
                  <RollingCurrencyText
                    valueMinor={totalEmiMonthlyMinor}
                    suffix="/mo"
                    style={[styles.heroAmount, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.extrabold }]}
                  />
                </View>
                <TactilePressable
                  testID="wallet-new-emi-btn"
                  haptic="medium"
                  onPress={() => setShowAddEmi(true)}
                  style={[styles.heroAddBtn, { backgroundColor: tokens.accent }]}
                >
                  <Plus size={14} strokeWidth={2} color={tokens.onAccent} />
                  <Text style={[styles.heroAddText, { color: tokens.onAccent, fontFamily: FONT_FAMILIES.bold }]}>
                    New EMI
                  </Text>
                </TactilePressable>
              </View>
              <View style={[styles.heroMetricsRow, { borderTopColor: tokens.heroBorder }]}>
                <View>
                  <Text style={[styles.metricLabel, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                    Active Plans
                  </Text>
                  <Text style={[styles.metricVal, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                    {activeEmis.length}
                  </Text>
                </View>
                <View>
                  <Text style={[styles.metricLabel, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                    Total Remaining
                  </Text>
                  <Text style={[styles.metricVal, { color: tokens.alert, fontFamily: FONT_FAMILIES.bold }]}>
                    {fmt(totalEmiRemainingMinor)}
                  </Text>
                </View>
              </View>
            </Animated.View>

            <View style={styles.cardsColumn}>
              {activeEmis.map((emi, idx) => {
                const remCount = BigInt(Math.max(0, emi.total_installments - emi.paid_installments));
                const remTotal = remCount * emi.installment_minor;
                return (
                  <View
                    key={emi.id}
                    testID={`emi-card-${idx}`}
                    style={[styles.emiCard, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}
                  >
                    <View style={styles.emiHead}>
                      <Text style={[styles.emiTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                        {emi.title}
                      </Text>
                      <View style={[styles.badgePill, { backgroundColor: tokens.recessed }]}>
                        <Text style={[styles.badgeText, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold }]}>
                          {emi.paid_installments}/{emi.total_installments}
                        </Text>
                      </View>
                    </View>

                    <SegmentedEmiTrack
                      totalInstallments={emi.total_installments}
                      paidInstallments={emi.paid_installments}
                    />

                    <View style={styles.emiFoot}>
                      <View>
                        <Text style={[styles.metricLabel, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                          Monthly {fmt(emi.installment_minor)} • Left {fmt(remTotal)}
                        </Text>
                      </View>
                      <View style={styles.emiActions}>
                        <TactilePressable
                          haptic="light"
                          onPress={() => handleForecloseEmi(emi)}
                          style={[styles.secondarySmallBtn, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder }]}
                        >
                          <Text style={[styles.secondarySmallText, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.semibold }]}>
                            Close
                          </Text>
                        </TactilePressable>
                        <TactilePressable
                          haptic="medium"
                          onPress={() => {
                            const amtStr = (emi.installment_minor / 100n).toString();
                            openQuickAdd({
                              mode: 'emi',
                              emiId: emi.id,
                              amountMinor: amtStr,
                              description: `EMI: ${emi.title}`,
                            });
                          }}
                          style={[styles.primarySmallBtn, { backgroundColor: tokens.accent }]}
                        >
                          <Text style={[styles.primarySmallText, { color: tokens.onAccent, fontFamily: FONT_FAMILIES.bold }]}>
                            Pay
                          </Text>
                        </TactilePressable>
                      </View>
                    </View>
                  </View>
                );
              })}

              {closedEmis.length > 0 && (
                <View style={styles.closedSection}>
                  <Text style={[styles.closedHeading, { color: tokens.inkQuiet, fontFamily: FONT_FAMILIES.bold }]}>
                    COMPLETED ({closedEmis.length})
                  </Text>
                  {closedEmis.map((emi) => (
                    <View
                      key={emi.id}
                      style={[styles.closedRow, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}
                    >
                      <CheckCircle2 size={16} strokeWidth={1.75} color={tokens.accent} />
                      <Text style={[styles.closedTitle, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                        {emi.title}
                      </Text>
                      <Text style={[styles.closedAmt, { color: tokens.inkQuiet, fontFamily: FONT_FAMILIES.semibold }]}>
                        {fmt(emi.principal_minor)}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          </>
        )}
      </ScrollView>

      {/* Velocity-Aware Account Detail + Fix Balance Sheet */}
      <FluidSheet
        visible={Boolean(selectedAccount)}
        onClose={() => setSelectedAccount(null)}
        dragEntireSheet
        sheetStyle={[
          styles.sheetCard,
          { backgroundColor: tokens.card, borderColor: tokens.cardBorder, paddingBottom: Math.max(insets.bottom, 20) },
        ]}
      >
            <View style={styles.sheetHead}>
              <Text style={[styles.sheetTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                {selectedAccount?.name}
              </Text>
              <TactilePressable onPress={() => setSelectedAccount(null)}>
                <X size={20} strokeWidth={1.75} color={tokens.inkSecondary} />
              </TactilePressable>
            </View>

            {selectedAccount && liquidity[selectedAccount.id] && (
              <View style={[styles.liqDetailBox, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder }]}>
                <Text style={[styles.detailLine, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                  Allocated in Jars: {fmt(liquidity[selectedAccount.id]!.jarReserved)}
                </Text>
                <Text style={[styles.detailLine, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                  Due Soon Reserve: {fmt(liquidity[selectedAccount.id]!.upcomingDue)}
                </Text>
                <Text style={[styles.detailLine, { color: tokens.accent, fontFamily: FONT_FAMILIES.bold }]}>
                  Available Free: {fmt(liquidity[selectedAccount.id]!.freeBalance)}
                </Text>
              </View>
            )}

            <Text style={[styles.fieldLabel, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold }]}>
              Custom Tag
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>
              {LABEL_PRESETS.map((lbl) => (
                <TactilePressable
                  key={lbl}
                  onPress={() => setEditLabel(lbl)}
                  style={[
                    styles.presetChip,
                    {
                      backgroundColor: editLabel === lbl ? tokens.activeTabCapsule : tokens.recessed,
                      borderColor: editLabel === lbl ? tokens.heroBorder : tokens.cardBorder,
                    },
                  ]}
                >
                  <Text style={[styles.presetText, { color: editLabel === lbl ? tokens.accent : tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold }]}>
                    {lbl}
                  </Text>
                </TactilePressable>
              ))}
            </ScrollView>

            <View style={styles.fixLabelRow}>
              <Wrench size={14} strokeWidth={1.75} color={tokens.inkSecondary} />
              <Text style={[styles.fieldLabel, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold, marginBottom: 0 }]}>
                Fix Balance (Double-Entry Reconcile)
              </Text>
            </View>
            <TextInput
              value={fixBalanceStr}
              onChangeText={setFixBalanceStr}
              keyboardType="decimal-pad"
              placeholder="Actual balance"
              placeholderTextColor={tokens.inkQuiet}
              style={[
                styles.input,
                { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold },
              ]}
            />

            <TactilePressable
              haptic="medium"
              onPress={() => void handleSaveAccountEdits()}
              style={[styles.primaryBtn, { backgroundColor: tokens.accent }]}
            >
              <Text style={[styles.primaryBtnText, { color: tokens.onAccent, fontFamily: FONT_FAMILIES.bold }]}>
                Save Account Changes
              </Text>
            </TactilePressable>
      </FluidSheet>

      {/* Velocity-Aware Add Account Sheet */}
      <FluidSheet
        visible={showAddAccount}
        onClose={() => setShowAddAccount(false)}
        dragEntireSheet
        sheetStyle={[
          styles.sheetCard,
          { backgroundColor: tokens.card, borderColor: tokens.cardBorder, paddingBottom: Math.max(insets.bottom, 20) },
        ]}
      >
            <View style={styles.sheetHead}>
              <Text style={[styles.sheetTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                Add Bank Wallet or Card
              </Text>
              <TactilePressable onPress={() => setShowAddAccount(false)}>
                <X size={20} strokeWidth={1.75} color={tokens.inkSecondary} />
              </TactilePressable>
            </View>

            <SlidingSegmentBar
              value={newAccType}
              onChange={(v) => setNewAccType(v)}
              options={[
                { value: 'ASSET', label: 'Bank / Cash' },
                { value: 'LIABILITY', label: 'Credit Card' },
              ]}
            />

            <TextInput
              value={newAccName}
              onChangeText={setNewAccName}
              placeholder={newAccType === 'LIABILITY' ? 'HDFC Millennia Card' : 'SBI Savings'}
              placeholderTextColor={tokens.inkQuiet}
              style={[styles.input, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium }]}
            />

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>
              {BANK_SLUGS.map((b) => (
                <TactilePressable
                  key={b}
                  onPress={() => setNewAccBankSlug(b)}
                  style={[
                    styles.presetChip,
                    {
                      backgroundColor: newAccBankSlug === b ? tokens.activeTabCapsule : tokens.recessed,
                      borderColor: newAccBankSlug === b ? tokens.heroBorder : tokens.cardBorder,
                    },
                  ]}
                >
                  <Text style={[styles.presetText, { color: newAccBankSlug === b ? tokens.accent : tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold }]}>
                    {b.toUpperCase()}
                  </Text>
                </TactilePressable>
              ))}
            </ScrollView>

            <TextInput
              value={newAccLabel}
              onChangeText={setNewAccLabel}
              placeholder="Label (Primary, Savings, Daily...)"
              placeholderTextColor={tokens.inkQuiet}
              style={[styles.input, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium }]}
            />

            <View style={styles.inlineRow}>
              <TextInput
                value={newAccBalStr}
                onChangeText={setNewAccBalStr}
                keyboardType="decimal-pad"
                placeholder={newAccType === 'LIABILITY' ? 'Current Due' : 'Opening Balance'}
                placeholderTextColor={tokens.inkQuiet}
                style={[styles.input, styles.flex1, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium }]}
              />
              {newAccType === 'LIABILITY' && (
                <TextInput
                  value={newAccDueDay}
                  onChangeText={setNewAccDueDay}
                  keyboardType="number-pad"
                  placeholder="Due Day"
                  placeholderTextColor={tokens.inkQuiet}
                  style={[styles.input, { width: 96, backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium }]}
                />
              )}
            </View>

            <TactilePressable
              haptic="medium"
              onPress={() => void handleCreateAccount()}
              style={[styles.primaryBtn, { backgroundColor: tokens.accent }]}
            >
              <Text style={[styles.primaryBtnText, { color: tokens.onAccent, fontFamily: FONT_FAMILIES.bold }]}>
                Create Account
              </Text>
            </TactilePressable>
      </FluidSheet>

      {/* Velocity-Aware New Jar Sheet */}
      <FluidSheet
        visible={showAddJar}
        onClose={() => setShowAddJar(false)}
        dragEntireSheet
        sheetStyle={[
          styles.sheetCard,
          { backgroundColor: tokens.card, borderColor: tokens.cardBorder, paddingBottom: Math.max(insets.bottom, 20) },
        ]}
      >
            <View style={styles.sheetHead}>
              <Text style={[styles.sheetTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                Create Savings Jar
              </Text>
              <TactilePressable onPress={() => setShowAddJar(false)}>
                <X size={20} strokeWidth={1.75} color={tokens.inkSecondary} />
              </TactilePressable>
            </View>

            <SlidingSegmentBar
              value={newJarType}
              onChange={(v) => setNewJarType(v)}
              options={[
                { value: 'goal', label: 'Goal Jar' },
                { value: 'rolling', label: 'Rolling Jar' },
              ]}
            />

            <TextInput
              value={newJarName}
              onChangeText={setNewJarName}
              placeholder="e.g. Emergency Fund, Car Servicing"
              placeholderTextColor={tokens.inkQuiet}
              style={[styles.input, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium }]}
            />

            <View style={styles.inlineRow}>
              <TextInput
                value={newJarTargetStr}
                onChangeText={setNewJarTargetStr}
                keyboardType="decimal-pad"
                placeholder="Target (e.g. 50000)"
                placeholderTextColor={tokens.inkQuiet}
                style={[styles.input, styles.flex1, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium }]}
              />
              <TextInput
                value={newJarInitStr}
                onChangeText={setNewJarInitStr}
                keyboardType="decimal-pad"
                placeholder="Initial Top-Up"
                placeholderTextColor={tokens.inkQuiet}
                style={[styles.input, styles.flex1, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium }]}
              />
            </View>

            <TactilePressable
              haptic="medium"
              onPress={() => void handleCreateJar()}
              style={[styles.primaryBtn, { backgroundColor: tokens.accent }]}
            >
              <Text style={[styles.primaryBtnText, { color: tokens.onAccent, fontFamily: FONT_FAMILIES.bold }]}>
                Create Jar
              </Text>
            </TactilePressable>
      </FluidSheet>

      {/* Velocity-Aware Jar Detail Sheet */}
      <FluidSheet
        visible={Boolean(selectedJarState)}
        onClose={() => setSelectedJarId(null)}
        dragEntireSheet
        sheetStyle={[
          styles.sheetCard,
          { backgroundColor: tokens.card, borderColor: tokens.cardBorder, paddingBottom: Math.max(insets.bottom, 20) },
        ]}
      >
            {selectedJarState && (
              <>
                <View style={styles.sheetHead}>
                  <Text style={[styles.sheetTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                    {selectedJarState.name}
                  </Text>
                  <TactilePressable onPress={() => setSelectedJarId(null)}>
                    <X size={20} strokeWidth={1.75} color={tokens.inkSecondary} />
                  </TactilePressable>
                </View>

                <View style={[styles.liqDetailBox, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder }]}>
                  <Text style={[styles.detailLine, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                    Active Balance: {fmt(selectedJarState.activeMinor)}
                  </Text>
                  <Text style={[styles.detailLine, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                    Topped Up: {fmt(jarById.get(selectedJarState.jarId)?.topped_up_minor ?? 0n)} • Spent:{' '}
                    {fmt(jarById.get(selectedJarState.jarId)?.spent_minor ?? 0n)}
                  </Text>
                </View>

                <TextInput
                  value={jarActionAmountStr}
                  onChangeText={setJarActionAmountStr}
                  keyboardType="decimal-pad"
                  placeholder="Amount to add or withdraw"
                  placeholderTextColor={tokens.inkQuiet}
                  style={[styles.input, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}
                />

                <View style={styles.inlineRow}>
                  <TactilePressable
                    haptic="medium"
                    onPress={() => void handleJarFundMutation('topup')}
                    style={[styles.flex1, styles.primaryBtn, { backgroundColor: tokens.accent }]}
                  >
                    <Text style={[styles.primaryBtnText, { color: tokens.onAccent, fontFamily: FONT_FAMILIES.bold }]}>
                      + Add Funds
                    </Text>
                  </TactilePressable>
                  <TactilePressable
                    haptic="light"
                    onPress={() => void handleJarFundMutation('withdraw')}
                    style={[styles.flex1, styles.secondaryBtn, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder }]}
                  >
                    <Text style={[styles.secondaryBtnText, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.semibold }]}>
                      Withdraw to Free
                    </Text>
                  </TactilePressable>
                </View>

                <TactilePressable
                  haptic="medium"
                  onPress={() => {
                    const jid = selectedJarState.jarId;
                    setSelectedJarId(null);
                    openQuickAdd({ mode: 'expense', jarId: jid });
                  }}
                  style={[styles.secondaryBtn, { backgroundColor: tokens.heroWashStart, borderColor: tokens.heroBorder }]}
                >
                  <Sparkles size={15} strokeWidth={1.75} color={tokens.accent} />
                  <Text style={[styles.secondaryBtnText, { color: tokens.accent, fontFamily: FONT_FAMILIES.bold }]}>
                    Spend Directly from Jar
                  </Text>
                </TactilePressable>
              </>
            )}
      </FluidSheet>

      {/* Velocity-Aware New EMI Sheet */}
      <FluidSheet
        visible={showAddEmi}
        onClose={() => setShowAddEmi(false)}
        dragEntireSheet
        sheetStyle={[
          styles.sheetCard,
          { backgroundColor: tokens.card, borderColor: tokens.cardBorder, paddingBottom: Math.max(insets.bottom, 20) },
        ]}
      >
            <View style={styles.sheetHead}>
              <Text style={[styles.sheetTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                Add Installment Plan
              </Text>
              <TactilePressable onPress={() => setShowAddEmi(false)}>
                <X size={20} strokeWidth={1.75} color={tokens.inkSecondary} />
              </TactilePressable>
            </View>

            <TextInput
              value={newEmiTitle}
              onChangeText={setNewEmiTitle}
              placeholder="e.g. MacBook Air M3, Bike Loan"
              placeholderTextColor={tokens.inkQuiet}
              style={[styles.input, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium }]}
            />

            <View style={styles.inlineRow}>
              <TextInput
                value={newEmiPrincipalStr}
                onChangeText={setNewEmiPrincipalStr}
                keyboardType="decimal-pad"
                placeholder="Principal Amount"
                placeholderTextColor={tokens.inkQuiet}
                style={[styles.input, styles.flex1, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium }]}
              />
              <TextInput
                value={newEmiInstallmentsStr}
                onChangeText={setNewEmiInstallmentsStr}
                keyboardType="number-pad"
                placeholder="Months"
                placeholderTextColor={tokens.inkQuiet}
                style={[styles.input, { width: 92, backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium }]}
              />
            </View>

            <TextInput
              value={newEmiRatePctStr}
              onChangeText={setNewEmiRatePctStr}
              keyboardType="number-pad"
              placeholder="Annual Interest % (integer, e.g. 0 or 12)"
              placeholderTextColor={tokens.inkQuiet}
              style={[styles.input, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium }]}
            />

            <TactilePressable
              haptic="medium"
              onPress={() => void handleCreateEmi()}
              style={[styles.primaryBtn, { backgroundColor: tokens.accent }]}
            >
              <Text style={[styles.primaryBtnText, { color: tokens.onAccent, fontFamily: FONT_FAMILIES.bold }]}>
                Create EMI Schedule
              </Text>
            </TactilePressable>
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
  scrollContent: {
    paddingHorizontal: 18,
    gap: 14,
  },
  heroCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
  },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  heroEyebrow: {
    fontSize: 10,
    letterSpacing: 0.7,
    marginBottom: 4,
  },
  heroAmount: {
    fontSize: 28,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.6,
  },
  heroAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  heroAddText: {
    fontSize: 12,
  },
  heroMetricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  metricLabel: {
    fontSize: 11,
  },
  metricVal: {
    fontSize: 15,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  listCard: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 12,
  },
  accountMid: {
    flex: 1,
    minWidth: 0,
  },
  accountTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 5,
  },
  accountName: {
    fontSize: 14,
    flexShrink: 1,
  },
  miniRibbonWrap: {
    width: '92%',
  },
  accountSub: {
    fontSize: 11,
  },
  accountRight: {
    alignItems: 'flex-end',
  },
  accountBal: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  accountFree: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  pausedNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  pausedNoticeText: {
    fontSize: 11,
    flex: 1,
  },
  cardsColumn: {
    gap: 12,
  },
  jarCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    padding: 13,
    gap: 12,
  },
  jarBody: {
    flex: 1,
    minWidth: 0,
  },
  jarTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: 4,
  },
  jarTitle: {
    fontSize: 14,
    flexShrink: 1,
  },
  jarBadgeRow: {
    flexDirection: 'row',
    gap: 4,
  },
  badgePill: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: {
    fontSize: 10,
  },
  jarAmounts: {
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  jarTarget: {
    fontSize: 12,
  },
  jarSub: {
    fontSize: 11,
    marginTop: 3,
  },
  reorderCol: {
    gap: 4,
  },
  orderBtn: {
    padding: 4,
  },
  emiCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  emiHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  emiTitle: {
    fontSize: 15,
    flex: 1,
    marginRight: 8,
  },
  emiFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  emiActions: {
    flexDirection: 'row',
    gap: 6,
  },
  secondarySmallBtn: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  secondarySmallText: {
    fontSize: 12,
  },
  primarySmallBtn: {
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  primarySmallText: {
    fontSize: 12,
  },
  closedSection: {
    marginTop: 8,
    gap: 8,
  },
  closedHeading: {
    fontSize: 11,
    letterSpacing: 0.7,
  },
  closedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 10,
  },
  closedTitle: {
    flex: 1,
    fontSize: 13,
  },
  closedAmt: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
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
  liqDetailBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  detailLine: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  fieldLabel: {
    fontSize: 12,
  },
  fixLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  presetChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginRight: 8,
  },
  presetText: {
    fontSize: 12,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  primaryBtn: {
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontSize: 14,
  },
  secondaryBtn: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryBtnText: {
    fontSize: 13,
  },
});
