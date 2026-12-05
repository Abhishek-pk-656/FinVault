import type {
  Account,
  AccountType,
  BillCadence,
  CardBillReserve,
  Category,
  Contact,
  Emi,
  EmiStatus,
  ExpenseNature,
  IOURecord,
  JarType,
  JournalEntry,
  QuickRepeatEntry,
  RecurringBill,
  SinkingFund,
  SinkingFundAllocation,
  ThemeMode,
  Transaction,
  Trip,
  TripParticipant,
  TripSplit,
  TripSplitMethod,
  UserSettings,
  VaultCardType,
  VaultSecret,
} from '@finvault/db-types';
import {
  ClientLedgerOperations,
  OutboxQueueManager,
  generateUUID,
  type SQLiteStorageAdapter,
} from '@finvault/sync-engine';
// Pre-encrypted with encryptVaultSecretPayload('finvault-demo', ...) using PBKDF2-HMAC-SHA256 (150k iters) + AES-256-GCM
// so cold boot seeds genuine ciphertext in <25ms without blocking UI startup on single-threaded Hermes JS.
const STARTER_VAULT_AXIS = {
  ciphertext_b64: 'sXU7+8VprA94x8TWKyNqAtB/KyPNZ6k7mErBGS1FzxQCPuXycRI7wDTHUJM6VDEXA2AghpJZxTdbjIsxzL3QttLZLVwY3edHuxQ9ON6Ir++zIdGsGxQMHTOjh+keJ4LvqT+UEKTwDiB3ERaHmk5cPQ==',
  iv_b64: 'S0myUfVB6m0WjbIe',
  salt_b64: 'J6Su0rmXl35jxxTFHWoB6Q==',
};
const STARTER_VAULT_HDFC = {
  ciphertext_b64: 'XRZkTjYjxp8xP+bXsD9iG51Mq/vNO4qrUJUYrxTzFbrI8r6b2vTMrRSCxL6zn2Dqc24NV2jmv6NNp3lRd/avoN5wIdbgYkY7d4QFOnHof4QK2AJSGhfPUlVu5Lu43CVm4f0GSYVuDC7hADUIu0bvOQ==',
  iv_b64: 'FkLQUAXzSyHG/Ew7',
  salt_b64: 'j0zl7RSA/ZH570mzr6zz0w==',
};
const STARTER_VAULT_BANK = {
  ciphertext_b64: 'OENqu1s6Bf5MtzcDNU/3jEmCWo6H7xtryYIeyDC9wI4nLUwPjHjZG32l7B+fI1c6IwopFWpBr+qHAxjvNFR3wQwC0JinwM2K3s6PlBVxkhn0CSIeBT7xKfZ0w0sYjAjndbq1ywtXQFdsdVKT73gS4F4uGO6zf1/b+F+6qeQSlP380x8gHpH/1qVDjKZOFVnJCWYZtWQe0C5ZVuRaVqHN',
  iv_b64: 'VdoppfKSsTk7f17C',
  salt_b64: 'fXUXVrxvYQrDls5vB/GdDw==',
};

export interface MonthlyPulseRow {
  monthKey: string;
  label: string;
  incomeMinor: bigint;
  expenseMinor: bigint;
  isCurrent: boolean;
}

export interface MobileTransaction extends Transaction {
  entries: JournalEntry[];
}

export interface MobileWorkspaceSnapshot {
  userId: string;
  asOfDate: string;
  accounts: Account[];
  transactions: MobileTransaction[];
  ious: IOURecord[];
  jars: SinkingFund[];
  allocations: SinkingFundAllocation[];
  cardBillReserves: CardBillReserve[];
  categories: Category[];
  contacts: Contact[];
  trips: Trip[];
  tripParticipants: TripParticipant[];
  tripSplits: TripSplit[];
  recurringBills: RecurringBill[];
  emis: Emi[];
  vaultSecrets: VaultSecret[];
  userSettings: UserSettings;
  monthlyPulse: MonthlyPulseRow[];
}

const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

function getRecentSixMonthWindow(asOfIso: string): Array<{ monthKey: string; label: string; isCurrent: boolean }> {
  const yearNum = Number(asOfIso.slice(0, 4));
  const monthZeroIdx = Number(asOfIso.slice(5, 7)) - 1;
  const out: Array<{ monthKey: string; label: string; isCurrent: boolean }> = [];
  for (let offset = 5; offset >= 0; offset--) {
    let m = monthZeroIdx - offset;
    let y = yearNum;
    while (m < 0) {
      m += 12;
      y -= 1;
    }
    const mm = String(m + 1).padStart(2, '0');
    out.push({
      monthKey: `${y}-${mm}`,
      label: MONTH_ABBR[m] ?? 'Jan',
      isCurrent: offset === 0,
    });
  }
  return out;
}

function addDaysIso(baseDate: Date, deltaDays: number): string {
  return new Date(baseDate.getTime() + deltaDays * 86400000).toISOString().slice(0, 10);
}

/**
 * Computes exact Double-Entry Net Income vs Expense over the recent 6 months using BigInt.
 */
export function buildMonthlyPulseFromLedger(
  transactions: ReadonlyArray<MobileTransaction>,
  accounts: ReadonlyArray<Account>,
  asOfDate: string
): MonthlyPulseRow[] {
  const accTypeById = new Map<string, AccountType>(accounts.map((a) => [a.id, a.type]));
  const window = getRecentSixMonthWindow(asOfDate);
  const totals = new Map<string, { income: bigint; expense: bigint }>(
    window.map((w) => [w.monthKey, { income: 0n, expense: 0n }])
  );

  for (const tx of transactions) {
    if (tx.is_deleted || !tx.entries) continue;
    const key = tx.transaction_date.slice(0, 7);
    const bucket = totals.get(key);
    if (!bucket) continue;

    for (const je of tx.entries) {
      const accType = accTypeById.get(je.account_id);
      if (accType === 'INCOME') {
        bucket.income += je.direction === 'CREDIT' ? je.amount_minor : -je.amount_minor;
      } else if (accType === 'EXPENSE') {
        bucket.expense += je.direction === 'DEBIT' ? je.amount_minor : -je.amount_minor;
      }
    }
  }

  return window.map((w) => {
    const t = totals.get(w.monthKey) ?? { income: 0n, expense: 0n };
    return {
      ...w,
      incomeMinor: t.income > 0n ? t.income : 0n,
      expenseMinor: t.expense > 0n ? t.expense : 0n,
    };
  });
}

/**
 * Classifies a Transaction for Feed/Stats cleanly without floating-point conversions.
 */
export function classifyMobileTransaction(
  tx: MobileTransaction,
  accounts: ReadonlyArray<Account>
): {
  kind: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  primaryWalletId: string;
  walletName: string;
  amountMinor: bigint;
} {
  const accMap = new Map(accounts.map((a) => [a.id, a]));
  const entries = tx.entries ?? [];
  let hasIncome = false;
  let hasExpense = false;
  let incomeAmt = 0n;
  let expenseAmt = 0n;
  let debitWalletId = '';
  let creditWalletId = '';

  for (const je of entries) {
    const acc = accMap.get(je.account_id);
    if (!acc) continue;
    if (acc.type === 'INCOME') {
      hasIncome = true;
      incomeAmt += je.direction === 'CREDIT' ? je.amount_minor : -je.amount_minor;
    } else if (acc.type === 'EXPENSE') {
      hasExpense = true;
      expenseAmt += je.direction === 'DEBIT' ? je.amount_minor : -je.amount_minor;
    } else if (acc.type === 'ASSET' || acc.type === 'LIABILITY') {
      if (je.direction === 'DEBIT' && !debitWalletId) debitWalletId = acc.id;
      if (je.direction === 'CREDIT' && !creditWalletId) creditWalletId = acc.id;
    }
  }

  if (hasIncome) {
    const wid = debitWalletId || creditWalletId;
    const amt = incomeAmt > 0n ? incomeAmt : -incomeAmt;
    return {
      kind: 'INCOME',
      primaryWalletId: wid,
      walletName: accMap.get(wid)?.name ?? 'Wallet',
      amountMinor: amt,
    };
  }

  if (hasExpense) {
    const wid = creditWalletId || debitWalletId;
    const amt = expenseAmt > 0n ? expenseAmt : -expenseAmt;
    return {
      kind: 'EXPENSE',
      primaryWalletId: wid,
      walletName: accMap.get(wid)?.name ?? 'Wallet',
      amountMinor: amt,
    };
  }

  const wid = creditWalletId || debitWalletId;
  const transferAmt = entries[0]?.amount_minor ?? 0n;
  const fromName = accMap.get(creditWalletId)?.name ?? 'From';
  const toName = accMap.get(debitWalletId)?.name ?? 'To';
  return {
    kind: 'TRANSFER',
    primaryWalletId: wid,
    walletName: `${fromName} -> ${toName}`,
    amountMinor: transferAmt,
  };
}

export class FinVaultMobileRepository {
  private adapter: SQLiteStorageAdapter;
  private ops: ClientLedgerOperations;

  constructor(adapter: SQLiteStorageAdapter) {
    this.adapter = adapter;
    this.ops = new ClientLedgerOperations(adapter);
  }

  private async enqueueSync(
    table: string,
    recordId: string,
    operation: 'INSERT' | 'UPDATE' | 'DELETE',
    payloadObj: Record<string, unknown>
  ) {
    const outbox = new OutboxQueueManager(this.adapter);
    await outbox.enqueue({
      table_name: table,
      record_id: recordId,
      operation,
      payload: JSON.stringify(payloadObj),
    });
  }

  /**
   * Provisions realistic Organic Paper starter data ONLY when `accounts` is completely empty
   * for `userId` (fresh offline launch / clean sandbox) so Safe-to-Spend, Jars, Bills,
   * Contacts, EMIs, and AES-GCM Card Vault operate offline in <50ms.
   */
  public async ensureStarterDataForUser(userId: string): Promise<void> {
    const existingAccs = await this.adapter.query<{ id: string }>(
      `SELECT id FROM accounts WHERE user_id = ? LIMIT 1`,
      [userId]
    );
    const now = new Date();
    const nowIso = now.toISOString();
    const todayIso = nowIso.slice(0, 10);

    // Ensure starter categories exist
    const existingCats = await this.adapter.query<{ id: string }>(
      `SELECT id FROM categories WHERE user_id = ? AND deleted_at IS NULL LIMIT 1`,
      [userId]
    );
    if (existingCats.length > 0 && existingAccs.length > 0) {
      const existingSettings = await this.adapter.queryOne<{ id: string }>(
        `SELECT id FROM user_settings WHERE user_id = ? AND deleted_at IS NULL`,
        [userId]
      );
      if (existingSettings) return;
    }

    await this.adapter.transaction(async () => {
      const existingAccsInTx = await this.adapter.query<{ id: string }>(
        `SELECT id FROM accounts WHERE user_id = ? LIMIT 1`,
        [userId]
      );
      if (existingCats.length === 0) {
        const catDefs: Array<[string, string, 'expense' | 'income', ExpenseNature, string, string, string | null, number]> = [
          ['cat-dining', 'Dining', 'expense', 'flexible', 'utensils', '#D4623B', '1000000', 1],
          ['cat-groceries', 'Groceries', 'expense', 'flexible', 'shopping-basket', '#2E7D4F', null, 2],
          ['cat-transit', 'Transit', 'expense', 'flexible', 'train-front', '#DE9B28', null, 3],
          ['cat-travel', 'Travel', 'expense', 'flexible', 'plane', '#2B838C', null, 4],
          ['cat-bills', 'Bills', 'expense', 'fixed', 'receipt', '#DE9B28', '600000', 5],
          ['cat-shopping', 'Shopping', 'expense', 'flexible', 'shopping-bag', '#96526D', '500000', 6],
          ['cat-health', 'Health', 'expense', 'flexible', 'heart-pulse', '#2B838C', null, 7],
          ['cat-rent', 'Rent', 'expense', 'fixed', 'home', '#2E7D4F', null, 8],
          ['cat-other', 'More', 'expense', 'flexible', 'layout-grid', '#5B655D', null, 9],
          ['cat-salary', 'Salary', 'income', 'flexible', 'briefcase', '#2E7D4F', null, 10],
          ['cat-freelance', 'Freelance', 'income', 'flexible', 'laptop', '#2B838C', null, 11],
          ['cat-refund', 'Refunds', 'income', 'flexible', 'rotate-ccw', '#2E7D4F', null, 12],
        ];
        for (const [id, name, type, nature, icon, color, cap, order] of catDefs) {
          const scopedId = userId === 'local-user' ? id : `${id}-${userId.slice(0, 8)}`;
          await this.adapter.run(
            `INSERT OR IGNORE INTO categories (id, user_id, name, type, expense_nature, icon_name, color_token, monthly_cap_minor, is_system, display_order, version, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1, ?, ?)`,
            [scopedId, userId, name, type, nature, icon, color, cap ? Number(cap) : null, order, nowIso, nowIso]
          );
        }
      }

      // Ensure user_settings row exists
      const existingSettings = await this.adapter.queryOne<{ id: string }>(
        `SELECT id FROM user_settings WHERE user_id = ? AND deleted_at IS NULL`,
        [userId]
      );
      if (!existingSettings) {
        await this.adapter.run(
          `INSERT INTO user_settings (id, user_id, currency_code, number_format, theme_mode, default_privacy_mode, biometric_lock_enabled, vault_biometric_required, bill_reminder_days, quick_repeat_json, version, created_at, updated_at)
           VALUES (?, ?, 'INR', 'en-IN', 'light', 0, 1, 1, 2, '[]', 1, ?, ?)`,
          [generateUUID(), userId, nowIso, nowIso]
        );
      }

      if (existingAccsInTx.length > 0) return;

    const uidPrefix = userId === 'local-user' ? '' : `${userId.slice(0, 6)}-`;
    const accHdfc = `${uidPrefix}acc-hdfc`;
    const accSbi = `${uidPrefix}acc-sbi`;
    const accCash = `${uidPrefix}acc-cash`;
    const accAxis = `${uidPrefix}acc-axis`;
    const accExp = `${uidPrefix}acc-exp`;
    const accInc = `${uidPrefix}acc-inc`;
    const accEq = `${uidPrefix}acc-eq`;

    const starterAccounts: Array<[string, string, AccountType, bigint, string | null, string | null, number | null, number]> = [
      [accHdfc, 'HDFC Bank', 'ASSET', 4500000n, 'Primary', 'hdfc', null, 1],
      [accSbi, 'SBI Bank', 'ASSET', 2000000n, 'Savings', 'sbi', null, 2],
      [accCash, 'Cash Wallet', 'ASSET', 500000n, 'Daily', null, null, 3],
      [accAxis, 'Axis Magnus', 'LIABILITY', 655000n, 'Credit Card', 'axis', 5, 4],
      [accExp, 'General Expenses', 'EXPENSE', 0n, null, null, null, 90],
      [accInc, 'Primary Income', 'INCOME', 6500000n, null, null, null, 91],
      [accEq, 'Opening Balance Equity', 'EQUITY', 7000000n, null, null, null, 92],
    ];

    for (const [id, name, type, bal, customLabel, bankSlug, dueDay, order] of starterAccounts) {
      await this.adapter.run(
        `INSERT OR IGNORE INTO accounts (id, user_id, name, type, currency, balance_minor, is_archived, custom_label, bank_slug, due_day, display_order, created_at, updated_at, version)
         VALUES (?, ?, ?, ?, 'INR', ?, 0, ?, ?, ?, ?, ?, ?, 1)`,
        [id, userId, name, type, bal, customLabel, bankSlug, dueDay, order, nowIso, nowIso]
      );
    }

    // Starters Jars & Allocations
    const jarEmerg = `${uidPrefix}jar-emergency`;
    const jarGoa = `${uidPrefix}jar-goa`;
    const jarGear = `${uidPrefix}jar-gear`;
    await this.adapter.run(
      `INSERT OR IGNORE INTO sinking_funds (id, user_id, name, target_amount_minor, allocated_amount_minor, jar_type, priority_order, icon_name, topped_up_minor, spent_minor, currency, is_completed, created_at, updated_at, version)
       VALUES (?, ?, 'Emergency Fund', 5000000, 3000000, 'goal', 1, 'shield-check', 3000000, 0, 'INR', 0, ?, ?, 1),
              (?, ?, 'Goa Trip', 2500000, 1700000, 'goal', 2, 'plane', 2000000, 300000, 'INR', 0, ?, ?, 1),
              (?, ?, 'Gear Upgrades', 1500000, 750000, 'rolling', 3, 'laptop', 900000, 150000, 'INR', 0, ?, ?, 1)`,
      [jarEmerg, userId, nowIso, nowIso, jarGoa, userId, nowIso, nowIso, jarGear, userId, nowIso, nowIso]
    );

    const allocs: Array<[string, string, string, bigint]> = [
      [`${uidPrefix}al-1`, jarEmerg, accHdfc, 3000000n],
      [`${uidPrefix}al-2`, jarGoa, accSbi, 1550000n],
      [`${uidPrefix}al-3`, jarGoa, accCash, 150000n],
      [`${uidPrefix}al-4`, jarGear, accSbi, 600000n],
      [`${uidPrefix}al-5`, jarGear, accHdfc, 150000n],
    ];
    for (const [id, jarId, accId, amt] of allocs) {
      await this.adapter.run(
        `INSERT OR IGNORE INTO sinking_fund_allocations (id, user_id, jar_id, account_id, allocated_minor, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
        [id, userId, jarId, accId, amt, nowIso, nowIso]
      );
    }

    // Credit Card Bill Reserve
    await this.adapter.run(
      `INSERT OR IGNORE INTO card_bill_reserves (id, user_id, credit_card_account_id, source_account_id, jar_id, reserved_minor, billing_cycle, status, version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 400000, ?, 'active', 1, ?, ?)`,
      [`${uidPrefix}cbr-1`, userId, accAxis, accHdfc, jarGoa, todayIso.slice(0, 7), nowIso, nowIso]
    );

    // Contacts (People & Businesses)
    const cRahul = `${uidPrefix}contact-rahul`;
    const cAnanya = `${uidPrefix}contact-ananya`;
    const cAct = `${uidPrefix}contact-act`;
    const cSwiggy = `${uidPrefix}contact-swiggy`;
    const catDiningId = userId === 'local-user' ? 'cat-dining' : `cat-dining-${userId.slice(0, 8)}`;
    const catBillsId = userId === 'local-user' ? 'cat-bills' : `cat-bills-${userId.slice(0, 8)}`;
    const catGroceriesId = userId === 'local-user' ? 'cat-groceries' : `cat-groceries-${userId.slice(0, 8)}`;
    const catSalaryId = userId === 'local-user' ? 'cat-salary' : `cat-salary-${userId.slice(0, 8)}`;
    const catRentId = userId === 'local-user' ? 'cat-rent' : `cat-rent-${userId.slice(0, 8)}`;
    const catTravelId = userId === 'local-user' ? 'cat-travel' : `cat-travel-${userId.slice(0, 8)}`;
    const catShoppingId = userId === 'local-user' ? 'cat-shopping' : `cat-shopping-${userId.slice(0, 8)}`;

    await this.adapter.run(
      `INSERT OR IGNORE INTO contacts (id, user_id, name, type, phone, upi_id, notes, default_category_id, version, created_at, updated_at)
       VALUES (?, ?, 'Rahul Kumar', 'person', '+91 98765 43210', 'rahul@okaxis', 'Roommate & travel buddy', ?, 1, ?, ?),
              (?, ?, 'Ananya Sharma', 'person', '+91 98111 22440', 'ananya@okhdfcbank', NULL, NULL, 1, ?, ?),
              (?, ?, 'ACT Fibernet', 'business', NULL, 'actcorp@icici', 'Monthly broadband', ?, 1, ?, ?),
              (?, ?, 'Swiggy', 'business', NULL, 'swiggy@axisbank', 'Daily dining & coffee', ?, 1, ?, ?)`,
      [
        cRahul, userId, catDiningId, nowIso, nowIso,
        cAnanya, userId, nowIso, nowIso,
        cAct, userId, catBillsId, nowIso, nowIso,
        cSwiggy, userId, catDiningId, nowIso, nowIso,
      ]
    );

    // IOUs
    await this.adapter.run(
      `INSERT OR IGNORE INTO iou_records (id, user_id, counterparty_name, counterparty_contact, direction, principal_minor, remaining_balance_minor, currency, status, due_date, notes, is_deleted, created_at, updated_at, version)
       VALUES (?, ?, 'Rahul Kumar', 'rahul@okaxis', 'LENT', 450000, 240000, 'INR', 'PARTIAL', ?, 'Goa villa deposit', 0, ?, ?, 2),
              (?, ?, 'Ananya Sharma', 'ananya@okhdfcbank', 'BORROWED', 180000, 180000, 'INR', 'OPEN', ?, 'Concert & cab share', 0, ?, ?, 1)`,
      [
        `${uidPrefix}iou-rahul`, userId, addDaysIso(now, 9), nowIso, nowIso,
        `${uidPrefix}iou-ananya`, userId, addDaysIso(now, 5), nowIso, nowIso,
      ]
    );

    // Goa Trip & Splits
    const tripGoa = `${uidPrefix}trip-goa`;
    const tpSelf = `${uidPrefix}tp-self`;
    const tpRahul = `${uidPrefix}tp-rahul`;
    const tpAnanya = `${uidPrefix}tp-ananya`;
    await this.adapter.run(
      `INSERT OR IGNORE INTO trips (id, user_id, name, status, linked_jar_id, start_date, version, created_at, updated_at)
       VALUES (?, ?, 'Goa Trip', 'active', ?, ?, 1, ?, ?)`,
      [tripGoa, userId, jarGoa, todayIso, nowIso, nowIso]
    );
    await this.adapter.run(
      `INSERT OR IGNORE INTO trip_participants (id, user_id, trip_id, contact_id, is_self, version, created_at, updated_at)
       VALUES (?, ?, ?, NULL, 1, 1, ?, ?),
              (?, ?, ?, ?, 0, 1, ?, ?),
              (?, ?, ?, ?, 0, 1, ?, ?)`,
      [tpSelf, userId, tripGoa, nowIso, nowIso, tpRahul, userId, tripGoa, cRahul, nowIso, nowIso, tpAnanya, userId, tripGoa, cAnanya, nowIso, nowIso]
    );

    const splitsVillaJson = JSON.stringify([
      { participantId: tpSelf, amountMinor: '300000' },
      { participantId: tpRahul, amountMinor: '300000' },
      { participantId: tpAnanya, amountMinor: '300000' },
    ]);
    await this.adapter.run(
      `INSERT OR IGNORE INTO trip_splits (id, user_id, trip_id, description, total_amount_minor, payer_contact_id, payer_is_self, split_method, splits_json, version, created_at, updated_at)
       VALUES (?, ?, ?, 'Beachside Villa Booking', 900000, NULL, 1, 'equal', ?, 1, ?, ?)`,
      [`${uidPrefix}ts-villa`, userId, tripGoa, splitsVillaJson, nowIso, nowIso]
    );

    // Recurring Bills & EMIs
    const in2 = addDaysIso(now, 2);
    const in5 = addDaysIso(now, 5);
    await this.adapter.run(
      `INSERT OR IGNORE INTO recurring_bills (id, user_id, title, contact_id, account_id, category_id, amount_minor, is_variable, cadence, due_day, next_due_date, is_active, version, created_at, updated_at)
       VALUES (?, ?, 'ACT Fibernet', ?, ?, ?, 99900, 0, 'monthly', ?, ?, 1, 1, ?, ?)`,
      [`${uidPrefix}bill-act`, userId, cAct, accHdfc, catBillsId, Number(in2.slice(8, 10)), in2, nowIso, nowIso]
    );

    await this.adapter.run(
      `INSERT OR IGNORE INTO emis (id, user_id, title, account_id, principal_minor, installment_minor, interest_rate_bps, total_installments, paid_installments, billing_day, next_due_date, status, version, created_at, updated_at)
       VALUES (?, ?, 'MacBook Pro EMI', ?, 5400000, 450000, 0, 12, 5, ?, ?, 'active', 1, ?, ?)`,
      [`${uidPrefix}emi-mbp`, userId, accHdfc, Number(in5.slice(8, 10)), in5, nowIso, nowIso]
    );

    // AES-256-GCM Encrypted Starter Vault Cards (zero plaintext stored in SQLite; decrypts via DEMO_VAULT_PASSPHRASE)
    const vaultAxis = STARTER_VAULT_AXIS;
    const vaultHdfc = STARTER_VAULT_HDFC;
    const vaultSbi = STARTER_VAULT_BANK;

    await this.adapter.run(
      `INSERT OR IGNORE INTO vault_secrets (id, user_id, account_id, card_type, label, bank_slug, network, last4, ciphertext_b64, iv_b64, salt_b64, kdf_version, key_version, version, created_at, updated_at)
       VALUES (?, ?, ?, 'credit', 'Axis Magnus', 'axis', 'Mastercard', '4821', ?, ?, ?, 1, 1, 1, ?, ?),
              (?, ?, ?, 'debit', 'HDFC Millennia', 'hdfc', 'Visa', '9104', ?, ?, ?, 1, 1, 1, ?, ?),
              (?, ?, ?, 'bank_info', 'HDFC Primary Savings', 'hdfc', 'NEFT/IMPS', '7820', ?, ?, ?, 1, 1, 1, ?, ?)`,
      [
        `${uidPrefix}vs-axis`, userId, accAxis, vaultAxis.ciphertext_b64, vaultAxis.iv_b64, vaultAxis.salt_b64, nowIso, nowIso,
        `${uidPrefix}vs-hdfc`, userId, accHdfc, vaultHdfc.ciphertext_b64, vaultHdfc.iv_b64, vaultHdfc.salt_b64, nowIso, nowIso,
        `${uidPrefix}vs-bank`, userId, accHdfc, vaultSbi.ciphertext_b64, vaultSbi.iv_b64, vaultSbi.salt_b64, nowIso, nowIso,
      ]
    );

    // Seed Double-Entry Starter Ledger History for Home Spotlight & Stats
    const starterTxs: Array<{
      id: string;
      date: string;
      desc: string;
      cat: string;
      debitAcc: string;
      creditAcc: string;
      amt: bigint;
      contact?: string;
      trip?: string;
      jar?: string;
    }> = [
      { id: `${uidPrefix}tx-sal`, date: `${todayIso.slice(0, 7)}-01`, desc: 'Monthly Engineering Salary', cat: catSalaryId, debitAcc: accHdfc, creditAcc: accInc, amt: 6500000n },
      { id: `${uidPrefix}tx-rent`, date: `${todayIso.slice(0, 7)}-02`, desc: 'Apartment Maintenance & Utilities', cat: catRentId, debitAcc: accExp, creditAcc: accHdfc, amt: 941600n },
      { id: `${uidPrefix}tx-groc`, date: todayIso, desc: 'Organic Pantry & Filter Coffee', cat: catGroceriesId, debitAcc: accExp, creditAcc: accHdfc, amt: 184500n },
      { id: `${uidPrefix}tx-swig1`, date: todayIso, desc: 'Swiggy — Lunch Bowl', cat: catDiningId, debitAcc: accExp, creditAcc: accSbi, amt: 198000n, contact: cSwiggy },
      { id: `${uidPrefix}tx-swig2`, date: addDaysIso(now, -1), desc: 'Swiggy — South Indian Thali', cat: catDiningId, debitAcc: accExp, creditAcc: accAxis, amt: 144000n, contact: cSwiggy },
      { id: `${uidPrefix}tx-twc`, date: addDaysIso(now, -1), desc: 'Third Wave Coffee', cat: catDiningId, debitAcc: accExp, creditAcc: accSbi, amt: 119000n },
      { id: `${uidPrefix}tx-amzn`, date: addDaysIso(now, -2), desc: 'Amazon India — Desk Setup', cat: catShoppingId, debitAcc: accExp, creditAcc: accAxis, amt: 446500n, jar: jarGear },
      { id: `${uidPrefix}tx-act`, date: addDaysIso(now, -3), desc: 'ACT Fibernet — Gigabit Plan', cat: catBillsId, debitAcc: accExp, creditAcc: accHdfc, amt: 99900n, contact: cAct },
      { id: `${uidPrefix}tx-villa`, date: addDaysIso(now, -4), desc: 'Goa Villa Deposit (Split)', cat: catTravelId, debitAcc: accExp, creditAcc: accHdfc, amt: 595000n, contact: cRahul, trip: tripGoa, jar: jarGoa },
    ];

        for (const tx of starterTxs) {
        await this.adapter.run(
          `INSERT OR IGNORE INTO transactions (id, user_id, idempotency_key, transaction_date, description, category_id, contact_id, trip_id, jar_id, is_refund, is_reconciled, is_deleted, created_at, updated_at, version)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, 0, ?, ?, 1)`,
          [tx.id, userId, tx.id, tx.date, tx.desc, tx.cat, tx.contact ?? null, tx.trip ?? null, tx.jar ?? null, nowIso, nowIso]
        );
        await this.adapter.run(
          `INSERT OR IGNORE INTO journal_entries (id, user_id, transaction_id, account_id, amount_minor, direction, created_at)
           VALUES (?, ?, ?, ?, ?, 'DEBIT', ?),
                  (?, ?, ?, ?, ?, 'CREDIT', ?)`,
          [
            `${tx.id}-d`, userId, tx.id, tx.debitAcc, tx.amt, nowIso,
            `${tx.id}-c`, userId, tx.id, tx.creditAcc, tx.amt, nowIso,
          ]
        );
      }
    });
  }

  public async loadSnapshot(userId: string): Promise<MobileWorkspaceSnapshot> {
    const asOfDate = new Date().toISOString().slice(0, 10);

    const [
      accounts,
      txRows,
      jeRows,
      iouRows,
      jarRows,
      allocRows,
      reserveRows,
      catRows,
      contactRows,
      tripRows,
      tpRows,
      tsRows,
      billRows,
      emiRows,
      vaultRows,
      settingsRow,
    ] = await Promise.all([
      this.ops.getAccounts(userId),
      this.adapter.query<any>(
        `SELECT * FROM transactions WHERE user_id = ? AND is_deleted = 0 ORDER BY transaction_date DESC, created_at DESC LIMIT 300`,
        [userId]
      ),
      this.adapter.query<any>(
        `SELECT * FROM journal_entries WHERE user_id = ? ORDER BY created_at DESC`,
        [userId]
      ),
      this.adapter.query<any>(
        `SELECT * FROM iou_records WHERE user_id = ? AND is_deleted = 0 ORDER BY created_at DESC`,
        [userId]
      ),
      this.adapter.query<any>(
        `SELECT * FROM sinking_funds WHERE user_id = ? ORDER BY priority_order ASC, created_at ASC`,
        [userId]
      ),
      this.adapter.query<any>(
        `SELECT * FROM sinking_fund_allocations WHERE user_id = ? AND deleted_at IS NULL`,
        [userId]
      ),
      this.adapter.query<any>(
        `SELECT * FROM card_bill_reserves WHERE user_id = ? AND deleted_at IS NULL`,
        [userId]
      ),
      this.adapter.query<any>(
        `SELECT * FROM categories WHERE user_id = ? AND deleted_at IS NULL ORDER BY display_order ASC`,
        [userId]
      ),
      this.adapter.query<any>(
        `SELECT * FROM contacts WHERE user_id = ? AND deleted_at IS NULL ORDER BY name ASC`,
        [userId]
      ),
      this.adapter.query<any>(
        `SELECT * FROM trips WHERE user_id = ? AND deleted_at IS NULL ORDER BY created_at DESC`,
        [userId]
      ),
      this.adapter.query<any>(
        `SELECT * FROM trip_participants WHERE user_id = ? AND deleted_at IS NULL`,
        [userId]
      ),
      this.adapter.query<any>(
        `SELECT * FROM trip_splits WHERE user_id = ? AND deleted_at IS NULL ORDER BY created_at DESC`,
        [userId]
      ),
      this.adapter.query<any>(
        `SELECT * FROM recurring_bills WHERE user_id = ? AND deleted_at IS NULL ORDER BY next_due_date ASC`,
        [userId]
      ),
      this.adapter.query<any>(
        `SELECT * FROM emis WHERE user_id = ? AND deleted_at IS NULL ORDER BY next_due_date ASC`,
        [userId]
      ),
      this.adapter.query<any>(
        `SELECT * FROM vault_secrets WHERE user_id = ? AND deleted_at IS NULL ORDER BY created_at DESC`,
        [userId]
      ),
      this.adapter.queryOne<any>(
        `SELECT * FROM user_settings WHERE user_id = ? AND deleted_at IS NULL LIMIT 1`,
        [userId]
      ),
    ]);

    const entriesByTx = new Map<string, JournalEntry[]>();
    for (const r of jeRows) {
      const je: JournalEntry = {
        id: r.id,
        user_id: r.user_id,
        transaction_id: r.transaction_id,
        account_id: r.account_id,
        amount_minor: BigInt(r.amount_minor ?? 0),
        direction: r.direction,
        created_at: r.created_at,
      };
      const arr = entriesByTx.get(r.transaction_id) ?? [];
      arr.push(je);
      entriesByTx.set(r.transaction_id, arr);
    }

    const transactions: MobileTransaction[] = txRows.map((r) => ({
      id: r.id,
      user_id: r.user_id,
      idempotency_key: r.idempotency_key,
      transaction_date: r.transaction_date,
      description: r.description,
      notes: r.notes ?? null,
      category_id: r.category_id ?? null,
      contact_id: r.contact_id ?? null,
      trip_id: r.trip_id ?? null,
      jar_id: r.jar_id ?? null,
      emi_id: r.emi_id ?? null,
      is_refund: Boolean(r.is_refund),
      receipt_url: r.receipt_url ?? null,
      is_reconciled: Boolean(r.is_reconciled),
      is_deleted: Boolean(r.is_deleted),
      created_at: r.created_at,
      updated_at: r.updated_at,
      version: BigInt(r.version ?? 1),
      entries: entriesByTx.get(r.id) ?? [],
    }));

    const ious: IOURecord[] = iouRows.map((r) => ({
      ...r,
      principal_minor: BigInt(r.principal_minor ?? 0),
      remaining_balance_minor: BigInt(r.remaining_balance_minor ?? 0),
      is_deleted: Boolean(r.is_deleted),
      version: BigInt(r.version ?? 1),
    }));

    const jars: SinkingFund[] = jarRows.map((r, idx) => ({
      ...r,
      target_amount_minor: BigInt(r.target_amount_minor ?? 0),
      allocated_amount_minor: BigInt(r.allocated_amount_minor ?? 0),
      is_completed: Boolean(r.is_completed),
      jar_type: (r.jar_type ?? 'goal') as JarType,
      priority_order: Number(r.priority_order ?? idx + 1),
      topped_up_minor: BigInt(r.topped_up_minor ?? 0),
      spent_minor: BigInt(r.spent_minor ?? 0),
      version: BigInt(r.version ?? 1),
    }));

    const allocations: SinkingFundAllocation[] = allocRows.map((r) => ({
      ...r,
      allocated_minor: BigInt(r.allocated_minor ?? 0),
      version: BigInt(r.version ?? 1),
    }));

    const cardBillReserves: CardBillReserve[] = reserveRows.map((r) => ({
      ...r,
      reserved_minor: BigInt(r.reserved_minor ?? 0),
      version: BigInt(r.version ?? 1),
    }));

    const categories: Category[] = catRows.map((r) => ({
      ...r,
      monthly_cap_minor: r.monthly_cap_minor !== null && r.monthly_cap_minor !== undefined ? BigInt(r.monthly_cap_minor) : null,
      is_system: Boolean(r.is_system),
      display_order: Number(r.display_order ?? 0),
      version: BigInt(r.version ?? 1),
    }));

    const contacts: Contact[] = contactRows.map((r) => ({
      ...r,
      version: BigInt(r.version ?? 1),
    }));

    const trips: Trip[] = tripRows.map((r) => ({
      ...r,
      version: BigInt(r.version ?? 1),
    }));

    const tripParticipants: TripParticipant[] = tpRows.map((r) => ({
      ...r,
      is_self: Boolean(r.is_self),
      version: BigInt(r.version ?? 1),
    }));

    const tripSplits: TripSplit[] = tsRows.map((r) => ({
      ...r,
      total_amount_minor: BigInt(r.total_amount_minor ?? 0),
      payer_is_self: Boolean(r.payer_is_self),
      splits_json: typeof r.splits_json === 'string' ? JSON.parse(r.splits_json) : [],
      version: BigInt(r.version ?? 1),
    }));

    const recurringBills: RecurringBill[] = billRows.map((r) => ({
      ...r,
      amount_minor: BigInt(r.amount_minor ?? 0),
      is_variable: Boolean(r.is_variable),
      due_day: Number(r.due_day ?? 1),
      is_active: Boolean(r.is_active),
      version: BigInt(r.version ?? 1),
    }));

    const emis: Emi[] = emiRows.map((r) => ({
      ...r,
      principal_minor: BigInt(r.principal_minor ?? 0),
      installment_minor: BigInt(r.installment_minor ?? 0),
      interest_rate_bps: Number(r.interest_rate_bps ?? 0),
      total_installments: Number(r.total_installments ?? 1),
      paid_installments: Number(r.paid_installments ?? 0),
      billing_day: Number(r.billing_day ?? 1),
      version: BigInt(r.version ?? 1),
    }));

    const vaultSecrets: VaultSecret[] = vaultRows.map((r) => ({
      ...r,
      kdf_version: Number(r.kdf_version ?? 1),
      key_version: Number(r.key_version ?? 1),
      version: BigInt(r.version ?? 1),
    }));

    let parsedQr: QuickRepeatEntry[] = [];
    try {
      parsedQr = settingsRow?.quick_repeat_json ? JSON.parse(settingsRow.quick_repeat_json) : [];
    } catch {
      parsedQr = [];
    }

    const userSettings: UserSettings = settingsRow
      ? {
          ...settingsRow,
          default_privacy_mode: Boolean(settingsRow.default_privacy_mode),
          biometric_lock_enabled: Boolean(settingsRow.biometric_lock_enabled),
          vault_biometric_required: Boolean(settingsRow.vault_biometric_required),
          quick_repeat_json: parsedQr,
          version: BigInt(settingsRow.version ?? 1),
        }
      : {
          id: generateUUID(),
          user_id: userId,
          currency_code: 'INR',
          number_format: 'en-IN',
          theme_mode: 'light',
          default_privacy_mode: false,
          biometric_lock_enabled: true,
          vault_biometric_required: true,
          bill_reminder_days: 2,
          quick_repeat_json: [],
          version: 1n,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          deleted_at: null,
        };

    return {
      userId,
      asOfDate,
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
      monthlyPulse: buildMonthlyPulseFromLedger(transactions, accounts, asOfDate),
    };
  }

  private async ensureSystemAccount(
    userId: string,
    preferredName: string,
    type: AccountType
  ): Promise<string> {
    const row = await this.adapter.queryOne<{ id: string }>(
      `SELECT id FROM accounts WHERE user_id = ? AND type = ? AND is_archived = 0 ORDER BY display_order ASC LIMIT 1`,
      [userId, type]
    );
    if (row) return row.id;
    const id = generateUUID();
    const nowIso = new Date().toISOString();
    await this.adapter.run(
      `INSERT INTO accounts (id, user_id, name, type, currency, balance_minor, is_archived, created_at, updated_at, version)
       VALUES (?, ?, ?, ?, 'INR', 0, 0, ?, ?, 1)`,
      [id, userId, preferredName, type, nowIso, nowIso]
    );
    return id;
  }

  public async recordExpense(
    userId: string,
    input: {
      amountMinor: bigint;
      walletAccountId: string;
      categoryId?: string | null;
      description: string;
      transactionDate: string;
      notes?: string | null;
      jarId?: string | null;
      jarAutoTopUpMinor?: bigint;
      jarSourceAccountId?: string | null;
      tripId?: string | null;
      contactId?: string | null;
      isCreditCard?: boolean;
    }
  ): Promise<Transaction> {
    const expAccId = await this.ensureSystemAccount(userId, 'General Expenses', 'EXPENSE');
    const tx = await this.ops.postTransaction(
      {
        idempotency_key: generateUUID(),
        transaction_date: input.transactionDate,
        description: input.description,
        notes: input.notes ?? undefined,
        entries: [
          { account_id: expAccId, amount_minor: input.amountMinor, direction: 'DEBIT' },
          { account_id: input.walletAccountId, amount_minor: input.amountMinor, direction: 'CREDIT' },
        ],
      },
      userId
    );

    const nowIso = new Date().toISOString();
    await this.adapter.run(
      `UPDATE transactions SET category_id = ?, contact_id = ?, trip_id = ?, jar_id = ?, updated_at = ? WHERE id = ?`,
      [input.categoryId ?? null, input.contactId ?? null, input.tripId ?? null, input.jarId ?? null, nowIso, tx.id]
    );

    if (input.jarId) {
      const topUp = input.jarAutoTopUpMinor ?? 0n;
      const jar = await this.adapter.queryOne<any>(`SELECT * FROM sinking_funds WHERE id = ?`, [input.jarId]);
      if (jar) {
        const curAlloc = BigInt(jar.allocated_amount_minor ?? 0) + topUp;
        const nextAlloc = curAlloc > input.amountMinor ? curAlloc - input.amountMinor : 0n;
        const nextTop = BigInt(jar.topped_up_minor ?? 0) + topUp;
        const nextSpent = BigInt(jar.spent_minor ?? 0) + input.amountMinor;
        await this.adapter.run(
          `UPDATE sinking_funds SET allocated_amount_minor = ?, topped_up_minor = ?, spent_minor = ?, updated_at = ? WHERE id = ?`,
          [nextAlloc, nextTop, nextSpent, nowIso, input.jarId]
        );
      }

      if (input.isCreditCard) {
        const sourceId = input.jarSourceAccountId || input.walletAccountId;
        await this.adapter.run(
          `INSERT INTO card_bill_reserves (id, user_id, credit_card_account_id, source_account_id, jar_id, reserved_minor, billing_cycle, status, version, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'active', 1, ?, ?)`,
          [generateUUID(), userId, input.walletAccountId, sourceId, input.jarId, input.amountMinor, input.transactionDate.slice(0, 7), nowIso, nowIso]
        );
      }
    }

    return tx;
  }

  public async recordIncome(
    userId: string,
    input: {
      amountMinor: bigint;
      walletAccountId: string;
      categoryId?: string | null;
      description: string;
      transactionDate: string;
      isRefund?: boolean;
      contactId?: string | null;
    }
  ): Promise<Transaction> {
    const creditAccId = input.isRefund
      ? await this.ensureSystemAccount(userId, 'General Expenses', 'EXPENSE')
      : await this.ensureSystemAccount(userId, 'Primary Income', 'INCOME');

    const tx = await this.ops.postTransaction(
      {
        idempotency_key: generateUUID(),
        transaction_date: input.transactionDate,
        description: input.description,
        entries: [
          { account_id: input.walletAccountId, amount_minor: input.amountMinor, direction: 'DEBIT' },
          { account_id: creditAccId, amount_minor: input.amountMinor, direction: 'CREDIT' },
        ],
      },
      userId
    );

    const nowIso = new Date().toISOString();
    await this.adapter.run(
      `UPDATE transactions SET category_id = ?, contact_id = ?, is_refund = ?, updated_at = ? WHERE id = ?`,
      [input.categoryId ?? null, input.contactId ?? null, input.isRefund ? 1 : 0, nowIso, tx.id]
    );
    return tx;
  }

  public async recordTransfer(
    userId: string,
    input: {
      amountMinor: bigint;
      fromAccountId: string;
      toAccountId: string;
      toIsCreditCard?: boolean;
      description: string;
      transactionDate: string;
    }
  ): Promise<Transaction> {
    const tx = await this.ops.postTransaction(
      {
        idempotency_key: generateUUID(),
        transaction_date: input.transactionDate,
        description: input.description,
        entries: [
          { account_id: input.toAccountId, amount_minor: input.amountMinor, direction: 'DEBIT' },
          { account_id: input.fromAccountId, amount_minor: input.amountMinor, direction: 'CREDIT' },
        ],
      },
      userId
    );
    if (input.toIsCreditCard) {
      await this.adapter.run(
        `UPDATE card_bill_reserves SET status = 'settled', updated_at = ? WHERE credit_card_account_id = ? AND status = 'active'`,
        [new Date().toISOString(), input.toAccountId]
      );
    }
    return tx;
  }

  public async recordPeopleEntry(
    userId: string,
    input: {
      subMode: 'split' | 'lend' | 'borrow' | 'settle';
      amountMinor: bigint;
      walletAccountId: string;
      contactId?: string | null;
      contactName: string;
      description: string;
      transactionDate: string;
      dueDate?: string | null;
      iouId?: string | null;
    }
  ): Promise<void> {
    if (input.subMode === 'settle' && input.iouId) {
      await this.ops.settleIOU(input.iouId, input.amountMinor, input.walletAccountId, userId);
      return;
    }

    const nowIso = new Date().toISOString();
    const direction = input.subMode === 'borrow' ? 'BORROWED' : 'LENT';
    const iouId = generateUUID();

    if (direction === 'LENT') {
      const clearing = await this.ensureSystemAccount(userId, 'IOU Clearing', 'ASSET');
      await this.ops.postTransaction(
        {
          idempotency_key: generateUUID(),
          transaction_date: input.transactionDate,
          description: input.description,
          entries: [
            { account_id: clearing, amount_minor: input.amountMinor, direction: 'DEBIT' },
            { account_id: input.walletAccountId, amount_minor: input.amountMinor, direction: 'CREDIT' },
          ],
        },
        userId
      );
    } else {
      const clearing = await this.ensureSystemAccount(userId, 'IOU Liability Clearing', 'LIABILITY');
      await this.ops.postTransaction(
        {
          idempotency_key: generateUUID(),
          transaction_date: input.transactionDate,
          description: input.description,
          entries: [
            { account_id: input.walletAccountId, amount_minor: input.amountMinor, direction: 'DEBIT' },
            { account_id: clearing, amount_minor: input.amountMinor, direction: 'CREDIT' },
          ],
        },
        userId
      );
    }

    await this.adapter.run(
      `INSERT INTO iou_records (id, user_id, counterparty_name, direction, principal_minor, remaining_balance_minor, currency, status, due_date, notes, is_deleted, created_at, updated_at, version)
       VALUES (?, ?, ?, ?, ?, ?, 'INR', 'OPEN', ?, ?, 0, ?, ?, 1)`,
      [
        iouId,
        userId,
        input.contactName,
        direction,
        input.amountMinor,
        input.amountMinor,
        input.dueDate ?? null,
        input.description,
        nowIso,
        nowIso,
      ]
    );
    await this.enqueueSync('iou_records', iouId, 'INSERT', {
      id: iouId,
      user_id: userId,
      counterparty_name: input.contactName,
      direction,
      principal_minor: input.amountMinor.toString(),
      remaining_balance_minor: input.amountMinor.toString(),
      currency: 'INR',
      status: 'OPEN',
    });
  }

  public async updateTransactionMetadata(
    id: string,
    patch: { description: string; transactionDate: string; categoryId?: string | null; notes?: string | null }
  ): Promise<void> {
    await this.adapter.run(
      `UPDATE transactions SET description = ?, transaction_date = ?, category_id = ?, notes = ?, updated_at = ? WHERE id = ?`,
      [patch.description, patch.transactionDate, patch.categoryId ?? null, patch.notes ?? null, new Date().toISOString(), id]
    );
  }

  public async deleteTransactionWithReversal(userId: string, tx: MobileTransaction): Promise<void> {
    if (tx.entries && tx.entries.length >= 2) {
      await this.ops.postTransaction(
        {
          idempotency_key: `rev-${tx.id}-${generateUUID()}`,
          transaction_date: new Date().toISOString().slice(0, 10),
          description: `Reversal: ${tx.description}`,
          entries: tx.entries.map((je) => ({
            account_id: je.account_id,
            amount_minor: je.amount_minor,
            direction: je.direction === 'DEBIT' ? 'CREDIT' : 'DEBIT',
          })),
        },
        userId
      );
    }
    await this.adapter.run(
      `UPDATE transactions SET is_deleted = 1, updated_at = ? WHERE id = ?`,
      [new Date().toISOString(), tx.id]
    );
  }

  public async createEmi(
    userId: string,
    input: {
      title: string;
      principalMinor: bigint;
      totalInstallments: number;
      interestRateBps: number;
      accountId?: string | null;
    }
  ): Promise<void> {
    const months = BigInt(input.totalInstallments > 0 ? input.totalInstallments : 1);
    const bps = BigInt(input.interestRateBps);
    const interest = (input.principalMinor * bps * months) / 120000n;
    const totalPayable = input.principalMinor + interest;
    const installmentMinor = (totalPayable + months - 1n) / months;
    const nowIso = new Date().toISOString();
    const id = generateUUID();
    const nextDue = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

    await this.adapter.run(
      `INSERT INTO emis (id, user_id, title, account_id, principal_minor, installment_minor, interest_rate_bps, total_installments, paid_installments, billing_day, next_due_date, status, version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'active', 1, ?, ?)`,
      [id, userId, input.title, input.accountId ?? null, input.principalMinor, installmentMinor, input.interestRateBps, input.totalInstallments, Number(nowIso.slice(8, 10)), nextDue, nowIso, nowIso]
    );
  }

  public async payEmi(
    userId: string,
    input: { emi: Emi; walletAccountId: string; amountMinor: bigint; foreclose?: boolean }
  ): Promise<void> {
    const expAccId = await this.ensureSystemAccount(userId, 'General Expenses', 'EXPENSE');
    const todayIso = new Date().toISOString().slice(0, 10);
    await this.ops.postTransaction(
      {
        idempotency_key: generateUUID(),
        transaction_date: todayIso,
        description: input.foreclose ? `EMI Foreclosure: ${input.emi.title}` : `EMI Installment: ${input.emi.title}`,
        entries: [
          { account_id: expAccId, amount_minor: input.amountMinor, direction: 'DEBIT' },
          { account_id: input.walletAccountId, amount_minor: input.amountMinor, direction: 'CREDIT' },
        ],
      },
      userId
    );
    const totalInst = Number(input.emi.total_installments);
    const nextPaid = input.foreclose ? totalInst : Number(input.emi.paid_installments) + 1;
    const nextStatus: EmiStatus = input.foreclose ? 'foreclosed' : nextPaid >= totalInst ? 'closed' : 'active';
    await this.adapter.run(
      `UPDATE emis SET paid_installments = ?, status = ?, updated_at = ? WHERE id = ?`,
      [nextPaid, nextStatus, new Date().toISOString(), input.emi.id]
    );
  }

  public async upsertAccount(
    userId: string,
    input: { id?: string; name: string; type: AccountType; customLabel?: string | null; bankSlug?: string | null; openingBalanceMinor?: bigint; dueDay?: number | null }
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    if (input.id) {
      await this.adapter.run(
        `UPDATE accounts SET name = ?, custom_label = ?, bank_slug = ?, due_day = ?, updated_at = ?, version = version + 1 WHERE id = ?`,
        [input.name, input.customLabel ?? null, input.bankSlug ?? null, input.dueDay ?? null, nowIso, input.id]
      );
      return;
    }
    const id = generateUUID();
    const bal = input.openingBalanceMinor ?? 0n;
    await this.adapter.run(
      `INSERT INTO accounts (id, user_id, name, type, currency, balance_minor, is_archived, custom_label, bank_slug, due_day, display_order, created_at, updated_at, version)
       VALUES (?, ?, ?, ?, 'INR', ?, 0, ?, ?, ?, 10, ?, ?, 1)`,
      [id, userId, input.name, input.type, bal, input.customLabel ?? null, input.bankSlug ?? null, input.dueDay ?? null, nowIso, nowIso]
    );
  }

  public async fixAccountBalance(userId: string, account: Account, targetBalanceMinor: bigint): Promise<void> {
    const delta = targetBalanceMinor - account.balance_minor;
    if (delta === 0n) return;
    const absDelta = delta < 0n ? -delta : delta;
    const equityId = await this.ensureSystemAccount(userId, 'Opening Balance Equity', 'EQUITY');
    const isDebitOnTarget = account.type === 'ASSET' ? delta > 0n : delta < 0n;

    await this.ops.postTransaction(
      {
        idempotency_key: generateUUID(),
        transaction_date: new Date().toISOString().slice(0, 10),
        description: `Balance Reconciliation: ${account.name}`,
        entries: [
          { account_id: account.id, amount_minor: absDelta, direction: isDebitOnTarget ? 'DEBIT' : 'CREDIT' },
          { account_id: equityId, amount_minor: absDelta, direction: isDebitOnTarget ? 'CREDIT' : 'DEBIT' },
        ],
      },
      userId
    );
  }

  public async createJar(
    userId: string,
    input: { name: string; jarType: JarType; targetMinor: bigint; initialAllocMinor: bigint; sourceAccountId?: string | null }
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    const jarId = generateUUID();
    await this.adapter.run(
      `INSERT INTO sinking_funds (id, user_id, name, target_amount_minor, allocated_amount_minor, jar_type, priority_order, topped_up_minor, spent_minor, currency, is_completed, created_at, updated_at, version)
       VALUES (?, ?, ?, ?, ?, ?, 99, ?, 0, 'INR', 0, ?, ?, 1)`,
      [jarId, userId, input.name, input.targetMinor, input.initialAllocMinor, input.jarType, input.initialAllocMinor, nowIso, nowIso]
    );
    if (input.initialAllocMinor > 0n && input.sourceAccountId) {
      await this.adapter.run(
        `INSERT INTO sinking_fund_allocations (id, user_id, jar_id, account_id, allocated_minor, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
        [generateUUID(), userId, jarId, input.sourceAccountId, input.initialAllocMinor, nowIso, nowIso]
      );
    }
  }

  public async topUpJar(userId: string, jarId: string, accountId: string, addMinor: bigint): Promise<void> {
    const nowIso = new Date().toISOString();
    await this.adapter.run(
      `UPDATE sinking_funds SET allocated_amount_minor = allocated_amount_minor + ?, topped_up_minor = topped_up_minor + ?, updated_at = ? WHERE id = ?`,
      [addMinor, addMinor, nowIso, jarId]
    );
    const existing = await this.adapter.queryOne<any>(
      `SELECT id, allocated_minor FROM sinking_fund_allocations WHERE jar_id = ? AND account_id = ? AND deleted_at IS NULL`,
      [jarId, accountId]
    );
    if (existing) {
      await this.adapter.run(
        `UPDATE sinking_fund_allocations SET allocated_minor = allocated_minor + ?, updated_at = ? WHERE id = ?`,
        [addMinor, nowIso, existing.id]
      );
    } else {
      await this.adapter.run(
        `INSERT INTO sinking_fund_allocations (id, user_id, jar_id, account_id, allocated_minor, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
        [generateUUID(), userId, jarId, accountId, addMinor, nowIso, nowIso]
      );
    }
  }

  public async withdrawFromJar(jarId: string, accountId: string, subMinor: bigint): Promise<void> {
    const nowIso = new Date().toISOString();
    const jar = await this.adapter.queryOne<any>(`SELECT allocated_amount_minor FROM sinking_funds WHERE id = ?`, [jarId]);
    if (jar) {
      const cur = BigInt(jar.allocated_amount_minor ?? 0);
      const next = cur > subMinor ? cur - subMinor : 0n;
      await this.adapter.run(
        `UPDATE sinking_funds SET allocated_amount_minor = ?, updated_at = ? WHERE id = ?`,
        [next, nowIso, jarId]
      );
    }
    const allocs = await this.adapter.query<any>(
      `SELECT id, account_id, allocated_minor FROM sinking_fund_allocations WHERE jar_id = ? AND deleted_at IS NULL`,
      [jarId]
    );
    let rem = subMinor;
    const sorted = allocs.sort((a, b) => (a.account_id === accountId ? -1 : b.account_id === accountId ? 1 : 0));
    for (const al of sorted) {
      if (rem <= 0n) break;
      const cur = BigInt(al.allocated_minor ?? 0);
      const take = cur > rem ? rem : cur;
      rem -= take;
      await this.adapter.run(
        `UPDATE sinking_fund_allocations SET allocated_minor = ?, updated_at = ? WHERE id = ?`,
        [cur - take, nowIso, al.id]
      );
    }
  }

  public async reorderJars(orderedIds: string[]): Promise<void> {
    const nowIso = new Date().toISOString();
    for (let i = 0; i < orderedIds.length; i++) {
      await this.adapter.run(
        `UPDATE sinking_funds SET priority_order = ?, updated_at = ? WHERE id = ?`,
        [i + 1, nowIso, orderedIds[i]]
      );
    }
  }

  public async writeOffIou(iouId: string): Promise<void> {
    await this.adapter.run(
      `UPDATE iou_records SET remaining_balance_minor = 0, status = 'WRITTEN_OFF', updated_at = ? WHERE id = ?`,
      [new Date().toISOString(), iouId]
    );
  }

  public async createContact(
    userId: string,
    input: { name: string; type: 'person' | 'business'; phoneOrUpi?: string }
  ): Promise<string> {
    const id = generateUUID();
    const nowIso = new Date().toISOString();
    const isUpi = input.phoneOrUpi?.includes('@');
    await this.adapter.run(
      `INSERT INTO contacts (id, user_id, name, type, phone, upi_id, version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      [id, userId, input.name, input.type, isUpi ? null : input.phoneOrUpi || null, isUpi ? input.phoneOrUpi : null, nowIso, nowIso]
    );
    return id;
  }

  public async createTrip(
    userId: string,
    input: { name: string; linkedJarId?: string | null; participantContactIds: string[] }
  ): Promise<string> {
    const tripId = generateUUID();
    const nowIso = new Date().toISOString();
    await this.adapter.run(
      `INSERT INTO trips (id, user_id, name, status, linked_jar_id, start_date, version, created_at, updated_at)
       VALUES (?, ?, ?, 'active', ?, ?, 1, ?, ?)`,
      [tripId, userId, input.name, input.linkedJarId ?? null, nowIso.slice(0, 10), nowIso, nowIso]
    );
    await this.adapter.run(
      `INSERT INTO trip_participants (id, user_id, trip_id, contact_id, is_self, version, created_at, updated_at)
       VALUES (?, ?, ?, NULL, 1, 1, ?, ?)`,
      [generateUUID(), userId, tripId, nowIso, nowIso]
    );
    for (const cid of input.participantContactIds) {
      await this.adapter.run(
        `INSERT INTO trip_participants (id, user_id, trip_id, contact_id, is_self, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, 0, 1, ?, ?)`,
        [generateUUID(), userId, tripId, cid, nowIso, nowIso]
      );
    }
    return tripId;
  }

  public async settleTripBalance(
    userId: string,
    tripId: string,
    _fromParticipantId: string,
    toParticipantId: string,
    amountMinor: bigint,
    fromIsSelf: boolean,
    fromContactId: string | null
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    const id = generateUUID();
    const shares = JSON.stringify([{ participant_id: toParticipantId, amount_minor: amountMinor.toString() }]);
    await this.adapter.run(
      `INSERT INTO trip_splits (id, user_id, trip_id, description, total_amount_minor, payer_contact_id, payer_is_self, split_method, splits_json, version, created_at, updated_at)
       VALUES (?, ?, ?, 'Trip Settlement', ?, ?, ?, 'exact', ?, 1, ?, ?)`,
      [id, userId, tripId, amountMinor, fromContactId, fromIsSelf ? 1 : 0, shares, nowIso, nowIso]
    );
  }

  public async addTripExpenseSplit(
    userId: string,
    input: {
      tripId: string;
      description: string;
      totalAmountMinor: bigint;
      payerParticipantId: string;
      payerIsSelf: boolean;
      payerContactId: string | null;
      shares: Array<{ participantId: string; amountMinor: string }>;
      method: TripSplitMethod;
    }
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    await this.adapter.run(
      `INSERT INTO trip_splits (id, user_id, trip_id, description, total_amount_minor, payer_contact_id, payer_is_self, split_method, splits_json, version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      [
        generateUUID(),
        userId,
        input.tripId,
        input.description,
        input.totalAmountMinor,
        input.payerContactId,
        input.payerIsSelf ? 1 : 0,
        input.method,
        JSON.stringify(input.shares),
        nowIso,
        nowIso,
      ]
    );
  }

  public async upsertCategory(
    userId: string,
    input: { id?: string; name: string; nature: ExpenseNature; monthlyCapMinor?: bigint | null }
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    if (input.id) {
      await this.adapter.run(
        `UPDATE categories SET name = ?, expense_nature = ?, monthly_cap_minor = ?, updated_at = ? WHERE id = ?`,
        [input.name, input.nature, input.monthlyCapMinor ?? null, nowIso, input.id]
      );
      return;
    }
    await this.adapter.run(
      `INSERT INTO categories (id, user_id, name, type, expense_nature, icon_name, color_token, monthly_cap_minor, is_system, display_order, version, created_at, updated_at)
       VALUES (?, ?, ?, 'expense', ?, 'tag', '#2E7D4F', ?, 0, 50, 1, ?, ?)`,
      [generateUUID(), userId, input.name, input.nature, input.monthlyCapMinor ?? null, nowIso, nowIso]
    );
  }

  public async upsertRecurringBill(
    userId: string,
    input: { title: string; amountMinor: bigint; dueDay: number; cadence: BillCadence; accountId?: string | null }
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    const nextDue = `${nowIso.slice(0, 7)}-${String(input.dueDay).padStart(2, '0')}`;
    await this.adapter.run(
      `INSERT INTO recurring_bills (id, user_id, title, account_id, amount_minor, is_variable, cadence, due_day, next_due_date, is_active, version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, 1, 1, ?, ?)`,
      [generateUUID(), userId, input.title, input.accountId ?? null, input.amountMinor, input.cadence, input.dueDay, nextDue, nowIso, nowIso]
    );
  }

  public async insertVaultSecret(
    userId: string,
    input: {
      cardType: VaultCardType;
      label: string;
      bankSlug?: string | null;
      network?: string | null;
      last4?: string | null;
      ciphertext_b64: string;
      iv_b64: string;
      salt_b64: string;
    }
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    await this.adapter.run(
      `INSERT INTO vault_secrets (id, user_id, card_type, label, bank_slug, network, last4, ciphertext_b64, iv_b64, salt_b64, kdf_version, key_version, version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 1, ?, ?)`,
      [
        generateUUID(),
        userId,
        input.cardType,
        input.label,
        input.bankSlug ?? null,
        input.network ?? null,
        input.last4 ?? null,
        input.ciphertext_b64,
        input.iv_b64,
        input.salt_b64,
        nowIso,
        nowIso,
      ]
    );
  }

  public async updateUserSettings(
    userId: string,
    patch: Partial<{
      currency_code: string;
      number_format: string;
      theme_mode: ThemeMode;
      default_privacy_mode: boolean;
      biometric_lock_enabled: boolean;
      vault_biometric_required: boolean;
    }>
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    const sets: string[] = ['updated_at = ?'];
    const params: unknown[] = [nowIso];

    if (patch.currency_code !== undefined) {
      sets.push('currency_code = ?');
      params.push(patch.currency_code);
    }
    if (patch.number_format !== undefined) {
      sets.push('number_format = ?');
      params.push(patch.number_format);
    }
    if (patch.theme_mode !== undefined) {
      sets.push('theme_mode = ?');
      params.push(patch.theme_mode);
    }
    if (patch.default_privacy_mode !== undefined) {
      sets.push('default_privacy_mode = ?');
      params.push(patch.default_privacy_mode ? 1 : 0);
    }
    if (patch.biometric_lock_enabled !== undefined) {
      sets.push('biometric_lock_enabled = ?');
      params.push(patch.biometric_lock_enabled ? 1 : 0);
    }
    if (patch.vault_biometric_required !== undefined) {
      sets.push('vault_biometric_required = ?');
      params.push(patch.vault_biometric_required ? 1 : 0);
    }

    params.push(userId);
    await this.adapter.run(
      `UPDATE user_settings SET ${sets.join(', ')} WHERE user_id = ?`,
      params
    );
  }
}
