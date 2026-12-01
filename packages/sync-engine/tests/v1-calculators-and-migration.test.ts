import { test, describe } from 'node:test';
import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import fc from 'fast-check';
import {
  parseBigIntMinor,
  serializeBigIntRecord,
  deserializeBigIntFields,
  type Emi,
} from '@finvault/db-types';
import {
  initDatabase,
  migrateClientSQLiteSchema,
  EXPECTED_CLIENT_TABLES,
  NodeSQLiteAdapter,
  executeDeltaSync,
  OutboxQueueManager,
  TransactionsOperations,
  calculateAccountLiquidity,
  calculateJarPriorityStates,
  calculateSafeToSpend,
  planJarAutoTopUp,
  distributeSplitMinorUnits,
  simplifyGroupDebts,
  computeGroupNetBalances,
} from '../src/index.ts';

describe('FinVault Milestone 9.1 — V1 Dual-Schema, Sync Parity & BigInt Calculators', () => {
  // =========================================================================
  // 1. Idempotent Pre-V1 SQLite Migration & Sub-50ms V1 Write SLA
  // =========================================================================

  test('M9.1-01: migrateClientSQLiteSchema upgrades pre-V1 SQLite cleanly and idempotently without data loss', async () => {
    const adapter = new NodeSQLiteAdapter(':memory:');

    // Simulate an older pre-V1 database missing all V1 columns and all 11 V1 tables
    adapter.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE accounts (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE')),
        currency TEXT NOT NULL DEFAULT 'INR',
        balance_minor INTEGER NOT NULL DEFAULT 0,
        is_archived INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1
      );
      CREATE TABLE transactions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        idempotency_key TEXT UNIQUE NOT NULL,
        transaction_date TEXT NOT NULL,
        description TEXT NOT NULL,
        notes TEXT,
        is_reconciled INTEGER NOT NULL DEFAULT 0,
        is_deleted INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1
      );
      CREATE TABLE journal_entries (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
        amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
        direction TEXT NOT NULL CHECK (direction IN ('DEBIT', 'CREDIT')),
        created_at TEXT NOT NULL
      );
      CREATE TABLE iou_records (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        counterparty_name TEXT NOT NULL,
        counterparty_contact TEXT,
        direction TEXT NOT NULL CHECK (direction IN ('LENT', 'BORROWED')),
        principal_minor INTEGER NOT NULL CHECK (principal_minor > 0),
        remaining_balance_minor INTEGER NOT NULL,
        currency TEXT NOT NULL DEFAULT 'INR',
        status TEXT NOT NULL DEFAULT 'OPEN',
        due_date TEXT,
        notes TEXT,
        is_deleted INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1
      );
      CREATE TABLE sinking_funds (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        target_amount_minor INTEGER NOT NULL CHECK (target_amount_minor > 0),
        allocated_amount_minor INTEGER NOT NULL DEFAULT 0,
        target_date TEXT,
        currency TEXT NOT NULL DEFAULT 'INR',
        is_completed INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1
      );
      CREATE TABLE sync_queue (
        id TEXT PRIMARY KEY,
        table_name TEXT,
        record_id TEXT,
        operation TEXT NOT NULL,
        payload TEXT NOT NULL,
        created_at TEXT,
        status TEXT NOT NULL DEFAULT 'PENDING',
        retry_count INTEGER NOT NULL DEFAULT 0,
        entity_type TEXT,
        entity_id TEXT,
        timestamp TEXT
      );
    `);

    // Seed pre-V1 records including > MAX_SAFE_INTEGER balance
    const bigBal = 900719925474099111n;
    adapter.run(
      `INSERT INTO accounts (id, user_id, name, type, currency, balance_minor, created_at, updated_at)
       VALUES ('acc_pre', 'u_pre', 'HDFC Savings', 'ASSET', 'INR', ?, '2026-11-01', '2026-11-01')`,
      [bigBal]
    );
    adapter.run(
      `INSERT INTO sinking_funds (id, user_id, name, target_amount_minor, allocated_amount_minor, created_at, updated_at)
       VALUES ('jar_pre', 'u_pre', 'Emergency', 500000, 100000, '2026-11-01', '2026-11-01')`
    );

    const firstPass = await migrateClientSQLiteSchema(adapter);
    assert.ok(firstPass.addedColumns.includes('accounts.custom_label'));
    assert.ok(firstPass.addedColumns.includes('transactions.category_id'));
    assert.ok(firstPass.addedColumns.includes('sinking_funds.jar_type'));

    // Second pass via initDatabase must be a pure no-op
    await initDatabase(':memory:', adapter);
    const secondPass = await migrateClientSQLiteSchema(adapter);
    assert.equal(secondPass.addedColumns.length, 0);

    // Verify all 17 expected tables exist
    const tables = adapter.query<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
    );
    const tableNames = tables.map((t) => t.name);
    for (const expected of EXPECTED_CLIENT_TABLES) {
      assert.ok(tableNames.includes(expected), `Expected table ${expected}`);
    }

    // Verify existing data survived intact
    const acc = adapter.queryOne<any>(`SELECT balance_minor, display_order FROM accounts WHERE id = 'acc_pre'`);
    assert.equal(acc.balance_minor, bigBal);
    assert.equal(Number(acc.display_order), 0);

    adapter.close();
  });

  test('M9.1-02: V1 tables achieve sub-50ms write SLA and enforce integer/check invariants', async () => {
    const dbHandle = await initDatabase(':memory:');
    const adapter = dbHandle.adapter;
    const now = '2026-12-01T10:00:00Z';

    const start = performance.now();
    await adapter.transaction(async () => {
      await adapter.run(
        `INSERT INTO accounts (id, user_id, name, type, currency, balance_minor, custom_label, bank_slug, display_order, created_at, updated_at)
         VALUES ('a_bank', 'u1', 'HDFC Salary', 'ASSET', 'INR', 5000000, 'Primary', 'hdfc', 1, ?, ?),
                ('a_card', 'u1', 'Axis Magnus', 'LIABILITY', 'INR', 120000, 'Credit Card', 'axis', 2, ?, ?),
                ('a_exp', 'u1', 'Dining Expense', 'EXPENSE', 'INR', 0, NULL, NULL, 3, ?, ?)`,
        [now, now, now, now, now, now]
      );
      await adapter.run(
        `INSERT INTO categories (id, user_id, name, type, expense_nature, icon_name, color_token, is_system, display_order, created_at, updated_at)
         VALUES ('cat_dining', 'u1', 'Dining', 'expense', 'flexible', 'utensils', '#D4623B', 1, 1, ?, ?)`,
        [now, now]
      );
      await adapter.run(
        `INSERT INTO sinking_funds (id, user_id, name, target_amount_minor, allocated_amount_minor, jar_type, priority_order, created_at, updated_at)
         VALUES ('jar_goa', 'u1', 'Goa Trip', 3000000, 1500000, 'goal', 1, ?, ?)`,
        [now, now]
      );
      await adapter.run(
        `INSERT INTO sinking_fund_allocations (id, user_id, jar_id, account_id, allocated_minor, created_at, updated_at)
         VALUES ('alloc_1', 'u1', 'jar_goa', 'a_bank', 1500000, ?, ?)`,
        [now, now]
      );
      await adapter.run(
        `INSERT INTO card_bill_reserves (id, user_id, credit_card_account_id, source_account_id, jar_id, reserved_minor, billing_cycle, status, created_at, updated_at)
         VALUES ('res_1', 'u1', 'a_card', 'a_bank', 'jar_goa', 120000, '2026-12', 'active', ?, ?)`,
        [now, now]
      );
      await adapter.run(
        `INSERT INTO contacts (id, user_id, name, type, phone, upi_id, default_category_id, created_at, updated_at)
         VALUES ('con_1', 'u1', 'Rahul Kumar', 'person', '+919876543210', 'rahul@upi', 'cat_dining', ?, ?)`,
        [now, now]
      );
      await adapter.run(
        `INSERT INTO trips (id, user_id, name, status, linked_jar_id, start_date, created_at, updated_at)
         VALUES ('trip_1', 'u1', 'Goa', 'active', 'jar_goa', '2026-12-10', ?, ?)`,
        [now, now]
      );
      await adapter.run(
        `INSERT INTO trip_participants (id, user_id, trip_id, contact_id, is_self, created_at, updated_at)
         VALUES ('tp_self', 'u1', 'trip_1', NULL, 1, ?, ?),
                ('tp_rahul', 'u1', 'trip_1', 'con_1', 0, ?, ?)`,
        [now, now, now, now]
      );
      await adapter.run(
        `INSERT INTO trip_splits (id, user_id, trip_id, description, total_amount_minor, payer_is_self, split_method, splits_json, created_at, updated_at)
         VALUES ('ts_1', 'u1', 'trip_1', 'Shack Dinner', 40000, 1, 'equal', '[{"participant_id":"tp_self","amount_minor":"20000"},{"participant_id":"tp_rahul","amount_minor":"20000"}]', ?, ?)`,
        [now, now]
      );
      await adapter.run(
        `INSERT INTO recurring_bills (id, user_id, title, contact_id, account_id, category_id, amount_minor, is_variable, cadence, due_day, next_due_date, created_at, updated_at)
         VALUES ('bill_1', 'u1', 'Fiber Internet', 'con_1', 'a_bank', 'cat_dining', 99900, 0, 'monthly', 5, '2026-12-05', ?, ?)`,
        [now, now]
      );
      await adapter.run(
        `INSERT INTO emis (id, user_id, title, account_id, contact_id, principal_minor, installment_minor, interest_rate_bps, total_installments, paid_installments, billing_day, next_due_date, status, created_at, updated_at)
         VALUES ('emi_1', 'u1', 'Laptop EMI', 'a_card', 'con_1', 12000000, 1083333, 1450, 12, 3, 10, '2026-12-10', 'active', ?, ?)`,
        [now, now]
      );
      await adapter.run(
        `INSERT INTO vault_secrets (id, user_id, account_id, card_type, label, bank_slug, network, last4, card_theme, ciphertext_b64, iv_b64, salt_b64, created_at, updated_at)
         VALUES ('vs_1', 'u1', 'a_card', 'credit', 'Axis Magnus', 'axis', 'Visa', '4821', 'card-charcoal', 'Y2lwaGVy', 'aXY=', 'c2FsdA==', ?, ?)`,
        [now, now]
      );
      await adapter.run(
        `INSERT INTO user_settings (id, user_id, currency_code, number_format, theme_mode, created_at, updated_at)
         VALUES ('us_1', 'u1', 'INR', 'en-IN', 'light', ?, ?)`,
        [now, now]
      );
    });

    const txOps = new TransactionsOperations(adapter);
    await txOps.postTransaction(
      {
        idempotency_key: 'v1-tx-key-1',
        transaction_date: '2026-12-01',
        description: 'Chaya with a friend',
        category_id: 'cat_dining',
        contact_id: 'con_1',
        jar_id: 'jar_goa',
        is_refund: false,
        entries: [
          { account_id: 'a_exp', amount_minor: 6000n, direction: 'DEBIT' },
          { account_id: 'a_bank', amount_minor: 6000n, direction: 'CREDIT' },
        ],
      },
      'u1'
    );
    const elapsed = performance.now() - start;

    assert.ok(elapsed < 50, `V1 multi-table batch write exceeded 50ms SLA (${elapsed.toFixed(2)}ms)`);

    // Negative CHECK invariant tests on V1 tables
    assert.throws(() => {
      (adapter as NodeSQLiteAdapter).run(
        `INSERT INTO emis (id, user_id, title, principal_minor, installment_minor, interest_rate_bps, total_installments, billing_day, next_due_date, created_at, updated_at)
         VALUES ('emi_bad', 'u1', 'Bad', 1000, 100, -5, 10, 5, '2026-12-10', ?, ?)`,
        [now, now]
      );
    }, /CHECK constraint failed/);

    assert.throws(() => {
      (adapter as NodeSQLiteAdapter).run(
        `INSERT INTO vault_secrets (id, user_id, card_type, label, ciphertext_b64, iv_b64, salt_b64, created_at, updated_at)
         VALUES ('vs_bad', 'u1', 'crypto_seed', 'Bad', 'a', 'b', 'c', ?, ?)`,
        [now, now]
      );
    }, /CHECK constraint failed/);

    await dbHandle.close();
  });

  // =========================================================================
  // 2. V1 Delta Sync Push/Pull & Tombstoning Parity
  // =========================================================================

  test('M9.1-03: executeDeltaSync pushes, pulls, LWW-reconciles, and deleted_at-tombstones all V1 tables', async () => {
    const dbHandle = await initDatabase(':memory:');
    const adapter = dbHandle.adapter;
    const outbox = new OutboxQueueManager(adapter);
    const now = '2026-12-01T12:00:00Z';

    // Pre-seed local stale category to test LWW overwrite on pull, plus newer local contact to test stale remote ignore
    await adapter.run(
      `INSERT INTO categories (id, user_id, name, type, expense_nature, icon_name, color_token, version, created_at, updated_at)
       VALUES ('cat_1', 'u1', 'Old Food', 'expense', 'flexible', 'utensils', '#D4623B', 1, ?, ?)`,
      [now, now]
    );
    await adapter.run(
      `INSERT INTO contacts (id, user_id, name, type, version, created_at, updated_at)
       VALUES ('con_local_newer', 'u1', 'Local V3 Contact', 'person', 3, '2026-12-01T10:00:00Z', '2026-12-01T14:00:00Z')`
    );

    // Queue V1 INSERT and V1 DELETE (deleted_at tombstone)
    await outbox.enqueue({
      table_name: 'user_settings',
      record_id: 'us_1',
      operation: 'INSERT',
      payload: JSON.stringify({
        id: 'us_1',
        user_id: 'u1',
        currency_code: 'INR',
        number_format: 'en-IN',
        theme_mode: 'dark',
        default_privacy_mode: true,
        biometric_lock_enabled: true,
        vault_biometric_required: true,
        bill_reminder_days: 3,
        quick_repeat_json: [{ id: 'b1', label: 'Rent', kind: 'bill', amount_minor: '1500000' }],
        version: '1',
        created_at: now,
        updated_at: now,
      }),
    });
    await outbox.enqueue({
      table_name: 'contacts',
      record_id: 'con_del_1',
      operation: 'DELETE',
      payload: JSON.stringify({
        deleted_at: '2026-12-01T12:05:00Z',
        updated_at: '2026-12-01T12:05:00Z',
        version: '2',
      }),
    });

    const pushedOps: Array<{ table: string; op: string; data: any }> = [];
    const remoteRows: Record<string, any[]> = {
      accounts: [],
      categories: [
        {
          id: 'cat_1',
          user_id: 'u1',
          name: 'Dining Out',
          type: 'expense',
          expense_nature: 'flexible',
          icon_name: 'utensils',
          color_token: '#D4623B',
          monthly_cap_minor: '2500000',
          is_system: true,
          display_order: 1,
          version: 2,
          created_at: now,
          updated_at: '2026-12-01T13:00:00Z',
          deleted_at: null,
        },
      ],
      contacts: [
        {
          id: 'con_local_newer',
          user_id: 'u1',
          name: 'Stale Remote Contact',
          type: 'person',
          version: 2,
          created_at: now,
          updated_at: '2026-12-01T11:00:00Z',
          deleted_at: null,
        },
        {
          id: 'con_remote_tombstoned',
          user_id: 'u1',
          name: 'Archived Friend',
          type: 'person',
          version: 1,
          created_at: now,
          updated_at: now,
          deleted_at: '2026-12-01T12:30:00Z',
        },
      ],
      emis: [
        {
          id: 'emi_remote_1',
          user_id: 'u1',
          title: 'Phone EMI',
          principal_minor: '8000000',
          installment_minor: '666667',
          interest_rate_bps: 1200,
          total_installments: 12,
          paid_installments: 2,
          billing_day: 5,
          next_due_date: '2026-12-05',
          status: 'active',
          version: 1,
          created_at: now,
          updated_at: now,
          deleted_at: null,
        },
      ],
    };

    const mockSupabase = {
      from: (table: string) => ({
        insert: async (data: any) => {
          pushedOps.push({ table, op: 'INSERT', data });
          return { error: null };
        },
        update: (data: any) => ({
          eq: async (col: string, val: string) => {
            pushedOps.push({ table, op: 'UPDATE_OR_DELETE', data: { ...data, [col]: val } });
            return { error: null };
          },
        }),
        select: () => ({
          data: remoteRows[table] ?? [],
          error: null,
          gt: async () => ({ data: remoteRows[table] ?? [], error: null }),
        }),
      }),
    };

    const res = await executeDeltaSync(adapter, mockSupabase, { userId: 'u1' });
    assert.equal(res.success, true, res.errors.join('; '));
    assert.equal(res.pushed, 2);
    assert.equal(res.pulled, 3); // cat_1 updated + con_remote_tombstoned inserted + emi_remote_1 inserted
    assert.equal(res.conflictsResolved, 1);

    // Verify tombstoned delete sent deleted_at (never is_deleted)
    const delPush = pushedOps.find((p) => p.table === 'contacts');
    assert.ok(delPush?.data.deleted_at);
    assert.equal(delPush?.data.is_deleted, undefined);

    // Verify LWW preserved local V3 contact and updated category
    const cat = await adapter.queryOne<any>(`SELECT * FROM categories WHERE id = 'cat_1'`);
    assert.equal(cat.name, 'Dining Out');
    assert.equal(cat.monthly_cap_minor, 2500000n);

    const localCon = await adapter.queryOne<any>(`SELECT * FROM contacts WHERE id = 'con_local_newer'`);
    assert.equal(localCon.name, 'Local V3 Contact');

    const tombstonedCon = await adapter.queryOne<any>(`SELECT deleted_at FROM contacts WHERE id = 'con_remote_tombstoned'`);
    assert.equal(tombstonedCon.deleted_at, '2026-12-01T12:30:00Z');

    const emi = await adapter.queryOne<any>(`SELECT principal_minor, interest_rate_bps FROM emis WHERE id = 'emi_remote_1'`);
    assert.equal(emi.principal_minor, 8000000n);
    assert.equal(Number(emi.interest_rate_bps), 1200);

    await dbHandle.close();
  });

  // =========================================================================
  // 3. BigInt Liquidity, Jar Priority Pausing, Auto Top-Up & Safe-to-Spend
  // =========================================================================

  test('M9.1-04: Account liquidity, Jar priority pausing, multi-wallet & auto-restore invariants', () => {
    const baseAccounts = [
      { id: 'w_hdfc', name: 'HDFC', type: 'ASSET' as const, balance_minor: 10000n },
      { id: 'w_cash', name: 'Cash', type: 'ASSET' as const, balance_minor: 6000n },
      { id: 'w_zero', name: 'Zero Pocket', type: 'ASSET' as const, balance_minor: 0n },
      { id: 'cc_axis', name: 'Axis Magnus', type: 'LIABILITY' as const, balance_minor: 2000n },
    ];
    const jars = [
      { id: 'jar_1', name: 'Rent Buffer', priority_order: 1 },
      { id: 'jar_2', name: 'Goa Trip', priority_order: 2 },
      { id: 'jar_3', name: 'Gadgets', priority_order: 3 },
    ];
    const allocations = [
      { jar_id: 'jar_1', account_id: 'w_hdfc', allocated_minor: 7000n },
      { jar_id: 'jar_2', account_id: 'w_hdfc', allocated_minor: 5000n }, // HDFC over-allocated by 2000 + 2000 reserve = 4000 deficit!
      { jar_id: 'jar_2', account_id: 'w_cash', allocated_minor: 4000n }, // Multi-wallet jar healthy on Cash
      { jar_id: 'jar_3', account_id: 'w_zero', allocated_minor: 3000n }, // 0-balance wallet pauses 100%
    ];
    const reserves = [
      { credit_card_account_id: 'cc_axis', source_account_id: 'w_hdfc', reserved_minor: 2000n, status: 'active' },
      { credit_card_account_id: 'cc_axis', source_account_id: 'w_hdfc', reserved_minor: 9999n, status: 'settled' }, // Ignored
    ];
    const bills = [
      { account_id: 'w_hdfc', amount_minor: 1500n, next_due_date: '2026-12-03', is_active: true },
      { account_id: 'w_hdfc', amount_minor: 9999n, next_due_date: '2026-12-25', is_active: true }, // Outside 7-day window
    ];
    const emis = [
      { account_id: 'w_hdfc', installment_minor: 1000n, next_due_date: '2026-12-06', status: 'active' },
    ];

    const liq = calculateAccountLiquidity({
      accounts: baseAccounts,
      allocations,
      cardBillReserves: reserves,
      recurringBills: bills,
      emis,
      asOfDate: '2026-12-01',
      upcomingWindowDays: 7,
    });

    const hdfc = liq.byAccount['w_hdfc']!;
    assert.equal(hdfc.realBalance, 10000n);
    assert.equal(hdfc.jarReserved, 12000n);
    assert.equal(hdfc.cardBillReserve, 2000n);
    assert.equal(hdfc.upcomingDue, 2500n); // 1500 bill + 1000 emi
    assert.equal(hdfc.freeBalance, -4000n);

    assert.equal(liq.byAccount['w_cash']!.freeBalance, 2000n);
    assert.equal(liq.byAccount['w_zero']!.freeBalance, -3000n);

    // Priority pausing: HDFC pool after 2000 reserve = 8000. Jar 1 (7000) active; Jar 2 gets 1000 active + 4000 paused on HDFC + 4000 active on Cash!
    const jarStates = calculateJarPriorityStates({
      accounts: baseAccounts,
      jars,
      allocations,
      cardBillReserves: reserves,
    });

    const j1 = jarStates.find((j) => j.jarId === 'jar_1')!;
    const j2 = jarStates.find((j) => j.jarId === 'jar_2')!;
    const j3 = jarStates.find((j) => j.jarId === 'jar_3')!;

    assert.equal(j1.activeMinor, 7000n);
    assert.equal(j1.pausedMinor, 0n);
    assert.equal(j1.status, 'active');

    assert.equal(j2.totalAllocatedMinor, 9000n);
    assert.equal(j2.activeMinor, 5000n); // 1000 from HDFC + 4000 from Cash
    assert.equal(j2.pausedMinor, 4000n); // 4000 paused on HDFC
    assert.equal(j2.status, 'partial');

    assert.equal(j3.activeMinor, 0n);
    assert.equal(j3.pausedMinor, 3000n);
    assert.equal(j3.status, 'paused');

    // Auto-restore when wallets recover
    const recoveredAccounts = [
      { id: 'w_hdfc', type: 'ASSET' as const, balance_minor: 20000n },
      { id: 'w_cash', type: 'ASSET' as const, balance_minor: 6000n },
      { id: 'w_zero', type: 'ASSET' as const, balance_minor: 5000n },
    ];
    const restoredStates = calculateJarPriorityStates({
      accounts: recoveredAccounts,
      jars,
      allocations,
      cardBillReserves: reserves,
    });
    assert.ok(restoredStates.every((j) => j.pausedMinor === 0n && j.activeMinor === j.totalAllocatedMinor));

    // Safe-to-Spend & Proportional Liquidity Ribbon invariants
    const safeSummary = calculateSafeToSpend({
      accounts: recoveredAccounts,
      jars,
      allocations,
      cardBillReserves: reserves,
    });
    // Total real = 31000, cardReserve = 2000, jarActive = 19000, free = 10000
    assert.equal(safeSummary.totalRealBalanceMinor, 31000n);
    assert.equal(safeSummary.safeToSpendMinor, 10000n);
    assert.equal(safeSummary.pausedSliceMinor, 0n);
    const totalBps = safeSummary.ribbon.reduce((s, seg) => s + seg.shareBps, 0);
    assert.equal(totalBps, 10000);

    // Negative netFree clamps safeToSpendMinor to 0n
    const deficitSafe = calculateSafeToSpend({
      accounts: [{ id: 'w_neg', type: 'ASSET', balance_minor: 1000n }],
      jars: [{ id: 'j_x', priority_order: 1 }],
      allocations: [{ jar_id: 'j_x', account_id: 'w_neg', allocated_minor: 5000n }],
      cardBillReserves: [],
    });
    assert.equal(deficitSafe.netFreeMinor, -4000n);
    assert.equal(deficitSafe.safeToSpendMinor, 0n);
    assert.equal(deficitSafe.pausedSliceMinor, 4000n);
  });

  test('M9.1-05: planJarAutoTopUp computes exact shortfall and source free validation', () => {
    // 1. Covered completely by jar
    const covered = planJarAutoTopUp({
      spentMinor: 5000n,
      jarAvailableMinor: 8000n,
      sourceAccountFreeMinor: 10000n,
    });
    assert.equal(covered.needsAutoTopUp, false);
    assert.equal(covered.shortfallMinor, 0n);
    assert.equal(covered.jarRemainingAfterMinor, 3000n);
    assert.equal(covered.sourceAccountFreeAfterMinor, 10000n);

    // 2. Overspend auto top-up covered by wallet free balance
    const topUp = planJarAutoTopUp({
      spentMinor: 12000n,
      jarAvailableMinor: 7500n,
      sourceAccountFreeMinor: 10000n,
    });
    assert.equal(topUp.needsAutoTopUp, true);
    assert.equal(topUp.canCoverFromFree, true);
    assert.equal(topUp.jarDeductedMinor, 7500n);
    assert.equal(topUp.shortfallMinor, 4500n);
    assert.equal(topUp.uncoveredShortfallMinor, 0n);
    assert.equal(topUp.jarRemainingAfterMinor, 0n);
    assert.equal(topUp.sourceAccountFreeAfterMinor, 5500n);
    assert.equal(
      topUp.atomicBreakdown.fromJarMinor + topUp.atomicBreakdown.fromAccountFreeMinor,
      12000n
    );

    // 3. Insufficient free balance triggers uncoveredShortfallMinor
    const insufficient = planJarAutoTopUp({
      spentMinor: 12000n,
      jarAvailableMinor: 7500n,
      sourceAccountFreeMinor: 2000n,
    });
    assert.equal(insufficient.canCoverFromFree, false);
    assert.equal(insufficient.shortfallMinor, 4500n);
    assert.equal(insufficient.uncoveredShortfallMinor, 2500n);
  });

  // =========================================================================
  // 4. Exact BigInt Trip Split Rounding & Simplified Group Debt Minimization
  // =========================================================================

  test('M9.1-06: distributeSplitMinorUnits guarantees exact BigInt sum across all 4 methods', () => {
    // Prompt example: 10000n split 3 ways = 3334n + 3333n + 3333n
    const equalRes = distributeSplitMinorUnits({
      totalAmountMinor: 10000n,
      method: 'equal',
      participants: [
        { participantId: 'p1' },
        { participantId: 'p2' },
        { participantId: 'p3' },
      ],
    });
    assert.deepEqual(
      equalRes.shares.map((s) => s.amountMinor),
      [3334n, 3333n, 3333n]
    );

    // Percent split with remainder
    const pctRes = distributeSplitMinorUnits({
      totalAmountMinor: 10001n,
      method: 'percent',
      participants: [
        { participantId: 'p1', percent: 33 },
        { participantId: 'p2', percent: 33 },
        { participantId: 'p3', percent: 34 },
      ],
    });
    assert.equal(
      pctRes.shares.reduce((s, x) => s + x.amountMinor, 0n),
      10001n
    );

    // Shares split [1, 2, 3] over 10000n
    const sharesRes = distributeSplitMinorUnits({
      totalAmountMinor: 10000n,
      method: 'shares',
      participants: [
        { participantId: 'p1', shares: 1 },
        { participantId: 'p2', shares: 2 },
        { participantId: 'p3', shares: 3 },
      ],
    });
    assert.equal(
      sharesRes.shares.reduce((s, x) => s + x.amountMinor, 0n),
      10000n
    );

    // Exact split validation
    assert.throws(() => {
      distributeSplitMinorUnits({
        totalAmountMinor: 10000n,
        method: 'exact',
        participants: [
          { participantId: 'p1', amountMinor: 5000n },
          { participantId: 'p2', amountMinor: 4999n },
        ],
      });
    }, /does not equal totalAmountMinor/);

    // Property-based test with fast-check across arbitrary amounts & methods
    fc.assert(
      fc.property(
        fc.bigInt({ min: 1n, max: 1000000000000n }),
        fc.integer({ min: 1, max: 12 }),
        (total, count) => {
          const participants = Array.from({ length: count }, (_, i) => ({
            participantId: `u_${i}`,
            shares: i + 1,
          }));
          const eq = distributeSplitMinorUnits({ totalAmountMinor: total, method: 'equal', participants });
          const sh = distributeSplitMinorUnits({ totalAmountMinor: total, method: 'shares', participants });
          const eqSum = eq.shares.reduce((s, x) => s + x.amountMinor, 0n);
          const shSum = sh.shares.reduce((s, x) => s + x.amountMinor, 0n);
          return eqSum === total && shSum === total;
        }
      ),
      { numRuns: 100 }
    );
  });

  test('M9.1-07: simplifyGroupDebts minimizes transfers and zeroes every participant balance', () => {
    const splits = [
      {
        totalAmountMinor: 30000n,
        payerParticipantId: 'alice',
        shares: [
          { participantId: 'alice', amountMinor: 10000n },
          { participantId: 'bob', amountMinor: 10000n },
          { participantId: 'charlie', amountMinor: 10000n },
        ],
      },
      {
        totalAmountMinor: 15000n,
        payerParticipantId: 'bob',
        shares: [
          { participantId: 'alice', amountMinor: 5000n },
          { participantId: 'bob', amountMinor: 5000n },
          { participantId: 'charlie', amountMinor: 5000n },
        ],
      },
    ];

    // Net balances: Alice +15000, Bob 0, Charlie -15000 -> 1 minimum transfer!
    const balances = computeGroupNetBalances(splits);
    const transfers = simplifyGroupDebts(splits);
    assert.equal(transfers.length, 1);
    assert.deepEqual(transfers[0], {
      fromParticipantId: 'charlie',
      toParticipantId: 'alice',
      amountMinor: 15000n,
    });

    // Exact canceling pairs minimization: 4 participants -> 2 transfers (not 3)
    const exactPairTransfers = simplifyGroupDebts({
      balances: [
        { participantId: 'a', netBalanceMinor: 500n },
        { participantId: 'b', netBalanceMinor: -500n },
        { participantId: 'c', netBalanceMinor: 300n },
        { participantId: 'd', netBalanceMinor: -300n },
      ],
    });
    assert.equal(exactPairTransfers.length, 2);

    // Verify applying transfers zeros every net balance
    const finalNet = new Map(balances.map((b) => [b.participantId, b.netBalanceMinor]));
    for (const t of transfers) {
      finalNet.set(t.fromParticipantId, (finalNet.get(t.fromParticipantId) ?? 0n) + t.amountMinor);
      finalNet.set(t.toParticipantId, (finalNet.get(t.toParticipantId) ?? 0n) - t.amountMinor);
    }
    for (const v of finalNet.values()) {
      assert.equal(v, 0n);
    }
  });

  // =========================================================================
  // 5. Backend Migration Security & Zero-Float Assertions + RSC Helpers
  // =========================================================================

  test('M9.1-08: Supabase V1 migration enforces RLS InitPlan, indexes, and zero float money columns', () => {
    const migrationPath = path.resolve(
      import.meta.dirname,
      '../../../supabase/migrations/20261201000000_v1_daily_driver_schema.sql'
    );
    const sql = fs.readFileSync(migrationPath, 'utf-8');

    const newTables = [
      'categories',
      'sinking_fund_allocations',
      'card_bill_reserves',
      'contacts',
      'trips',
      'trip_participants',
      'trip_splits',
      'recurring_bills',
      'emis',
      'vault_secrets',
      'user_settings',
    ];

    for (const tbl of newTables) {
      assert.ok(
        sql.includes(`ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY;`),
        `RLS must be enabled on ${tbl}`
      );
      assert.ok(
        sql.includes(`CREATE INDEX IF NOT EXISTS idx_${tbl}_user ON public.${tbl}(user_id);`),
        `User index missing on ${tbl}`
      );
      assert.ok(
        sql.includes(`CREATE INDEX IF NOT EXISTS idx_${tbl}_user_updated ON public.${tbl}(user_id, updated_at);`),
        `Delta sync index missing on ${tbl}`
      );
    }

    assert.ok(sql.includes('TO authenticated'));
    assert.ok(sql.includes('USING ((SELECT auth.uid()) = user_id)'));
    assert.ok(sql.includes('WITH CHECK ((SELECT auth.uid()) = user_id)'));
    assert.ok(sql.includes('interest_rate_bps INT'));

    // Zero floating-point column types anywhere in the SQL migration
    assert.ok(!/\b(FLOAT|FLOAT4|FLOAT8|DOUBLE|REAL|DECIMAL|NUMERIC)\b/i.test(sql));

    // Preserves starter accounts + provisions user_settings and core categories
    assert.ok(sql.includes("INSERT INTO public.user_settings"));
    assert.ok(sql.includes("'Bills & Utilities'"));
    assert.ok(sql.includes("'Rent'"));
  });

  test('M9.1-09: db-types RSC BigInt serialization helpers preserve 64-bit precision without floats', () => {
    const emi: Emi & Record<string, unknown> = {
      id: 'emi-1',
      user_id: 'u1',
      title: 'Home Loan',
      principal_minor: 900719925474099123n,
      installment_minor: 5000000n,
      interest_rate_bps: 850,
      total_installments: 240,
      paid_installments: 12,
      billing_day: 5,
      next_due_date: '2026-12-05',
      status: 'active',
      version: 4n,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    };

    const serialized = serializeBigIntRecord(emi);
    assert.equal(serialized.principal_minor, '900719925474099123');
    assert.equal(serialized.version, '4');

    const roundTrip = deserializeBigIntFields<Emi & Record<string, unknown>>(serialized, [
      'principal_minor',
      'installment_minor',
      'version',
    ]);
    assert.equal(roundTrip.principal_minor, 900719925474099123n);
    assert.equal(roundTrip.installment_minor, 5000000n);
    assert.equal(roundTrip.version, 4n);

    assert.throws(() => parseBigIntMinor(12.34), /Floating-point/);
    assert.throws(() => parseBigIntMinor('12.34'), /Invalid integer/);
  });
});
