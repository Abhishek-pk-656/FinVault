'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUpDown,
  ChevronDown,
  Pencil,
  Receipt,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  AliveAmountDisplay,
  BankLogo,
  SlidingSegmentedControl,
  SmoothCollapsible,
  TactileKeypad,
  TactileSurface,
  TactileSwitch,
  formatCurrencyMinor,
  getEffectiveDuration,
  parseDecimalToMinor,
  useFinVaultTheme,
  usePrefersReducedMotion,
  usePrivacyMode,
} from '@finvault/ui';
import { planJarAutoTopUp, type JarAutoTopUpPlan } from '@finvault/sync-engine/liquidity';
import type { TripSplitMethod } from '@finvault/db-types';
import { animateOverlayEnter } from '../../lib/motion';
import { useOverlayDepth } from '../providers/MotionShellProvider';
import {
  useFinVaultWorkspace,
  type QuickAddMode,
} from '../providers/FinVaultWebProvider';
import {
  createContactAction,
  createEmiAction,
  payEmiAction,
  recordExpenseAction,
  recordIncomeAction,
  recordPeopleAction,
  recordTransferAction,
} from '../../lib/supabase/actions';
import { CategoryIcon } from './CategoryIcon';
import { QuickAddEmiSection, QuickAddPeopleSection } from './QuickAddPeopleEmi';

interface AutoTopUpModalState {
  jarId: string;
  jarName: string;
  sourceAccountId: string;
  sourceAccountName: string;
  plan: JarAutoTopUpPlan;
}

function applyDigitToAmountStr(prev: string, digit: string): string {
  if (prev === '0') return digit;
  const dotIdx = prev.indexOf('.');
  if (dotIdx !== -1 && prev.length - dotIdx - 1 >= 2) {
    return prev;
  }
  if (prev.length >= 12) return prev;
  return `${prev}${digit}`;
}

export const QuickAddOverlay: React.FC = () => {
  const router = useRouter();
  const { tokens } = useFinVaultTheme();
  const { isPrivacyMasked } = usePrivacyMode();
  const reduced = usePrefersReducedMotion();
  const sheetDuration = getEffectiveDuration('sheet', reduced);

  const {
    state,
    updateState,
    liquidity,
    jarStates,
    currencyCode,
    numberFormat,
    isQuickAddOpen,
    quickAddDraft,
    closeQuickAdd,
  } = useFinVaultWorkspace();

  const overlayBackdropRef = useRef<HTMLDivElement | null>(null);
  const overlayPanelRef = useRef<HTMLDivElement | null>(null);
  useOverlayDepth(isQuickAddOpen);

  useEffect(() => {
    if (!isQuickAddOpen) return;
    return animateOverlayEnter(overlayPanelRef.current, overlayBackdropRef.current, { centered: true });
  }, [isQuickAddOpen]);

  // Payment wallets = Liquid ASSET accounts + Credit Cards (LIABILITY)
  const paymentWallets = useMemo(
    () =>
      state.accounts.filter(
        (a) =>
          !a.is_archived &&
          !a.name.toLowerCase().includes('clearing') &&
          (a.type === 'ASSET' ||
            (a.type === 'LIABILITY' &&
              (a.custom_label?.toLowerCase().includes('credit') ||
                a.name.toLowerCase().includes('card'))))
      ),
    [state.accounts]
  );

  const assetWallets = useMemo(
    () => paymentWallets.filter((a) => a.type === 'ASSET'),
    [paymentWallets]
  );

  const expenseCategories = useMemo(
    () => state.categories.filter((c) => c.type === 'expense').slice(0, 8),
    [state.categories]
  );
  const incomeCategories = useMemo(
    () => state.categories.filter((c) => c.type === 'income'),
    [state.categories]
  );

  // Core entry state
  const [mode, setMode] = useState<QuickAddMode>('expense');
  const [amountInput, setAmountInput] = useState<string>('0');
  const [walletId, setWalletId] = useState<string>('');
  const [toWalletId, setToWalletId] = useState<string>('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [transactionDate, setTransactionDate] = useState<string>(state.asOfDate);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  // Advanced Expense / Income metadata
  const [jarId, setJarId] = useState<string>('');
  const [tripId, setTripId] = useState<string>('');
  const [contactId, setContactId] = useState<string>('');
  const [receiptNote, setReceiptNote] = useState<string>('');
  const [recurringBillId, setRecurringBillId] = useState<string>('');
  const [isRefund, setIsRefund] = useState(false);

  // Bills quick-pick dropdown
  const [billsMenuOpen, setBillsMenuOpen] = useState(false);

  // People state
  const [peopleSubMode, setPeopleSubMode] = useState<'split' | 'lend' | 'borrow' | 'settle'>('split');
  const [selectedContactIds, setSelectedContactIds] = useState<string[]>([]);
  const [selectedIouId, setSelectedIouId] = useState<string>('');
  const [splitMethod, setSplitMethod] = useState<TripSplitMethod>('equal');
  const [dueDate, setDueDate] = useState<string>('');
  const [showNewPersonForm, setShowNewPersonForm] = useState(false);
  const [newPersonName, setNewPersonName] = useState('');

  // EMI state
  const [emiSubMode, setEmiSubMode] = useState<'pay' | 'new'>('pay');
  const [selectedEmiId, setSelectedEmiId] = useState<string>('');
  const [emiForeclose, setEmiForeclose] = useState<boolean>(false);
  const [newEmiTitle, setNewEmiTitle] = useState<string>('');
  const [emiTenure, setEmiTenure] = useState<number>(6);
  const [emiInterestBps, setEmiInterestBps] = useState<number>(0);

  // UI feedback & Jar Auto Top-Up Confirmation Modal
  const [autoTopUpPrompt, setAutoTopUpPrompt] = useState<AutoTopUpModalState | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Hydrate initial defaults whenever Quick Add opens
  useEffect(() => {
    if (!isQuickAddOpen) return;
    setErrorMsg(null);
    setBillsMenuOpen(false);
    setAutoTopUpPrompt(null);
    setAdvancedOpen(false);

    const nextMode: QuickAddMode = quickAddDraft?.mode ?? 'expense';
    setMode(nextMode);

    const defaultAsset = assetWallets[0]?.id ?? paymentWallets[0]?.id ?? '';
    const secondWallet =
      assetWallets[1]?.id ??
      paymentWallets.find((w) => w.id !== defaultAsset)?.id ??
      defaultAsset;

    setWalletId(quickAddDraft?.walletId || defaultAsset);
    setToWalletId(quickAddDraft?.toWalletId || secondWallet);

    if (quickAddDraft?.amountMinor) {
      const minorBn = BigInt(quickAddDraft.amountMinor);
      const whole = minorBn / 100n;
      const frac = minorBn % 100n;
      setAmountInput(frac === 0n ? whole.toString() : `${whole}.${frac.toString().padStart(2, '0')}`);
    } else {
      setAmountInput('0');
    }

    const defaultCat =
      nextMode === 'income'
        ? incomeCategories[0]?.id ?? ''
        : expenseCategories[0]?.id ?? '';
    setCategoryId(quickAddDraft?.categoryId ?? defaultCat);
    setDescription(quickAddDraft?.description ?? '');
    setTransactionDate(state.asOfDate);
    setJarId(quickAddDraft?.jarId ?? '');
    setTripId(quickAddDraft?.tripId ?? '');
    setContactId(quickAddDraft?.contactId ?? '');
    setReceiptNote('');
    setRecurringBillId(quickAddDraft?.recurringBillId ?? '');
    setIsRefund(Boolean(quickAddDraft?.isRefund));

    setPeopleSubMode(quickAddDraft?.peopleSubMode ?? 'split');
    const firstPerson = state.contacts.find((c) => c.type === 'person');
    setSelectedContactIds(
      quickAddDraft?.contactId ? [quickAddDraft.contactId] : firstPerson ? [firstPerson.id] : []
    );
    setSelectedIouId(quickAddDraft?.iouId ?? '');
    setSplitMethod('equal');
    setDueDate('');
    setShowNewPersonForm(false);
    setNewPersonName('');

    const activeEmi =
      state.emis.find((e) => e.id === quickAddDraft?.emiId) ??
      state.emis.find((e) => e.status === 'active');
    setEmiSubMode('pay');
    setEmiForeclose(false);
    setSelectedEmiId(activeEmi?.id ?? '');
    if (nextMode === 'emi' && activeEmi && !quickAddDraft?.amountMinor) {
      const bn = BigInt(activeEmi.installment_minor);
      const whole = bn / 100n;
      const frac = bn % 100n;
      setAmountInput(frac === 0n ? whole.toString() : `${whole}.${frac.toString().padStart(2, '0')}`);
    }
    setNewEmiTitle('');
    setEmiTenure(6);
    setEmiInterestBps(0);
  }, [isQuickAddOpen, quickAddDraft, assetWallets, paymentWallets, expenseCategories, incomeCategories, state.asOfDate, state.contacts, state.emis]);

  const amountMinor = useMemo(() => parseDecimalToMinor(amountInput, 2), [amountInput]);

  // Desktop keyboard numeric entry support when Quick Add is open
  useEffect(() => {
    if (!isQuickAddOpen || autoTopUpPrompt) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeQuickAdd();
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        setAmountInput((prev) => applyDigitToAmountStr(prev, e.key));
      } else if (e.key === '.') {
        e.preventDefault();
        setAmountInput((prev) => (prev.includes('.') ? prev : `${prev}.`));
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        setAmountInput((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isQuickAddOpen, autoTopUpPrompt, closeQuickAdd]);

  const fmt = useCallback(
    (minor: bigint, compact = false) =>
      formatCurrencyMinor(minor, {
        currencyCode,
        numberFormat,
        compact,
        privacyMasked: isPrivacyMasked,
      }),
    [currencyCode, numberFormat, isPrivacyMasked]
  );

  // Precompute transfer hints
  const fromWallet = paymentWallets.find((w) => w.id === walletId);
  const toWallet = paymentWallets.find((w) => w.id === toWalletId);
  const toIsCreditCard = toWallet?.type === 'LIABILITY';
  const transferFromFreeAfter =
    (liquidity[walletId]?.freeBalance ?? BigInt(fromWallet?.balance_minor ?? '0')) - amountMinor;
  const showsTransferJarMigrationWarning =
    mode === 'transfer' && amountMinor > 0n && transferFromFreeAfter < 0n;

  const commitExpense = async (opts: {
    skipJar: boolean;
    topUpMinor: bigint;
    sourceAccountId: string | null;
  }) => {
    setIsSubmitting(true);
    setErrorMsg(null);
    const chosenJarId = opts.skipJar ? null : jarId || null;
    const chosenWallet = paymentWallets.find((w) => w.id === walletId);
    const isCard = chosenWallet?.type === 'LIABILITY';
    const chosenCat = state.categories.find((c) => c.id === categoryId);
    const desc = description.trim() || chosenCat?.name || 'Expense';

    try {
      const res = await recordExpenseAction({
        amount_minor: amountMinor.toString(),
        wallet_account_id: walletId,
        category_id: categoryId || null,
        description: desc,
        transaction_date: transactionDate,
        notes: receiptNote.trim() || null,
        jar_id: chosenJarId,
        jar_auto_top_up_minor: opts.topUpMinor.toString(),
        jar_source_account_id: opts.sourceAccountId,
        trip_id: tripId || null,
        contact_id: contactId || null,
        is_credit_card: isCard,
        recurring_bill_id: recurringBillId || null,
      });

      if (!res.success) {
        setErrorMsg(res.error || 'Failed to save expense.');
        setIsSubmitting(false);
        return;
      }

      if (state.isDemoMode) {
        const nowIso = new Date().toISOString();
        updateState((prev) => {
          const accounts = prev.accounts.map((a) => {
            if (a.id === walletId) {
              const cur = BigInt(a.balance_minor);
              const nextBal = a.type === 'LIABILITY' ? cur + amountMinor : cur - amountMinor;
              return { ...a, balance_minor: nextBal.toString(), updated_at: nowIso };
            }
            return a;
          });

          const jars = prev.jars.map((j) => {
            if (!chosenJarId || j.id !== chosenJarId) return j;
            const curAlloc = BigInt(j.allocated_amount_minor) + opts.topUpMinor;
            const nextAlloc = curAlloc > amountMinor ? curAlloc - amountMinor : 0n;
            return {
              ...j,
              allocated_amount_minor: nextAlloc.toString(),
              topped_up_minor: (BigInt(j.topped_up_minor) + opts.topUpMinor).toString(),
              spent_minor: (BigInt(j.spent_minor) + amountMinor).toString(),
              updated_at: nowIso,
            };
          });

          const allocations = prev.allocations.map((al) => {
            if (!chosenJarId || al.jar_id !== chosenJarId) return al;
            if (opts.sourceAccountId && al.account_id !== opts.sourceAccountId) return al;
            const cur = BigInt(al.allocated_minor) + opts.topUpMinor;
            const next = cur > amountMinor ? cur - amountMinor : 0n;
            return { ...al, allocated_minor: next.toString(), updated_at: nowIso };
          });

          const cardBillReserves = [...prev.cardBillReserves];
          if (chosenJarId && isCard && opts.sourceAccountId) {
            cardBillReserves.push({
              id: `cbr-${Date.now()}`,
              user_id: prev.userId,
              credit_card_account_id: walletId,
              source_account_id: opts.sourceAccountId,
              jar_id: chosenJarId,
              reserved_minor: amountMinor.toString(),
              billing_cycle: transactionDate.slice(0, 7),
              status: 'active',
              version: '1',
              created_at: nowIso,
              updated_at: nowIso,
              deleted_at: null,
            });
          }

          const pulse = prev.monthlyPulse.map((p) =>
            p.isCurrent
              ? { ...p, expenseMinor: (BigInt(p.expenseMinor) + amountMinor).toString() }
              : p
          );

          const transactions = [
            {
              id: res.transactionId || `tx-demo-${Date.now()}`,
              user_id: prev.userId,
              idempotency_key: `demo-${Date.now()}`,
              transaction_date: transactionDate,
              description: desc,
              notes: receiptNote.trim() || null,
              category_id: categoryId || null,
              contact_id: contactId || null,
              trip_id: tripId || null,
              jar_id: chosenJarId,
              emi_id: null,
              is_refund: false,
              is_reconciled: true,
              is_deleted: false,
              created_at: nowIso,
              updated_at: nowIso,
              version: '1',
              entries: [
                {
                  id: `je-d-exp-${Date.now()}`,
                  user_id: prev.userId,
                  transaction_id: res.transactionId || `tx-demo-${Date.now()}`,
                  account_id: 'acc-exp-general',
                  amount_minor: amountMinor.toString(),
                  direction: 'DEBIT' as const,
                  created_at: nowIso,
                },
                {
                  id: `je-d-wal-${Date.now()}`,
                  user_id: prev.userId,
                  transaction_id: res.transactionId || `tx-demo-${Date.now()}`,
                  account_id: walletId,
                  amount_minor: amountMinor.toString(),
                  direction: 'CREDIT' as const,
                  created_at: nowIso,
                },
              ],
            },
            ...prev.transactions,
          ];

          return {
            ...prev,
            accounts,
            transactions,
            jars,
            allocations,
            cardBillReserves,
            monthlyPulse: pulse,
            lastSyncedAt: nowIso,
          };
        });
      } else {
        router.refresh();
      }

      closeQuickAdd();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSave = async () => {
    setErrorMsg(null);
    if (amountMinor <= 0n) {
      setErrorMsg('Enter an amount greater than ₹0.');
      return;
    }

    if (mode === 'expense') {
      if (!walletId) {
        setErrorMsg('Select a payment wallet.');
        return;
      }

      // Check Atomic Jar Auto Top-Up condition before saving
      if (jarId) {
        const jarState = jarStates.find((j) => j.jarId === jarId);
        const jarRaw = state.jars.find((j) => j.id === jarId);
        const jarAvail = jarState?.activeMinor ?? BigInt(jarRaw?.allocated_amount_minor ?? '0');
        const primaryAlloc = jarState?.allocations[0];
        const sourceId = primaryAlloc?.accountId || assetWallets[0]?.id || walletId;
        const sourceFree = liquidity[sourceId]?.freeBalance ?? BigInt(paymentWallets.find((w) => w.id === sourceId)?.balance_minor ?? '0');
        const sourceAccName = paymentWallets.find((w) => w.id === sourceId)?.name || 'Primary Wallet';

        const plan = planJarAutoTopUp({
          spentMinor: amountMinor,
          jarAvailableMinor: jarAvail,
          sourceAccountFreeMinor: sourceFree,
        });

        if (plan.needsAutoTopUp) {
          setAutoTopUpPrompt({
            jarId,
            jarName: jarRaw?.name || 'Jar',
            sourceAccountId: sourceId,
            sourceAccountName: sourceAccName,
            plan,
          });
          return;
        }

        await commitExpense({
          skipJar: false,
          topUpMinor: 0n,
          sourceAccountId: sourceId,
        });
        return;
      }

      await commitExpense({ skipJar: true, topUpMinor: 0n, sourceAccountId: null });
      return;
    }

    if (mode === 'income') {
      setIsSubmitting(true);
      try {
        const cat = state.categories.find((c) => c.id === categoryId);
        const desc = description.trim() || cat?.name || (isRefund ? 'Refund' : 'Income');
        const res = await recordIncomeAction({
          amount_minor: amountMinor.toString(),
          wallet_account_id: walletId,
          category_id: categoryId || null,
          description: desc,
          transaction_date: transactionDate,
          is_refund: isRefund,
          contact_id: contactId || null,
        });
        if (!res.success) {
          setErrorMsg(res.error || 'Failed to save income.');
          return;
        }
        if (state.isDemoMode) {
          const nowIso = new Date().toISOString();
          updateState((prev) => ({
            ...prev,
            accounts: prev.accounts.map((a) =>
              a.id === walletId
                ? {
                    ...a,
                    balance_minor: (
                      BigInt(a.balance_minor) + (a.type === 'LIABILITY' ? -amountMinor : amountMinor)
                    ).toString(),
                    updated_at: nowIso,
                  }
                : a
            ),
            monthlyPulse: prev.monthlyPulse.map((p) => {
              if (!p.isCurrent) return p;
              if (isRefund) {
                const nextOut = BigInt(p.expenseMinor) > amountMinor ? BigInt(p.expenseMinor) - amountMinor : 0n;
                return { ...p, expenseMinor: nextOut.toString() };
              }
              return { ...p, incomeMinor: (BigInt(p.incomeMinor) + amountMinor).toString() };
            }),
            transactions: [
              {
                id: res.transactionId || `tx-demo-${Date.now()}`,
                user_id: prev.userId,
                idempotency_key: `demo-inc-${Date.now()}`,
                transaction_date: transactionDate,
                description: desc,
                notes: null,
                category_id: categoryId || null,
                contact_id: contactId || null,
                trip_id: null,
                jar_id: null,
                emi_id: null,
                is_refund: isRefund,
                is_reconciled: true,
                is_deleted: false,
                created_at: nowIso,
                updated_at: nowIso,
                version: '1',
                entries: [
                  {
                    id: `je-inc-w-${Date.now()}`,
                    user_id: prev.userId,
                    transaction_id: res.transactionId || `tx-demo-${Date.now()}`,
                    account_id: walletId,
                    amount_minor: amountMinor.toString(),
                    direction: 'DEBIT' as const,
                    created_at: nowIso,
                  },
                  {
                    id: `je-inc-c-${Date.now()}`,
                    user_id: prev.userId,
                    transaction_id: res.transactionId || `tx-demo-${Date.now()}`,
                    account_id: isRefund ? 'acc-exp-general' : 'acc-inc-primary',
                    amount_minor: amountMinor.toString(),
                    direction: 'CREDIT' as const,
                    created_at: nowIso,
                  },
                ],
              },
              ...prev.transactions,
            ],
            lastSyncedAt: nowIso,
          }));
        } else {
          router.refresh();
        }
        closeQuickAdd();
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (mode === 'transfer') {
      if (!walletId || !toWalletId || walletId === toWalletId) {
        setErrorMsg('Select two distinct wallets for transfer.');
        return;
      }
      setIsSubmitting(true);
      try {
        const res = await recordTransferAction({
          amount_minor: amountMinor.toString(),
          from_account_id: walletId,
          to_account_id: toWalletId,
          to_is_credit_card: toIsCreditCard,
          description: description.trim() || (toIsCreditCard ? `Pay ${toWallet?.name}` : 'Wallet Transfer'),
          transaction_date: transactionDate,
        });
        if (!res.success) {
          setErrorMsg(res.error || 'Failed to save transfer.');
          return;
        }
        if (state.isDemoMode) {
          const nowIso = new Date().toISOString();
          const txId = `tx-tr-${Date.now()}`;
          updateState((prev) => ({
            ...prev,
            accounts: prev.accounts.map((a) => {
              if (a.id === walletId) {
                return { ...a, balance_minor: (BigInt(a.balance_minor) - amountMinor).toString(), updated_at: nowIso };
              }
              if (a.id === toWalletId) {
                const cur = BigInt(a.balance_minor);
                const next = a.type === 'LIABILITY' ? (cur > amountMinor ? cur - amountMinor : 0n) : cur + amountMinor;
                return { ...a, balance_minor: next.toString(), updated_at: nowIso };
              }
              return a;
            }),
            transactions: [
              {
                id: txId,
                user_id: prev.userId,
                idempotency_key: `demo-tr-${Date.now()}`,
                transaction_date: transactionDate,
                description: description.trim() || (toIsCreditCard ? `Pay ${toWallet?.name}` : 'Wallet Transfer'),
                notes: null,
                category_id: null,
                contact_id: null,
                trip_id: null,
                jar_id: null,
                emi_id: null,
                is_refund: false,
                is_reconciled: true,
                is_deleted: false,
                created_at: nowIso,
                updated_at: nowIso,
                version: '1',
                entries: [
                  {
                    id: `je-tr-d-${Date.now()}`,
                    user_id: prev.userId,
                    transaction_id: txId,
                    account_id: toWalletId,
                    amount_minor: amountMinor.toString(),
                    direction: 'DEBIT' as const,
                    created_at: nowIso,
                  },
                  {
                    id: `je-tr-c-${Date.now()}`,
                    user_id: prev.userId,
                    transaction_id: txId,
                    account_id: walletId,
                    amount_minor: amountMinor.toString(),
                    direction: 'CREDIT' as const,
                    created_at: nowIso,
                  },
                ],
              },
              ...prev.transactions,
            ],
            cardBillReserves: toIsCreditCard
              ? prev.cardBillReserves.map((r) =>
                  r.credit_card_account_id === toWalletId && r.status === 'active'
                    ? { ...r, status: 'settled', updated_at: nowIso }
                    : r
                )
              : prev.cardBillReserves,
            lastSyncedAt: nowIso,
          }));
        } else {
          router.refresh();
        }
        closeQuickAdd();
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (mode === 'people') {
      setIsSubmitting(true);
      try {
        const activeIou = state.ious.find((i) => i.id === selectedIouId);
        const chosenContact = state.contacts.find((c) => selectedContactIds.includes(c.id));
        const contactName =
          peopleSubMode === 'settle'
            ? activeIou?.counterparty_name || 'Contact'
            : chosenContact?.name || 'Friend';

        const res = await recordPeopleAction({
          sub_mode: peopleSubMode,
          amount_minor: amountMinor.toString(),
          wallet_account_id: walletId,
          contact_id: chosenContact?.id ?? null,
          contact_name: contactName,
          description: description.trim() || `${peopleSubMode.toUpperCase()} · ${contactName}`,
          transaction_date: transactionDate,
          due_date: dueDate || null,
          split_method: splitMethod,
          trip_id: tripId || null,
          iou_id: selectedIouId || null,
        });

        if (!res.success) {
          setErrorMsg(('error' in res && res.error) || 'Failed to record entry.');
          return;
        }

        if (state.isDemoMode) {
          const nowIso = new Date().toISOString();
          updateState((prev) => {
            const accounts = prev.accounts.map((a) => {
              if (a.id !== walletId) return a;
              const isInflow =
                peopleSubMode === 'borrow' ||
                (peopleSubMode === 'settle' && activeIou?.direction === 'LENT');
              const delta = isInflow ? amountMinor : -amountMinor;
              return { ...a, balance_minor: (BigInt(a.balance_minor) + delta).toString(), updated_at: nowIso };
            });

            let ious = [...prev.ious];
            if (peopleSubMode === 'settle' && activeIou) {
              ious = ious.map((i) => {
                if (i.id !== activeIou.id) return i;
                const rem = BigInt(i.remaining_balance_minor);
                const nextRem = rem > amountMinor ? rem - amountMinor : 0n;
                return {
                  ...i,
                  remaining_balance_minor: nextRem.toString(),
                  status: nextRem === 0n ? 'SETTLED' : 'PARTIAL',
                  updated_at: nowIso,
                };
              });
            } else {
              ious.unshift({
                id: `iou-${Date.now()}`,
                user_id: prev.userId,
                counterparty_name: contactName,
                direction: peopleSubMode === 'borrow' ? 'BORROWED' : 'LENT',
                principal_minor: amountMinor.toString(),
                remaining_balance_minor: amountMinor.toString(),
                currency: 'INR',
                status: 'OPEN',
                due_date: dueDate || null,
                notes: description.trim() || null,
                is_deleted: false,
                created_at: nowIso,
                updated_at: nowIso,
                version: '1',
              });
            }
            return { ...prev, accounts, ious, lastSyncedAt: nowIso };
          });
        } else {
          router.refresh();
        }
        closeQuickAdd();
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (mode === 'emi') {
      setIsSubmitting(true);
      try {
        if (emiSubMode === 'pay') {
          const emi = state.emis.find((e) => e.id === selectedEmiId);
          if (!emi) {
            setErrorMsg('Select an active EMI to pay.');
            return;
          }
          const res = await payEmiAction({
            emi_id: emi.id,
            emi_title: emi.title,
            wallet_account_id: walletId,
            amount_minor: amountMinor.toString(),
            foreclose: emiForeclose,
          });
          if (!res.success) {
            setErrorMsg(res.error || 'Failed to pay EMI.');
            return;
          }
          if (state.isDemoMode) {
            const nowIso = new Date().toISOString();
            const txId = `tx-emi-${Date.now()}`;
            updateState((prev) => ({
              ...prev,
              accounts: prev.accounts.map((a) =>
                a.id === walletId
                  ? { ...a, balance_minor: (BigInt(a.balance_minor) - amountMinor).toString(), updated_at: nowIso }
                  : a
              ),
              emis: prev.emis.map((e) => {
                if (e.id !== emi.id) return e;
                const nextPaid = emiForeclose ? e.total_installments : e.paid_installments + 1;
                return {
                  ...e,
                  paid_installments: nextPaid,
                  status: emiForeclose ? 'foreclosed' : nextPaid >= e.total_installments ? 'closed' : 'active',
                  updated_at: nowIso,
                };
              }),
              transactions: [
                {
                  id: txId,
                  user_id: prev.userId,
                  idempotency_key: `demo-emi-${Date.now()}`,
                  transaction_date: transactionDate,
                  description: emiForeclose ? `EMI Foreclosure: ${emi.title}` : `EMI Installment: ${emi.title}`,
                  notes: null,
                  category_id: 'cat-bills',
                  contact_id: null,
                  trip_id: null,
                  jar_id: null,
                  emi_id: emi.id,
                  is_refund: false,
                  is_reconciled: true,
                  is_deleted: false,
                  created_at: nowIso,
                  updated_at: nowIso,
                  version: '1',
                  entries: [
                    {
                      id: `je-emi-e-${Date.now()}`,
                      user_id: prev.userId,
                      transaction_id: txId,
                      account_id: 'acc-exp-general',
                      amount_minor: amountMinor.toString(),
                      direction: 'DEBIT' as const,
                      created_at: nowIso,
                    },
                    {
                      id: `je-emi-w-${Date.now()}`,
                      user_id: prev.userId,
                      transaction_id: txId,
                      account_id: walletId,
                      amount_minor: amountMinor.toString(),
                      direction: 'CREDIT' as const,
                      created_at: nowIso,
                    },
                  ],
                },
                ...prev.transactions,
              ],
              lastSyncedAt: nowIso,
            }));
          } else {
            router.refresh();
          }
        } else {
          const title = newEmiTitle.trim() || 'New EMI Plan';
          const res = await createEmiAction({
            title,
            principal_minor: amountMinor.toString(),
            total_installments: emiTenure,
            interest_rate_bps: emiInterestBps,
            account_id: walletId || null,
          });
          if (!res.success) {
            setErrorMsg(res.error || 'Failed to create EMI.');
            return;
          }
          if (state.isDemoMode) {
            const nowIso = new Date().toISOString();
            updateState((prev) => ({
              ...prev,
              emis: [
                ...prev.emis,
                {
                  id: res.id || `emi-${Date.now()}`,
                  user_id: prev.userId,
                  title,
                  account_id: walletId || null,
                  contact_id: null,
                  principal_minor: amountMinor.toString(),
                  installment_minor: res.installment_minor || amountMinor.toString(),
                  interest_rate_bps: emiInterestBps,
                  total_installments: emiTenure,
                  paid_installments: 0,
                  billing_day: Number(state.asOfDate.slice(8, 10)),
                  next_due_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
                  status: 'active',
                  version: '1',
                  created_at: nowIso,
                  updated_at: nowIso,
                  deleted_at: null,
                },
              ],
              lastSyncedAt: nowIso,
            }));
          } else {
            router.refresh();
          }
        }
        closeQuickAdd();
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  if (!isQuickAddOpen) return null;

  const activeBills = state.recurringBills.filter((b) => b.is_active);
  const ctaLabel =
    mode === 'expense'
      ? 'Save Expense'
      : mode === 'income'
        ? isRefund
          ? 'Save Refund'
          : 'Save Income'
        : mode === 'transfer'
          ? toIsCreditCard
            ? 'Pay Credit Card'
            : 'Save Transfer'
          : mode === 'people'
            ? peopleSubMode === 'split'
              ? 'Save Split'
              : peopleSubMode === 'lend'
                ? 'Record Lent'
                : peopleSubMode === 'borrow'
                  ? 'Record Borrowed'
                  : 'Settle Balance'
            : emiSubMode === 'pay'
              ? 'Confirm EMI Payment'
              : 'Create EMI';

  return (
    <div
      ref={overlayBackdropRef}
      className="!mt-0 fixed inset-0 z-50 flex flex-col items-center justify-center sm:p-4"
      style={{
        backgroundColor: 'rgba(17, 21, 19, 0.45)',
        backdropFilter: 'blur(6px)',
        transitionProperty: 'opacity',
        transitionDuration: `${sheetDuration}ms`,
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Universal Quick Add"
      data-testid="quick-add-overlay"
    >
      <div
        ref={overlayPanelRef}
        className="w-full h-full sm:h-auto sm:max-h-[94vh] sm:max-w-[460px] sm:rounded-3xl flex flex-col justify-between overflow-hidden"
        style={{
          backgroundColor: tokens.canvas,
          border: `1px solid ${tokens.cardBorder}`,
          boxShadow: tokens.ambientShadow,
        }}
      >
        {/* Top Header + 5-Mode Segmented Bar */}
        <div className="px-4 pt-4 pb-2 space-y-3 shrink-0">
          <header className="relative flex items-center justify-between gap-2">
            <TactileSurface
              data-testid="quick-add-close"
              onClick={closeQuickAdd}
              aria-label="Close"
              className="w-9 h-9 rounded-full inline-flex items-center justify-center shrink-0"
              style={{ backgroundColor: tokens.tabTrack, color: tokens.inkPrimary }}
            >
              <X size={16} strokeWidth={2} />
            </TactileSurface>

            <h2 className="text-base font-semibold" style={{ color: tokens.inkPrimary }}>
              New Entry
            </h2>

            <div className="relative">
              <TactileSurface
                data-testid="quick-add-bills-button"
                onClick={() => setBillsMenuOpen((o) => !o)}
                className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-medium tabular-nums"
                style={{
                  backgroundColor: tokens.card,
                  border: `1px solid ${tokens.cardBorder}`,
                  color: tokens.inkSecondary,
                }}
              >
                <Receipt size={12} strokeWidth={1.75} />
                <span>Bills ({activeBills.length})</span>
              </TactileSurface>

              {billsMenuOpen && (
                <div
                  className="absolute right-0 mt-1.5 w-60 rounded-2xl p-2 z-20 space-y-1"
                  style={{
                    backgroundColor: tokens.card,
                    border: `1px solid ${tokens.cardBorder}`,
                    boxShadow: tokens.ambientShadow,
                  }}
                >
                  {activeBills.length === 0 ? (
                    <p className="text-xs px-2 py-1.5" style={{ color: tokens.inkSecondary }}>
                      No pending recurring bills.
                    </p>
                  ) : (
                    activeBills.map((bill) => (
                      <button
                        key={bill.id}
                        type="button"
                        onClick={() => {
                          setMode('expense');
                          const bn = BigInt(bill.amount_minor);
                          setAmountInput((bn / 100n).toString());
                          if (bill.account_id) setWalletId(bill.account_id);
                          if (bill.category_id) setCategoryId(bill.category_id);
                          setDescription(bill.title);
                          setRecurringBillId(bill.id);
                          setBillsMenuOpen(false);
                        }}
                        className="w-full rounded-xl px-2.5 py-2 flex items-center justify-between text-xs hover:opacity-80"
                        style={{ backgroundColor: tokens.recessed, color: tokens.inkPrimary }}
                      >
                        <span className="truncate font-medium">{bill.title}</span>
                        <span className="font-semibold tabular-nums">{fmt(BigInt(bill.amount_minor))}</span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          </header>

          <SlidingSegmentedControl<QuickAddMode>
            ariaLabel="Entry mode"
            value={mode}
            onChange={(nextMode) => {
              setMode(nextMode);
              setErrorMsg(null);
              if (nextMode === 'income' && incomeCategories[0]) {
                setCategoryId(incomeCategories[0].id);
              } else if (nextMode === 'expense' && expenseCategories[0]) {
                setCategoryId(expenseCategories[0].id);
              }
            }}
            options={[
              { value: 'expense', label: 'Expense', testID: 'qa-mode-expense' },
              { value: 'income', label: 'Income', testID: 'qa-mode-income' },
              { value: 'transfer', label: 'Transfer', testID: 'qa-mode-transfer' },
              { value: 'people', label: 'People', testID: 'qa-mode-people' },
              { value: 'emi', label: 'EMI', testID: 'qa-mode-emi' },
            ]}
          />
        </div>

        {/* Scrollable Middle Form Stage */}
        <div className="flex-1 overflow-y-auto px-4 py-2 space-y-3">
          {/* Hero Amount Display */}
          <div className="py-1 flex flex-col items-center justify-center">
            <AliveAmountDisplay
              amountMinor={amountMinor}
              currencyCode={currencyCode}
              numberFormat={numberFormat}
              showSign={mode === 'income'}
              omitZeroDecimals={!amountInput.includes('.')}
            />
            {amountInput.endsWith('.') && (
              <span className="text-[11px] tabular-nums" style={{ color: tokens.inkQuiet }}>
                Entering paise...
              </span>
            )}
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-2xl px-3.5 py-2 text-xs font-medium"
              style={{
                backgroundColor: tokens.alertBg,
                border: `1px solid ${tokens.alert}`,
                color: tokens.alertInk,
              }}
            >
              {errorMsg}
            </div>
          )}

          {/* EXPENSE OR INCOME MODE */}
          {(mode === 'expense' || mode === 'income') && (
            <>
              {/* 1. Horizontal Wallet Pills */}
              <div className="space-y-1.5">
                <span className="text-xs font-medium" style={{ color: tokens.inkSecondary }}>
                  {mode === 'income' ? 'Deposit to Wallet' : 'Wallet'}
                </span>
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {paymentWallets.map((w) => {
                    const selected = w.id === walletId;
                    const free = liquidity[w.id]?.freeBalance ?? BigInt(w.balance_minor);
                    const isCard = w.type === 'LIABILITY';
                    const isNeg = !isCard && free < 0n;
                    return (
                      <TactileSurface
                        key={w.id}
                        data-testid={`qa-wallet-${w.id}`}
                        onClick={() => setWalletId(w.id)}
                        className="shrink-0 inline-flex items-center gap-2 rounded-[14px] px-3 py-1.5 text-left"
                        style={{
                          backgroundColor: selected ? tokens.activeTabCapsule : tokens.card,
                          border: `1px solid ${selected ? tokens.accent : tokens.cardBorder}`,
                        }}
                      >
                        <BankLogo bankSlug={w.bank_slug} size={20} />
                        <div className="leading-tight">
                          <div className="text-xs font-semibold" style={{ color: tokens.inkPrimary }}>
                            {w.name}
                          </div>
                          <div
                            className="text-[11px] font-medium tabular-nums"
                            style={{
                              color: isNeg ? tokens.alertInk : isCard ? tokens.inkSecondary : tokens.accent,
                            }}
                          >
                            {isCard ? `${fmt(BigInt(w.balance_minor), true)} due` : `${fmt(free, true)} free`}
                          </div>
                        </div>
                      </TactileSurface>
                    );
                  })}
                </div>
              </div>

              {/* 2. Category Grid (4x2 for Expense, compact row for Income) */}
              <div className="space-y-1.5">
                <span className="text-xs font-medium" style={{ color: tokens.inkSecondary }}>
                  Category
                </span>
                <div className="grid grid-cols-4 gap-2">
                  {(mode === 'expense' ? expenseCategories : incomeCategories).map((cat) => {
                    const selected = cat.id === categoryId;
                    return (
                      <TactileSurface
                        key={cat.id}
                        onClick={() => setCategoryId(cat.id)}
                        className="rounded-[14px] py-2 px-1 flex flex-col items-center justify-center gap-1"
                        style={{
                          backgroundColor: selected ? tokens.activeTabCapsule : tokens.card,
                          border: `1px solid ${selected ? tokens.accent : tokens.cardBorder}`,
                          color: selected ? tokens.accent : tokens.inkSecondary,
                        }}
                      >
                        <CategoryIcon iconName={cat.icon_name} size={16} />
                        <span
                          className="text-[11px] font-medium truncate max-w-full px-1"
                          style={{ color: selected ? tokens.inkPrimary : tokens.inkSecondary }}
                        >
                          {cat.name}
                        </span>
                      </TactileSurface>
                    );
                  })}
                </div>
              </div>

              {/* 3. Description Ivory Field */}
              <div
                className="rounded-[14px] px-3.5 py-2.5 flex items-center gap-2.5"
                style={{ backgroundColor: tokens.card, border: `1px solid ${tokens.cardBorder}` }}
              >
                <Pencil size={15} strokeWidth={1.75} style={{ color: tokens.inkSecondary }} />
                <input
                  type="text"
                  aria-label="Description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={mode === 'income' ? 'Salary or client payout' : 'Chaya with a friend'}
                  className="w-full bg-transparent text-sm focus:outline-none"
                  style={{ color: tokens.inkPrimary }}
                />
              </div>

              {/* 4. Collapsed Advanced Options Row */}
              <button
                type="button"
                data-testid="qa-advanced-toggle"
                onClick={() => setAdvancedOpen((o) => !o)}
                aria-expanded={advancedOpen}
                className="w-full rounded-[14px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left"
                style={{ backgroundColor: tokens.recessed }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <SlidersHorizontal size={15} strokeWidth={1.75} style={{ color: tokens.inkSecondary }} />
                  <span className="text-xs font-semibold shrink-0" style={{ color: tokens.inkPrimary }}>
                    Advanced
                  </span>
                  <span className="text-[11px] truncate" style={{ color: tokens.inkSecondary }}>
                    {mode === 'expense'
                      ? 'Jar, Split, Trip, Date, Receipt'
                      : 'Mark as Refund, Contact, Date'}
                  </span>
                </div>
                <ChevronDown
                  size={15}
                  strokeWidth={1.75}
                  style={{
                    color: tokens.inkSecondary,
                    transform: advancedOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                    transitionProperty: 'transform',
                    transitionDuration: '150ms',
                  }}
                />
              </button>

              <SmoothCollapsible open={advancedOpen}>
                <div
                  className="rounded-2xl p-3.5 space-y-3 text-xs"
                  style={{ backgroundColor: tokens.card, border: `1px solid ${tokens.cardBorder}` }}
                >
                  {mode === 'income' && (
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-semibold block" style={{ color: tokens.inkPrimary }}>
                          Mark as Refund
                        </span>
                        <span className="text-[11px]" style={{ color: tokens.inkSecondary }}>
                          Offsets expense outflow instead of counting as new income
                        </span>
                      </div>
                      <TactileSwitch
                        ariaLabel="Mark as refund"
                        checked={isRefund}
                        onCheckedChange={setIsRefund}
                      />
                    </div>
                  )}

                  {mode === 'expense' && (
                    <>
                      {/* Pay from Jar selector */}
                      <div className="space-y-1.5">
                        <span className="font-medium block" style={{ color: tokens.inkSecondary }}>
                          Pay from Jar
                        </span>
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                          <TactileSurface
                            onClick={() => setJarId('')}
                            className="shrink-0 rounded-full px-3 py-1 text-[11px] font-medium"
                            style={{
                              backgroundColor: jarId === '' ? tokens.activeTabCapsule : tokens.recessed,
                              color: jarId === '' ? tokens.accent : tokens.inkSecondary,
                            }}
                          >
                            Free Cash (No Jar)
                          </TactileSurface>
                          {state.jars.map((j) => {
                            const jState = jarStates.find((js) => js.jarId === j.id);
                            const avail = jState?.activeMinor ?? BigInt(j.allocated_amount_minor);
                            const active = jarId === j.id;
                            return (
                              <TactileSurface
                                key={j.id}
                                data-testid={`qa-jar-${j.id}`}
                                onClick={() => setJarId(j.id)}
                                className="shrink-0 rounded-full px-3 py-1 text-[11px] font-medium tabular-nums"
                                style={{
                                  backgroundColor: active ? tokens.activeTabCapsule : tokens.recessed,
                                  border: `1px solid ${active ? tokens.accent : tokens.cardBorder}`,
                                  color: active ? tokens.accent : tokens.inkPrimary,
                                }}
                              >
                                {j.name} · {fmt(avail, true)}
                              </TactileSurface>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-1">
                          <span style={{ color: tokens.inkSecondary }}>Assign to Trip</span>
                          <select
                            value={tripId}
                            onChange={(e) => setTripId(e.target.value)}
                            className="w-full rounded-xl px-2.5 py-1.5 text-xs"
                            style={{
                              backgroundColor: tokens.recessed,
                              border: `1px solid ${tokens.cardBorder}`,
                              color: tokens.inkPrimary,
                            }}
                          >
                            <option value="">None</option>
                            {state.trips.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-1">
                          <span style={{ color: tokens.inkSecondary }}>Date</span>
                          <input
                            type="date"
                            value={transactionDate}
                            onChange={(e) => setTransactionDate(e.target.value)}
                            className="w-full rounded-xl px-2.5 py-1.5 text-xs tabular-nums"
                            style={{
                              backgroundColor: tokens.recessed,
                              border: `1px solid ${tokens.cardBorder}`,
                              color: tokens.inkPrimary,
                            }}
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-1">
                          <span style={{ color: tokens.inkSecondary }}>Contact / Merchant</span>
                          <select
                            value={contactId}
                            onChange={(e) => setContactId(e.target.value)}
                            className="w-full rounded-xl px-2.5 py-1.5 text-xs"
                            style={{
                              backgroundColor: tokens.recessed,
                              border: `1px solid ${tokens.cardBorder}`,
                              color: tokens.inkPrimary,
                            }}
                          >
                            <option value="">None</option>
                            {state.contacts.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-1">
                          <span style={{ color: tokens.inkSecondary }}>Receipt Ref</span>
                          <input
                            type="text"
                            placeholder="Optional note or invoice #"
                            value={receiptNote}
                            onChange={(e) => setReceiptNote(e.target.value)}
                            className="w-full rounded-xl px-2.5 py-1.5 text-xs"
                            style={{
                              backgroundColor: tokens.recessed,
                              border: `1px solid ${tokens.cardBorder}`,
                              color: tokens.inkPrimary,
                            }}
                          />
                        </label>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <TactileSurface
                          onClick={() => {
                            setMode('people');
                            setPeopleSubMode('split');
                          }}
                          className="flex-1 rounded-xl py-1.5 text-[11px] font-semibold"
                          style={{
                            backgroundColor: tokens.recessed,
                            border: `1px solid ${tokens.cardBorder}`,
                            color: tokens.inkPrimary,
                          }}
                        >
                          Split with People
                        </TactileSurface>
                        <TactileSurface
                          onClick={() => {
                            setMode('emi');
                            setEmiSubMode('new');
                            setNewEmiTitle(description || 'New Purchase EMI');
                          }}
                          className="flex-1 rounded-xl py-1.5 text-[11px] font-semibold"
                          style={{
                            backgroundColor: tokens.recessed,
                            border: `1px solid ${tokens.cardBorder}`,
                            color: tokens.inkPrimary,
                          }}
                        >
                          Convert to EMI
                        </TactileSurface>
                      </div>
                    </>
                  )}
                </div>
              </SmoothCollapsible>
            </>
          )}

          {/* TRANSFER MODE */}
          {mode === 'transfer' && (
            <div className="space-y-3">
              <div
                className="rounded-2xl p-3 space-y-2 relative"
                style={{ backgroundColor: tokens.card, border: `1px solid ${tokens.cardBorder}` }}
              >
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium" style={{ color: tokens.inkSecondary }}>
                    From Wallet
                  </span>
                  <select
                    aria-label="From Wallet"
                    value={walletId}
                    onChange={(e) => setWalletId(e.target.value)}
                    className="w-full rounded-xl px-3 py-2 text-sm font-medium"
                    style={{
                      backgroundColor: tokens.recessed,
                      border: `1px solid ${tokens.cardBorder}`,
                      color: tokens.inkPrimary,
                    }}
                  >
                    {assetWallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({fmt(liquidity[w.id]?.freeBalance ?? BigInt(w.balance_minor), true)} free)
                      </option>
                    ))}
                  </select>
                </label>

                <div className="flex items-center justify-center">
                  <TactileSurface
                    aria-label="Swap source and destination wallets"
                    onClick={() => {
                      const prevFrom = walletId;
                      setWalletId(toWalletId);
                      setToWalletId(prevFrom);
                    }}
                    className="w-8 h-8 rounded-full inline-flex items-center justify-center"
                    style={{
                      backgroundColor: tokens.activeTabCapsule,
                      color: tokens.accent,
                    }}
                  >
                    <ArrowUpDown size={14} strokeWidth={2} />
                  </TactileSurface>
                </div>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium" style={{ color: tokens.inkSecondary }}>
                    To Wallet / Credit Card
                  </span>
                  <select
                    aria-label="To Wallet"
                    value={toWalletId}
                    onChange={(e) => setToWalletId(e.target.value)}
                    className="w-full rounded-xl px-3 py-2 text-sm font-medium"
                    style={{
                      backgroundColor: tokens.recessed,
                      border: `1px solid ${tokens.cardBorder}`,
                      color: tokens.inkPrimary,
                    }}
                  >
                    {paymentWallets
                      .filter((w) => w.id !== walletId)
                      .map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name} ({fmt(BigInt(w.balance_minor), true)}
                          {w.type === 'LIABILITY' ? ' due' : ''})
                        </option>
                      ))}
                  </select>
                </label>
              </div>

              {toIsCreditCard && BigInt(toWallet?.balance_minor ?? '0') > 0n && (
                <TactileSurface
                  onClick={() => {
                    const due = BigInt(toWallet!.balance_minor);
                    const whole = due / 100n;
                    const frac = due % 100n;
                    setAmountInput(frac === 0n ? whole.toString() : `${whole}.${frac.toString().padStart(2, '0')}`);
                    setDescription(`Pay full due · ${toWallet!.name}`);
                  }}
                  className="w-full rounded-2xl px-3.5 py-2 flex items-center justify-between text-xs font-semibold"
                  style={{
                    backgroundColor: tokens.heroWashStart,
                    border: `1px solid ${tokens.heroBorder}`,
                    color: tokens.accent,
                  }}
                >
                  <span>Pay full due ({fmt(BigInt(toWallet!.balance_minor))})</span>
                  <ArrowDown size={14} strokeWidth={2} />
                </TactileSurface>
              )}

              {showsTransferJarMigrationWarning && (
                <div
                  className="rounded-2xl px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium"
                  style={{
                    backgroundColor: tokens.alertBg,
                    border: `1px solid ${tokens.alert}`,
                    color: tokens.alertInk,
                  }}
                >
                  <AlertTriangle size={15} strokeWidth={1.75} className="shrink-0" />
                  <span>
                    Source Free drops to {fmt(transferFromFreeAfter)} — consider migrating tagged Jars.
                  </span>
                </div>
              )}

              <input
                type="text"
                aria-label="Transfer note"
                placeholder="Transfer memo (optional)"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-[14px] px-3.5 py-2.5 text-sm focus:outline-none"
                style={{
                  backgroundColor: tokens.card,
                  border: `1px solid ${tokens.cardBorder}`,
                  color: tokens.inkPrimary,
                }}
              />
            </div>
          )}

          {/* PEOPLE MODE */}
          {mode === 'people' && (
            <QuickAddPeopleSection
              subMode={peopleSubMode}
              onSubModeChange={setPeopleSubMode}
              amountMinor={amountMinor}
              contacts={state.contacts}
              selectedContactIds={selectedContactIds}
              onToggleContact={(id) =>
                setSelectedContactIds((prev) =>
                  prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                )
              }
              selectedIouId={selectedIouId}
              ious={state.ious}
              onSelectIou={(iou) => {
                setSelectedIouId(iou.id);
                const rem = BigInt(iou.remaining_balance_minor);
                const whole = rem / 100n;
                const frac = rem % 100n;
                setAmountInput(frac === 0n ? whole.toString() : `${whole}.${frac.toString().padStart(2, '0')}`);
                setDescription(`Settle ${iou.counterparty_name}`);
              }}
              showNewPersonForm={showNewPersonForm}
              onToggleNewPersonForm={() => setShowNewPersonForm((v) => !v)}
              newPersonName={newPersonName}
              onNewPersonNameChange={setNewPersonName}
              onCreatePerson={() => {
                if (!newPersonName.trim()) return;
                void (async () => {
                  const res = await createContactAction({ name: newPersonName.trim(), type: 'person' });
                  if (res.success && res.id) {
                    const nowIso = new Date().toISOString();
                    updateState((prev) => ({
                      ...prev,
                      contacts: [
                        ...prev.contacts,
                        {
                          id: res.id!,
                          user_id: prev.userId,
                          name: newPersonName.trim(),
                          type: 'person',
                          phone: null,
                          upi_id: null,
                          notes: null,
                          default_category_id: null,
                          version: '1',
                          created_at: nowIso,
                          updated_at: nowIso,
                          deleted_at: null,
                        },
                      ],
                    }));
                    setSelectedContactIds((prev) => [...prev, res.id!]);
                    setNewPersonName('');
                    setShowNewPersonForm(false);
                  }
                })();
              }}
              wallets={assetWallets}
              selectedWalletId={walletId}
              onSelectWallet={setWalletId}
              splitMethod={splitMethod}
              onSplitMethodChange={setSplitMethod}
              trips={state.trips}
              selectedTripId={tripId}
              onSelectTrip={setTripId}
              dueDate={dueDate}
              onDueDateChange={setDueDate}
              description={description}
              onDescriptionChange={setDescription}
              advancedOpen={advancedOpen}
              onToggleAdvanced={() => setAdvancedOpen((o) => !o)}
              currencyCode={currencyCode}
              numberFormat={numberFormat}
            />
          )}

          {/* EMI MODE */}
          {mode === 'emi' && (
            <QuickAddEmiSection
              emiSubMode={emiSubMode}
              onEmiSubModeChange={setEmiSubMode}
              emis={state.emis}
              selectedEmiId={selectedEmiId}
              onSelectEmi={(emi) => {
                setSelectedEmiId(emi.id);
                setEmiForeclose(false);
                const bn = BigInt(emi.installment_minor);
                const whole = bn / 100n;
                const frac = bn % 100n;
                setAmountInput(frac === 0n ? whole.toString() : `${whole}.${frac.toString().padStart(2, '0')}`);
                if (emi.account_id) setWalletId(emi.account_id);
              }}
              foreclose={emiForeclose}
              onToggleForeclose={(next) => {
                setEmiForeclose(next);
                const emi = state.emis.find((e) => e.id === selectedEmiId);
                if (!emi) return;
                const remCount = BigInt(Math.max(1, emi.total_installments - emi.paid_installments));
                const bn = next ? BigInt(emi.installment_minor) * remCount : BigInt(emi.installment_minor);
                const whole = bn / 100n;
                const frac = bn % 100n;
                setAmountInput(frac === 0n ? whole.toString() : `${whole}.${frac.toString().padStart(2, '0')}`);
              }}
              wallets={assetWallets}
              selectedWalletId={walletId}
              onSelectWallet={setWalletId}
              newTitle={newEmiTitle}
              onNewTitleChange={setNewEmiTitle}
              tenureMonths={emiTenure}
              onTenureChange={setEmiTenure}
              interestRateBps={emiInterestBps}
              onInterestRateBpsChange={setEmiInterestBps}
              amountMinor={amountMinor}
              currencyCode={currencyCode}
              numberFormat={numberFormat}
            />
          )}
        </div>

        {/* Bottom Keypad & Botanical Moss Save CTA */}
        <footer
          className="px-4 pt-2 pb-4 space-y-2.5 border-t shrink-0"
          style={{
            backgroundColor: tokens.card,
            borderColor: tokens.cardBorder,
          }}
        >
          <TactileKeypad
            disabled={isSubmitting}
            onDigit={(d) => setAmountInput((prev) => applyDigitToAmountStr(prev, d))}
            onDecimal={() => setAmountInput((prev) => (prev.includes('.') ? prev : `${prev}.`))}
            onBackspace={() => setAmountInput((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)))}
          />

          <TactileSurface
            data-testid="quick-add-submit"
            disabled={isSubmitting || amountMinor <= 0n}
            onClick={() => void handleSave()}
            className="w-full h-12 rounded-2xl text-sm font-semibold flex items-center justify-center disabled:opacity-50"
            style={{
              backgroundColor: tokens.accent,
              color: tokens.onAccent,
              boxShadow: '0 6px 16px -4px rgba(45, 101, 65, 0.35)',
            }}
          >
            {isSubmitting ? 'Saving...' : ctaLabel}
          </TactileSurface>
        </footer>
      </div>

      {/* Atomic Jar Auto Top-Up Confirmation Pop-Up */}
      {autoTopUpPrompt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(17, 21, 19, 0.55)', backdropFilter: 'blur(8px)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Jar Shortfall Auto Top-Up"
          data-testid="jar-auto-topup-modal"
        >
          <div
            className="w-full max-w-sm rounded-3xl p-5 space-y-4"
            style={{
              backgroundColor: tokens.card,
              border: `1px solid ${tokens.cardBorder}`,
              boxShadow: tokens.ambientShadow,
            }}
          >
            <div className="space-y-1">
              <span
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                style={{ backgroundColor: tokens.alertBg, color: tokens.alertInk }}
              >
                <AlertTriangle size={12} strokeWidth={1.75} />
                Jar Shortfall
              </span>
              <h3 className="text-lg font-semibold" style={{ color: tokens.inkPrimary }}>
                {autoTopUpPrompt.jarName} has {fmt(autoTopUpPrompt.plan.jarAvailableMinor)}
              </h3>
              <p className="text-xs leading-relaxed" style={{ color: tokens.inkSecondary }}>
                You are spending {fmt(autoTopUpPrompt.plan.spentMinor)}. Top up the{' '}
                {fmt(autoTopUpPrompt.plan.shortfallMinor)} shortfall from{' '}
                {autoTopUpPrompt.sourceAccountName} Free?
              </p>
            </div>

            <div
              className="rounded-2xl p-3 space-y-1.5 text-xs tabular-nums"
              style={{ backgroundColor: tokens.recessed }}
            >
              <div className="flex justify-between">
                <span style={{ color: tokens.inkSecondary }}>From Jar</span>
                <span className="font-semibold" style={{ color: tokens.inkPrimary }}>
                  {fmt(autoTopUpPrompt.plan.atomicBreakdown.fromJarMinor)}
                </span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: tokens.inkSecondary }}>
                  Auto Top-Up from {autoTopUpPrompt.sourceAccountName}
                </span>
                <span className="font-semibold" style={{ color: tokens.alertInk }}>
                  {fmt(autoTopUpPrompt.plan.shortfallMinor)}
                </span>
              </div>
              <div className="flex justify-between pt-1 border-t" style={{ borderColor: tokens.divider }}>
                <span style={{ color: tokens.inkSecondary }}>Source Free After</span>
                <span
                  className="font-bold"
                  style={{
                    color:
                      autoTopUpPrompt.plan.sourceAccountFreeAfterMinor < 0n
                        ? tokens.alertInk
                        : tokens.accent,
                  }}
                >
                  {fmt(autoTopUpPrompt.plan.sourceAccountFreeAfterMinor)}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <TactileSurface
                data-testid="jar-topup-confirm"
                onClick={() => {
                  const p = autoTopUpPrompt;
                  setAutoTopUpPrompt(null);
                  void commitExpense({
                    skipJar: false,
                    topUpMinor: p.plan.shortfallMinor,
                    sourceAccountId: p.sourceAccountId,
                  });
                }}
                className="w-full h-11 rounded-[14px] text-xs font-semibold"
                style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
              >
                Top Up {fmt(autoTopUpPrompt.plan.shortfallMinor)} &amp; Pay from Jar
              </TactileSurface>

              <TactileSurface
                data-testid="jar-topup-skip"
                onClick={() => {
                  setAutoTopUpPrompt(null);
                  void commitExpense({
                    skipJar: true,
                    topUpMinor: 0n,
                    sourceAccountId: null,
                  });
                }}
                className="w-full h-10 rounded-[14px] text-xs font-medium"
                style={{
                  backgroundColor: tokens.recessed,
                  border: `1px solid ${tokens.cardBorder}`,
                  color: tokens.inkPrimary,
                }}
              >
                Pay from Free (Skip Jar)
              </TactileSurface>

              <TactileSurface
                onClick={() => setAutoTopUpPrompt(null)}
                className="w-full h-9 rounded-[14px] text-xs font-medium"
                style={{ color: tokens.inkSecondary }}
              >
                Cancel
              </TactileSurface>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
