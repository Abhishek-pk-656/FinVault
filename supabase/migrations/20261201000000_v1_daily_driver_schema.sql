-- FinVault V1 Daily-Driver Schema Expansion
-- Migration: 20261201000000_v1_daily_driver_schema.sql
-- Target: Supabase PostgreSQL 16
-- Invariants preserved: BIGINT minor units, integer basis points, RLS InitPlan isolation,
-- and 100% backward compatibility with trg_verify_transaction_balance, trg_update_account_balance,
-- post_transaction, and settle_iou.

-- ====================================================================
-- 1. Non-Destructive Alterations to Existing Core Tables
-- ====================================================================

ALTER TABLE public.accounts
    ADD COLUMN IF NOT EXISTS custom_label TEXT,
    ADD COLUMN IF NOT EXISTS bank_slug TEXT,
    ADD COLUMN IF NOT EXISTS credit_limit_minor BIGINT,
    ADD COLUMN IF NOT EXISTS statement_day SMALLINT,
    ADD COLUMN IF NOT EXISTS due_day SMALLINT,
    ADD COLUMN IF NOT EXISTS display_order INT NOT NULL DEFAULT 0;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_accounts_statement_day') THEN
        ALTER TABLE public.accounts
            ADD CONSTRAINT chk_accounts_statement_day CHECK (statement_day BETWEEN 1 AND 31);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_accounts_due_day') THEN
        ALTER TABLE public.accounts
            ADD CONSTRAINT chk_accounts_due_day CHECK (due_day BETWEEN 1 AND 31);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_accounts_credit_limit_minor') THEN
        ALTER TABLE public.accounts
            ADD CONSTRAINT chk_accounts_credit_limit_minor CHECK (credit_limit_minor IS NULL OR credit_limit_minor >= 0);
    END IF;
END $$;

ALTER TABLE public.transactions
    ADD COLUMN IF NOT EXISTS category_id UUID,
    ADD COLUMN IF NOT EXISTS contact_id UUID,
    ADD COLUMN IF NOT EXISTS trip_id UUID,
    ADD COLUMN IF NOT EXISTS jar_id UUID,
    ADD COLUMN IF NOT EXISTS emi_id UUID,
    ADD COLUMN IF NOT EXISTS is_refund BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS receipt_url TEXT,
    ADD COLUMN IF NOT EXISTS notes TEXT;

ALTER TABLE public.sinking_funds
    ADD COLUMN IF NOT EXISTS jar_type TEXT NOT NULL DEFAULT 'goal',
    ADD COLUMN IF NOT EXISTS priority_order INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS icon_name TEXT,
    ADD COLUMN IF NOT EXISTS topped_up_minor BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS spent_minor BIGINT NOT NULL DEFAULT 0;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_sinking_funds_jar_type') THEN
        ALTER TABLE public.sinking_funds
            ADD CONSTRAINT chk_sinking_funds_jar_type CHECK (jar_type IN ('goal', 'rolling'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_sinking_funds_topped_up_minor') THEN
        ALTER TABLE public.sinking_funds
            ADD CONSTRAINT chk_sinking_funds_topped_up_minor CHECK (topped_up_minor >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_sinking_funds_spent_minor') THEN
        ALTER TABLE public.sinking_funds
            ADD CONSTRAINT chk_sinking_funds_spent_minor CHECK (spent_minor >= 0);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_transactions_user_category ON public.transactions(user_id, category_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user_contact ON public.transactions(user_id, contact_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user_trip ON public.transactions(user_id, trip_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user_jar ON public.transactions(user_id, jar_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user_emi ON public.transactions(user_id, emi_id);

-- ====================================================================
-- 2. New V1 Tables
-- ====================================================================

-- 2.1 Categories (Fixed vs. Flexible Spending Nature & Doughnut Analytics)
CREATE TABLE IF NOT EXISTS public.categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('expense', 'income')),
    expense_nature TEXT NOT NULL DEFAULT 'flexible' CHECK (expense_nature IN ('fixed', 'flexible')),
    icon_name TEXT NOT NULL,
    color_token TEXT NOT NULL,
    monthly_cap_minor BIGINT CHECK (monthly_cap_minor IS NULL OR monthly_cap_minor >= 0),
    is_system BOOLEAN NOT NULL DEFAULT FALSE,
    display_order INT NOT NULL DEFAULT 0,
    version INT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 2.2 Sinking Fund Allocations (Store-Tagged Virtual Jars -> Wallet Mappings)
CREATE TABLE IF NOT EXISTS public.sinking_fund_allocations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    jar_id UUID NOT NULL REFERENCES public.sinking_funds(id) ON DELETE CASCADE,
    account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
    allocated_minor BIGINT NOT NULL DEFAULT 0 CHECK (allocated_minor >= 0),
    version INT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    CONSTRAINT uq_sinking_fund_allocations_user_jar_acc UNIQUE (user_id, jar_id, account_id)
);

-- 2.3 Credit Card Bill Reserves (Earmarked Cash for Jar-Funded Card Swipes)
CREATE TABLE IF NOT EXISTS public.card_bill_reserves (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    credit_card_account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
    source_account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
    jar_id UUID REFERENCES public.sinking_funds(id) ON DELETE SET NULL,
    reserved_minor BIGINT NOT NULL CHECK (reserved_minor >= 0),
    billing_cycle TEXT,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'settled')),
    version INT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 2.4 Unified Contacts (People & Businesses)
CREATE TABLE IF NOT EXISTS public.contacts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('person', 'business')),
    phone TEXT,
    upi_id TEXT,
    notes TEXT,
    default_category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
    version INT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 2.5 Trips / Group Buckets
CREATE TABLE IF NOT EXISTS public.trips (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'settled', 'archived')),
    linked_jar_id UUID REFERENCES public.sinking_funds(id) ON DELETE SET NULL,
    start_date DATE,
    end_date DATE,
    version INT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 2.6 Trip Participants
CREATE TABLE IF NOT EXISTS public.trip_participants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
    contact_id UUID REFERENCES public.contacts(id) ON DELETE SET NULL,
    is_self BOOLEAN NOT NULL DEFAULT FALSE,
    version INT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 2.7 Trip Splits (Exact BigInt Group Split Shares)
CREATE TABLE IF NOT EXISTS public.trip_splits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
    transaction_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
    description TEXT NOT NULL,
    total_amount_minor BIGINT NOT NULL CHECK (total_amount_minor > 0),
    payer_contact_id UUID REFERENCES public.contacts(id) ON DELETE SET NULL,
    payer_is_self BOOLEAN NOT NULL DEFAULT TRUE,
    split_method TEXT NOT NULL CHECK (split_method IN ('equal', 'exact', 'percent', 'shares')),
    splits_json JSONB NOT NULL,
    version INT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 2.8 Recurring Bills
CREATE TABLE IF NOT EXISTS public.recurring_bills (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    contact_id UUID REFERENCES public.contacts(id) ON DELETE SET NULL,
    account_id UUID REFERENCES public.accounts(id) ON DELETE SET NULL,
    category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
    amount_minor BIGINT NOT NULL CHECK (amount_minor >= 0),
    is_variable BOOLEAN NOT NULL DEFAULT FALSE,
    cadence TEXT NOT NULL CHECK (cadence IN ('monthly', 'quarterly', 'yearly')),
    due_day SMALLINT NOT NULL CHECK (due_day BETWEEN 1 AND 31),
    next_due_date DATE NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    version INT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 2.9 Structured EMIs (Integer Basis Points for Interest Rate)
CREATE TABLE IF NOT EXISTS public.emis (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    account_id UUID REFERENCES public.accounts(id) ON DELETE SET NULL,
    contact_id UUID REFERENCES public.contacts(id) ON DELETE SET NULL,
    principal_minor BIGINT NOT NULL CHECK (principal_minor > 0),
    installment_minor BIGINT NOT NULL CHECK (installment_minor > 0),
    interest_rate_bps INT NOT NULL DEFAULT 0 CHECK (interest_rate_bps >= 0),
    total_installments INT NOT NULL CHECK (total_installments > 0),
    paid_installments INT NOT NULL DEFAULT 0 CHECK (paid_installments >= 0),
    billing_day SMALLINT NOT NULL CHECK (billing_day BETWEEN 1 AND 31),
    next_due_date DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed', 'foreclosed')),
    version INT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 2.10 Client-Side AES-256-GCM Vault Secrets (Zero Plaintext Sensitive Fields)
CREATE TABLE IF NOT EXISTS public.vault_secrets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    account_id UUID REFERENCES public.accounts(id) ON DELETE SET NULL,
    card_type TEXT NOT NULL CHECK (card_type IN ('credit', 'debit', 'bank_info')),
    label TEXT NOT NULL,
    bank_slug TEXT,
    network TEXT,
    last4 TEXT,
    card_theme TEXT,
    ciphertext_b64 TEXT NOT NULL,
    iv_b64 TEXT NOT NULL,
    salt_b64 TEXT NOT NULL,
    kdf_version SMALLINT NOT NULL DEFAULT 1,
    key_version SMALLINT NOT NULL DEFAULT 1,
    version INT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 2.11 User Settings & Formatting Preferences
CREATE TABLE IF NOT EXISTS public.user_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    currency_code TEXT NOT NULL DEFAULT 'INR',
    number_format TEXT NOT NULL DEFAULT 'en-IN',
    theme_mode TEXT NOT NULL DEFAULT 'light' CHECK (theme_mode IN ('light', 'dark', 'system')),
    default_privacy_mode BOOLEAN NOT NULL DEFAULT FALSE,
    biometric_lock_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    vault_biometric_required BOOLEAN NOT NULL DEFAULT TRUE,
    bill_reminder_days SMALLINT NOT NULL DEFAULT 2,
    quick_repeat_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    version INT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    CONSTRAINT uq_user_settings_user_id UNIQUE (user_id)
);

-- ====================================================================
-- 3. B-Tree Indexes on Every New Table (User Isolation & Delta Sync)
-- ====================================================================

CREATE INDEX IF NOT EXISTS idx_categories_user ON public.categories(user_id);
CREATE INDEX IF NOT EXISTS idx_categories_user_updated ON public.categories(user_id, updated_at);

CREATE INDEX IF NOT EXISTS idx_sinking_fund_allocations_user ON public.sinking_fund_allocations(user_id);
CREATE INDEX IF NOT EXISTS idx_sinking_fund_allocations_user_updated ON public.sinking_fund_allocations(user_id, updated_at);

CREATE INDEX IF NOT EXISTS idx_card_bill_reserves_user ON public.card_bill_reserves(user_id);
CREATE INDEX IF NOT EXISTS idx_card_bill_reserves_user_updated ON public.card_bill_reserves(user_id, updated_at);

CREATE INDEX IF NOT EXISTS idx_contacts_user ON public.contacts(user_id);
CREATE INDEX IF NOT EXISTS idx_contacts_user_updated ON public.contacts(user_id, updated_at);

CREATE INDEX IF NOT EXISTS idx_trips_user ON public.trips(user_id);
CREATE INDEX IF NOT EXISTS idx_trips_user_updated ON public.trips(user_id, updated_at);

CREATE INDEX IF NOT EXISTS idx_trip_participants_user ON public.trip_participants(user_id);
CREATE INDEX IF NOT EXISTS idx_trip_participants_user_updated ON public.trip_participants(user_id, updated_at);

CREATE INDEX IF NOT EXISTS idx_trip_splits_user ON public.trip_splits(user_id);
CREATE INDEX IF NOT EXISTS idx_trip_splits_user_updated ON public.trip_splits(user_id, updated_at);

CREATE INDEX IF NOT EXISTS idx_recurring_bills_user ON public.recurring_bills(user_id);
CREATE INDEX IF NOT EXISTS idx_recurring_bills_user_updated ON public.recurring_bills(user_id, updated_at);

CREATE INDEX IF NOT EXISTS idx_emis_user ON public.emis(user_id);
CREATE INDEX IF NOT EXISTS idx_emis_user_updated ON public.emis(user_id, updated_at);

CREATE INDEX IF NOT EXISTS idx_vault_secrets_user ON public.vault_secrets(user_id);
CREATE INDEX IF NOT EXISTS idx_vault_secrets_user_updated ON public.vault_secrets(user_id, updated_at);

CREATE INDEX IF NOT EXISTS idx_user_settings_user ON public.user_settings(user_id);
CREATE INDEX IF NOT EXISTS idx_user_settings_user_updated ON public.user_settings(user_id, updated_at);

-- ====================================================================
-- 4. Row-Level Security (RLS) with InitPlan Caching
-- ====================================================================

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sinking_fund_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.card_bill_reserves ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_splits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recurring_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emis ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vault_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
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
        'user_settings'
    ]
    LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl AND policyname = tbl || '_select') THEN
            EXECUTE format(
                'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id)',
                tbl || '_select', tbl
            );
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl AND policyname = tbl || '_insert') THEN
            EXECUTE format(
                'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id)',
                tbl || '_insert', tbl
            );
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl AND policyname = tbl || '_update') THEN
            EXECUTE format(
                'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id)',
                tbl || '_update', tbl
            );
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl AND policyname = tbl || '_delete') THEN
            EXECUTE format(
                'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id)',
                tbl || '_delete', tbl
            );
        END IF;
    END LOOP;
END $$;

-- ====================================================================
-- 5. Extend New User Bootstrap Trigger (Starter Accounts + Settings + Categories)
-- ====================================================================

CREATE OR REPLACE FUNCTION handle_new_user_provisioning()
RETURNS TRIGGER AS $$
DECLARE
    v_name VARCHAR(120);
    v_avatar TEXT;
BEGIN
    -- Extract display name and avatar from Google OAuth raw metadata
    v_name := COALESCE(
        NEW.raw_user_meta_data->>'full_name',
        NEW.raw_user_meta_data->>'name',
        split_part(NEW.email, '@', 1)
    );
    v_avatar := NEW.raw_user_meta_data->>'avatar_url';

    -- Provision Profile
    INSERT INTO public.profiles (id, email, display_name, avatar_url, default_currency)
    VALUES (NEW.id, NEW.email, v_name, v_avatar, 'INR')
    ON CONFLICT (id) DO NOTHING;

    -- Provision Default Chart of Accounts (Preserved starter accounts)
    IF NOT EXISTS (SELECT 1 FROM public.accounts WHERE user_id = NEW.id) THEN
        INSERT INTO public.accounts (user_id, name, type, currency, balance_minor)
        VALUES
            (NEW.id, 'Cash Wallet', 'ASSET', 'INR', 0),
            (NEW.id, 'Primary Bank Account', 'ASSET', 'INR', 0),
            (NEW.id, 'General Expenses', 'EXPENSE', 'INR', 0),
            (NEW.id, 'Primary Income', 'INCOME', 'INR', 0),
            (NEW.id, 'Opening Balance Equity', 'EQUITY', 'INR', 0);
    END IF;

    -- Provision Default User Settings (Organic Paper Light + INR Indian Grouping)
    INSERT INTO public.user_settings (user_id, currency_code, number_format, theme_mode)
    VALUES (NEW.id, 'INR', 'en-IN', 'light')
    ON CONFLICT (user_id) DO NOTHING;

    -- Provision Core V1 System Categories (Fixed vs. Flexible)
    IF NOT EXISTS (SELECT 1 FROM public.categories WHERE user_id = NEW.id AND is_system = TRUE) THEN
        INSERT INTO public.categories (user_id, name, type, expense_nature, icon_name, color_token, is_system, display_order)
        VALUES
            (NEW.id, 'Dining', 'expense', 'flexible', 'utensils', '#D4623B', TRUE, 1),
            (NEW.id, 'Groceries', 'expense', 'flexible', 'shopping-basket', '#2E7D4F', TRUE, 2),
            (NEW.id, 'Transit', 'expense', 'flexible', 'train-front', '#DE9B28', TRUE, 3),
            (NEW.id, 'Travel', 'expense', 'flexible', 'plane', '#2B838C', TRUE, 4),
            (NEW.id, 'Bills & Utilities', 'expense', 'fixed', 'receipt', '#DE9B28', TRUE, 5),
            (NEW.id, 'Shopping', 'expense', 'flexible', 'shopping-bag', '#96526D', TRUE, 6),
            (NEW.id, 'Health', 'expense', 'flexible', 'heart-pulse', '#2B838C', TRUE, 7),
            (NEW.id, 'Rent', 'expense', 'fixed', 'home', '#2E7D4F', TRUE, 8),
            (NEW.id, 'Salary', 'income', 'flexible', 'briefcase', '#2E7D4F', TRUE, 9),
            (NEW.id, 'Freelance', 'income', 'flexible', 'laptop', '#2B838C', TRUE, 10),
            (NEW.id, 'Other', 'expense', 'flexible', 'circle-dot', '#5B655D', TRUE, 11);
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;
