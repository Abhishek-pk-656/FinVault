import React, { useEffect, useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  Delete,
  Pencil,
  SlidersHorizontal,
  X,
} from 'lucide-react-native';
import { parseDecimalToMinor } from '@finvault/ui/money';
import { planJarAutoTopUp, type JarAutoTopUpPlan } from '@finvault/sync-engine/liquidity';
import { distributeSplitMinorUnits } from '@finvault/sync-engine/splits';
import { useMobileTheme } from '../providers/MobileThemeProvider';
import { useMobilePrivacy } from '../providers/MobilePrivacyProvider';
import { useFinVaultMobile, type QuickAddMode } from '../providers/FinVaultMobileProvider';
import { FONT_FAMILIES } from '../lib/theme/tokens';
import { SlidingSegmentBar } from '../components/motion/SlidingSegmentBar';
import { TactilePressable } from '../components/motion/TactilePressable';
import { TactileSwitch } from '../components/motion/TactileSwitch';
import { SmoothCollapsible } from '../components/motion/SmoothCollapsible';
import { FluidDragHandleBar, FluidSheet } from '../components/motion/FluidSheet';
import { FINVAULT_PRESS_SPRING } from '../components/motion/physics';
import { haptics } from '../components/motion/haptics';
import { BankLogo } from '../components/ui/BankLogo';
import { CategoryIcon } from '../components/ui/CategoryIcon';

function applyDigitToInput(cur: string, digit: string): string {
  if (cur === '0' && digit !== '.') return digit;
  if (digit === '.') return cur.includes('.') ? cur : `${cur}.`;
  if (cur.includes('.')) {
    const dec = cur.split('.')[1] ?? '';
    if (dec.length >= 2) return cur;
  }
  if (cur.replace('.', '').length >= 9) return cur;
  return `${cur}${digit}`;
}

export const QuickAddModal: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { tokens } = useMobileTheme();
  const { fmtUnmasked, currencyCode } = useMobilePrivacy();
  const {
    snapshot,
    liquidity,
    jarStates,
    isQuickAddOpen,
    quickAddDraft,
    closeQuickAdd,
    mutateWorkspace,
  } = useFinVaultMobile();

  const [mode, setMode] = useState<QuickAddMode>('expense');
  const [amountInput, setAmountInput] = useState('0');
  const [walletId, setWalletId] = useState('');
  const [toWalletId, setToWalletId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [transactionDate, setTransactionDate] = useState('');
  const [advancedOpen, setAdvancedOpen] = useState(false);

  // Extended links
  const [jarId, setJarId] = useState('');
  const [tripId, setTripId] = useState('');
  const [contactId, setContactId] = useState('');
  const [isRefund, setIsRefund] = useState(false);
  const [billsMenuOpen, setBillsMenuOpen] = useState(false);

  // People state
  const [peopleSubMode, setPeopleSubMode] = useState<'split' | 'lend' | 'borrow' | 'settle'>('split');
  const [selectedContactId, setSelectedContactId] = useState('');
  const [selectedIouId, setSelectedIouId] = useState('');

  // EMI state
  const [emiSubMode, setEmiSubMode] = useState<'pay' | 'new'>('pay');
  const [selectedEmiId, setSelectedEmiId] = useState('');
  const [emiForeclose, setEmiForeclose] = useState(false);
  const [newEmiTitle, setNewEmiTitle] = useState('');
  const [emiTenure, setEmiTenure] = useState(6);

  // Jar Auto Top-Up modal
  const [autoTopUpPrompt, setAutoTopUpPrompt] = useState<{
    jarName: string;
    sourceAccountId: string | null;
    plan: JarAutoTopUpPlan;
  } | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const reducedMotion = useReducedMotion();
  const amountBumpScale = useSharedValue(1);

  const assetWallets = useMemo(
    () =>
      (snapshot?.accounts ?? []).filter(
        (a) => a.type === 'ASSET' && !a.is_archived && !a.name.toLowerCase().includes('clearing')
      ),
    [snapshot?.accounts]
  );

  const paymentWallets = useMemo(
    () =>
      (snapshot?.accounts ?? []).filter(
        (a) =>
          !a.is_archived &&
          (a.type === 'ASSET' || a.type === 'LIABILITY') &&
          !a.name.toLowerCase().includes('clearing')
      ),
    [snapshot?.accounts]
  );

  const expenseCategories = useMemo(
    () => (snapshot?.categories ?? []).filter((c) => c.type === 'expense').slice(0, 8),
    [snapshot?.categories]
  );
  const incomeCategories = useMemo(
    () => (snapshot?.categories ?? []).filter((c) => c.type === 'income'),
    [snapshot?.categories]
  );

  useEffect(() => {
    if (!isQuickAddOpen || !snapshot) return;
    setErrorMsg(null);
    setBillsMenuOpen(false);
    setAdvancedOpen(false);
    setAutoTopUpPrompt(null);

    const nextMode: QuickAddMode = quickAddDraft?.mode ?? 'expense';
    setMode(nextMode);
    const defaultAsset = assetWallets[0]?.id ?? paymentWallets[0]?.id ?? '';
    const secondAsset = assetWallets[1]?.id ?? paymentWallets.find((w) => w.id !== defaultAsset)?.id ?? defaultAsset;

    setWalletId(quickAddDraft?.walletId || defaultAsset);
    setToWalletId(quickAddDraft?.toWalletId || secondAsset);

    if (quickAddDraft?.amountMinor) {
      const bn = BigInt(quickAddDraft.amountMinor);
      const w = bn / 100n;
      const f = bn % 100n;
      setAmountInput(f === 0n ? w.toString() : `${w}.${f.toString().padStart(2, '0')}`);
    } else {
      setAmountInput('0');
    }

    const defCat =
      nextMode === 'income' ? incomeCategories[0]?.id ?? '' : expenseCategories[0]?.id ?? '';
    setCategoryId(quickAddDraft?.categoryId ?? defCat);
    setDescription(quickAddDraft?.description ?? '');
    setTransactionDate(snapshot.asOfDate);
    setJarId(quickAddDraft?.jarId ?? '');
    setTripId(quickAddDraft?.tripId ?? '');
    setContactId(quickAddDraft?.contactId ?? '');
    setIsRefund(Boolean(quickAddDraft?.isRefund));

    setPeopleSubMode(quickAddDraft?.peopleSubMode ?? 'split');
    const firstPerson = snapshot.contacts.find((c) => c.type === 'person');
    setSelectedContactId(quickAddDraft?.contactId || firstPerson?.id || '');
    setSelectedIouId(quickAddDraft?.iouId ?? '');

    const activeEmi =
      snapshot.emis.find((e) => e.id === quickAddDraft?.emiId) ??
      snapshot.emis.find((e) => e.status === 'active');
    setEmiSubMode('pay');
    setEmiForeclose(false);
    setSelectedEmiId(activeEmi?.id ?? '');
    if (nextMode === 'emi' && activeEmi && !quickAddDraft?.amountMinor) {
      const bn = activeEmi.installment_minor;
      const w = bn / 100n;
      const f = bn % 100n;
      setAmountInput(f === 0n ? w.toString() : `${w}.${f.toString().padStart(2, '0')}`);
    }
    setNewEmiTitle('');
  }, [isQuickAddOpen, quickAddDraft, snapshot, assetWallets, paymentWallets, expenseCategories, incomeCategories]);

  const amountMinor = useMemo(() => parseDecimalToMinor(amountInput, 2), [amountInput]);

  const pulseAmountDisplay = () => {
    if (reducedMotion) return;
    amountBumpScale.value = 1.038;
    amountBumpScale.value = withSpring(1, FINVAULT_PRESS_SPRING);
  };

  const amountStageAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: amountBumpScale.value }],
  }));

  const handleKeyPress = (key: string) => {
    pulseAmountDisplay();
    if (key === 'BACKSPACE') {
      setAmountInput((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)));
    } else {
      setAmountInput((prev) => applyDigitToInput(prev, key));
    }
  };

  if (!isQuickAddOpen || !snapshot) return null;

  const commitExpense = async (opts: {
    skipJar: boolean;
    topUpMinor: bigint;
    sourceAccountId: string | null;
  }) => {
    setIsSaving(true);
    setErrorMsg(null);
    const chosenWallet = paymentWallets.find((w) => w.id === walletId);
    const chosenCat = snapshot.categories.find((c) => c.id === categoryId);
    const desc = description.trim() || chosenCat?.name || 'Expense';

    try {
      await mutateWorkspace(async (repo, uid) => {
        await repo.recordExpense(uid, {
          amountMinor,
          walletAccountId: walletId,
          categoryId: categoryId || null,
          description: desc,
          transactionDate,
          jarId: opts.skipJar ? null : jarId || null,
          jarAutoTopUpMinor: opts.topUpMinor,
          jarSourceAccountId: opts.sourceAccountId,
          tripId: tripId || null,
          contactId: contactId || null,
          isCreditCard: chosenWallet?.type === 'LIABILITY',
        });
      });
      haptics.success();
      closeQuickAdd();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save expense');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async () => {
    setErrorMsg(null);
    if (amountMinor <= 0n) {
      setErrorMsg('Enter an amount greater than 0.');
      return;
    }

    if (mode === 'expense') {
      if (!walletId) {
        setErrorMsg('Select a payment wallet.');
        return;
      }
      if (jarId) {
        const js = jarStates.find((j) => j.jarId === jarId);
        if (js && amountMinor > js.activeMinor) {
          const sourceFree = liquidity[walletId]?.freeBalance ?? 0n;
          const plan = planJarAutoTopUp({
            spentMinor: amountMinor,
            jarAvailableMinor: js.activeMinor,
            sourceAccountFreeMinor: sourceFree,
          });
          setAutoTopUpPrompt({
            jarName: js.name || 'Jar',
            sourceAccountId: walletId,
            plan,
          });
          return;
        }
      }
      await commitExpense({ skipJar: false, topUpMinor: 0n, sourceAccountId: null });
      return;
    }

    setIsSaving(true);
    try {
      if (mode === 'income') {
        const cat = snapshot.categories.find((c) => c.id === categoryId);
        await mutateWorkspace(async (repo, uid) => {
          await repo.recordIncome(uid, {
            amountMinor,
            walletAccountId: walletId,
            categoryId: categoryId || null,
            description: description.trim() || cat?.name || (isRefund ? 'Refund' : 'Income'),
            transactionDate,
            isRefund,
            contactId: contactId || null,
          });
        });
      } else if (mode === 'transfer') {
        if (!walletId || !toWalletId || walletId === toWalletId) {
          setErrorMsg('Choose two different accounts to transfer between.');
          setIsSaving(false);
          return;
        }
        const toAcc = paymentWallets.find((w) => w.id === toWalletId);
        await mutateWorkspace(async (repo, uid) => {
          await repo.recordTransfer(uid, {
            amountMinor,
            fromAccountId: walletId,
            toAccountId: toWalletId,
            toIsCreditCard: toAcc?.type === 'LIABILITY',
            description: description.trim() || (toAcc?.type === 'LIABILITY' ? `Pay ${toAcc.name}` : 'Transfer'),
            transactionDate,
          });
        });
      } else if (mode === 'people') {
        const activeIou = snapshot.ious.find((i) => i.id === selectedIouId);
        const contact = snapshot.contacts.find((c) => c.id === selectedContactId);
        const cname = peopleSubMode === 'settle' ? activeIou?.counterparty_name || 'Friend' : contact?.name || 'Friend';
        await mutateWorkspace(async (repo, uid) => {
          await repo.recordPeopleEntry(uid, {
            subMode: peopleSubMode,
            amountMinor,
            walletAccountId: walletId,
            contactId: contact?.id ?? null,
            contactName: cname,
            description: description.trim() || `${peopleSubMode.toUpperCase()} • ${cname}`,
            transactionDate,
            iouId: selectedIouId || null,
          });
        });
      } else if (mode === 'emi') {
        if (emiSubMode === 'pay') {
          const emi = snapshot.emis.find((e) => e.id === selectedEmiId);
          if (!emi) {
            setErrorMsg('Select an active EMI.');
            setIsSaving(false);
            return;
          }
          await mutateWorkspace(async (repo, uid) => {
            await repo.payEmi(uid, {
              emi,
              walletAccountId: walletId,
              amountMinor,
              foreclose: emiForeclose,
            });
          });
        } else {
          await mutateWorkspace(async (repo, uid) => {
            await repo.createEmi(uid, {
              title: newEmiTitle.trim() || 'New EMI Plan',
              principalMinor: amountMinor,
              totalInstallments: emiTenure,
              interestRateBps: 0,
              accountId: walletId,
            });
          });
        }
      }

      haptics.success();
      closeQuickAdd();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save entry.');
    } finally {
      setIsSaving(false);
    }
  };

  const currencySym = currencyCode === 'INR' ? '₹' : currencyCode === 'USD' ? '$' : currencyCode === 'EUR' ? '€' : `${currencyCode} `;
  const activeBills = snapshot.recurringBills.filter((b) => b.is_active);
  const toAcc = paymentWallets.find((w) => w.id === toWalletId);
  const fromFree = liquidity[walletId]?.freeBalance ?? 0n;
  const showJarDipBanner = mode === 'transfer' && amountMinor > 0n && fromFree - amountMinor < 0n;

  const ctaLabel =
    mode === 'expense'
      ? 'Save Expense'
      : mode === 'income'
        ? isRefund
          ? 'Save Refund'
          : 'Save Income'
        : mode === 'transfer'
          ? toAcc?.type === 'LIABILITY'
            ? 'Pay Credit Card'
            : 'Save Transfer'
          : mode === 'people'
            ? peopleSubMode === 'settle'
              ? 'Settle Balance'
              : 'Record Entry'
            : emiSubMode === 'pay'
              ? 'Confirm EMI Payment'
              : 'Create EMI Plan';

  const peopleContacts = snapshot.contacts.filter((c) => c.type === 'person');
  const openIous = snapshot.ious.filter((i) => i.status !== 'SETTLED' && !i.is_deleted);
  const splitPreview =
    mode === 'people' && peopleSubMode === 'split' && amountMinor > 0n
      ? distributeSplitMinorUnits({
          totalAmountMinor: amountMinor,
          method: 'equal',
          participants: [
            { participantId: 'self' },
            { participantId: selectedContactId || 'friend' },
          ],
        }).shares
      : [];

  return (
    <FluidSheet
      visible={isQuickAddOpen}
      onClose={closeQuickAdd}
      variant="full-screen"
    >
      <View
        testID="quick-add-modal"
        style={[
          styles.root,
          {
            backgroundColor: tokens.canvas,
            paddingTop: Math.max(insets.top, 18),
          },
        ]}
      >
        <FluidDragHandleBar onDismiss={closeQuickAdd} />
        {/* Top Bar & 5-Mode Switcher */}
        <View style={styles.topHeaderBlock}>
          <View style={styles.headerRow}>
            <TactilePressable
              testID="quick-add-close-btn"
              haptic="selection"
              onPress={closeQuickAdd}
              style={[styles.closeBtn, { backgroundColor: tokens.tabTrack }]}
            >
              <X size={18} strokeWidth={2} color={tokens.inkPrimary} />
            </TactilePressable>

            <Text style={[styles.headerTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
              New Entry
            </Text>

            <TactilePressable
              haptic="selection"
              onPress={() => setBillsMenuOpen((o) => !o)}
              style={[
                styles.billsBadge,
                { backgroundColor: tokens.card, borderColor: tokens.cardBorder },
              ]}
            >
              <Text style={[styles.billsText, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold }]}>
                Bills ({activeBills.length})
              </Text>
            </TactilePressable>
          </View>

          <SlidingSegmentBar<QuickAddMode>
            variant="moss"
            ariaLabel="Entry mode"
            value={mode}
            onChange={(m) => {
              setMode(m);
              if (m === 'income') setCategoryId(incomeCategories[0]?.id ?? '');
              if (m === 'expense') setCategoryId(expenseCategories[0]?.id ?? '');
            }}
            options={[
              { value: 'expense', label: 'Expense', testID: 'qa-mode-expense' },
              { value: 'income', label: 'Income', testID: 'qa-mode-income' },
              { value: 'transfer', label: 'Transfer', testID: 'qa-mode-transfer' },
              { value: 'people', label: 'People', testID: 'qa-mode-people' },
              { value: 'emi', label: 'EMI', testID: 'qa-mode-emi' },
            ]}
          />
        </View>

        {/* Scrollable Middle Form Stage */}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.formScroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Optional Bills Dropdown */}
          <SmoothCollapsible open={billsMenuOpen}>
            <View style={[styles.billsDropdown, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}>
              {activeBills.map((b) => (
                <TactilePressable
                  key={b.id}
                  haptic="selection"
                  onPress={() => {
                    const whole = b.amount_minor / 100n;
                    setAmountInput(whole.toString());
                    setDescription(b.title);
                    if (b.account_id) setWalletId(b.account_id);
                    if (b.category_id) setCategoryId(b.category_id);
                    setMode('expense');
                    setBillsMenuOpen(false);
                  }}
                  style={styles.billPickRow}
                >
                  <Text style={{ color: tokens.inkPrimary, fontSize: 13, fontFamily: FONT_FAMILIES.semibold }}>
                    {b.title}
                  </Text>
                  <Text style={{ color: tokens.accent, fontSize: 13, fontFamily: FONT_FAMILIES.bold }}>
                    {fmtUnmasked(b.amount_minor)}
                  </Text>
                </TactilePressable>
              ))}
            </View>
          </SmoothCollapsible>

          {/* Hero Amount Display */}
          <Animated.View style={[styles.amountStage, amountStageAnimStyle]}>
            <Text style={[styles.currencySign, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.bold }]}>
              {currencySym}
            </Text>
            <Text
              testID="quick-add-amount-display"
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.amountHeroText, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.extrabold }]}
            >
              {amountInput}
            </Text>
          </Animated.View>

          {errorMsg && (
            <View style={[styles.errorBanner, { backgroundColor: tokens.alertBg, borderColor: tokens.alert }]}>
              <Text style={{ color: tokens.alertInk, fontSize: 12, fontFamily: FONT_FAMILIES.semibold }}>
                {errorMsg}
              </Text>
            </View>
          )}

          {/* EXPENSE OR INCOME MODE */}
          {(mode === 'expense' || mode === 'income') && (
            <View style={styles.sectionStack}>
              <Text style={[styles.fieldLabel, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold }]}>
                {mode === 'income' ? 'Deposit to Wallet' : 'Wallet'}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.walletStrip}>
                {paymentWallets.map((w) => {
                  const selected = w.id === walletId;
                  const free = liquidity[w.id]?.freeBalance ?? w.balance_minor;
                  const isCard = w.type === 'LIABILITY';
                  const isDip = !isCard && free < 0n;
                  return (
                    <TactilePressable
                      key={w.id}
                      testID={`qa-wallet-${w.id}`}
                      haptic="selection"
                      onPress={() => setWalletId(w.id)}
                      style={[
                        styles.walletPill,
                        {
                          backgroundColor: selected ? tokens.activeTabCapsule : tokens.card,
                          borderColor: selected ? tokens.accent : tokens.cardBorder,
                        },
                      ]}
                    >
                      <BankLogo bankSlug={w.bank_slug} isCash={w.name.toLowerCase().includes('cash')} size={20} />
                      <View>
                        <Text style={[styles.walletPillName, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.semibold }]}>
                          {w.name}
                        </Text>
                        <Text
                          style={[
                            styles.walletPillMeta,
                            { color: isDip ? tokens.alertInk : isCard ? tokens.inkSecondary : tokens.accent },
                          ]}
                        >
                          {isCard ? `${fmtUnmasked(w.balance_minor, { compact: true })} due` : `${fmtUnmasked(free, { compact: true })} free`}
                        </Text>
                      </View>
                    </TactilePressable>
                  );
                })}
              </ScrollView>

              <Text style={[styles.fieldLabel, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold }]}>
                Category
              </Text>
              <View style={styles.catGrid}>
                {(mode === 'expense' ? expenseCategories : incomeCategories).map((cat) => {
                  const selected = cat.id === categoryId;
                  return (
                    <TactilePressable
                      key={cat.id}
                      testID={`qa-cat-${cat.id}`}
                      haptic="selection"
                      onPress={() => setCategoryId(cat.id)}
                      style={[
                        styles.catTile,
                        {
                          backgroundColor: selected ? tokens.activeTabCapsule : tokens.card,
                          borderColor: selected ? tokens.accent : tokens.cardBorder,
                        },
                      ]}
                    >
                      <CategoryIcon
                        iconName={cat.icon_name}
                        size={17}
                        color={selected ? tokens.accent : tokens.inkSecondary}
                      />
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.catText,
                          {
                            color: selected ? tokens.inkPrimary : tokens.inkSecondary,
                            fontFamily: selected ? FONT_FAMILIES.bold : FONT_FAMILIES.medium,
                          },
                        ]}
                      >
                        {cat.name}
                      </Text>
                    </TactilePressable>
                  );
                })}
              </View>

              {mode === 'income' && (
                <View style={[styles.switchRow, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}>
                  <Text style={{ color: tokens.inkPrimary, fontSize: 13, fontFamily: FONT_FAMILIES.semibold }}>
                    Mark as Refund
                  </Text>
                  <TactileSwitch
                    checked={isRefund}
                    onCheckedChange={setIsRefund}
                    accessibilityLabel="Mark as Refund"
                  />
                </View>
              )}

              <View style={[styles.descWrap, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}>
                <Pencil size={15} strokeWidth={1.75} color={tokens.inkSecondary} />
                <TextInput
                  testID="quick-add-description-input"
                  value={description}
                  onChangeText={setDescription}
                  placeholder={mode === 'income' ? 'Client / employer note' : 'Chaya with a friend'}
                  placeholderTextColor={tokens.inkQuiet}
                  style={[styles.descInput, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium }]}
                />
              </View>

              {mode === 'expense' && (
                <>
                  <TactilePressable
                    testID="qa-advanced-toggle"
                    haptic="selection"
                    onPress={() => setAdvancedOpen((o) => !o)}
                    style={[styles.advBar, { backgroundColor: tokens.recessed }]}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <SlidersHorizontal size={15} color={tokens.inkSecondary} />
                      <Text style={{ color: tokens.inkPrimary, fontSize: 13, fontFamily: FONT_FAMILIES.semibold }}>
                        Advanced
                      </Text>
                      <Text style={{ color: tokens.inkQuiet, fontSize: 11 }}>
                        Jar, Trip, Split, EMI
                      </Text>
                    </View>
                    {advancedOpen ? (
                      <ChevronUp size={16} color={tokens.inkSecondary} />
                    ) : (
                      <ChevronDown size={16} color={tokens.inkSecondary} />
                    )}
                  </TactilePressable>

                  <SmoothCollapsible open={advancedOpen}>
                    <View style={[styles.advCard, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}>
                      <Text style={[styles.fieldLabel, { color: tokens.inkSecondary }]}>Pay from Jar</Text>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                        <TactilePressable
                          haptic="selection"
                          onPress={() => setJarId('')}
                          style={[
                            styles.miniChip,
                            {
                              backgroundColor: !jarId ? tokens.activeTabCapsule : tokens.recessed,
                              borderColor: !jarId ? tokens.accent : tokens.cardBorder,
                            },
                          ]}
                        >
                          <Text style={{ color: tokens.inkPrimary, fontSize: 11, fontFamily: FONT_FAMILIES.semibold }}>
                            No Jar (Free)
                          </Text>
                        </TactilePressable>
                        {snapshot.jars.map((j) => (
                          <TactilePressable
                            key={j.id}
                            haptic="selection"
                            onPress={() => setJarId(j.id)}
                            style={[
                              styles.miniChip,
                              {
                                backgroundColor: jarId === j.id ? tokens.activeTabCapsule : tokens.recessed,
                                borderColor: jarId === j.id ? tokens.accent : tokens.cardBorder,
                              },
                            ]}
                          >
                            <Text style={{ color: tokens.inkPrimary, fontSize: 11, fontFamily: FONT_FAMILIES.semibold }}>
                              {j.name}
                            </Text>
                          </TactilePressable>
                        ))}
                      </ScrollView>

                      <Text style={[styles.fieldLabel, { color: tokens.inkSecondary, marginTop: 6 }]}>Assign to Trip</Text>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                        <TactilePressable
                          haptic="selection"
                          onPress={() => setTripId('')}
                          style={[
                            styles.miniChip,
                            { backgroundColor: !tripId ? tokens.activeTabCapsule : tokens.recessed, borderColor: tokens.cardBorder },
                          ]}
                        >
                          <Text style={{ color: tokens.inkPrimary, fontSize: 11 }}>None</Text>
                        </TactilePressable>
                        {snapshot.trips.map((t) => (
                          <TactilePressable
                            key={t.id}
                            haptic="selection"
                            onPress={() => setTripId(t.id)}
                            style={[
                              styles.miniChip,
                              {
                                backgroundColor: tripId === t.id ? tokens.activeTabCapsule : tokens.recessed,
                                borderColor: tripId === t.id ? tokens.accent : tokens.cardBorder,
                              },
                            ]}
                          >
                            <Text style={{ color: tokens.inkPrimary, fontSize: 11 }}>{t.name}</Text>
                          </TactilePressable>
                        ))}
                      </ScrollView>

                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                        <TactilePressable
                          haptic="selection"
                          onPress={() => {
                            setMode('people');
                            setPeopleSubMode('split');
                          }}
                          style={[styles.shortcutBtn, { backgroundColor: tokens.recessed }]}
                        >
                          <Text style={{ color: tokens.inkPrimary, fontSize: 11, fontFamily: FONT_FAMILIES.semibold }}>
                            Split with People
                          </Text>
                        </TactilePressable>
                        <TactilePressable
                          haptic="selection"
                          onPress={() => {
                            setMode('emi');
                            setEmiSubMode('new');
                            setNewEmiTitle(description || 'Purchase EMI');
                          }}
                          style={[styles.shortcutBtn, { backgroundColor: tokens.recessed }]}
                        >
                          <Text style={{ color: tokens.inkPrimary, fontSize: 11, fontFamily: FONT_FAMILIES.semibold }}>
                            Convert to EMI
                          </Text>
                        </TactilePressable>
                      </View>
                    </View>
                  </SmoothCollapsible>
                </>
              )}
            </View>
          )}

          {/* TRANSFER MODE */}
          {mode === 'transfer' && (
            <View style={styles.sectionStack}>
              <View style={[styles.transferBox, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}>
                <Text style={[styles.fieldLabel, { color: tokens.inkSecondary }]}>From Wallet</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                  {assetWallets.map((w) => (
                    <TactilePressable
                      key={w.id}
                      haptic="selection"
                      onPress={() => setWalletId(w.id)}
                      style={[
                        styles.miniChip,
                        {
                          backgroundColor: walletId === w.id ? tokens.activeTabCapsule : tokens.recessed,
                          borderColor: walletId === w.id ? tokens.accent : tokens.cardBorder,
                        },
                      ]}
                    >
                      <Text style={{ color: tokens.inkPrimary, fontSize: 12, fontFamily: FONT_FAMILIES.semibold }}>
                        {w.name}
                      </Text>
                    </TactilePressable>
                  ))}
                </ScrollView>

                <View style={styles.swapRow}>
                  <TactilePressable
                    haptic="selection"
                    onPress={() => {
                      const prevFrom = walletId;
                      setWalletId(toWalletId);
                      setToWalletId(prevFrom);
                    }}
                    style={[styles.swapCircle, { backgroundColor: tokens.recessed }]}
                  >
                    <ArrowLeftRight size={14} color={tokens.accent} />
                  </TactilePressable>
                </View>

                <Text style={[styles.fieldLabel, { color: tokens.inkSecondary }]}>To Wallet / Credit Card</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                  {paymentWallets.map((w) => (
                    <TactilePressable
                      key={w.id}
                      haptic="selection"
                      onPress={() => setToWalletId(w.id)}
                      style={[
                        styles.miniChip,
                        {
                          backgroundColor: toWalletId === w.id ? tokens.activeTabCapsule : tokens.recessed,
                          borderColor: toWalletId === w.id ? tokens.accent : tokens.cardBorder,
                        },
                      ]}
                    >
                      <Text style={{ color: tokens.inkPrimary, fontSize: 12, fontFamily: FONT_FAMILIES.semibold }}>
                        {w.name}
                      </Text>
                    </TactilePressable>
                  ))}
                </ScrollView>

                {toAcc?.type === 'LIABILITY' && toAcc.balance_minor > 0n && (
                  <TactilePressable
                    haptic="selection"
                    onPress={() => setAmountInput((toAcc.balance_minor / 100n).toString())}
                    style={[styles.fullDueBtn, { backgroundColor: tokens.activeTabCapsule }]}
                  >
                    <Text style={{ color: tokens.accent, fontSize: 12, fontFamily: FONT_FAMILIES.bold }}>
                      Pay full statement due ({fmtUnmasked(toAcc.balance_minor)})
                    </Text>
                  </TactilePressable>
                )}
              </View>

              {showJarDipBanner && (
                <View style={[styles.errorBanner, { backgroundColor: tokens.alertBg, borderColor: tokens.alert }]}>
                  <Text style={{ color: tokens.alertInk, fontSize: 11, fontFamily: FONT_FAMILIES.semibold }}>
                    Transferring more than Free cash; linked Jar tag will pause or rebalance automatically.
                  </Text>
                </View>
              )}
            </View>
          )}

          {/* PEOPLE MODE */}
          {mode === 'people' && (
            <View style={styles.sectionStack}>
              <SlidingSegmentBar<'split' | 'lend' | 'borrow' | 'settle'>
                ariaLabel="People action"
                value={peopleSubMode}
                onChange={setPeopleSubMode}
                options={[
                  { value: 'split', label: 'Split' },
                  { value: 'lend', label: 'Lend' },
                  { value: 'borrow', label: 'Borrow' },
                  { value: 'settle', label: 'Settle' },
                ]}
              />

              {peopleSubMode === 'settle' ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                  {openIous.map((iou) => (
                    <TactilePressable
                      key={iou.id}
                      haptic="selection"
                      onPress={() => {
                        setSelectedIouId(iou.id);
                        setAmountInput((iou.remaining_balance_minor / 100n).toString());
                      }}
                      style={[
                        styles.miniChip,
                        {
                          backgroundColor: selectedIouId === iou.id ? tokens.activeTabCapsule : tokens.card,
                          borderColor: selectedIouId === iou.id ? tokens.accent : tokens.cardBorder,
                        },
                      ]}
                    >
                      <Text style={{ color: tokens.inkPrimary, fontSize: 12, fontFamily: FONT_FAMILIES.semibold }}>
                        {iou.counterparty_name} ({fmtUnmasked(iou.remaining_balance_minor)})
                      </Text>
                    </TactilePressable>
                  ))}
                </ScrollView>
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                  {peopleContacts.map((p) => (
                    <TactilePressable
                      key={p.id}
                      haptic="selection"
                      onPress={() => setSelectedContactId(p.id)}
                      style={[
                        styles.miniChip,
                        {
                          backgroundColor: selectedContactId === p.id ? tokens.activeTabCapsule : tokens.card,
                          borderColor: selectedContactId === p.id ? tokens.accent : tokens.cardBorder,
                        },
                      ]}
                    >
                      <Text style={{ color: tokens.inkPrimary, fontSize: 12, fontFamily: FONT_FAMILIES.semibold }}>
                        {p.name}
                      </Text>
                    </TactilePressable>
                  ))}
                </ScrollView>
              )}

              {splitPreview.length > 0 && (
                <View style={[styles.splitPreview, { backgroundColor: tokens.heroWashStart, borderColor: tokens.heroBorder }]}>
                  <Text style={{ color: tokens.inkPrimary, fontSize: 12, fontFamily: FONT_FAMILIES.semibold }}>
                    Equal 50/50 split: You {fmtUnmasked(splitPreview[0]?.amountMinor ?? 0n)} • Friend{' '}
                    {fmtUnmasked(splitPreview[1]?.amountMinor ?? 0n)}
                  </Text>
                </View>
              )}
            </View>
          )}

          {/* EMI MODE */}
          {mode === 'emi' && (
            <View style={styles.sectionStack}>
              <SlidingSegmentBar<'pay' | 'new'>
                ariaLabel="EMI sub mode"
                value={emiSubMode}
                onChange={setEmiSubMode}
                options={[
                  { value: 'pay', label: 'Pay EMI' },
                  { value: 'new', label: 'New EMI' },
                ]}
              />

              {emiSubMode === 'pay' ? (
                <View style={styles.sectionStack}>
                  {snapshot.emis
                    .filter((e) => e.status === 'active')
                    .map((emi) => (
                      <TactilePressable
                        key={emi.id}
                        haptic="selection"
                        onPress={() => {
                          setSelectedEmiId(emi.id);
                          setEmiForeclose(false);
                          setAmountInput((emi.installment_minor / 100n).toString());
                        }}
                        style={[
                          styles.emiPickCard,
                          {
                            backgroundColor: selectedEmiId === emi.id ? tokens.activeTabCapsule : tokens.card,
                            borderColor: selectedEmiId === emi.id ? tokens.accent : tokens.cardBorder,
                          },
                        ]}
                      >
                        <Text style={{ color: tokens.inkPrimary, fontSize: 13, fontFamily: FONT_FAMILIES.bold }}>
                          {emi.title}
                        </Text>
                        <Text style={{ color: tokens.accent, fontSize: 13, fontFamily: FONT_FAMILIES.bold }}>
                          {fmtUnmasked(emi.installment_minor)} / mo
                        </Text>
                      </TactilePressable>
                    ))}

                  {selectedEmiId !== '' && (
                    <View style={[styles.switchRow, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder }]}>
                      <Text style={{ color: tokens.inkPrimary, fontSize: 12, fontFamily: FONT_FAMILIES.semibold }}>
                        Prepay / Close Full EMI
                      </Text>
                      <TactileSwitch
                        checked={emiForeclose}
                        onCheckedChange={(next) => {
                          setEmiForeclose(next);
                          const emi = snapshot.emis.find((e) => e.id === selectedEmiId);
                          if (!emi) return;
                          const rem = BigInt(Math.max(1, emi.total_installments - emi.paid_installments));
                          const total = next ? emi.installment_minor * rem : emi.installment_minor;
                          setAmountInput((total / 100n).toString());
                        }}
                        accessibilityLabel="Prepay full EMI"
                      />
                    </View>
                  )}
                </View>
              ) : (
                <View style={styles.sectionStack}>
                  <TextInput
                    value={newEmiTitle}
                    onChangeText={setNewEmiTitle}
                    placeholder="MacBook Pro M4 / Bike Loan"
                    placeholderTextColor={tokens.inkQuiet}
                    style={[
                      styles.descWrap,
                      { backgroundColor: tokens.card, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontSize: 14 },
                    ]}
                  />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {[3, 6, 12, 24].map((m) => (
                      <TactilePressable
                        key={m}
                        haptic="selection"
                        onPress={() => setEmiTenure(m)}
                        style={[
                          styles.tenurePill,
                          {
                            backgroundColor: emiTenure === m ? tokens.activeTabCapsule : tokens.card,
                            borderColor: emiTenure === m ? tokens.accent : tokens.cardBorder,
                          },
                        ]}
                      >
                        <Text style={{ color: tokens.inkPrimary, fontSize: 12, fontFamily: FONT_FAMILIES.bold }}>
                          {m}m
                        </Text>
                      </TactilePressable>
                    ))}
                  </View>
                </View>
              )}
            </View>
          )}
        </ScrollView>

        {/* Native Instant-Response Tactile Keypad & Save CTA */}
        <View
          style={[
            styles.keypadFooter,
            {
              backgroundColor: tokens.card,
              borderTopColor: tokens.cardBorder,
              paddingBottom: Math.max(insets.bottom, 12) + 8,
            },
          ]}
        >
          <View style={styles.keypadGrid}>
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'BACKSPACE'].map((key) => (
              <TactilePressable
                key={key}
                testID={key === '.' ? 'keypad-dot' : key === 'BACKSPACE' ? 'keypad-backspace' : `keypad-${key}`}
                haptic="selection"
                onPressIn={() => handleKeyPress(key)}
                style={styles.keyCell}
              >
                <View style={styles.keyInner}>
                  {key === 'BACKSPACE' ? (
                    <Delete size={20} strokeWidth={1.75} color={tokens.inkPrimary} />
                  ) : (
                    <Text style={[styles.keyText, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                      {key}
                    </Text>
                  )}
                </View>
              </TactilePressable>
            ))}
          </View>

          <TactilePressable
            testID="quick-add-save-btn"
            haptic="medium"
            disabled={isSaving}
            onPress={() => void handleSave()}
            style={[styles.saveCta, { backgroundColor: tokens.accent }]}
          >
            <Text style={[styles.saveCtaText, { color: tokens.onAccent, fontFamily: FONT_FAMILIES.bold }]}>
              {isSaving ? 'Saving...' : ctaLabel}
            </Text>
          </TactilePressable>
        </View>

        {/* Atomic Jar Auto Top-Up Confirmation Dialog */}
        {autoTopUpPrompt && (
          <View style={styles.topUpOverlay}>
            <View
              testID="jar-auto-topup-modal"
              style={[styles.topUpCard, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}
            >
              <View style={styles.topUpHeader}>
                <AlertTriangle size={18} color={tokens.alertInk} />
                <Text style={[styles.topUpTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                  {autoTopUpPrompt.jarName} Needs {fmtUnmasked(autoTopUpPrompt.plan.shortfallMinor)}
                </Text>
              </View>
              <Text style={{ color: tokens.inkSecondary, fontSize: 13, lineHeight: 19 }}>
                Tagging {fmtUnmasked(autoTopUpPrompt.plan.shortfallMinor)} from your free wallet balance
                lets you record this spend cleanly from {autoTopUpPrompt.jarName}.
              </Text>
              <View style={{ gap: 8, marginTop: 6 }}>
                <TactilePressable
                  haptic="success"
                  onPress={() => {
                    const p = autoTopUpPrompt.plan;
                    setAutoTopUpPrompt(null);
                    void commitExpense({
                      skipJar: false,
                      topUpMinor: p.canCoverFromFree ? p.shortfallMinor : 0n,
                      sourceAccountId: autoTopUpPrompt.sourceAccountId,
                    });
                  }}
                  style={[styles.saveCta, { backgroundColor: tokens.accent }]}
                >
                  <Text style={{ color: tokens.onAccent, fontSize: 14, fontFamily: FONT_FAMILIES.bold }}>
                    Top Up &amp; Spend
                  </Text>
                </TactilePressable>

                <TactilePressable
                  haptic="selection"
                  onPress={() => {
                    setAutoTopUpPrompt(null);
                    void commitExpense({ skipJar: true, topUpMinor: 0n, sourceAccountId: null });
                  }}
                  style={[styles.saveCta, { backgroundColor: tokens.recessed }]}
                >
                  <Text style={{ color: tokens.inkPrimary, fontSize: 13, fontFamily: FONT_FAMILIES.semibold }}>
                    Skip Jar Tag
                  </Text>
                </TactilePressable>
              </View>
            </View>
          </View>
        )}
      </View>
    </FluidSheet>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topHeaderBlock: {
    paddingHorizontal: 16,
    gap: 12,
    paddingBottom: 6,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
  },
  billsBadge: {
    borderRadius: 9999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  billsText: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  formScroll: {
    paddingHorizontal: 16,
    paddingBottom: 14,
    gap: 12,
  },
  billsDropdown: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  billPickRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  amountStage: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    paddingVertical: 6,
    gap: 4,
  },
  currencySign: {
    fontSize: 22,
  },
  amountHeroText: {
    fontSize: 48,
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  errorBanner: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  sectionStack: {
    gap: 10,
  },
  fieldLabel: {
    fontSize: 12,
  },
  walletStrip: {
    gap: 8,
    paddingVertical: 2,
  },
  walletPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  walletPillName: {
    fontSize: 12,
  },
  walletPillMeta: {
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  catGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  catTile: {
    width: '23%',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  catText: {
    fontSize: 11,
  },
  switchRow: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  descWrap: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  descInput: {
    flex: 1,
    fontSize: 14,
  },
  advBar: {
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  advCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  chipRow: {
    gap: 6,
  },
  miniChip: {
    borderRadius: 9999,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  shortcutBtn: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
  },
  transferBox: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  swapRow: {
    alignItems: 'center',
    marginVertical: 2,
  },
  swapCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullDueBtn: {
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
    marginTop: 4,
  },
  splitPreview: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  emiPickCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tenurePill: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: 'center',
  },
  keypadFooter: {
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 8,
  },
  keypadGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 4,
  },
  keyCell: {
    width: '32%',
    height: 44,
    borderRadius: 12,
    justifyContent: 'center',
  },
  keyInner: {
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
  },
  keyText: {
    fontSize: 21,
    fontVariant: ['tabular-nums'],
  },
  saveCta: {
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveCtaText: {
    fontSize: 15,
  },
  topUpOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(17, 21, 19, 0.55)',
    justifyContent: 'center',
    padding: 20,
    zIndex: 50,
  },
  topUpCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    gap: 12,
  },
  topUpHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  topUpTitle: {
    fontSize: 16,
    flex: 1,
  },
});
