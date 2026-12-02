'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { createActionClient } from './action';
import { validateTransactionEntries } from '../validation/double-entry';
import type {
  AccountType,
  BillCadence,
  EmiStatus,
  ExpenseNature,
  IOUDirection,
  JarType,
  ThemeMode,
  TripSplitMethod,
  VaultCardType,
} from '@finvault/db-types';

export interface SubmitTransactionInput {
  idempotency_key?: string;
  transaction_date: string;
  description: string;
  notes?: string | null;
  entries: {
    account_id: string;
    amount_minor: string; // Serialized BigInt minor units
    direction: 'DEBIT' | 'CREDIT';
  }[];
}

function parseStrictPositiveMinor(val: string, fieldName: string): bigint {
  const trimmed = String(val ?? '').trim();
  if (!/^-?\d+$/.test(trimmed)) {
    throw new Error(`Invalid integer minor unit for ${fieldName}`);
  }
  const parsed = BigInt(trimmed);
  if (parsed <= 0n) {
    throw new Error(`${fieldName} must be greater than zero.`);
  }
  return parsed;
}

function parseNonNegativeMinor(val: string | null | undefined, fieldName: string): bigint {
  if (val === null || val === undefined || val.trim() === '') return 0n;
  const trimmed = val.trim();
  if (!/^-?\d+$/.test(trimmed)) {
    throw new Error(`Invalid integer minor unit for ${fieldName}`);
  }
  const parsed = BigInt(trimmed);
  if (parsed < 0n) {
    throw new Error(`${fieldName} cannot be negative.`);
  }
  return parsed;
}

function revalidateCockpitPaths() {
  revalidatePath('/', 'layout');
  revalidatePath('/');
  revalidatePath('/wallet');
  revalidatePath('/activity');
  revalidatePath('/contacts');
  revalidatePath('/settings');
  revalidatePath('/transactions');
  revalidatePath('/cash-flow');
  revalidatePath('/ious');
}

async function getAuthenticatedActionContext() {
  const cookieStore = cookies();
  const isDemo = cookieStore.get('finvault-demo')?.value === 'true';
  const supabase = createActionClient() as any;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user, isDemo: isDemo || !user };
}

async function findOrCreateSystemAccount(
  supabase: any,
  userId: string,
  preferredName: string,
  accountType: AccountType,
  currency = 'INR'
): Promise<string> {
  const { data: existingByType } = await supabase
    .from('accounts')
    .select('id, name')
    .eq('user_id', userId)
    .eq('type', accountType)
    .eq('is_archived', false);

  const list = (existingByType ?? []) as Array<{ id: string; name: string }>;
  const exact = list.find((a) => a.name.toLowerCase() === preferredName.toLowerCase());
  if (exact) return exact.id;
  if (list[0]) return list[0].id;

  const { data: created, error } = await supabase
    .from('accounts')
    .insert({
      user_id: userId,
      name: preferredName,
      type: accountType,
      currency,
      balance_minor: 0,
    })
    .select('id')
    .single();

  if (error || !created) {
    throw new Error(error?.message || `Failed to provision ${preferredName} account.`);
  }
  return created.id as string;
}

async function postBalancedEntries(
  supabase: any,
  params: {
    idempotencyKey?: string;
    transactionDate: string;
    description: string;
    notes?: string | null;
    entries: Array<{ account_id: string; amount_minor: bigint; direction: 'DEBIT' | 'CREDIT' }>;
    v1Metadata?: {
      category_id?: string | null;
      contact_id?: string | null;
      trip_id?: string | null;
      jar_id?: string | null;
      emi_id?: string | null;
      is_refund?: boolean;
      receipt_url?: string | null;
    };
  }
): Promise<string> {
  const validation = validateTransactionEntries(params.entries);
  if (!validation.isValid) {
    throw new Error(validation.error || 'Transaction failed double-entry validation.');
  }

  const payloadEntries = params.entries.map((e) => ({
    account_id: e.account_id,
    amount_minor: e.amount_minor.toString(),
    direction: e.direction,
  }));

  const { data: txId, error } = await supabase.rpc('post_transaction', {
    p_idempotency_key: params.idempotencyKey || crypto.randomUUID(),
    p_transaction_date: params.transactionDate,
    p_description: params.description,
    p_notes: params.notes ?? null,
    p_entries: payloadEntries,
  });

  if (error || !txId) {
    throw new Error(error?.message || 'Failed to post transaction.');
  }

  if (params.v1Metadata) {
    await supabase
      .from('transactions')
      .update({
        category_id: params.v1Metadata.category_id ?? null,
        contact_id: params.v1Metadata.contact_id ?? null,
        trip_id: params.v1Metadata.trip_id ?? null,
        jar_id: params.v1Metadata.jar_id ?? null,
        emi_id: params.v1Metadata.emi_id ?? null,
        is_refund: Boolean(params.v1Metadata.is_refund),
        receipt_url: params.v1Metadata.receipt_url ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', txId);
  }

  return txId as string;
}

/**
 * Server Action: Pre-validates double-entry invariants and invokes the atomic post_transaction RPC.
 */
export async function submitTransactionAction(input: SubmitTransactionInput) {
  const parsedEntries = input.entries.map((e) => ({
    account_id: e.account_id,
    amount_minor: BigInt(e.amount_minor),
    direction: e.direction,
  }));

  const validation = validateTransactionEntries(parsedEntries);
  if (!validation.isValid) {
    return { success: false, error: validation.error };
  }

  const supabase = createActionClient();
  const idempotencyKey = input.idempotency_key || crypto.randomUUID();

  const payloadEntries = parsedEntries.map((e) => ({
    account_id: e.account_id,
    amount_minor: e.amount_minor.toString(),
    direction: e.direction,
  }));

  const { data: txId, error } = await (supabase as any).rpc('post_transaction', {
    p_idempotency_key: idempotencyKey,
    p_transaction_date: input.transaction_date,
    p_description: input.description,
    p_notes: input.notes ?? null,
    p_entries: payloadEntries,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidateCockpitPaths();
  return { success: true, transactionId: txId };
}

export interface SettleIOUInput {
  iou_id: string;
  settlement_amount_minor: string;
  account_id: string;
  notes?: string | null;
}

/**
 * Server Action: Invokes the atomic settle_iou RPC to perform contra clearing settlement.
 */
export async function settleIOUAction(input: SettleIOUInput) {
  const amountMinor = BigInt(input.settlement_amount_minor);
  if (amountMinor <= 0n) {
    return { success: false, error: 'Settlement amount must be greater than zero.' };
  }

  const supabase = createActionClient();

  const { data, error } = await (supabase as any).rpc('settle_iou', {
    p_iou_id: input.iou_id,
    p_settlement_amount_minor: amountMinor.toString(),
    p_account_id: input.account_id,
    p_notes: input.notes ?? null,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidateCockpitPaths();
  return { success: true, result: data };
}

// ============================================================================
// V1 Daily-Driver Server Actions (Quick Add, Wallet, Jars, EMIs, Vault)
// ============================================================================

export interface RecordExpenseInput {
  amount_minor: string;
  wallet_account_id: string;
  category_id?: string | null;
  description: string;
  transaction_date: string;
  notes?: string | null;
  jar_id?: string | null;
  jar_auto_top_up_minor?: string;
  jar_source_account_id?: string | null;
  trip_id?: string | null;
  contact_id?: string | null;
  is_credit_card?: boolean;
  recurring_bill_id?: string | null;
}

export async function recordExpenseAction(input: RecordExpenseInput) {
  try {
    const amountMinor = parseStrictPositiveMinor(input.amount_minor, 'amount_minor');
    const { supabase, user, isDemo } = await getAuthenticatedActionContext();
    if (isDemo || !user) {
      return { success: true, mode: 'demo' as const, transactionId: `demo-tx-${crypto.randomUUID()}` };
    }

    const expenseAccountId = await findOrCreateSystemAccount(supabase, user.id, 'General Expenses', 'EXPENSE');
    const txId = await postBalancedEntries(supabase, {
      transactionDate: input.transaction_date,
      description: input.description.trim() || 'Expense',
      notes: input.notes ?? null,
      entries: [
        { account_id: expenseAccountId, amount_minor: amountMinor, direction: 'DEBIT' },
        { account_id: input.wallet_account_id, amount_minor: amountMinor, direction: 'CREDIT' },
      ],
      v1Metadata: {
        category_id: input.category_id ?? null,
        contact_id: input.contact_id ?? null,
        trip_id: input.trip_id ?? null,
        jar_id: input.jar_id ?? null,
      },
    });

    // Apply Jar deduction & optional atomic Auto Top-Up
    if (input.jar_id) {
      const topUpMinor = parseNonNegativeMinor(input.jar_auto_top_up_minor, 'jar_auto_top_up_minor');
      const { data: jar } = await supabase
        .from('sinking_funds')
        .select('id, allocated_amount_minor, topped_up_minor, spent_minor')
        .eq('id', input.jar_id)
        .single();

      if (jar) {
        const currentAlloc = BigInt(jar.allocated_amount_minor ?? '0');
        const totalAvailable = currentAlloc + topUpMinor;
        const nextAlloc = totalAvailable > amountMinor ? totalAvailable - amountMinor : 0n;
        await supabase
          .from('sinking_funds')
          .update({
            allocated_amount_minor: nextAlloc.toString(),
            topped_up_minor: (BigInt(jar.topped_up_minor ?? '0') + topUpMinor).toString(),
            spent_minor: (BigInt(jar.spent_minor ?? '0') + amountMinor).toString(),
            updated_at: new Date().toISOString(),
          })
          .eq('id', input.jar_id);
      }

      // Reduce wallet jar allocation row
      const { data: allocRow } = await supabase
        .from('sinking_fund_allocations')
        .select('id, allocated_minor')
        .eq('jar_id', input.jar_id)
        .eq('account_id', input.jar_source_account_id || input.wallet_account_id)
        .is('deleted_at', null)
        .maybeSingle();

      if (allocRow) {
        const cur = BigInt(allocRow.allocated_minor ?? '0') + topUpMinor;
        const next = cur > amountMinor ? cur - amountMinor : 0n;
        await supabase
          .from('sinking_fund_allocations')
          .update({ allocated_minor: next.toString(), updated_at: new Date().toISOString() })
          .eq('id', allocRow.id);
      }

      // Credit Card Jar Reserve protection
      if (input.is_credit_card) {
        let reserveSourceId = input.jar_source_account_id || null;
        if (!reserveSourceId) {
          const { data: firstAlloc } = await supabase
            .from('sinking_fund_allocations')
            .select('account_id')
            .eq('jar_id', input.jar_id)
            .is('deleted_at', null)
            .limit(1)
            .maybeSingle();
          reserveSourceId = firstAlloc?.account_id ?? null;
        }
        if (reserveSourceId) {
          await supabase.from('card_bill_reserves').insert({
            user_id: user.id,
            credit_card_account_id: input.wallet_account_id,
            source_account_id: reserveSourceId,
            jar_id: input.jar_id,
            reserved_minor: amountMinor.toString(),
            billing_cycle: input.transaction_date.slice(0, 7),
            status: 'active',
          });
        }
      }
    }

    if (input.recurring_bill_id) {
      const { data: bill } = await supabase
        .from('recurring_bills')
        .select('next_due_date, cadence')
        .eq('id', input.recurring_bill_id)
        .maybeSingle();
      if (bill?.next_due_date) {
        const d = new Date(`${String(bill.next_due_date).slice(0, 10)}T00:00:00.000Z`);
        if (bill.cadence === 'yearly') d.setUTCFullYear(d.getUTCFullYear() + 1);
        else if (bill.cadence === 'quarterly') d.setUTCMonth(d.getUTCMonth() + 3);
        else d.setUTCMonth(d.getUTCMonth() + 1);
        await supabase
          .from('recurring_bills')
          .update({ next_due_date: d.toISOString().slice(0, 10), updated_at: new Date().toISOString() })
          .eq('id', input.recurring_bill_id);
      }
    }

    revalidateCockpitPaths();
    return { success: true, mode: 'supabase' as const, transactionId: txId };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to record expense.' };
  }
}

export interface RecordIncomeInput {
  amount_minor: string;
  wallet_account_id: string;
  category_id?: string | null;
  description: string;
  transaction_date: string;
  is_refund?: boolean;
  contact_id?: string | null;
}

export async function recordIncomeAction(input: RecordIncomeInput) {
  try {
    const amountMinor = parseStrictPositiveMinor(input.amount_minor, 'amount_minor');
    const { supabase, user, isDemo } = await getAuthenticatedActionContext();
    if (isDemo || !user) {
      return { success: true, mode: 'demo' as const, transactionId: `demo-tx-${crypto.randomUUID()}` };
    }

    const offsetType: AccountType = input.is_refund ? 'EXPENSE' : 'INCOME';
    const offsetName = input.is_refund ? 'General Expenses' : 'Primary Income';
    const offsetAccountId = await findOrCreateSystemAccount(supabase, user.id, offsetName, offsetType);

    const txId = await postBalancedEntries(supabase, {
      transactionDate: input.transaction_date,
      description: input.description.trim() || (input.is_refund ? 'Refund' : 'Income'),
      entries: [
        { account_id: input.wallet_account_id, amount_minor: amountMinor, direction: 'DEBIT' },
        { account_id: offsetAccountId, amount_minor: amountMinor, direction: 'CREDIT' },
      ],
      v1Metadata: {
        category_id: input.category_id ?? null,
        contact_id: input.contact_id ?? null,
        is_refund: Boolean(input.is_refund),
      },
    });

    revalidateCockpitPaths();
    return { success: true, mode: 'supabase' as const, transactionId: txId };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to record income.' };
  }
}

export interface RecordTransferInput {
  amount_minor: string;
  from_account_id: string;
  to_account_id: string;
  to_is_credit_card?: boolean;
  description: string;
  transaction_date: string;
}

export async function recordTransferAction(input: RecordTransferInput) {
  try {
    if (input.from_account_id === input.to_account_id) {
      return { success: false, error: 'Source and destination wallets must be different.' };
    }
    const amountMinor = parseStrictPositiveMinor(input.amount_minor, 'amount_minor');
    const { supabase, user, isDemo } = await getAuthenticatedActionContext();
    if (isDemo || !user) {
      return { success: true, mode: 'demo' as const, transactionId: `demo-tx-${crypto.randomUUID()}` };
    }

    const txId = await postBalancedEntries(supabase, {
      transactionDate: input.transaction_date,
      description: input.description.trim() || (input.to_is_credit_card ? 'Credit Card Payment' : 'Wallet Transfer'),
      entries: [
        { account_id: input.to_account_id, amount_minor: amountMinor, direction: 'DEBIT' },
        { account_id: input.from_account_id, amount_minor: amountMinor, direction: 'CREDIT' },
      ],
    });

    // Settle earmarked card_bill_reserves when paying off a Credit Card
    if (input.to_is_credit_card) {
      await supabase
        .from('card_bill_reserves')
        .update({ status: 'settled', updated_at: new Date().toISOString() })
        .eq('credit_card_account_id', input.to_account_id)
        .eq('status', 'active')
        .is('deleted_at', null);
    }

    revalidateCockpitPaths();
    return { success: true, mode: 'supabase' as const, transactionId: txId };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to record transfer.' };
  }
}

export interface RecordPeopleInput {
  sub_mode: 'split' | 'lend' | 'borrow' | 'settle';
  amount_minor: string;
  wallet_account_id: string;
  contact_id?: string | null;
  contact_name: string;
  description: string;
  transaction_date: string;
  due_date?: string | null;
  split_method?: TripSplitMethod;
  trip_id?: string | null;
  iou_id?: string | null;
  shares?: Array<{ label: string; amount_minor: string }>;
}

export async function recordPeopleAction(input: RecordPeopleInput) {
  try {
    const amountMinor = parseStrictPositiveMinor(input.amount_minor, 'amount_minor');
    const { supabase, user, isDemo } = await getAuthenticatedActionContext();
    if (isDemo || !user) {
      return { success: true, mode: 'demo' as const, transactionId: `demo-people-${crypto.randomUUID()}` };
    }

    if (input.sub_mode === 'settle' && input.iou_id) {
      return await settleIOUAction({
        iou_id: input.iou_id,
        settlement_amount_minor: amountMinor.toString(),
        account_id: input.wallet_account_id,
        notes: input.description.trim() || null,
      });
    }

    const direction: IOUDirection = input.sub_mode === 'borrow' ? 'BORROWED' : 'LENT';
    const clearingType: AccountType = direction === 'LENT' ? 'ASSET' : 'LIABILITY';
    const clearingId = await findOrCreateSystemAccount(supabase, user.id, 'IOU Clearing', clearingType);

    const txId = await postBalancedEntries(supabase, {
      transactionDate: input.transaction_date,
      description: input.description.trim() || `${input.sub_mode.toUpperCase()}: ${input.contact_name}`,
      entries:
        direction === 'LENT'
          ? [
              { account_id: clearingId, amount_minor: amountMinor, direction: 'DEBIT' },
              { account_id: input.wallet_account_id, amount_minor: amountMinor, direction: 'CREDIT' },
            ]
          : [
              { account_id: input.wallet_account_id, amount_minor: amountMinor, direction: 'DEBIT' },
              { account_id: clearingId, amount_minor: amountMinor, direction: 'CREDIT' },
            ],
      v1Metadata: {
        contact_id: input.contact_id ?? null,
        trip_id: input.trip_id ?? null,
      },
    });

    // Compute counterparty receivable for splits (if self is included in shares, split balance reflects counterparty portion)
    let iouPrincipalMinor = amountMinor;
    if (input.sub_mode === 'split' && input.shares && input.shares.length > 1) {
      const counterpartySum = input.shares
        .slice(1)
        .reduce((sum, s) => sum + BigInt(s.amount_minor || '0'), 0n);
      if (counterpartySum > 0n) {
        iouPrincipalMinor = counterpartySum;
      }
    }

    if (input.sub_mode !== 'settle') {
      await supabase.from('iou_records').insert({
        user_id: user.id,
        counterparty_name: input.contact_name.trim() || 'Contact',
        direction,
        principal_minor: iouPrincipalMinor.toString(),
        remaining_balance_minor: iouPrincipalMinor.toString(),
        currency: 'INR',
        status: 'OPEN',
        due_date: input.due_date || null,
        notes: input.description.trim() || null,
      });
    }

    if (input.trip_id && input.shares && input.shares.length > 0) {
      await supabase.from('trip_splits').insert({
        user_id: user.id,
        trip_id: input.trip_id,
        transaction_id: txId,
        description: input.description.trim() || 'Group Split',
        total_amount_minor: amountMinor.toString(),
        payer_is_self: true,
        split_method: input.split_method ?? 'equal',
        splits_json: input.shares.map((s) => ({
          participant_id: s.label,
          amount_minor: s.amount_minor,
        })),
      });
    }

    revalidateCockpitPaths();
    return { success: true, mode: 'supabase' as const, transactionId: txId };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to record people entry.' };
  }
}

export async function createContactAction(input: { name: string; type?: 'person' | 'business'; phone?: string | null; upi_id?: string | null }) {
  try {
    const trimmed = input.name.trim();
    if (!trimmed) return { success: false, error: 'Contact name is required.' };
    const { supabase, user, isDemo } = await getAuthenticatedActionContext();
    const id = `contact-${crypto.randomUUID()}`;
    if (isDemo || !user) {
      return { success: true, id, mode: 'demo' as const };
    }
    const { data, error } = await supabase
      .from('contacts')
      .insert({
        user_id: user.id,
        name: trimmed,
        type: input.type ?? 'person',
        phone: input.phone ?? null,
        upi_id: input.upi_id ?? null,
      })
      .select('id')
      .single();
    if (error) return { success: false, error: error.message };
    revalidateCockpitPaths();
    return { success: true, id: data.id as string, mode: 'supabase' as const };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to add contact.' };
  }
}

export async function createEmiAction(input: {
  title: string;
  principal_minor: string;
  total_installments: number;
  interest_rate_bps?: number;
  billing_day?: number;
  account_id?: string | null;
}) {
  try {
    const principalMinor = parseStrictPositiveMinor(input.principal_minor, 'principal_minor');
    const totalCount = BigInt(input.total_installments);
    if (totalCount <= 0n) return { success: false, error: 'Tenure must be at least 1 month.' };
    const bps = BigInt(input.interest_rate_bps ?? 0);
    // Exact integer BigInt monthly installment with ceiling rounding for extra paise:
    // totalWithInterest = principal + (principal * bps * months) / (12 * 10000)
    const interestMinor = (principalMinor * bps * totalCount) / 120000n;
    const totalPayable = principalMinor + interestMinor;
    const installmentMinor = (totalPayable + totalCount - 1n) / totalCount;

    const { supabase, user, isDemo } = await getAuthenticatedActionContext();
    const nowIso = new Date().toISOString();
    const billingDay = input.billing_day ?? Number(nowIso.slice(8, 10));
    if (isDemo || !user) {
      return {
        success: true,
        id: `emi-${crypto.randomUUID()}`,
        installment_minor: installmentMinor.toString(),
        mode: 'demo' as const,
      };
    }

    const nextDue = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    const { data, error } = await supabase
      .from('emis')
      .insert({
        user_id: user.id,
        title: input.title.trim(),
        account_id: input.account_id ?? null,
        principal_minor: principalMinor.toString(),
        installment_minor: installmentMinor.toString(),
        interest_rate_bps: input.interest_rate_bps ?? 0,
        total_installments: input.total_installments,
        paid_installments: 0,
        billing_day: billingDay,
        next_due_date: nextDue,
        status: 'active',
      })
      .select('id')
      .single();

    if (error) return { success: false, error: error.message };
    revalidateCockpitPaths();
    return {
      success: true,
      id: data.id as string,
      installment_minor: installmentMinor.toString(),
      mode: 'supabase' as const,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to create EMI.' };
  }
}

export async function payEmiAction(input: {
  emi_id: string;
  emi_title: string;
  wallet_account_id: string;
  amount_minor: string;
  foreclose?: boolean;
}) {
  try {
    const amountMinor = parseStrictPositiveMinor(input.amount_minor, 'amount_minor');
    const { supabase, user, isDemo } = await getAuthenticatedActionContext();
    if (isDemo || !user) {
      return { success: true, mode: 'demo' as const };
    }

    const expenseAccountId = await findOrCreateSystemAccount(supabase, user.id, 'General Expenses', 'EXPENSE');
    const todayIso = new Date().toISOString().slice(0, 10);

    await postBalancedEntries(supabase, {
      transactionDate: todayIso,
      description: input.foreclose ? `EMI Foreclosure: ${input.emi_title}` : `EMI Installment: ${input.emi_title}`,
      entries: [
        { account_id: expenseAccountId, amount_minor: amountMinor, direction: 'DEBIT' },
        { account_id: input.wallet_account_id, amount_minor: amountMinor, direction: 'CREDIT' },
      ],
      v1Metadata: { emi_id: input.emi_id },
    });

    const { data: emi } = await supabase
      .from('emis')
      .select('paid_installments, total_installments, next_due_date')
      .eq('id', input.emi_id)
      .single();

    if (emi) {
      const nextPaid = input.foreclose ? emi.total_installments : emi.paid_installments + 1;
      const nextStatus: EmiStatus = input.foreclose
        ? 'foreclosed'
        : nextPaid >= emi.total_installments
          ? 'closed'
          : 'active';
      const dueDate = new Date(`${String(emi.next_due_date).slice(0, 10)}T00:00:00.000Z`);
      dueDate.setUTCMonth(dueDate.getUTCMonth() + 1);

      await supabase
        .from('emis')
        .update({
          paid_installments: nextPaid,
          status: nextStatus,
          next_due_date: dueDate.toISOString().slice(0, 10),
          updated_at: new Date().toISOString(),
        })
        .eq('id', input.emi_id);
    }

    revalidateCockpitPaths();
    return { success: true, mode: 'supabase' as const };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to pay EMI.' };
  }
}

export async function upsertAccountAction(input: {
  id?: string;
  name: string;
  type: AccountType;
  custom_label?: string | null;
  bank_slug?: string | null;
  opening_balance_minor?: string;
  credit_limit_minor?: string | null;
  statement_day?: number | null;
  due_day?: number | null;
}) {
  try {
    const trimmedName = input.name.trim();
    if (!trimmedName) return { success: false, error: 'Account name is required.' };
    const { supabase, user, isDemo } = await getAuthenticatedActionContext();
    if (isDemo || !user) {
      return { success: true, id: input.id || `acc-${crypto.randomUUID()}`, mode: 'demo' as const };
    }

    if (input.id) {
      const { error } = await supabase
        .from('accounts')
        .update({
          name: trimmedName,
          custom_label: input.custom_label ?? null,
          bank_slug: input.bank_slug ?? null,
          credit_limit_minor: input.credit_limit_minor ?? null,
          statement_day: input.statement_day ?? null,
          due_day: input.due_day ?? null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', input.id);
      if (error) return { success: false, error: error.message };
      revalidateCockpitPaths();
      return { success: true, id: input.id, mode: 'supabase' as const };
    }

    const openingMinor = parseNonNegativeMinor(input.opening_balance_minor, 'opening_balance_minor');
    const { data: acc, error } = await supabase
      .from('accounts')
      .insert({
        user_id: user.id,
        name: trimmedName,
        type: input.type,
        currency: 'INR',
        balance_minor: 0,
        custom_label: input.custom_label ?? null,
        bank_slug: input.bank_slug ?? null,
        credit_limit_minor: input.credit_limit_minor ?? null,
        statement_day: input.statement_day ?? null,
        due_day: input.due_day ?? null,
      })
      .select('id')
      .single();

    if (error || !acc) return { success: false, error: error?.message || 'Failed to add account.' };

    if (openingMinor > 0n) {
      const equityId = await findOrCreateSystemAccount(supabase, user.id, 'Opening Balance Equity', 'EQUITY');
      await postBalancedEntries(supabase, {
        transactionDate: new Date().toISOString().slice(0, 10),
        description: `Opening Balance: ${trimmedName}`,
        entries:
          input.type === 'ASSET'
            ? [
                { account_id: acc.id, amount_minor: openingMinor, direction: 'DEBIT' },
                { account_id: equityId, amount_minor: openingMinor, direction: 'CREDIT' },
              ]
            : [
                { account_id: equityId, amount_minor: openingMinor, direction: 'DEBIT' },
                { account_id: acc.id, amount_minor: openingMinor, direction: 'CREDIT' },
              ],
      });
    }

    revalidateCockpitPaths();
    return { success: true, id: acc.id as string, mode: 'supabase' as const };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to save account.' };
  }
}

export async function fixAccountBalanceAction(input: {
  account_id: string;
  account_type: AccountType;
  current_balance_minor: string;
  target_balance_minor: string;
  reason?: string;
}) {
  try {
    const current = BigInt(input.current_balance_minor || '0');
    const target = BigInt(input.target_balance_minor || '0');
    const delta = target - current;
    if (delta === 0n) {
      return { success: true, unchanged: true };
    }
    const absDelta = delta > 0n ? delta : -delta;

    const { supabase, user, isDemo } = await getAuthenticatedActionContext();
    if (isDemo || !user) {
      return { success: true, mode: 'demo' as const };
    }

    const equityId = await findOrCreateSystemAccount(supabase, user.id, 'Opening Balance Equity', 'EQUITY');
    const isDebitNormal = input.account_type === 'ASSET' || input.account_type === 'EXPENSE';
    const accDirection: 'DEBIT' | 'CREDIT' =
      delta > 0n ? (isDebitNormal ? 'DEBIT' : 'CREDIT') : isDebitNormal ? 'CREDIT' : 'DEBIT';
    const eqDirection: 'DEBIT' | 'CREDIT' = accDirection === 'DEBIT' ? 'CREDIT' : 'DEBIT';

    await postBalancedEntries(supabase, {
      transactionDate: new Date().toISOString().slice(0, 10),
      description: input.reason?.trim() || 'Balance Reconciliation Adjustment',
      entries: [
        { account_id: input.account_id, amount_minor: absDelta, direction: accDirection },
        { account_id: equityId, amount_minor: absDelta, direction: eqDirection },
      ],
    });

    revalidateCockpitPaths();
    return { success: true, mode: 'supabase' as const };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to fix balance.' };
  }
}

export async function createJarAction(input: {
  name: string;
  jar_type: JarType;
  target_amount_minor: string;
  initial_allocation_minor?: string;
  source_account_id?: string | null;
  icon_name?: string | null;
}) {
  try {
    const trimmed = input.name.trim();
    if (!trimmed) return { success: false, error: 'Jar name is required.' };
    const targetMinor = parseStrictPositiveMinor(input.target_amount_minor, 'target_amount_minor');
    const initMinor = parseNonNegativeMinor(input.initial_allocation_minor, 'initial_allocation_minor');
    const { supabase, user, isDemo } = await getAuthenticatedActionContext();
    if (isDemo || !user) {
      return { success: true, id: `jar-${crypto.randomUUID()}`, mode: 'demo' as const };
    }

    const { count } = await supabase
      .from('sinking_funds')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id);

    const { data: jar, error } = await supabase
      .from('sinking_funds')
      .insert({
        user_id: user.id,
        name: trimmed,
        jar_type: input.jar_type,
        target_amount_minor: targetMinor.toString(),
        allocated_amount_minor: initMinor.toString(),
        topped_up_minor: initMinor.toString(),
        spent_minor: '0',
        priority_order: (count ?? 0) + 1,
        icon_name: input.icon_name ?? 'piggy-bank',
        currency: 'INR',
      })
      .select('id')
      .single();

    if (error || !jar) return { success: false, error: error?.message || 'Failed to create Jar.' };

    if (initMinor > 0n && input.source_account_id) {
      await supabase.from('sinking_fund_allocations').insert({
        user_id: user.id,
        jar_id: jar.id,
        account_id: input.source_account_id,
        allocated_minor: initMinor.toString(),
      });
    }

    revalidateCockpitPaths();
    return { success: true, id: jar.id as string, mode: 'supabase' as const };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to create Jar.' };
  }
}

export async function topUpJarAction(input: {
  jar_id: string;
  account_id: string;
  amount_minor: string;
}) {
  try {
    const addMinor = parseStrictPositiveMinor(input.amount_minor, 'amount_minor');
    const { supabase, user, isDemo } = await getAuthenticatedActionContext();
    if (isDemo || !user) {
      return { success: true, mode: 'demo' as const };
    }

    const { data: jar } = await supabase
      .from('sinking_funds')
      .select('allocated_amount_minor, topped_up_minor')
      .eq('id', input.jar_id)
      .single();

    if (jar) {
      await supabase
        .from('sinking_funds')
        .update({
          allocated_amount_minor: (BigInt(jar.allocated_amount_minor ?? '0') + addMinor).toString(),
          topped_up_minor: (BigInt(jar.topped_up_minor ?? '0') + addMinor).toString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', input.jar_id);
    }

    const { data: existingAlloc } = await supabase
      .from('sinking_fund_allocations')
      .select('id, allocated_minor')
      .eq('jar_id', input.jar_id)
      .eq('account_id', input.account_id)
      .is('deleted_at', null)
      .maybeSingle();

    if (existingAlloc) {
      await supabase
        .from('sinking_fund_allocations')
        .update({
          allocated_minor: (BigInt(existingAlloc.allocated_minor ?? '0') + addMinor).toString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', existingAlloc.id);
    } else {
      await supabase.from('sinking_fund_allocations').insert({
        user_id: user.id,
        jar_id: input.jar_id,
        account_id: input.account_id,
        allocated_minor: addMinor.toString(),
      });
    }

    revalidateCockpitPaths();
    return { success: true, mode: 'supabase' as const };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to add funds to Jar.' };
  }
}

export async function reorderJarsAction(orderedJarIds: string[]) {
  try {
    const { supabase, user, isDemo } = await getAuthenticatedActionContext();
    if (isDemo || !user) {
      return { success: true, mode: 'demo' as const };
    }

    for (let i = 0; i < orderedJarIds.length; i++) {
      await supabase
        .from('sinking_funds')
        .update({ priority_order: i + 1, updated_at: new Date().toISOString() })
        .eq('id', orderedJarIds[i]);
    }

    revalidateCockpitPaths();
    return { success: true, mode: 'supabase' as const };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to reorder Jars.' };
  }
}

export async function upsertVaultSecretAction(input: {
  card_type: VaultCardType;
  label: string;
  bank_slug?: string | null;
  network?: string | null;
  last4?: string | null;
  card_theme?: string | null;
  account_id?: string | null;
  ciphertext_b64: string;
  iv_b64: string;
  salt_b64: string;
  kdf_version: number;
  key_version: number;
}) {
  try {
    if (!input.ciphertext_b64 || !input.iv_b64 || !input.salt_b64) {
      return { success: false, error: 'Client-side AES-256-GCM encryption payload is incomplete.' };
    }
    const { supabase, user, isDemo } = await getAuthenticatedActionContext();
    if (isDemo || !user) {
      return { success: true, id: `vault-${crypto.randomUUID()}`, mode: 'demo' as const };
    }

    const { data, error } = await supabase
      .from('vault_secrets')
      .insert({
        user_id: user.id,
        account_id: input.account_id ?? null,
        card_type: input.card_type,
        label: input.label.trim(),
        bank_slug: input.bank_slug ?? null,
        network: input.network ?? null,
        last4: input.last4 ?? null,
        card_theme: input.card_theme ?? null,
        ciphertext_b64: input.ciphertext_b64,
        iv_b64: input.iv_b64,
        salt_b64: input.salt_b64,
        kdf_version: input.kdf_version,
        key_version: input.key_version,
      })
      .select('id')
      .single();

    if (error) return { success: false, error: error.message };
    revalidateCockpitPaths();
    return { success: true, id: data.id as string, mode: 'supabase' as const };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to store encrypted card.' };
  }
}

export async function updateUserSettingsAction(input: {
  theme_mode?: ThemeMode;
  default_privacy_mode?: boolean;
  currency_code?: string;
  number_format?: string;
}) {
  try {
    const { supabase, user, isDemo } = await getAuthenticatedActionContext();
    if (isDemo || !user) {
      return { success: true, mode: 'demo' as const };
    }

    const payload: Record<string, any> = {
      user_id: user.id,
      updated_at: new Date().toISOString(),
    };
    if (input.theme_mode) payload.theme_mode = input.theme_mode;
    if (input.default_privacy_mode !== undefined) payload.default_privacy_mode = input.default_privacy_mode;
    if (input.currency_code) payload.currency_code = input.currency_code;
    if (input.number_format) payload.number_format = input.number_format;

    await supabase.from('user_settings').upsert(payload, { onConflict: 'user_id' });
    return { success: true, mode: 'supabase' as const };
  } catch {
    return { success: false, error: 'Could not persist settings preference.' };
  }
}

export async function signOutAction() {
  const cookieStore = cookies();
  cookieStore.delete('finvault-demo');
  const supabase = createActionClient();
  await supabase.auth.signOut();
  revalidateCockpitPaths();
  return { success: true };
}

export async function updateTransactionAction(input: {
  id: string;
  description: string;
  transaction_date: string;
  category_id?: string | null;
  notes?: string | null;
  is_refund?: boolean;
}) {
  try {
    const trimmed = input.description.trim();
    if (!trimmed) return { success: false, error: 'Description is required.' };
    const { supabase, user, isDemo } = await getAuthenticatedActionContext();
    if (isDemo || !user) {
      return { success: true, mode: 'demo' as const };
    }

    const { error } = await supabase
      .from('transactions')
      .update({
        description: trimmed,
        transaction_date: input.transaction_date,
        category_id: input.category_id ?? null,
        notes: input.notes ?? null,
        is_refund: Boolean(input.is_refund),
        updated_at: new Date().toISOString(),
      })
      .eq('id', input.id)
      .eq('user_id', user.id);

    if (error) return { success: false, error: error.message };
    revalidateCockpitPaths();
    return { success: true, mode: 'supabase' as const };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to update transaction.' };
  }
}

export async function deleteTransactionAction(input: { id: string }) {
  try {
    const { supabase, user, isDemo } = await getAuthenticatedActionContext();
    if (isDemo || !user) {
      return { success: true, mode: 'demo' as const };
    }

    const { data: tx } = await supabase
      .from('transactions')
      .select('id, description, journal_entries(account_id, amount_minor, direction)')
      .eq('id', input.id)
      .eq('user_id', user.id)
      .single();

    if (tx && Array.isArray(tx.journal_entries) && tx.journal_entries.length >= 2) {
      const reversalEntries = tx.journal_entries.map((je: any) => ({
        account_id: je.account_id as string,
        amount_minor: BigInt(je.amount_minor ?? '0'),
        direction: (je.direction === 'DEBIT' ? 'CREDIT' : 'DEBIT') as 'DEBIT' | 'CREDIT',
      }));

      await postBalancedEntries(supabase, {
        transactionDate: new Date().toISOString().slice(0, 10),
        description: `Reversal: ${tx.description}`,
        notes: `Reversed deleted transaction ${tx.id}`,
        entries: reversalEntries,
      });
    }

    await supabase
      .from('transactions')
      .update({ is_deleted: true, updated_at: new Date().toISOString() })
      .eq('id', input.id)
      .eq('user_id', user.id);

    revalidateCockpitPaths();
    return { success: true, mode: 'supabase' as const };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to delete transaction.' };
  }
}

export async function withdrawFromJarAction(input: {
  jar_id: string;
  account_id: string;
  amount_minor: string;
}) {
  try {
    const subMinor = parseStrictPositiveMinor(input.amount_minor, 'amount_minor');
    const { supabase, user, isDemo } = await getAuthenticatedActionContext();
    if (isDemo || !user) {
      return { success: true, mode: 'demo' as const };
    }

    const { data: jar } = await supabase
      .from('sinking_funds')
      .select('allocated_amount_minor')
      .eq('id', input.jar_id)
      .single();

    if (jar) {
      const cur = BigInt(jar.allocated_amount_minor ?? '0');
      const next = cur > subMinor ? cur - subMinor : 0n;
      await supabase
        .from('sinking_funds')
        .update({
          allocated_amount_minor: next.toString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', input.jar_id);
    }

    const { data: allocs } = await supabase
      .from('sinking_fund_allocations')
      .select('id, account_id, allocated_minor')
      .eq('jar_id', input.jar_id)
      .is('deleted_at', null);

    let remaining = subMinor;
    const orderedAllocs = (allocs ?? []).sort((a: any, b: any) =>
      a.account_id === input.account_id ? -1 : b.account_id === input.account_id ? 1 : 0
    );

    for (const alloc of orderedAllocs) {
      if (remaining <= 0n) break;
      const curAlloc = BigInt(alloc.allocated_minor ?? '0');
      const deduct = curAlloc > remaining ? remaining : curAlloc;
      remaining -= deduct;
      await supabase
        .from('sinking_fund_allocations')
        .update({
          allocated_minor: (curAlloc - deduct).toString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', alloc.id);
    }

    revalidateCockpitPaths();
    return { success: true, mode: 'supabase' as const };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to withdraw from Jar.' };
  }
}

export async function spendFromJarAction(input: {
  jar_id: string;
  amount_minor: string;
}) {
  try {
    const spendMinor = parseStrictPositiveMinor(input.amount_minor, 'amount_minor');
    const { supabase, user, isDemo } = await getAuthenticatedActionContext();
    if (isDemo || !user) {
      return { success: true, mode: 'demo' as const };
    }

    const { data: jar } = await supabase
      .from('sinking_funds')
      .select('allocated_amount_minor, spent_minor')
      .eq('id', input.jar_id)
      .single();

    if (jar) {
      const curAlloc = BigInt(jar.allocated_amount_minor ?? '0');
      const curSpent = BigInt(jar.spent_minor ?? '0');
      const nextAlloc = curAlloc > spendMinor ? curAlloc - spendMinor : 0n;
      await supabase
        .from('sinking_funds')
        .update({
          allocated_amount_minor: nextAlloc.toString(),
          spent_minor: (curSpent + spendMinor).toString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', input.jar_id);
    }

    revalidateCockpitPaths();
    return { success: true, mode: 'supabase' as const };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to spend from Jar.' };
  }
}

export async function writeOffIouAction(input: { iou_id: string }) {
  try {
    const { supabase, user, isDemo } = await getAuthenticatedActionContext();
    if (isDemo || !user) {
      return { success: true, mode: 'demo' as const };
    }

    const { error } = await supabase
      .from('iou_records')
      .update({
        remaining_balance_minor: '0',
        status: 'WRITTEN_OFF',
        updated_at: new Date().toISOString(),
      })
      .eq('id', input.iou_id)
      .eq('user_id', user.id);

    if (error) return { success: false, error: error.message };
    revalidateCockpitPaths();
    return { success: true, mode: 'supabase' as const };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to write off balance.' };
  }
}

export async function createTripAction(input: {
  name: string;
  linked_jar_id?: string | null;
  participant_contacts: Array<{ contact_id?: string | null; display_name: string; is_self?: boolean }>;
}) {
  try {
    const trimmed = input.name.trim();
    if (!trimmed) return { success: false, error: 'Trip name is required.' };
    const { supabase, user, isDemo } = await getAuthenticatedActionContext();
    if (isDemo || !user) {
      return { success: true, id: `trip-${crypto.randomUUID()}`, mode: 'demo' as const };
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const { data: trip, error } = await supabase
      .from('trips')
      .insert({
        user_id: user.id,
        name: trimmed,
        status: 'active',
        linked_jar_id: input.linked_jar_id ?? null,
        start_date: todayIso,
      })
      .select('id')
      .single();

    if (error || !trip) return { success: false, error: error?.message || 'Failed to create Trip.' };

    const rows = input.participant_contacts.map((p) => ({
      user_id: user.id,
      trip_id: trip.id,
      contact_id: p.contact_id ?? null,
      display_name: p.display_name,
      is_self: Boolean(p.is_self),
    }));

    if (rows.length > 0) {
      await supabase.from('trip_participants').insert(rows);
    }

    revalidateCockpitPaths();
    return { success: true, id: trip.id as string, mode: 'supabase' as const };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to create Trip.' };
  }
}

export async function upsertCategoryAction(input: {
  id?: string;
  name: string;
  type: 'expense' | 'income';
  expense_nature: ExpenseNature;
  icon_name?: string;
  color_token?: string;
  monthly_cap_minor?: string | null;
}) {
  try {
    const trimmed = input.name.trim();
    if (!trimmed) return { success: false, error: 'Category name is required.' };
    const { supabase, user, isDemo } = await getAuthenticatedActionContext();
    if (isDemo || !user) {
      return { success: true, id: input.id || `cat-${crypto.randomUUID()}`, mode: 'demo' as const };
    }

    if (input.id && !input.id.startsWith('cat-')) {
      const { error } = await supabase
        .from('categories')
        .update({
          name: trimmed,
          expense_nature: input.expense_nature,
          icon_name: input.icon_name ?? 'tag',
          color_token: input.color_token ?? '#2E7D4F',
          monthly_cap_minor: input.monthly_cap_minor ?? null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', input.id)
        .eq('user_id', user.id);

      if (error) return { success: false, error: error.message };
      revalidateCockpitPaths();
      return { success: true, id: input.id, mode: 'supabase' as const };
    }

    const { data, error } = await supabase
      .from('categories')
      .insert({
        user_id: user.id,
        name: trimmed,
        type: input.type,
        expense_nature: input.expense_nature,
        icon_name: input.icon_name ?? 'tag',
        color_token: input.color_token ?? '#2E7D4F',
        monthly_cap_minor: input.monthly_cap_minor ?? null,
        is_system: false,
      })
      .select('id')
      .single();

    if (error) return { success: false, error: error.message };
    revalidateCockpitPaths();
    return { success: true, id: data.id as string, mode: 'supabase' as const };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to save category.' };
  }
}

export async function upsertRecurringBillAction(input: {
  id?: string;
  title: string;
  contact_id?: string | null;
  account_id?: string | null;
  category_id?: string | null;
  amount_minor: string;
  is_variable?: boolean;
  cadence: BillCadence;
  due_day: number;
  next_due_date: string;
  is_active?: boolean;
}) {
  try {
    const trimmed = input.title.trim();
    if (!trimmed) return { success: false, error: 'Bill title is required.' };
    const amt = parseNonNegativeMinor(input.amount_minor, 'amount_minor');
    const { supabase, user, isDemo } = await getAuthenticatedActionContext();
    if (isDemo || !user) {
      return { success: true, id: input.id || `bill-${crypto.randomUUID()}`, mode: 'demo' as const };
    }

    if (input.id) {
      const { error } = await supabase
        .from('recurring_bills')
        .update({
          title: trimmed,
          contact_id: input.contact_id ?? null,
          account_id: input.account_id ?? null,
          category_id: input.category_id ?? null,
          amount_minor: amt.toString(),
          is_variable: Boolean(input.is_variable),
          cadence: input.cadence,
          due_day: input.due_day,
          next_due_date: input.next_due_date,
          is_active: input.is_active ?? true,
          updated_at: new Date().toISOString(),
        })
        .eq('id', input.id)
        .eq('user_id', user.id);

      if (error) return { success: false, error: error.message };
      revalidateCockpitPaths();
      return { success: true, id: input.id, mode: 'supabase' as const };
    }

    const { data, error } = await supabase
      .from('recurring_bills')
      .insert({
        user_id: user.id,
        title: trimmed,
        contact_id: input.contact_id ?? null,
        account_id: input.account_id ?? null,
        category_id: input.category_id ?? null,
        amount_minor: amt.toString(),
        is_variable: Boolean(input.is_variable),
        cadence: input.cadence,
        due_day: input.due_day,
        next_due_date: input.next_due_date,
        is_active: input.is_active ?? true,
      })
      .select('id')
      .single();

    if (error) return { success: false, error: error.message };
    revalidateCockpitPaths();
    return { success: true, id: data.id as string, mode: 'supabase' as const };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to save recurring bill.' };
  }
}

export async function reencryptVaultSecretsAction(
  updates: Array<{
    id: string;
    ciphertext_b64: string;
    iv_b64: string;
    salt_b64: string;
    kdf_version: number;
    key_version: number;
  }>
) {
  try {
    const { supabase, user, isDemo } = await getAuthenticatedActionContext();
    if (isDemo || !user) {
      return { success: true, mode: 'demo' as const };
    }

    for (const u of updates) {
      await supabase
        .from('vault_secrets')
        .update({
          ciphertext_b64: u.ciphertext_b64,
          iv_b64: u.iv_b64,
          salt_b64: u.salt_b64,
          kdf_version: u.kdf_version,
          key_version: u.key_version,
          updated_at: new Date().toISOString(),
        })
        .eq('id', u.id)
        .eq('user_id', user.id);
    }

    revalidateCockpitPaths();
    return { success: true, mode: 'supabase' as const };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to update encrypted cards.' };
  }
}

export async function updateQuickRepeatAction(
  entries: Array<{ label: string; category_id?: string | null; amount_minor?: string | null; account_id?: string | null }>
) {
  try {
    const { supabase, user, isDemo } = await getAuthenticatedActionContext();
    if (isDemo || !user) {
      return { success: true, mode: 'demo' as const };
    }

    await supabase
      .from('user_settings')
      .upsert(
        {
          user_id: user.id,
          quick_repeat_json: entries,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );

    revalidateCockpitPaths();
    return { success: true, mode: 'supabase' as const };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to update quick repeat presets.' };
  }
}
