/**
 * FinVault Client SQLite Schema DDL & Idempotent Migrator
 * Exported DDL strings matching Supabase PostgreSQL 16 schema parity.
 */
import type { SQLiteStorageAdapter } from './storage/adapter.ts';

export const CLIENT_SQLITE_CORE_TABLES = `
PRAGMA foreign_keys = ON;

-- 1. Accounts Table
CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE')),
    currency TEXT NOT NULL DEFAULT 'INR',
    balance_minor INTEGER NOT NULL DEFAULT 0,
    is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
    custom_label TEXT,
    bank_slug TEXT,
    credit_limit_minor INTEGER CHECK (credit_limit_minor IS NULL OR credit_limit_minor >= 0),
    statement_day INTEGER CHECK (statement_day BETWEEN 1 AND 31),
    due_day INTEGER CHECK (due_day BETWEEN 1 AND 31),
    display_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
);

-- 2. Transactions Table
CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    idempotency_key TEXT UNIQUE NOT NULL,
    transaction_date TEXT NOT NULL,
    description TEXT NOT NULL,
    notes TEXT,
    category_id TEXT,
    contact_id TEXT,
    trip_id TEXT,
    jar_id TEXT,
    emi_id TEXT,
    is_refund INTEGER NOT NULL DEFAULT 0 CHECK (is_refund IN (0, 1)),
    receipt_url TEXT,
    is_reconciled INTEGER NOT NULL DEFAULT 0 CHECK (is_reconciled IN (0, 1)),
    is_deleted INTEGER NOT NULL DEFAULT 0 CHECK (is_deleted IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
);

-- 3. Journal Entries Table
CREATE TABLE IF NOT EXISTS journal_entries (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
    amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
    direction TEXT NOT NULL CHECK (direction IN ('DEBIT', 'CREDIT')),
    created_at TEXT NOT NULL
);

-- 4. IOU Records Table
CREATE TABLE IF NOT EXISTS iou_records (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    counterparty_name TEXT NOT NULL,
    counterparty_contact TEXT,
    direction TEXT NOT NULL CHECK (direction IN ('LENT', 'BORROWED')),
    principal_minor INTEGER NOT NULL CHECK (principal_minor > 0),
    remaining_balance_minor INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'INR',
    status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'PARTIAL', 'SETTLED', 'WRITTEN_OFF')),
    due_date TEXT,
    notes TEXT,
    is_deleted INTEGER NOT NULL DEFAULT 0 CHECK (is_deleted IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT chk_iou_remaining_balance 
        CHECK (remaining_balance_minor >= 0 AND remaining_balance_minor <= principal_minor)
);

-- 5. Sinking Funds Table
CREATE TABLE IF NOT EXISTS sinking_funds (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    target_amount_minor INTEGER NOT NULL CHECK (target_amount_minor > 0),
    allocated_amount_minor INTEGER NOT NULL DEFAULT 0 CHECK (allocated_amount_minor >= 0),
    target_date TEXT,
    currency TEXT NOT NULL DEFAULT 'INR',
    is_completed INTEGER NOT NULL DEFAULT 0 CHECK (is_completed IN (0, 1)),
    jar_type TEXT NOT NULL DEFAULT 'goal' CHECK (jar_type IN ('goal', 'rolling')),
    priority_order INTEGER NOT NULL DEFAULT 0,
    icon_name TEXT,
    topped_up_minor INTEGER NOT NULL DEFAULT 0 CHECK (topped_up_minor >= 0),
    spent_minor INTEGER NOT NULL DEFAULT 0 CHECK (spent_minor >= 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
);

-- 6. Offline Mutation Queue Outbox
CREATE TABLE IF NOT EXISTS sync_queue (
    id TEXT PRIMARY KEY,
    table_name TEXT,
    record_id TEXT,
    operation TEXT NOT NULL CHECK (operation IN ('INSERT', 'UPDATE', 'DELETE')),
    payload TEXT NOT NULL,
    created_at TEXT,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'IN_FLIGHT', 'PROCESSING', 'FAILED', 'APPLIED', 'SYNCED')),
    retry_count INTEGER NOT NULL DEFAULT 0,
    entity_type TEXT,
    entity_id TEXT,
    timestamp TEXT
);

-- 7. Categories Table (V1)
CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('expense', 'income')),
    expense_nature TEXT NOT NULL DEFAULT 'flexible' CHECK (expense_nature IN ('fixed', 'flexible')),
    icon_name TEXT NOT NULL,
    color_token TEXT NOT NULL,
    monthly_cap_minor INTEGER CHECK (monthly_cap_minor IS NULL OR monthly_cap_minor >= 0),
    is_system INTEGER NOT NULL DEFAULT 0 CHECK (is_system IN (0, 1)),
    display_order INTEGER NOT NULL DEFAULT 0,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

-- 8. Sinking Fund Allocations Table (V1)
CREATE TABLE IF NOT EXISTS sinking_fund_allocations (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    jar_id TEXT NOT NULL REFERENCES sinking_funds(id) ON DELETE CASCADE,
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    allocated_minor INTEGER NOT NULL DEFAULT 0 CHECK (allocated_minor >= 0),
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    UNIQUE (user_id, jar_id, account_id)
);

-- 9. Credit Card Bill Reserves Table (V1)
CREATE TABLE IF NOT EXISTS card_bill_reserves (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    credit_card_account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    source_account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    jar_id TEXT REFERENCES sinking_funds(id) ON DELETE SET NULL,
    reserved_minor INTEGER NOT NULL CHECK (reserved_minor >= 0),
    billing_cycle TEXT,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'settled')),
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

-- 10. Contacts Table (V1)
CREATE TABLE IF NOT EXISTS contacts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('person', 'business')),
    phone TEXT,
    upi_id TEXT,
    notes TEXT,
    default_category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

-- 11. Trips Table (V1)
CREATE TABLE IF NOT EXISTS trips (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'settled', 'archived')),
    linked_jar_id TEXT REFERENCES sinking_funds(id) ON DELETE SET NULL,
    start_date TEXT,
    end_date TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

-- 12. Trip Participants Table (V1)
CREATE TABLE IF NOT EXISTS trip_participants (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    contact_id TEXT REFERENCES contacts(id) ON DELETE SET NULL,
    is_self INTEGER NOT NULL DEFAULT 0 CHECK (is_self IN (0, 1)),
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

-- 13. Trip Splits Table (V1)
CREATE TABLE IF NOT EXISTS trip_splits (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    transaction_id TEXT REFERENCES transactions(id) ON DELETE SET NULL,
    description TEXT NOT NULL,
    total_amount_minor INTEGER NOT NULL CHECK (total_amount_minor > 0),
    payer_contact_id TEXT REFERENCES contacts(id) ON DELETE SET NULL,
    payer_is_self INTEGER NOT NULL DEFAULT 1 CHECK (payer_is_self IN (0, 1)),
    split_method TEXT NOT NULL CHECK (split_method IN ('equal', 'exact', 'percent', 'shares')),
    splits_json TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

-- 14. Recurring Bills Table (V1)
CREATE TABLE IF NOT EXISTS recurring_bills (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    contact_id TEXT REFERENCES contacts(id) ON DELETE SET NULL,
    account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
    category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
    amount_minor INTEGER NOT NULL CHECK (amount_minor >= 0),
    is_variable INTEGER NOT NULL DEFAULT 0 CHECK (is_variable IN (0, 1)),
    cadence TEXT NOT NULL CHECK (cadence IN ('monthly', 'quarterly', 'yearly')),
    due_day INTEGER NOT NULL CHECK (due_day BETWEEN 1 AND 31),
    next_due_date TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

-- 15. EMIs Table (V1)
CREATE TABLE IF NOT EXISTS emis (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
    contact_id TEXT REFERENCES contacts(id) ON DELETE SET NULL,
    principal_minor INTEGER NOT NULL CHECK (principal_minor > 0),
    installment_minor INTEGER NOT NULL CHECK (installment_minor > 0),
    interest_rate_bps INTEGER NOT NULL DEFAULT 0 CHECK (interest_rate_bps >= 0),
    total_installments INTEGER NOT NULL CHECK (total_installments > 0),
    paid_installments INTEGER NOT NULL DEFAULT 0 CHECK (paid_installments >= 0),
    billing_day INTEGER NOT NULL CHECK (billing_day BETWEEN 1 AND 31),
    next_due_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed', 'foreclosed')),
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

-- 16. Vault Secrets Table (V1)
CREATE TABLE IF NOT EXISTS vault_secrets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
    card_type TEXT NOT NULL CHECK (card_type IN ('credit', 'debit', 'bank_info')),
    label TEXT NOT NULL,
    bank_slug TEXT,
    network TEXT,
    last4 TEXT,
    card_theme TEXT,
    ciphertext_b64 TEXT NOT NULL,
    iv_b64 TEXT NOT NULL,
    salt_b64 TEXT NOT NULL,
    kdf_version INTEGER NOT NULL DEFAULT 1,
    key_version INTEGER NOT NULL DEFAULT 1,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

-- 17. User Settings Table (V1)
CREATE TABLE IF NOT EXISTS user_settings (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE,
    currency_code TEXT NOT NULL DEFAULT 'INR',
    number_format TEXT NOT NULL DEFAULT 'en-IN',
    theme_mode TEXT NOT NULL DEFAULT 'light' CHECK (theme_mode IN ('light', 'dark', 'system')),
    default_privacy_mode INTEGER NOT NULL DEFAULT 0 CHECK (default_privacy_mode IN (0, 1)),
    biometric_lock_enabled INTEGER NOT NULL DEFAULT 1 CHECK (biometric_lock_enabled IN (0, 1)),
    vault_biometric_required INTEGER NOT NULL DEFAULT 1 CHECK (vault_biometric_required IN (0, 1)),
    bill_reminder_days INTEGER NOT NULL DEFAULT 2,
    quick_repeat_json TEXT NOT NULL DEFAULT '[]',
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);
`.trim();

export const CLIENT_SQLITE_INDEXES = `
CREATE INDEX IF NOT EXISTS idx_accounts_user ON accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(transaction_date);
CREATE INDEX IF NOT EXISTS idx_transactions_user_date ON transactions(user_id, transaction_date DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_user_category ON transactions(user_id, category_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user_contact ON transactions(user_id, contact_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user_trip ON transactions(user_id, trip_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user_jar ON transactions(user_id, jar_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user_emi ON transactions(user_id, emi_id);
CREATE INDEX IF NOT EXISTS idx_journal_entries_tx ON journal_entries(transaction_id);
CREATE INDEX IF NOT EXISTS idx_journal_entries_account ON journal_entries(account_id);
CREATE INDEX IF NOT EXISTS idx_journal_entries_user ON journal_entries(user_id);
CREATE INDEX IF NOT EXISTS idx_iou_records_user ON iou_records(user_id);
CREATE INDEX IF NOT EXISTS idx_iou_records_status ON iou_records(status);
CREATE INDEX IF NOT EXISTS idx_iou_records_due_date ON iou_records(due_date);
CREATE INDEX IF NOT EXISTS idx_iou_records_user_status ON iou_records(user_id, status);
CREATE INDEX IF NOT EXISTS idx_sinking_funds_user ON sinking_funds(user_id);
CREATE INDEX IF NOT EXISTS idx_sinking_funds_target_date ON sinking_funds(target_date);
CREATE INDEX IF NOT EXISTS idx_sync_queue_status ON sync_queue(status, created_at);
CREATE INDEX IF NOT EXISTS idx_categories_user ON categories(user_id);
CREATE INDEX IF NOT EXISTS idx_categories_user_updated ON categories(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_sinking_fund_allocations_user ON sinking_fund_allocations(user_id);
CREATE INDEX IF NOT EXISTS idx_sinking_fund_allocations_user_updated ON sinking_fund_allocations(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_card_bill_reserves_user ON card_bill_reserves(user_id);
CREATE INDEX IF NOT EXISTS idx_card_bill_reserves_user_updated ON card_bill_reserves(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_contacts_user ON contacts(user_id);
CREATE INDEX IF NOT EXISTS idx_contacts_user_updated ON contacts(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_trips_user ON trips(user_id);
CREATE INDEX IF NOT EXISTS idx_trips_user_updated ON trips(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_trip_participants_user ON trip_participants(user_id);
CREATE INDEX IF NOT EXISTS idx_trip_participants_user_updated ON trip_participants(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_trip_splits_user ON trip_splits(user_id);
CREATE INDEX IF NOT EXISTS idx_trip_splits_user_updated ON trip_splits(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_recurring_bills_user ON recurring_bills(user_id);
CREATE INDEX IF NOT EXISTS idx_recurring_bills_user_updated ON recurring_bills(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_emis_user ON emis(user_id);
CREATE INDEX IF NOT EXISTS idx_emis_user_updated ON emis(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_vault_secrets_user ON vault_secrets(user_id);
CREATE INDEX IF NOT EXISTS idx_vault_secrets_user_updated ON vault_secrets(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_user_settings_user ON user_settings(user_id);
CREATE INDEX IF NOT EXISTS idx_user_settings_user_updated ON user_settings(user_id, updated_at);
`.trim();

export const CLIENT_SQLITE_TRIGGERS = `
CREATE TRIGGER IF NOT EXISTS trg_sync_queue_compat_sync
AFTER INSERT ON sync_queue
FOR EACH ROW
WHEN NEW.table_name IS NULL OR NEW.entity_type IS NULL OR NEW.record_id IS NULL OR NEW.entity_id IS NULL OR NEW.created_at IS NULL OR NEW.timestamp IS NULL
BEGIN
    UPDATE sync_queue
    SET
        table_name = COALESCE(NEW.table_name, NEW.entity_type),
        record_id = COALESCE(NEW.record_id, NEW.entity_id),
        created_at = COALESCE(NEW.created_at, NEW.timestamp, datetime('now')),
        entity_type = COALESCE(NEW.entity_type, NEW.table_name),
        entity_id = COALESCE(NEW.entity_id, NEW.record_id),
        timestamp = COALESCE(NEW.timestamp, NEW.created_at, datetime('now'))
    WHERE id = NEW.id;
END;
`.trim();

export const CLIENT_SQLITE_SCHEMA = `${CLIENT_SQLITE_CORE_TABLES}\n\n${CLIENT_SQLITE_INDEXES}\n\n${CLIENT_SQLITE_TRIGGERS}`.trim();
export const SCHEMA_SQL = CLIENT_SQLITE_SCHEMA;

export const EXPECTED_CLIENT_TABLES = [
  'accounts',
  'transactions',
  'journal_entries',
  'iou_records',
  'sinking_funds',
  'sync_queue',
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
] as const;

interface ColumnMigrationSpec {
  table: 'accounts' | 'transactions' | 'sinking_funds';
  column: string;
  definition: string;
}

const V1_COLUMN_MIGRATIONS: ReadonlyArray<ColumnMigrationSpec> = [
  // accounts
  { table: 'accounts', column: 'custom_label', definition: 'TEXT' },
  { table: 'accounts', column: 'bank_slug', definition: 'TEXT' },
  { table: 'accounts', column: 'credit_limit_minor', definition: 'INTEGER CHECK (credit_limit_minor IS NULL OR credit_limit_minor >= 0)' },
  { table: 'accounts', column: 'statement_day', definition: 'INTEGER CHECK (statement_day BETWEEN 1 AND 31)' },
  { table: 'accounts', column: 'due_day', definition: 'INTEGER CHECK (due_day BETWEEN 1 AND 31)' },
  { table: 'accounts', column: 'display_order', definition: 'INTEGER NOT NULL DEFAULT 0' },
  // transactions
  { table: 'transactions', column: 'category_id', definition: 'TEXT' },
  { table: 'transactions', column: 'contact_id', definition: 'TEXT' },
  { table: 'transactions', column: 'trip_id', definition: 'TEXT' },
  { table: 'transactions', column: 'jar_id', definition: 'TEXT' },
  { table: 'transactions', column: 'emi_id', definition: 'TEXT' },
  { table: 'transactions', column: 'is_refund', definition: 'INTEGER NOT NULL DEFAULT 0 CHECK (is_refund IN (0, 1))' },
  { table: 'transactions', column: 'receipt_url', definition: 'TEXT' },
  { table: 'transactions', column: 'notes', definition: 'TEXT' },
  // sinking_funds
  { table: 'sinking_funds', column: 'jar_type', definition: "TEXT NOT NULL DEFAULT 'goal' CHECK (jar_type IN ('goal', 'rolling'))" },
  { table: 'sinking_funds', column: 'priority_order', definition: 'INTEGER NOT NULL DEFAULT 0' },
  { table: 'sinking_funds', column: 'icon_name', definition: 'TEXT' },
  { table: 'sinking_funds', column: 'topped_up_minor', definition: 'INTEGER NOT NULL DEFAULT 0 CHECK (topped_up_minor >= 0)' },
  { table: 'sinking_funds', column: 'spent_minor', definition: 'INTEGER NOT NULL DEFAULT 0 CHECK (spent_minor >= 0)' },
];

/**
 * Idempotently creates V1 tables, adds any missing V1 columns to pre-existing
 * SQLite tables via PRAGMA table_info, and ensures all indexes and triggers exist.
 */
export async function migrateClientSQLiteSchema(adapter: SQLiteStorageAdapter): Promise<{ addedColumns: string[] }> {
  await adapter.exec(CLIENT_SQLITE_CORE_TABLES);

  const addedColumns: string[] = [];
  const columnCache = new Map<string, Set<string>>();

  for (const spec of V1_COLUMN_MIGRATIONS) {
    let existingCols = columnCache.get(spec.table);
    if (!existingCols) {
      const infoRows = await adapter.query<{ name: string }>(`PRAGMA table_info(${spec.table});`);
      existingCols = new Set(infoRows.map((row) => String(row.name)));
      columnCache.set(spec.table, existingCols);
    }

    if (!existingCols.has(spec.column)) {
      await adapter.exec(`ALTER TABLE ${spec.table} ADD COLUMN ${spec.column} ${spec.definition};`);
      existingCols.add(spec.column);
      addedColumns.push(`${spec.table}.${spec.column}`);
    }
  }

  await adapter.exec(CLIENT_SQLITE_INDEXES);
  await adapter.exec(CLIENT_SQLITE_TRIGGERS);

  return { addedColumns };
}
