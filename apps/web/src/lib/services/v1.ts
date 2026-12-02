import { cookies } from 'next/headers';
import * as nodeCrypto from 'node:crypto';
import { createClient } from '../supabase/server';
import type {
  SerializedAccount,
  SerializedCardBillReserve,
  SerializedCategory,
  SerializedContact,
  SerializedEmi,
  SerializedIOURecord,
  SerializedMonthlyPulsePoint,
  SerializedRecurringBill,
  SerializedSinkingFund,
  SerializedSinkingFundAllocation,
  SerializedTransaction,
  SerializedTrip,
  SerializedTripParticipant,
  SerializedTripSplit,
  SerializedUserSettings,
  SerializedV1CockpitState,
  SerializedVaultSecret,
} from '../money/serialization';

const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

function sealDemoVaultPayload(
  payload: Record<string, string>
): { ciphertext_b64: string; iv_b64: string; salt_b64: string; kdf_version: number; key_version: number } {
  const salt = nodeCrypto.randomBytes(16);
  const iv = nodeCrypto.randomBytes(12);
  const key = nodeCrypto.pbkdf2Sync('finvault-demo', salt, 150000, 32, 'sha256');
  const cipher = nodeCrypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(payload), 'utf8'),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  return {
    ciphertext_b64: encrypted.toString('base64'),
    iv_b64: iv.toString('base64'),
    salt_b64: salt.toString('base64'),
    kdf_version: 1,
    key_version: 1,
  };
}

function getRecentSixMonthWindow(asOfIso: string): Array<{ monthKey: string; label: string; isCurrent: boolean }> {
  const yearNum = Number(asOfIso.slice(0, 4));
  const monthZeroIdx = Number(asOfIso.slice(5, 7)) - 1;
  const points: Array<{ monthKey: string; label: string; isCurrent: boolean }> = [];
  for (let offset = 5; offset >= 0; offset--) {
    let m = monthZeroIdx - offset;
    let y = yearNum;
    while (m < 0) {
      m += 12;
      y -= 1;
    }
    const mm = String(m + 1).padStart(2, '0');
    points.push({
      monthKey: `${y}-${mm}`,
      label: MONTH_ABBR[m] ?? 'Jan',
      isCurrent: offset === 0,
    });
  }
  return points;
}

export function buildDefaultStarterCategories(userId: string, nowIso: string): SerializedCategory[] {
  const defs: Array<{
    id: string;
    name: string;
    type: 'expense' | 'income';
    nature: 'fixed' | 'flexible';
    icon: string;
    color: string;
    order: number;
  }> = [
    { id: 'cat-dining', name: 'Dining', type: 'expense', nature: 'flexible', icon: 'utensils', color: '#D4623B', order: 1 },
    { id: 'cat-groceries', name: 'Groceries', type: 'expense', nature: 'flexible', icon: 'shopping-basket', color: '#2E7D4F', order: 2 },
    { id: 'cat-transit', name: 'Transit', type: 'expense', nature: 'flexible', icon: 'train-front', color: '#DE9B28', order: 3 },
    { id: 'cat-travel', name: 'Travel', type: 'expense', nature: 'flexible', icon: 'plane', color: '#2B838C', order: 4 },
    { id: 'cat-bills', name: 'Bills', type: 'expense', nature: 'fixed', icon: 'receipt', color: '#DE9B28', order: 5 },
    { id: 'cat-shopping', name: 'Shopping', type: 'expense', nature: 'flexible', icon: 'shopping-bag', color: '#96526D', order: 6 },
    { id: 'cat-health', name: 'Health', type: 'expense', nature: 'flexible', icon: 'heart-pulse', color: '#2B838C', order: 7 },
    { id: 'cat-rent', name: 'Rent', type: 'expense', nature: 'fixed', icon: 'home', color: '#2E7D4F', order: 8 },
    { id: 'cat-other', name: 'More', type: 'expense', nature: 'flexible', icon: 'layout-grid', color: '#5B655D', order: 9 },
    { id: 'cat-salary', name: 'Salary', type: 'income', nature: 'flexible', icon: 'briefcase', color: '#2E7D4F', order: 10 },
    { id: 'cat-freelance', name: 'Freelance', type: 'income', nature: 'flexible', icon: 'laptop', color: '#2B838C', order: 11 },
    { id: 'cat-refund', name: 'Refunds', type: 'income', nature: 'flexible', icon: 'rotate-ccw', color: '#2E7D4F', order: 12 },
  ];

  return defs.map((d) => ({
    id: d.id,
    user_id: userId,
    name: d.name,
    type: d.type,
    expense_nature: d.nature,
    icon_name: d.icon,
    color_token: d.color,
    monthly_cap_minor:
      d.id === 'cat-dining'
        ? '1000000'
        : d.id === 'cat-shopping'
          ? '500000'
          : d.id === 'cat-bills'
            ? '600000'
            : null,
    is_system: true,
    display_order: d.order,
    version: '1',
    created_at: nowIso,
    updated_at: nowIso,
    deleted_at: null,
  }));
}

export function buildDemoV1CockpitState(): SerializedV1CockpitState {
  const now = new Date();
  const nowIso = now.toISOString();
  const todayIso = nowIso.slice(0, 10);
  const in2Days = new Date(now.getTime() + 2 * 86400000).toISOString().slice(0, 10);
  const in5Days = new Date(now.getTime() + 5 * 86400000).toISOString().slice(0, 10);
  const in9Days = new Date(now.getTime() + 9 * 86400000).toISOString().slice(0, 10);
  const userId = 'demo-user-0001';

  const accounts: SerializedAccount[] = [
    {
      id: 'acc-hdfc',
      user_id: userId,
      name: 'HDFC Bank',
      type: 'ASSET',
      currency: 'INR',
      balance_minor: '4500000', // ₹45,000
      is_archived: false,
      custom_label: 'Primary',
      bank_slug: 'hdfc',
      credit_limit_minor: null,
      statement_day: null,
      due_day: null,
      display_order: 1,
      created_at: nowIso,
      updated_at: nowIso,
      version: '1',
    },
    {
      id: 'acc-sbi',
      user_id: userId,
      name: 'SBI Bank',
      type: 'ASSET',
      currency: 'INR',
      balance_minor: '2000000', // ₹20,000
      is_archived: false,
      custom_label: 'Savings',
      bank_slug: 'sbi',
      credit_limit_minor: null,
      statement_day: null,
      due_day: null,
      display_order: 2,
      created_at: nowIso,
      updated_at: nowIso,
      version: '1',
    },
    {
      id: 'acc-federal',
      user_id: userId,
      name: 'Federal Bank',
      type: 'ASSET',
      currency: 'INR',
      balance_minor: '1200000', // ₹12,000
      is_archived: false,
      custom_label: 'Loans',
      bank_slug: 'federal',
      credit_limit_minor: null,
      statement_day: null,
      due_day: null,
      display_order: 3,
      created_at: nowIso,
      updated_at: nowIso,
      version: '1',
    },
    {
      id: 'acc-cash',
      user_id: userId,
      name: 'Cash in Hand',
      type: 'ASSET',
      currency: 'INR',
      balance_minor: '500000', // ₹5,000
      is_archived: false,
      custom_label: 'Daily',
      bank_slug: null,
      credit_limit_minor: null,
      statement_day: null,
      due_day: null,
      display_order: 4,
      created_at: nowIso,
      updated_at: nowIso,
      version: '1',
    },
    {
      id: 'acc-axis-magnus',
      user_id: userId,
      name: 'Axis Magnus',
      type: 'LIABILITY',
      currency: 'INR',
      balance_minor: '820000', // ₹8,200 due
      is_archived: false,
      custom_label: 'Credit Card',
      bank_slug: 'axis',
      credit_limit_minor: '35000000',
      statement_day: 18,
      due_day: 5,
      display_order: 5,
      created_at: nowIso,
      updated_at: nowIso,
      version: '1',
    },
    {
      id: 'acc-exp-general',
      user_id: userId,
      name: 'General Expenses',
      type: 'EXPENSE',
      currency: 'INR',
      balance_minor: '2480000',
      is_archived: false,
      custom_label: null,
      bank_slug: null,
      credit_limit_minor: null,
      statement_day: null,
      due_day: null,
      display_order: 90,
      created_at: nowIso,
      updated_at: nowIso,
      version: '1',
    },
    {
      id: 'acc-inc-primary',
      user_id: userId,
      name: 'Primary Income',
      type: 'INCOME',
      currency: 'INR',
      balance_minor: '6500000',
      is_archived: false,
      custom_label: null,
      bank_slug: null,
      credit_limit_minor: null,
      statement_day: null,
      due_day: null,
      display_order: 91,
      created_at: nowIso,
      updated_at: nowIso,
      version: '1',
    },
    {
      id: 'acc-eq-opening',
      user_id: userId,
      name: 'Opening Balance Equity',
      type: 'EQUITY',
      currency: 'INR',
      balance_minor: '7380000',
      is_archived: false,
      custom_label: null,
      bank_slug: null,
      credit_limit_minor: null,
      statement_day: null,
      due_day: null,
      display_order: 92,
      created_at: nowIso,
      updated_at: nowIso,
      version: '1',
    },
  ];

  const categories = buildDefaultStarterCategories(userId, nowIso);

  const jars: SerializedSinkingFund[] = [
    {
      id: 'jar-emergency',
      user_id: userId,
      name: 'Emergency Fund',
      target_amount_minor: '5000000', // ₹50,000
      allocated_amount_minor: '3000000', // ₹30,000
      target_date: null,
      currency: 'INR',
      is_completed: false,
      jar_type: 'goal',
      priority_order: 1,
      icon_name: 'shield-check',
      topped_up_minor: '3000000',
      spent_minor: '0',
      created_at: nowIso,
      updated_at: nowIso,
      version: '1',
    },
    {
      id: 'jar-goa',
      user_id: userId,
      name: 'Goa Trip',
      target_amount_minor: '2500000', // ₹25,000
      allocated_amount_minor: '1700000', // ₹17,000 (₹15,500 SBI + ₹1,500 Cash -> ₹1,500 pauses on SBI!)
      target_date: '2027-01-15',
      currency: 'INR',
      is_completed: false,
      jar_type: 'goal',
      priority_order: 2,
      icon_name: 'plane',
      topped_up_minor: '2000000',
      spent_minor: '300000',
      created_at: nowIso,
      updated_at: nowIso,
      version: '1',
    },
    {
      id: 'jar-gadgets',
      user_id: userId,
      name: 'Work & Gear Upgrades',
      target_amount_minor: '1500000', // ₹15,000
      allocated_amount_minor: '750000', // ₹7,500
      target_date: null,
      currency: 'INR',
      is_completed: false,
      jar_type: 'rolling',
      priority_order: 3,
      icon_name: 'laptop',
      topped_up_minor: '900000',
      spent_minor: '150000',
      created_at: nowIso,
      updated_at: nowIso,
      version: '1',
    },
  ];

  // Allocations yield:
  // - HDFC Bank (₹45,000): ₹20,000 Emergency + ₹5,500 Gear + ₹4,000 CC Reserve -> Free ₹15,500
  // - SBI Bank (₹20,000): ₹10,000 Emergency (prio 1) + ₹11,500 Goa Trip (prio 2) -> Free -₹1,500 (₹1,500 of Goa Trip auto-pauses cleanly!)
  // - Cash in Hand (₹5,000): ₹2,000 Gear -> Free ₹3,000
  // - Federal Bank (₹12,000): ₹0 Jars -> Free ₹12,000
  const allocations: SerializedSinkingFundAllocation[] = [
    {
      id: 'alloc-1',
      user_id: userId,
      jar_id: 'jar-emergency',
      account_id: 'acc-hdfc',
      allocated_minor: '2000000',
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
    {
      id: 'alloc-2',
      user_id: userId,
      jar_id: 'jar-emergency',
      account_id: 'acc-sbi',
      allocated_minor: '1000000',
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
    {
      id: 'alloc-3',
      user_id: userId,
      jar_id: 'jar-goa',
      account_id: 'acc-sbi',
      allocated_minor: '1150000', // Causes SBI Free = 20000 - 10000 - 11500 = -1500 (auto-pauses ₹1,500 on Goa Trip)
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
    {
      id: 'alloc-4',
      user_id: userId,
      jar_id: 'jar-goa',
      account_id: 'acc-cash',
      allocated_minor: '200000', // Cash Free = 5000 - 2000 = 3000
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
    {
      id: 'alloc-5',
      user_id: userId,
      jar_id: 'jar-gadgets',
      account_id: 'acc-hdfc',
      allocated_minor: '550000',
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
  ];

  const cardBillReserves: SerializedCardBillReserve[] = [
    {
      id: 'cbr-1',
      user_id: userId,
      credit_card_account_id: 'acc-axis-magnus',
      source_account_id: 'acc-hdfc',
      jar_id: 'jar-goa',
      reserved_minor: '400000', // ₹4,000 earmarked on HDFC for Axis Magnus bill
      billing_cycle: todayIso.slice(0, 7),
      status: 'active',
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
  ];

  const contacts: SerializedContact[] = [
    {
      id: 'contact-rahul',
      user_id: userId,
      name: 'Rahul Kumar',
      type: 'person',
      phone: '+91 98765 43210',
      upi_id: 'rahul@okaxis',
      notes: 'Roommate & travel buddy',
      default_category_id: 'cat-dining',
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
    {
      id: 'contact-ananya',
      user_id: userId,
      name: 'Ananya Sharma',
      type: 'person',
      phone: '+91 98111 22440',
      upi_id: 'ananya@okhdfcbank',
      notes: null,
      default_category_id: 'cat-travel',
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
    {
      id: 'contact-act',
      user_id: userId,
      name: 'ACT Fibernet',
      type: 'business',
      phone: null,
      upi_id: 'actcorp@icici',
      notes: 'Monthly broadband',
      default_category_id: 'cat-bills',
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
    {
      id: 'contact-swiggy',
      user_id: userId,
      name: 'Swiggy',
      type: 'business',
      phone: null,
      upi_id: 'swiggy@axisbank',
      notes: 'Daily meals & quick commerce',
      default_category_id: 'cat-dining',
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
  ];

  const trips: SerializedTrip[] = [
    {
      id: 'trip-goa',
      user_id: userId,
      name: 'Goa Trip',
      status: 'active',
      linked_jar_id: 'jar-goa',
      start_date: todayIso,
      end_date: null,
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
  ];

  const tripParticipants: SerializedTripParticipant[] = [
    {
      id: 'tp-self',
      user_id: userId,
      trip_id: 'trip-goa',
      contact_id: null,
      display_name: 'You',
      is_self: true,
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
    {
      id: 'tp-rahul',
      user_id: userId,
      trip_id: 'trip-goa',
      contact_id: 'contact-rahul',
      display_name: 'Rahul Kumar',
      is_self: false,
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
    {
      id: 'tp-ananya',
      user_id: userId,
      trip_id: 'trip-goa',
      contact_id: 'contact-ananya',
      display_name: 'Ananya Sharma',
      is_self: false,
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
  ];

  const tripSplits: SerializedTripSplit[] = [
    {
      id: 'ts-villa-self',
      user_id: userId,
      trip_id: 'trip-goa',
      transaction_id: 'tx-demo-villa',
      participant_id: 'tp-self',
      paid_minor: '900000',
      owed_minor: '300000',
      split_method: 'equal',
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
    {
      id: 'ts-villa-rahul',
      user_id: userId,
      trip_id: 'trip-goa',
      transaction_id: 'tx-demo-villa',
      participant_id: 'tp-rahul',
      paid_minor: '0',
      owed_minor: '300000',
      split_method: 'equal',
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
    {
      id: 'ts-villa-ananya',
      user_id: userId,
      trip_id: 'trip-goa',
      transaction_id: 'tx-demo-villa',
      participant_id: 'tp-ananya',
      paid_minor: '0',
      owed_minor: '300000',
      split_method: 'equal',
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
    {
      id: 'ts-cab-self',
      user_id: userId,
      trip_id: 'trip-goa',
      transaction_id: 'tx-demo-cab',
      participant_id: 'tp-self',
      paid_minor: '0',
      owed_minor: '80000',
      split_method: 'equal',
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
    {
      id: 'ts-cab-rahul',
      user_id: userId,
      trip_id: 'trip-goa',
      transaction_id: 'tx-demo-cab',
      participant_id: 'tp-rahul',
      paid_minor: '240000',
      owed_minor: '80000',
      split_method: 'equal',
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
    {
      id: 'ts-cab-ananya',
      user_id: userId,
      trip_id: 'trip-goa',
      transaction_id: 'tx-demo-cab',
      participant_id: 'tp-ananya',
      paid_minor: '0',
      owed_minor: '80000',
      split_method: 'equal',
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
  ];

  const ious: SerializedIOURecord[] = [
    {
      id: 'iou-rahul',
      user_id: userId,
      counterparty_name: 'Rahul Kumar',
      counterparty_contact: 'rahul@okaxis',
      direction: 'LENT',
      principal_minor: '450000',
      remaining_balance_minor: '240000', // Owed ₹2,400
      currency: 'INR',
      status: 'PARTIAL',
      due_date: in9Days,
      notes: 'Goa villa booking deposit',
      is_deleted: false,
      created_at: nowIso,
      updated_at: nowIso,
      version: '2',
    },
    {
      id: 'iou-ananya',
      user_id: userId,
      counterparty_name: 'Ananya Sharma',
      counterparty_contact: 'ananya@okhdfcbank',
      direction: 'BORROWED',
      principal_minor: '180000',
      remaining_balance_minor: '180000', // You owe ₹1,800
      currency: 'INR',
      status: 'OPEN',
      due_date: in5Days,
      notes: 'Concert & cab share',
      is_deleted: false,
      created_at: nowIso,
      updated_at: nowIso,
      version: '1',
    },
  ];

  const recurringBills: SerializedRecurringBill[] = [
    {
      id: 'bill-act',
      user_id: userId,
      title: 'ACT Fibernet',
      contact_id: 'contact-act',
      account_id: 'acc-hdfc',
      category_id: 'cat-bills',
      amount_minor: '99900', // ₹999
      is_variable: false,
      cadence: 'monthly',
      due_day: Number(in2Days.slice(8, 10)),
      next_due_date: in2Days,
      is_active: true,
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
    {
      id: 'bill-power',
      user_id: userId,
      title: 'BESCOM Electricity',
      contact_id: null,
      account_id: 'acc-hdfc',
      category_id: 'cat-bills',
      amount_minor: '105100', // ₹1,051
      is_variable: true,
      cadence: 'monthly',
      due_day: Number(in9Days.slice(8, 10)),
      next_due_date: in9Days,
      is_active: true,
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
  ];

  const emis: SerializedEmi[] = [
    {
      id: 'emi-macbook',
      user_id: userId,
      title: 'MacBook Pro EMI',
      account_id: 'acc-hdfc',
      contact_id: null,
      principal_minor: '5400000', // ₹54,000 total
      installment_minor: '450000', // ₹4,500 / mo
      interest_rate_bps: 0,
      total_installments: 12,
      paid_installments: 5,
      billing_day: Number(in5Days.slice(8, 10)),
      next_due_date: in5Days,
      status: 'active',
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
  ];

  const vaultSecrets: SerializedVaultSecret[] = [
    {
      id: 'vault-axis',
      user_id: userId,
      account_id: 'acc-axis-magnus',
      card_type: 'credit',
      label: 'Axis Magnus',
      bank_slug: 'axis',
      network: 'Mastercard',
      last4: '4821',
      card_theme: 'linear-gradient(135deg, #1F2D27 0%, #293A32 100%)',
      ...sealDemoVaultPayload({
        fullNumber: '5241 8810 2934 4821',
        expiry: '08/28',
        cvv: '842',
        holderName: 'ABHISHEK P K',
      }),
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
    {
      id: 'vault-hdfc-debit',
      user_id: userId,
      account_id: 'acc-hdfc',
      card_type: 'debit',
      label: 'HDFC Millennia',
      bank_slug: 'hdfc',
      network: 'Visa',
      last4: '9104',
      card_theme: 'linear-gradient(135deg, #46524B 0%, #5B655D 100%)',
      ...sealDemoVaultPayload({
        fullNumber: '4375 5120 9011 9104',
        expiry: '11/27',
        cvv: '319',
        holderName: 'ABHISHEK P K',
      }),
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
    {
      id: 'vault-sbi-debit',
      user_id: userId,
      account_id: 'acc-sbi',
      card_type: 'debit',
      label: 'SBI Global',
      bank_slug: 'sbi',
      network: 'RuPay',
      last4: '3372',
      card_theme: 'linear-gradient(135deg, #3A473E 0%, #1F2D27 100%)',
      ...sealDemoVaultPayload({
        fullNumber: '6522 1900 4418 3372',
        expiry: '04/29',
        cvv: '507',
        holderName: 'ABHISHEK P K',
      }),
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
    {
      id: 'vault-hdfc-bank',
      user_id: userId,
      account_id: 'acc-hdfc',
      card_type: 'bank_info',
      label: 'HDFC Primary Savings',
      bank_slug: 'hdfc',
      network: 'NEFT/IMPS',
      last4: '7820',
      card_theme: 'linear-gradient(135deg, #2D4A3A 0%, #1E2B25 100%)',
      ...sealDemoVaultPayload({
        fullNumber: '50100482917820',
        expiry: 'HDFC0000240',
        cvv: '0000',
        holderName: 'ABHISHEK P K',
        accountNumber: '50100482917820',
        ifsc: 'HDFC0000240',
        notes: 'Indiranagar Branch',
      }),
      version: '1',
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
  ];

  const months = getRecentSixMonthWindow(todayIso);
  const demoSeriesIn = ['5800000', '5400000', '6400000', '6000000', '5900000', '6500000'];
  const demoSeriesOut = ['3400000', '2900000', '3900000', '3100000', '2800000', '2480000'];

  const monthlyPulse: SerializedMonthlyPulsePoint[] = months.map((m, idx) => ({
    ...m,
    incomeMinor: demoSeriesIn[idx] ?? '0',
    expenseMinor: demoSeriesOut[idx] ?? '0',
  }));

  const daysAgoIso = (days: number) =>
    new Date(now.getTime() - days * 86400000).toISOString().slice(0, 10);

  const transactions: SerializedTransaction[] = [
    {
      id: 'tx-demo-salary',
      user_id: userId,
      idempotency_key: 'demo-salary-current',
      transaction_date: `${todayIso.slice(0, 7)}-01`,
      description: 'Monthly Engineering Salary',
      notes: 'Direct NEFT credit #salary',
      category_id: 'cat-salary',
      is_refund: false,
      is_reconciled: true,
      is_deleted: false,
      created_at: nowIso,
      updated_at: nowIso,
      version: '1',
      entries: [
        { id: 'je-d-1', user_id: userId, transaction_id: 'tx-demo-salary', account_id: 'acc-hdfc', amount_minor: '6500000', direction: 'DEBIT', created_at: nowIso },
        { id: 'je-d-2', user_id: userId, transaction_id: 'tx-demo-salary', account_id: 'acc-inc-primary', amount_minor: '6500000', direction: 'CREDIT', created_at: nowIso },
      ],
    },
    {
      id: 'tx-demo-groceries',
      user_id: userId,
      idempotency_key: 'demo-groceries-current',
      transaction_date: todayIso,
      description: 'Organic Pantry & Filter Coffee',
      notes: 'Weekly household essentials #groceries',
      category_id: 'cat-groceries',
      is_refund: false,
      is_reconciled: true,
      is_deleted: false,
      created_at: nowIso,
      updated_at: nowIso,
      version: '1',
      entries: [
        { id: 'je-d-3', user_id: userId, transaction_id: 'tx-demo-groceries', account_id: 'acc-exp-general', amount_minor: '184500', direction: 'DEBIT', created_at: nowIso },
        { id: 'je-d-4', user_id: userId, transaction_id: 'tx-demo-groceries', account_id: 'acc-hdfc', amount_minor: '184500', direction: 'CREDIT', created_at: nowIso },
      ],
    },
    {
      id: 'tx-demo-swiggy-1',
      user_id: userId,
      idempotency_key: 'demo-swiggy-1',
      transaction_date: todayIso,
      description: 'Swiggy — Lunch Bowl',
      notes: 'Quick weekday lunch #dining',
      category_id: 'cat-dining',
      contact_id: 'contact-rahul',
      is_refund: false,
      is_reconciled: true,
      is_deleted: false,
      created_at: nowIso,
      updated_at: nowIso,
      version: '1',
      entries: [
        { id: 'je-d-5', user_id: userId, transaction_id: 'tx-demo-swiggy-1', account_id: 'acc-exp-general', amount_minor: '198000', direction: 'DEBIT', created_at: nowIso },
        { id: 'je-d-6', user_id: userId, transaction_id: 'tx-demo-swiggy-1', account_id: 'acc-sbi', amount_minor: '198000', direction: 'CREDIT', created_at: nowIso },
      ],
    },
    {
      id: 'tx-demo-swiggy-2',
      user_id: userId,
      idempotency_key: 'demo-swiggy-2',
      transaction_date: daysAgoIso(1),
      description: 'Swiggy — South Indian Thali',
      notes: 'Dinner order #dining',
      category_id: 'cat-dining',
      is_refund: false,
      is_reconciled: true,
      is_deleted: false,
      created_at: nowIso,
      updated_at: nowIso,
      version: '1',
      entries: [
        { id: 'je-d-7', user_id: userId, transaction_id: 'tx-demo-swiggy-2', account_id: 'acc-exp-general', amount_minor: '144000', direction: 'DEBIT', created_at: nowIso },
        { id: 'je-d-8', user_id: userId, transaction_id: 'tx-demo-swiggy-2', account_id: 'acc-axis-magnus', amount_minor: '144000', direction: 'CREDIT', created_at: nowIso },
      ],
    },
    {
      id: 'tx-demo-thirdwave',
      user_id: userId,
      idempotency_key: 'demo-thirdwave-1',
      transaction_date: daysAgoIso(1),
      description: 'Third Wave Coffee',
      notes: 'Pour-over & croissant #coffee',
      category_id: 'cat-dining',
      is_refund: false,
      is_reconciled: true,
      is_deleted: false,
      created_at: nowIso,
      updated_at: nowIso,
      version: '1',
      entries: [
        { id: 'je-d-9', user_id: userId, transaction_id: 'tx-demo-thirdwave', account_id: 'acc-exp-general', amount_minor: '119000', direction: 'DEBIT', created_at: nowIso },
        { id: 'je-d-10', user_id: userId, transaction_id: 'tx-demo-thirdwave', account_id: 'acc-sbi', amount_minor: '119000', direction: 'CREDIT', created_at: nowIso },
      ],
    },
    {
      id: 'tx-demo-amazon',
      user_id: userId,
      idempotency_key: 'demo-amazon-1',
      transaction_date: daysAgoIso(2),
      description: 'Amazon India — USB-C Hub & Stand',
      notes: 'Desk setup gear #gear',
      category_id: 'cat-shopping',
      jar_id: 'jar-gadgets',
      is_refund: false,
      is_reconciled: true,
      is_deleted: false,
      created_at: nowIso,
      updated_at: nowIso,
      version: '1',
      entries: [
        { id: 'je-d-11', user_id: userId, transaction_id: 'tx-demo-amazon', account_id: 'acc-exp-general', amount_minor: '446500', direction: 'DEBIT', created_at: nowIso },
        { id: 'je-d-12', user_id: userId, transaction_id: 'tx-demo-amazon', account_id: 'acc-axis-magnus', amount_minor: '446500', direction: 'CREDIT', created_at: nowIso },
      ],
    },
    {
      id: 'tx-demo-act',
      user_id: userId,
      idempotency_key: 'demo-act-bill',
      transaction_date: daysAgoIso(3),
      description: 'ACT Fibernet — Gigabit Plan',
      notes: 'Monthly fiber utility #bills',
      category_id: 'cat-bills',
      contact_id: 'contact-act',
      is_refund: false,
      is_reconciled: true,
      is_deleted: false,
      created_at: nowIso,
      updated_at: nowIso,
      version: '1',
      entries: [
        { id: 'je-d-13', user_id: userId, transaction_id: 'tx-demo-act', account_id: 'acc-exp-general', amount_minor: '99900', direction: 'DEBIT', created_at: nowIso },
        { id: 'je-d-14', user_id: userId, transaction_id: 'tx-demo-act', account_id: 'acc-hdfc', amount_minor: '99900', direction: 'CREDIT', created_at: nowIso },
      ],
    },
    {
      id: 'tx-demo-rent',
      user_id: userId,
      idempotency_key: 'demo-rent-monthly',
      transaction_date: `${todayIso.slice(0, 7)}-02`,
      description: 'Apartment Maintenance & Utilities',
      notes: 'Fixed monthly housing dues #fixed',
      category_id: 'cat-rent',
      is_refund: false,
      is_reconciled: true,
      is_deleted: false,
      created_at: nowIso,
      updated_at: nowIso,
      version: '1',
      entries: [
        { id: 'je-d-15', user_id: userId, transaction_id: 'tx-demo-rent', account_id: 'acc-exp-general', amount_minor: '941600', direction: 'DEBIT', created_at: nowIso },
        { id: 'je-d-16', user_id: userId, transaction_id: 'tx-demo-rent', account_id: 'acc-hdfc', amount_minor: '941600', direction: 'CREDIT', created_at: nowIso },
      ],
    },
    {
      id: 'tx-demo-villa',
      user_id: userId,
      idempotency_key: 'demo-goa-villa',
      transaction_date: daysAgoIso(4),
      description: 'Goa Villa Deposit (Split 3 ways)',
      notes: 'Paid ₹9,000 for you, Rahul & Ananya #trip',
      category_id: 'cat-travel',
      contact_id: 'contact-rahul',
      trip_id: 'trip-goa',
      jar_id: 'jar-goa',
      is_refund: false,
      is_reconciled: true,
      is_deleted: false,
      created_at: nowIso,
      updated_at: nowIso,
      version: '1',
      entries: [
        { id: 'je-d-17', user_id: userId, transaction_id: 'tx-demo-villa', account_id: 'acc-exp-general', amount_minor: '595000', direction: 'DEBIT', created_at: nowIso },
        { id: 'je-d-18', user_id: userId, transaction_id: 'tx-demo-villa', account_id: 'acc-hdfc', amount_minor: '595000', direction: 'CREDIT', created_at: nowIso },
      ],
    },
    {
      id: 'tx-demo-cab',
      user_id: userId,
      idempotency_key: 'demo-goa-cab',
      transaction_date: daysAgoIso(5),
      description: 'Airport Express Cab & Concert Share',
      notes: 'Rahul covered cab share; Ananya covered tickets #trip',
      category_id: 'cat-transit',
      contact_id: 'contact-ananya',
      trip_id: 'trip-goa',
      is_refund: false,
      is_reconciled: true,
      is_deleted: false,
      created_at: nowIso,
      updated_at: nowIso,
      version: '1',
      entries: [
        { id: 'je-d-19', user_id: userId, transaction_id: 'tx-demo-cab', account_id: 'acc-exp-general', amount_minor: '80000', direction: 'DEBIT', created_at: nowIso },
        { id: 'je-d-20', user_id: userId, transaction_id: 'tx-demo-cab', account_id: 'acc-axis-magnus', amount_minor: '80000', direction: 'CREDIT', created_at: nowIso },
      ],
    },
  ];

  const userSettings: SerializedUserSettings = {
    id: 'settings-demo-1',
    user_id: userId,
    currency_code: 'INR',
    number_format: 'en-IN',
    theme_mode: 'light',
    default_privacy_mode: false,
    biometric_lock_enabled: true,
    vault_biometric_required: true,
    bill_reminder_days: 2,
    quick_repeat_json: [],
    version: '1',
    created_at: nowIso,
    updated_at: nowIso,
    deleted_at: null,
  };

  return {
    isDemoMode: true,
    userId,
    userEmail: 'abhishek@finvault.local',
    userName: 'Abhishek K',
    asOfDate: todayIso,
    accounts,
    transactions,
    ious,
    jars,
    allocations,
    cardBillReserves,
    categories,
    contacts,
    trips,
    tripParticipants,
    tripSplits,
    recurringBills,
    emis,
    vaultSecrets,
    userSettings,
    monthlyPulse,
    lastSyncedAt: nowIso,
  };
}

function buildMonthlyPulseFromLedger(
  transactions: ReadonlyArray<SerializedTransaction>,
  accounts: ReadonlyArray<SerializedAccount>,
  asOfIso: string
): SerializedMonthlyPulsePoint[] {
  const accTypeById = new Map<string, string>(accounts.map((a) => [a.id, a.type]));
  const windowMonths = getRecentSixMonthWindow(asOfIso);
  const byMonth = new Map<string, { income: bigint; expense: bigint }>();
  for (const m of windowMonths) {
    byMonth.set(m.monthKey, { income: 0n, expense: 0n });
  }

  for (const tx of transactions) {
    if (tx.is_deleted) continue;
    const key = tx.transaction_date.slice(0, 7);
    const bucket = byMonth.get(key);
    if (!bucket || !tx.entries) continue;

    for (const entry of tx.entries) {
      const accType = accTypeById.get(entry.account_id);
      const amt = BigInt(entry.amount_minor || '0');
      if (accType === 'INCOME') {
        bucket.income += entry.direction === 'CREDIT' ? amt : -amt;
      } else if (accType === 'EXPENSE') {
        bucket.expense += entry.direction === 'DEBIT' ? amt : -amt;
      }
    }
  }

  return windowMonths.map((m) => {
    const totals = byMonth.get(m.monthKey) ?? { income: 0n, expense: 0n };
    return {
      ...m,
      incomeMinor: (totals.income > 0n ? totals.income : 0n).toString(),
      expenseMinor: (totals.expense > 0n ? totals.expense : 0n).toString(),
    };
  });
}

export async function fetchV1CockpitState(): Promise<SerializedV1CockpitState> {
  const cookieStore = cookies();
  const demoCookie = cookieStore.get('finvault-demo')?.value === 'true';

  if (demoCookie) {
    return buildDemoV1CockpitState();
  }

  try {
    const supabase = createClient() as any;
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !user) {
      return buildDemoV1CockpitState();
    }

    const nowIso = new Date().toISOString();
    const todayIso = nowIso.slice(0, 10);

    const [
      accRes,
      txRes,
      iouRes,
      jarRes,
      allocRes,
      reserveRes,
      catRes,
      contactRes,
      tripRes,
      tripPartRes,
      tripSplitRes,
      billRes,
      emiRes,
      vaultRes,
      settingsRes,
      profileRes,
    ] = await Promise.all([
      supabase.from('accounts').select('*').eq('is_archived', false).order('display_order', { ascending: true }).order('name', { ascending: true }),
      supabase
        .from('transactions')
        .select('*, journal_entries(id, user_id, transaction_id, account_id, amount_minor, direction, created_at)')
        .eq('is_deleted', false)
        .order('transaction_date', { ascending: false })
        .limit(300),
      supabase.from('iou_records').select('*').eq('is_deleted', false).order('created_at', { ascending: false }),
      supabase.from('sinking_funds').select('*').order('priority_order', { ascending: true }).order('created_at', { ascending: true }),
      supabase.from('sinking_fund_allocations').select('*').is('deleted_at', null),
      supabase.from('card_bill_reserves').select('*').is('deleted_at', null),
      supabase.from('categories').select('*').is('deleted_at', null).order('display_order', { ascending: true }),
      supabase.from('contacts').select('*').is('deleted_at', null).order('name', { ascending: true }),
      supabase.from('trips').select('*').is('deleted_at', null).order('created_at', { ascending: false }),
      supabase.from('trip_participants').select('*').is('deleted_at', null).order('created_at', { ascending: true }),
      supabase.from('trip_splits').select('*').is('deleted_at', null).order('created_at', { ascending: false }),
      supabase.from('recurring_bills').select('*').is('deleted_at', null).eq('is_active', true).order('next_due_date', { ascending: true }),
      supabase.from('emis').select('*').is('deleted_at', null).order('next_due_date', { ascending: true }),
      supabase.from('vault_secrets').select('*').is('deleted_at', null).order('created_at', { ascending: false }),
      supabase.from('user_settings').select('*').is('deleted_at', null).maybeSingle(),
      supabase.from('profiles').select('display_name, email').eq('id', user.id).maybeSingle(),
    ]);

    const accounts: SerializedAccount[] = (accRes.data ?? []).map((r: any) => ({
      ...r,
      balance_minor: String(r.balance_minor ?? '0'),
      credit_limit_minor: r.credit_limit_minor !== null && r.credit_limit_minor !== undefined ? String(r.credit_limit_minor) : null,
      version: String(r.version ?? '1'),
    }));

    const transactions: SerializedTransaction[] = (txRes.data ?? []).map((tx: any) => ({
      ...tx,
      version: String(tx.version ?? '1'),
      entries: (tx.journal_entries ?? []).map((je: any) => ({
        ...je,
        amount_minor: String(je.amount_minor ?? '0'),
      })),
    }));

    const ious: SerializedIOURecord[] = (iouRes.data ?? []).map((r: any) => ({
      ...r,
      principal_minor: String(r.principal_minor ?? '0'),
      remaining_balance_minor: String(r.remaining_balance_minor ?? '0'),
      version: String(r.version ?? '1'),
    }));

    const jars: SerializedSinkingFund[] = (jarRes.data ?? []).map((r: any, idx: number) => ({
      ...r,
      target_amount_minor: String(r.target_amount_minor ?? '0'),
      allocated_amount_minor: String(r.allocated_amount_minor ?? '0'),
      jar_type: r.jar_type ?? 'goal',
      priority_order: r.priority_order ?? idx + 1,
      topped_up_minor: String(r.topped_up_minor ?? '0'),
      spent_minor: String(r.spent_minor ?? '0'),
      version: String(r.version ?? '1'),
    }));

    const allocations: SerializedSinkingFundAllocation[] = (allocRes.data ?? []).map((r: any) => ({
      ...r,
      allocated_minor: String(r.allocated_minor ?? '0'),
      version: String(r.version ?? '1'),
    }));

    const cardBillReserves: SerializedCardBillReserve[] = (reserveRes.data ?? []).map((r: any) => ({
      ...r,
      reserved_minor: String(r.reserved_minor ?? '0'),
      version: String(r.version ?? '1'),
    }));

    const categories: SerializedCategory[] =
      (catRes.data ?? []).length > 0
        ? (catRes.data ?? []).map((r: any) => ({
            ...r,
            monthly_cap_minor: r.monthly_cap_minor !== null && r.monthly_cap_minor !== undefined ? String(r.monthly_cap_minor) : null,
            version: String(r.version ?? '1'),
          }))
        : buildDefaultStarterCategories(user.id, nowIso);

    const contacts: SerializedContact[] = (contactRes.data ?? []).map((r: any) => ({
      ...r,
      version: String(r.version ?? '1'),
    }));

    const trips: SerializedTrip[] = (tripRes.data ?? []).map((r: any) => ({
      ...r,
      version: String(r.version ?? '1'),
    }));

    const tripParticipants: SerializedTripParticipant[] = (tripPartRes.data ?? []).map((r: any) => ({
      ...r,
      version: String(r.version ?? '1'),
    }));

    const tripSplits: SerializedTripSplit[] = (tripSplitRes.data ?? []).map((r: any) => ({
      ...r,
      paid_minor: String(r.paid_minor ?? '0'),
      owed_minor: String(r.owed_minor ?? '0'),
      version: String(r.version ?? '1'),
    }));

    const recurringBills: SerializedRecurringBill[] = (billRes.data ?? []).map((r: any) => ({
      ...r,
      amount_minor: String(r.amount_minor ?? '0'),
      version: String(r.version ?? '1'),
    }));

    const emis: SerializedEmi[] = (emiRes.data ?? []).map((r: any) => ({
      ...r,
      principal_minor: String(r.principal_minor ?? '0'),
      installment_minor: String(r.installment_minor ?? '0'),
      version: String(r.version ?? '1'),
    }));

    const vaultSecrets: SerializedVaultSecret[] = (vaultRes.data ?? []).map((r: any) => ({
      ...r,
      version: String(r.version ?? '1'),
    }));

    const rawSettings = settingsRes.data;
    const userSettings: SerializedUserSettings = rawSettings
      ? {
          ...rawSettings,
          version: String(rawSettings.version ?? '1'),
          quick_repeat_json: Array.isArray(rawSettings.quick_repeat_json) ? rawSettings.quick_repeat_json : [],
        }
      : {
          id: `settings-${user.id}`,
          user_id: user.id,
          currency_code: 'INR',
          number_format: 'en-IN',
          theme_mode: 'light',
          default_privacy_mode: false,
          biometric_lock_enabled: true,
          vault_biometric_required: true,
          bill_reminder_days: 2,
          quick_repeat_json: [],
          version: '1',
          created_at: nowIso,
          updated_at: nowIso,
          deleted_at: null,
        };

    const userEmail = profileRes.data?.email ?? user.email ?? 'user@finvault.local';
    const userName =
      profileRes.data?.display_name ??
      user.user_metadata?.full_name ??
      user.user_metadata?.name ??
      userEmail.split('@')[0] ??
      'FinVault';

    return {
      isDemoMode: false,
      userId: user.id,
      userEmail,
      userName,
      asOfDate: todayIso,
      accounts,
      transactions,
      ious,
      jars,
      allocations,
      cardBillReserves,
      categories,
      contacts,
      trips,
      tripParticipants,
      tripSplits,
      recurringBills,
      emis,
      vaultSecrets,
      userSettings,
      monthlyPulse: buildMonthlyPulseFromLedger(transactions, accounts, todayIso),
      lastSyncedAt: nowIso,
    };
  } catch {
    return buildDemoV1CockpitState();
  }
}
