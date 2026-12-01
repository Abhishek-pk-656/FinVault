# Database Schema & Migrations — FinVault

## 1. Core Principles
* **Minor Currency Units (`BIGINT`):** All monetary amounts stored as minor units (e.g., paise/cents) with ISO 4217 currency code. Zero floating-point arithmetic.
* **Double-Entry Lite Invariant:** Every financial transaction contains balanced journal entries where $\sum \text{debits} = \sum \text{credits}$.
* **User Isolation (Row-Level Security):** Every row is tied to `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` with granular RLS policies enabled.
* **Optimistic Concurrency & Soft Deletes:** Syncable tables include `version BIGINT NOT NULL DEFAULT 1` and `is_deleted BOOLEAN NOT NULL DEFAULT FALSE`.
* **Immutable Audit Trail:** All mutations and reconciliation actions are tracked in `audit_logs`.

---

## 2. PostgreSQL DDL (Supabase Migration)

```sql
-- Enable necessary extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Core Enum Definitions
CREATE TYPE account_type AS ENUM ('ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE');
CREATE TYPE entry_direction AS ENUM ('DEBIT', 'CREDIT');
CREATE TYPE iou_direction AS ENUM ('LENT', 'BORROWED');
CREATE TYPE iou_status AS ENUM ('OPEN', 'PARTIAL', 'SETTLED', 'WRITTEN_OFF');
CREATE TYPE audit_action AS ENUM ('INSERT', 'UPDATE', 'DELETE', 'RECONCILE', 'SETTLE');

-- 1. Accounts Table
CREATE TABLE IF NOT EXISTS accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    type account_type NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'INR',
    balance_minor BIGINT NOT NULL DEFAULT 0,
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 1,
    CONSTRAINT uq_accounts_user_id UNIQUE (user_id, id)
);

-- 2. Transactions Table
CREATE TABLE IF NOT EXISTS transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    idempotency_key UUID UNIQUE NOT NULL,
    transaction_date DATE NOT NULL,
    description VARCHAR(255) NOT NULL,
    notes TEXT,
    is_reconciled BOOLEAN NOT NULL DEFAULT FALSE,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 1
);

-- 3. Journal Entries Table (Strict Double-Entry Components)
CREATE TABLE IF NOT EXISTS journal_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    account_id UUID NOT NULL,
    amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
    direction entry_direction NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_journal_entries_account 
        FOREIGN KEY (user_id, account_id) REFERENCES accounts(user_id, id) ON DELETE RESTRICT
);

-- 4. IOU Records Table
CREATE TABLE IF NOT EXISTS iou_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    counterparty_name VARCHAR(120) NOT NULL,
    counterparty_contact VARCHAR(80),
    direction iou_direction NOT NULL,
    principal_minor BIGINT NOT NULL CHECK (principal_minor > 0),
    remaining_balance_minor BIGINT NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'INR',
    status iou_status NOT NULL DEFAULT 'OPEN',
    due_date DATE,
    notes TEXT,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 1,
    CONSTRAINT chk_iou_remaining_balance 
        CHECK (remaining_balance_minor >= 0 AND remaining_balance_minor <= principal_minor)
);

-- 5. Sinking Funds Table
CREATE TABLE IF NOT EXISTS sinking_funds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    target_amount_minor BIGINT NOT NULL CHECK (target_amount_minor > 0),
    allocated_amount_minor BIGINT NOT NULL DEFAULT 0,
    target_date DATE,
    currency CHAR(3) NOT NULL DEFAULT 'INR',
    is_completed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 1,
    CONSTRAINT chk_sinking_funds_allocated
        CHECK (allocated_amount_minor >= 0)
);

-- 6. Audit Logs Table
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    entity_type VARCHAR(50) NOT NULL,
    entity_id UUID NOT NULL,
    action audit_action NOT NULL,
    old_state JSONB,
    new_state JSONB,
    client_timestamp TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Performance & Lookup Indexes
CREATE INDEX IF NOT EXISTS idx_accounts_user_type ON accounts(user_id, type);
CREATE INDEX IF NOT EXISTS idx_accounts_user_archived ON accounts(user_id, is_archived);

CREATE INDEX IF NOT EXISTS idx_transactions_user_date ON transactions(user_id, transaction_date DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_user_updated ON transactions(user_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_journal_entries_tx ON journal_entries(transaction_id);
CREATE INDEX IF NOT EXISTS idx_journal_entries_user_acc ON journal_entries(user_id, account_id);

CREATE INDEX IF NOT EXISTS idx_iou_records_user_status ON iou_records(user_id, status);
CREATE INDEX IF NOT EXISTS idx_iou_records_user_due ON iou_records(user_id, due_date);

CREATE INDEX IF NOT EXISTS idx_sinking_funds_user_completed ON sinking_funds(user_id, is_completed);

CREATE INDEX IF NOT EXISTS idx_audit_logs_user_created ON audit_logs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_entity ON audit_logs(user_id, entity_type, entity_id);

-- Granular Row Level Security (RLS) Policies
ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE iou_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE sinking_funds ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "accounts_select" ON accounts FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "accounts_insert" ON accounts FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "accounts_update" ON accounts FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "accounts_delete" ON accounts FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "transactions_select" ON transactions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "transactions_insert" ON transactions FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "transactions_update" ON transactions FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "transactions_delete" ON transactions FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "journal_entries_select" ON journal_entries FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "journal_entries_insert" ON journal_entries FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "journal_entries_update" ON journal_entries FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "journal_entries_delete" ON journal_entries FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "iou_records_select" ON iou_records FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "iou_records_insert" ON iou_records FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "iou_records_update" ON iou_records FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "iou_records_delete" ON iou_records FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "sinking_funds_select" ON sinking_funds FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "sinking_funds_insert" ON sinking_funds FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "sinking_funds_update" ON sinking_funds FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "sinking_funds_delete" ON sinking_funds FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "audit_logs_select" ON audit_logs FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "audit_logs_insert" ON audit_logs FOR INSERT WITH CHECK (auth.uid() = user_id);
```

---

## 3. Server-Side Double-Entry Deferred Constraint Trigger

Transactions are validated at commit time. The trigger computes the total debits and credits for the affected transaction using `NUMERIC(38,0)` to avoid integer overflow, and raises an exception if they are not strictly equal or if no entries exist:

```sql
CREATE OR REPLACE FUNCTION verify_transaction_balance()
RETURNS TRIGGER AS $$
DECLARE
    target_tx_id UUID;
    total_debits NUMERIC(38, 0);
    total_credits NUMERIC(38, 0);
    entry_count INT;
BEGIN
    target_tx_id := COALESCE(NEW.transaction_id, OLD.transaction_id);

    SELECT 
        COALESCE(SUM(CASE WHEN direction = 'DEBIT' THEN amount_minor ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN direction = 'CREDIT' THEN amount_minor ELSE 0 END), 0),
        COUNT(*)
    INTO total_debits, total_credits, entry_count
    FROM journal_entries
    WHERE transaction_id = target_tx_id;

    -- If all journal entries were deleted as part of transaction removal, allow
    IF entry_count = 0 THEN
        RETURN COALESCE(NEW, OLD);
    END IF;

    -- Enforce at least one debit and one credit
    IF total_debits = 0 OR total_credits = 0 THEN
        RAISE EXCEPTION 'Transaction % violates double-entry invariant: missing debit or credit leg (debits: %, credits: %)',
            target_tx_id, total_debits, total_credits
            USING ERRCODE = 'check_violation';
    END IF;

    -- Enforce debit == credit equality
    IF total_debits <> total_credits THEN
        RAISE EXCEPTION 'Transaction % violates double-entry invariant: sum(debits) = % != sum(credits) = % (difference: %)',
            target_tx_id, total_debits, total_credits, (total_debits - total_credits)
            USING ERRCODE = 'check_violation';
    END IF;

    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql SET search_path = public, pg_temp;

-- Bind as a DEFERRED constraint trigger
DROP TRIGGER IF EXISTS trg_verify_transaction_balance ON journal_entries;
CREATE CONSTRAINT TRIGGER trg_verify_transaction_balance
AFTER INSERT OR UPDATE OR DELETE ON journal_entries
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION verify_transaction_balance();
```

---

## 4. Account Balance Maintenance Trigger

Maintains `accounts.balance_minor` dynamically as journal entries are posted or adjusted, updating `updated_at = NOW()` and incrementing `version = version + 1`:

```sql
CREATE OR REPLACE FUNCTION update_account_balance_on_journal()
RETURNS TRIGGER AS $$
DECLARE
    v_type account_type;
    v_delta BIGINT;
    v_old_type account_type;
    v_new_type account_type;
    v_old_delta BIGINT;
    v_new_delta BIGINT;
BEGIN
    IF TG_OP = 'INSERT' THEN
        SELECT type INTO v_type FROM accounts WHERE id = NEW.account_id FOR UPDATE;
        IF v_type IS NULL THEN
            RAISE EXCEPTION 'Account % not found or inaccessible', NEW.account_id
                USING ERRCODE = 'foreign_key_violation';
        END IF;

        IF v_type IN ('ASSET', 'EXPENSE') THEN
            v_delta := CASE WHEN NEW.direction = 'DEBIT' THEN NEW.amount_minor ELSE -NEW.amount_minor END;
        ELSE
            v_delta := CASE WHEN NEW.direction = 'CREDIT' THEN NEW.amount_minor ELSE -NEW.amount_minor END;
        END IF;
        
        UPDATE accounts 
        SET balance_minor = balance_minor + v_delta, 
            updated_at = NOW(),
            version = version + 1
        WHERE id = NEW.account_id;

    ELSIF TG_OP = 'DELETE' THEN
        SELECT type INTO v_type FROM accounts WHERE id = OLD.account_id FOR UPDATE;
        IF v_type IS NULL THEN
            RAISE EXCEPTION 'Account % not found or inaccessible', OLD.account_id
                USING ERRCODE = 'foreign_key_violation';
        END IF;

        IF v_type IN ('ASSET', 'EXPENSE') THEN
            v_delta := CASE WHEN OLD.direction = 'DEBIT' THEN -OLD.amount_minor ELSE OLD.amount_minor END;
        ELSE
            v_delta := CASE WHEN OLD.direction = 'CREDIT' THEN -OLD.amount_minor ELSE OLD.amount_minor END;
        END IF;
        
        UPDATE accounts 
        SET balance_minor = balance_minor + v_delta, 
            updated_at = NOW(),
            version = version + 1
        WHERE id = OLD.account_id;

    ELSIF TG_OP = 'UPDATE' THEN
        -- Guard against reassigning immutable keys
        IF OLD.id <> NEW.id THEN
            RAISE EXCEPTION 'Cannot update primary key id of journal entry'
                USING ERRCODE = 'check_violation';
        END IF;

        IF OLD.user_id <> NEW.user_id THEN
            RAISE EXCEPTION 'Cannot reassign journal entry to a different user'
                USING ERRCODE = 'check_violation';
        END IF;

        IF OLD.transaction_id <> NEW.transaction_id THEN
            RAISE EXCEPTION 'Cannot reassign journal entry to a different transaction'
                USING ERRCODE = 'check_violation';
        END IF;

        -- Revert OLD entry impact
        SELECT type INTO v_old_type FROM accounts WHERE id = OLD.account_id FOR UPDATE;
        IF v_old_type IN ('ASSET', 'EXPENSE') THEN
            v_old_delta := CASE WHEN OLD.direction = 'DEBIT' THEN -OLD.amount_minor ELSE OLD.amount_minor END;
        ELSE
            v_old_delta := CASE WHEN OLD.direction = 'CREDIT' THEN -OLD.amount_minor ELSE OLD.amount_minor END;
        END IF;

        -- Apply NEW entry impact
        SELECT type INTO v_new_type FROM accounts WHERE id = NEW.account_id FOR UPDATE;
        IF v_new_type IS NULL THEN
            RAISE EXCEPTION 'Account % not found or inaccessible', NEW.account_id
                USING ERRCODE = 'foreign_key_violation';
        END IF;

        IF v_new_type IN ('ASSET', 'EXPENSE') THEN
            v_new_delta := CASE WHEN NEW.direction = 'DEBIT' THEN NEW.amount_minor ELSE -NEW.amount_minor END;
        ELSE
            v_new_delta := CASE WHEN NEW.direction = 'CREDIT' THEN NEW.amount_minor ELSE -NEW.amount_minor END;
        END IF;

        -- Apply updates
        IF OLD.account_id = NEW.account_id THEN
            UPDATE accounts 
            SET balance_minor = balance_minor + (v_old_delta + v_new_delta), 
                updated_at = NOW(),
                version = version + 1
            WHERE id = NEW.account_id;
        ELSE
            UPDATE accounts 
            SET balance_minor = balance_minor + v_old_delta, 
                updated_at = NOW(),
                version = version + 1
            WHERE id = OLD.account_id;

            UPDATE accounts 
            SET balance_minor = balance_minor + v_new_delta, 
                updated_at = NOW(),
                version = version + 1
            WHERE id = NEW.account_id;
        END IF;
    END IF;
    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS trg_update_account_balance ON journal_entries;
CREATE TRIGGER trg_update_account_balance
AFTER INSERT OR UPDATE OR DELETE ON journal_entries
FOR EACH ROW
EXECUTE FUNCTION update_account_balance_on_journal();
```

---

## 5. User Bootstrap Account Provisioning Trigger

Automatically provisions default accounts for every new user registered via Supabase Auth, including `Opening Balance Equity` (`EQUITY`):

```sql
CREATE OR REPLACE FUNCTION handle_new_user_provisioning()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO accounts (user_id, name, type, currency, balance_minor)
    VALUES
        (NEW.id, 'Cash Wallet', 'ASSET', 'INR', 0),
        (NEW.id, 'Primary Bank Account', 'ASSET', 'INR', 0),
        (NEW.id, 'General Expenses', 'EXPENSE', 'INR', 0),
        (NEW.id, 'Primary Income', 'INCOME', 'INR', 0),
        (NEW.id, 'Opening Balance Equity', 'EQUITY', 'INR', 0);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS trg_on_auth_user_created ON auth.users;
CREATE TRIGGER trg_on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION handle_new_user_provisioning();
```

---

## 6. Atomic Transaction RPC (`post_transaction`)

Posts a transaction and its journal entries atomically, validating that at least 2 entries exist and ensuring all referenced accounts belong strictly to the authenticated caller:

```sql
CREATE OR REPLACE FUNCTION post_transaction(
    p_user_id UUID DEFAULT auth.uid(),
    p_idempotency_key UUID DEFAULT gen_random_uuid(),
    p_transaction_date DATE DEFAULT CURRENT_DATE,
    p_description VARCHAR(255) DEFAULT '',
    p_notes TEXT DEFAULT NULL,
    p_entries JSONB DEFAULT '[]'::JSONB
)
RETURNS UUID AS $$
DECLARE
    v_user_id UUID;
    v_tx_id UUID;
    v_entry JSONB;
BEGIN
    -- Determine target user and guard against tenant impersonation
    v_user_id := COALESCE(p_user_id, auth.uid());
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Not authenticated' USING ERRCODE = 'insufficient_privilege';
    END IF;

    IF auth.uid() IS NOT NULL AND auth.uid() <> v_user_id THEN
        RAISE EXCEPTION 'Unauthorized: cannot post transactions for other users'
            USING ERRCODE = 'insufficient_privilege';
    END IF;

    -- Validate minimum entries
    IF p_entries IS NULL OR jsonb_array_length(p_entries) < 2 THEN
        RAISE EXCEPTION 'A transaction must contain at least two journal entries'
            USING ERRCODE = 'check_violation';
    END IF;

    -- Cross-tenant verification: all referenced accounts must belong to authenticated user
    FOR v_entry IN SELECT * FROM jsonb_array_elements(p_entries)
    LOOP
        IF NOT EXISTS (
            SELECT 1 FROM accounts 
            WHERE id = (v_entry->>'account_id')::UUID 
              AND user_id = v_user_id
        ) THEN
            RAISE EXCEPTION 'Cross-tenant foreign key violation: account % does not belong to user %',
                (v_entry->>'account_id')::UUID, v_user_id
                USING ERRCODE = 'foreign_key_violation';
        END IF;
    END LOOP;

    INSERT INTO transactions (user_id, idempotency_key, transaction_date, description, notes)
    VALUES (v_user_id, p_idempotency_key, p_transaction_date, p_description, p_notes)
    RETURNING id INTO v_tx_id;

    FOR v_entry IN SELECT * FROM jsonb_array_elements(p_entries)
    LOOP
        INSERT INTO journal_entries (user_id, transaction_id, account_id, amount_minor, direction)
        VALUES (
            v_user_id,
            v_tx_id,
            (v_entry->>'account_id')::UUID,
            (v_entry->>'amount_minor')::BIGINT,
            (v_entry->>'direction')::entry_direction
        );
    END LOOP;

    RETURN v_tx_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;
```

---

## 7. Client SQLite Schema Parity & Mutation Queue Outbox

The client SQLite schema (`packages/sync-engine`) mirrors these tables using 64-bit `INTEGER` minor units and includes the mutation queue table (`sync_queue`) for offline replay:

```sql
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE')),
    currency TEXT NOT NULL DEFAULT 'INR',
    balance_minor INTEGER NOT NULL DEFAULT 0,
    is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    idempotency_key TEXT UNIQUE NOT NULL,
    transaction_date TEXT NOT NULL,
    description TEXT NOT NULL,
    notes TEXT,
    is_reconciled INTEGER NOT NULL DEFAULT 0 CHECK (is_reconciled IN (0, 1)),
    is_deleted INTEGER NOT NULL DEFAULT 0 CHECK (is_deleted IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS journal_entries (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
    amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
    direction TEXT NOT NULL CHECK (direction IN ('DEBIT', 'CREDIT')),
    created_at TEXT NOT NULL
);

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

CREATE TABLE IF NOT EXISTS sinking_funds (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    target_amount_minor INTEGER NOT NULL CHECK (target_amount_minor > 0),
    allocated_amount_minor INTEGER NOT NULL DEFAULT 0 CHECK (allocated_amount_minor >= 0),
    target_date TEXT,
    currency TEXT NOT NULL DEFAULT 'INR',
    is_completed INTEGER NOT NULL DEFAULT 0 CHECK (is_completed IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
);

-- Offline Mutation Queue Outbox (sync_queue)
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

-- Bidirectional trigger ensuring seamless compatibility between table_name/record_id/created_at
-- and entity_type/entity_id/timestamp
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

-- Performance & Lookup Indexes
CREATE INDEX IF NOT EXISTS idx_accounts_user ON accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(transaction_date);
CREATE INDEX IF NOT EXISTS idx_transactions_user_date ON transactions(user_id, transaction_date DESC);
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
```

---

## Planned V1 Schema Expansion (Finalized for Milestone 9.1)

> [!NOTE]
> Milestone 8 design finalization is complete. The schema additions and tables below define the locked V1 expansion supporting account custom labels, Fixed vs. Flexible category analytics, Store-Tagged Virtual Jars, Credit Card Bill Reserves, unified Contacts & Trips, structured EMIs/Bills, the client-side AES-256-GCM Card Vault (`card_type`), and User Settings. Apply these as a synchronized dual-schema migration in **Milestone 9.1** (`supabase/migrations/` + `packages/sync-engine` SQLite DDL + `packages/db-types`). Every table preserves `BIGINT` minor units (SQLite `INTEGER`), `auth.uid() = user_id` RLS policies, optimistic `version` concurrency, soft deletes where applicable, and full SQLite parity.

### 1. Account Custom Labels, Categories (`expense_nature`) & Transaction Links
* **`accounts` (V1 Column Extensions):**
  * Add `custom_label VARCHAR(32)` (SQLite `TEXT`, nullable) for user-defined account badges (`Primary`, `Savings`, `Loans`, `Daily`) rendered in `Wallet -> Accounts`.
  * Add optional credit card cycle metadata (`credit_limit_minor BIGINT`, `statement_day INT CHECK (statement_day BETWEEN 1 AND 31)`, `due_day INT CHECK (due_day BETWEEN 1 AND 31)`).
* **`categories`:**
  * Columns: `id UUID PK`, `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`, `name VARCHAR(80) NOT NULL`, `kind TEXT NOT NULL CHECK (kind IN ('expense', 'income'))`, `expense_nature TEXT NOT NULL DEFAULT 'flexible' CHECK (expense_nature IN ('fixed', 'flexible'))`, `icon_name VARCHAR(48)`, `color_token VARCHAR(32)`, `is_archived BOOLEAN NOT NULL DEFAULT FALSE`, `is_deleted BOOLEAN NOT NULL DEFAULT FALSE`, `created_at`, `updated_at`, `version BIGINT NOT NULL DEFAULT 1`.
  * Powers Quick Add categories and `Activity -> Stats` (`Lively Category Doughnut` and `Fixed vs. Flexible` / `Spending Flexibility` ratio card via `expense_nature`).
* **`transactions` (V1 Column Extensions):**
  * Add nullable `category_id UUID REFERENCES categories(id)` and `contact_id UUID REFERENCES contacts(id)` to associate transactions cleanly with categories, merchants (`Top Merchants`), and bilateral contact ledgers (`Person Detail -> + Add Transaction`).

### 2. Store-Tagged Virtual Jars & Auto Top-Up History
* **`sinking_fund_allocations`**
  * Columns: `id UUID PK`, `user_id UUID NOT NULL`, `jar_id UUID NOT NULL REFERENCES sinking_funds(id)`, `account_id UUID NOT NULL REFERENCES accounts(id)`, `allocated_minor BIGINT NOT NULL CHECK (allocated_minor >= 0)`, `auto_topped_up_minor BIGINT NOT NULL DEFAULT 0 CHECK (auto_topped_up_minor >= 0)`, `total_spent_minor BIGINT NOT NULL DEFAULT 0 CHECK (total_spent_minor >= 0)`, `priority_order INT NOT NULL DEFAULT 0`, `is_paused BOOLEAN NOT NULL DEFAULT FALSE`, `is_deleted BOOLEAN NOT NULL DEFAULT FALSE`, `created_at`, `updated_at`, `version BIGINT NOT NULL DEFAULT 1`.
  * Supports drag-to-reorder priority pausing (`priority_order`, `is_paused` when tagged wallet `Free` balance `< 0`) and preserves the Jar ledger breakdown (`Saved = allocated_minor`, `Topped Up = auto_topped_up_minor`, `Total Spent = total_spent_minor`, `Remaining = allocated_minor + auto_topped_up_minor - total_spent_minor`).
* **`sinking_fund_topup_events`** (Auto Top-Up History)
  * Columns: `id UUID PK`, `user_id UUID NOT NULL`, `allocation_id UUID NOT NULL REFERENCES sinking_fund_allocations(id)`, `transaction_id UUID NOT NULL REFERENCES transactions(id)`, `source_account_id UUID NOT NULL REFERENCES accounts(id)`, `topup_minor BIGINT NOT NULL CHECK (topup_minor > 0)`, `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`.

### 3. Credit Card Bill Reserves
* **`card_bill_reserves`**
  * Columns: `id UUID PK`, `user_id UUID NOT NULL`, `card_account_id UUID NOT NULL REFERENCES accounts(id)`, `bank_account_id UUID NOT NULL REFERENCES accounts(id)`, `jar_id UUID REFERENCES sinking_funds(id)`, `transaction_id UUID NOT NULL REFERENCES transactions(id)`, `reserved_minor BIGINT NOT NULL CHECK (reserved_minor > 0)`, `status TEXT NOT NULL DEFAULT 'RESERVED' CHECK (status IN ('RESERVED', 'SETTLED', 'RELEASED'))`, `is_deleted BOOLEAN NOT NULL DEFAULT FALSE`, `created_at`, `updated_at`, `version BIGINT NOT NULL DEFAULT 1`.
  * Tracks jar-funded credit card swipes reserved inside designated bank accounts until the card bill payment settles.

### 4. Unified Contacts Directory (`People` & `Businesses`)
* **`contacts`**
  * Columns: `id UUID PK`, `user_id UUID NOT NULL`, `type TEXT NOT NULL CHECK (type IN ('person', 'business'))`, `name VARCHAR(120) NOT NULL`, `phone VARCHAR(40)`, `email VARCHAR(160)`, `notes TEXT`, `is_archived BOOLEAN NOT NULL DEFAULT FALSE`, `is_deleted BOOLEAN NOT NULL DEFAULT FALSE`, `created_at`, `updated_at`, `version BIGINT NOT NULL DEFAULT 1`.
  * Foreign key linkage from `iou_records`, `transactions` (merchant/counterparty), `emis`, and `recurring_bills`.

### 5. Trips & Group Expense Buckets
* **`trips`**
  * Columns: `id UUID PK`, `user_id UUID NOT NULL`, `name VARCHAR(140) NOT NULL`, `currency CHAR(3) NOT NULL DEFAULT 'INR'`, `linked_jar_id UUID REFERENCES sinking_funds(id)`, `is_settled BOOLEAN NOT NULL DEFAULT FALSE`, `is_deleted BOOLEAN NOT NULL DEFAULT FALSE`, `created_at`, `updated_at`, `version BIGINT NOT NULL DEFAULT 1`.
* **`trip_participants`**
  * Columns: `id UUID PK`, `user_id UUID NOT NULL`, `trip_id UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE`, `contact_id UUID REFERENCES contacts(id)`, `display_name VARCHAR(120) NOT NULL`, `is_self BOOLEAN NOT NULL DEFAULT FALSE`, `created_at`, `updated_at`, `version BIGINT NOT NULL DEFAULT 1`.
* **`trip_splits`**
  * Columns: `id UUID PK`, `user_id UUID NOT NULL`, `trip_id UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE`, `transaction_id UUID REFERENCES transactions(id)`, `paid_by_participant_id UUID NOT NULL REFERENCES trip_participants(id)`, `description VARCHAR(255) NOT NULL`, `total_amount_minor BIGINT NOT NULL CHECK (total_amount_minor > 0)`, `split_shares JSONB NOT NULL` (participant ID $\rightarrow$ integer minor-unit share summing exactly to `total_amount_minor`), `split_date DATE NOT NULL`, `is_deleted BOOLEAN NOT NULL DEFAULT FALSE`, `created_at`, `updated_at`, `version BIGINT NOT NULL DEFAULT 1`.

### 6. Structured EMIs & Recurring Bills
* **`emis`**
  * Columns: `id UUID PK`, `user_id UUID NOT NULL`, `name VARCHAR(140) NOT NULL`, `liability_account_id UUID REFERENCES accounts(id)`, `funding_account_id UUID REFERENCES accounts(id)`, `contact_id UUID REFERENCES contacts(id)`, `principal_minor BIGINT NOT NULL CHECK (principal_minor > 0)`, `remaining_principal_minor BIGINT NOT NULL CHECK (remaining_principal_minor >= 0)`, `emi_amount_minor BIGINT NOT NULL CHECK (emi_amount_minor > 0)`, `total_installments INT NOT NULL CHECK (total_installments > 0)`, `paid_installments INT NOT NULL DEFAULT 0 CHECK (paid_installments >= 0)`, `next_due_date DATE`, `currency CHAR(3) NOT NULL DEFAULT 'INR'`, `status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'CLOSED', 'FORECLOSED'))`, `is_deleted BOOLEAN NOT NULL DEFAULT FALSE`, `created_at`, `updated_at`, `version BIGINT NOT NULL DEFAULT 1`.
* **`recurring_bills`**
  * Columns: `id UUID PK`, `user_id UUID NOT NULL`, `name VARCHAR(140) NOT NULL`, `funding_account_id UUID REFERENCES accounts(id)`, `expense_account_id UUID REFERENCES accounts(id)`, `jar_id UUID REFERENCES sinking_funds(id)`, `contact_id UUID REFERENCES contacts(id)`, `amount_minor BIGINT NOT NULL CHECK (amount_minor > 0)`, `cadence TEXT NOT NULL CHECK (cadence IN ('WEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY'))`, `next_due_date DATE NOT NULL`, `currency CHAR(3) NOT NULL DEFAULT 'INR'`, `is_pinned_quick_repeat BOOLEAN NOT NULL DEFAULT TRUE`, `is_active BOOLEAN NOT NULL DEFAULT TRUE`, `is_deleted BOOLEAN NOT NULL DEFAULT FALSE`, `created_at`, `updated_at`, `version BIGINT NOT NULL DEFAULT 1`.

### 7. Client-Side Encrypted Card & Account Vault
* **`vault_secrets`**
  * Columns: `id UUID PK`, `user_id UUID NOT NULL`, `account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE`, `card_type TEXT NOT NULL DEFAULT 'credit' CHECK (card_type IN ('credit', 'debit', 'bank_info'))`, `label VARCHAR(120) NOT NULL`, `ciphertext_b64 TEXT NOT NULL`, `iv_b64 TEXT NOT NULL`, `salt_b64 TEXT NOT NULL`, `kdf_iterations INT NOT NULL`, `algorithm TEXT NOT NULL DEFAULT 'AES-256-GCM'`, `is_deleted BOOLEAN NOT NULL DEFAULT FALSE`, `created_at`, `updated_at`, `version BIGINT NOT NULL DEFAULT 1`.
  * Supports all stored physical/virtual vault cards (`credit`, `debit`, `bank_info`) inside the dedicated biometric `Card Vault` sleeve (`Wallet -> Accounts -> Card Vault`). Stores strictly opaque AES-256-GCM ciphertext blobs and IV/salt metadata; encryption keys never leave the client device.

### 8. User Settings, Theme & Formatting Preferences
* **`user_settings`**
  * Columns: `user_id UUID PK REFERENCES auth.users(id) ON DELETE CASCADE`, `currency_code CHAR(3) NOT NULL DEFAULT 'INR'`, `number_format VARCHAR(16) NOT NULL DEFAULT 'en-IN'`, `theme_mode TEXT NOT NULL DEFAULT 'system' CHECK (theme_mode IN ('light', 'dark', 'system'))`, `default_privacy_mode BOOLEAN NOT NULL DEFAULT FALSE`, `biometric_lock BOOLEAN NOT NULL DEFAULT TRUE`, `clipboard_clear_seconds INT NOT NULL DEFAULT 45 CHECK (clipboard_clear_seconds BETWEEN 10 AND 300)`, `created_at`, `updated_at`, `version BIGINT NOT NULL DEFAULT 1`.
