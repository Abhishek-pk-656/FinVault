/**
 * FinVault Shared Database Types & Canonical TypeScript Interfaces
 *
 * Invariant: All monetary amounts are stored as BIGINT minor units (paise/cents).
 * Interest rates use integer basis points (`interest_rate_bps`).
 * No floating point currency numbers are permitted.
 *
 * Architecture alignment:
 * - PostgreSQL 16 (Supabase cloud migration with RLS & double-entry triggers)
 * - SQLite 3.35+ (client offline-first local storage & sync queue outbox)
 * - @supabase/supabase-js typed Database generic
 */

// ============================================================================
// 1. Core Enums & Union Types
// ============================================================================

export type AccountType = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'INCOME' | 'EXPENSE';
export type JournalDirection = 'DEBIT' | 'CREDIT';
export type EntryDirection = JournalDirection; // Backwards-compatible alias

export type IOUDirection = 'LENT' | 'BORROWED';
export type IOUStatus = 'OPEN' | 'PARTIAL' | 'SETTLED' | 'WRITTEN_OFF';

export type SyncOperation = 'INSERT' | 'UPDATE' | 'DELETE';
export type SyncStatus = 'PENDING' | 'IN_FLIGHT' | 'PROCESSING' | 'FAILED' | 'APPLIED' | 'SYNCED';

export type AuditAction = 'INSERT' | 'UPDATE' | 'DELETE' | 'RECONCILE' | 'SETTLE';

// V1 Domain Unions
export type JarType = 'goal' | 'rolling';
export type CategoryType = 'expense' | 'income';
export type ExpenseNature = 'fixed' | 'flexible';
export type CardBillReserveStatus = 'active' | 'settled';
export type ContactType = 'person' | 'business';
export type TripStatus = 'active' | 'settled' | 'archived';
export type TripSplitMethod = 'equal' | 'exact' | 'percent' | 'shares';
export type BillCadence = 'monthly' | 'quarterly' | 'yearly';
export type EmiStatus = 'active' | 'closed' | 'foreclosed';
export type VaultCardType = 'credit' | 'debit' | 'bank_info';
export type ThemeMode = 'light' | 'dark' | 'system';

// ============================================================================
// 2. Strict Domain Model Interfaces (Native `bigint` Minor Units)
// ============================================================================

export interface Account {
  id: string;
  user_id: string;
  name: string;
  type: AccountType;
  currency: string;
  balance_minor: bigint;
  is_archived: boolean;
  custom_label?: string | null;
  bank_slug?: string | null;
  credit_limit_minor?: bigint | null;
  statement_day?: number | null;
  due_day?: number | null;
  display_order?: number;
  created_at: string;
  updated_at: string;
  version: bigint;
}

export interface Transaction {
  id: string;
  user_id: string;
  idempotency_key: string;
  transaction_date: string;
  description: string;
  notes?: string | null;
  category_id?: string | null;
  contact_id?: string | null;
  trip_id?: string | null;
  jar_id?: string | null;
  emi_id?: string | null;
  is_refund?: boolean;
  receipt_url?: string | null;
  is_reconciled: boolean;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
  version: bigint;
}

export interface JournalEntry {
  id: string;
  user_id: string;
  transaction_id: string;
  account_id: string;
  amount_minor: bigint;
  direction: JournalDirection;
  created_at: string;
}

export interface IOURecord {
  id: string;
  user_id: string;
  counterparty_name: string;
  counterparty_contact?: string | null;
  direction: IOUDirection;
  principal_minor: bigint;
  remaining_balance_minor: bigint;
  currency: string;
  status: IOUStatus;
  due_date?: string | null;
  notes?: string | null;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
  version: bigint;
}

export interface SinkingFund {
  id: string;
  user_id: string;
  name: string;
  target_amount_minor: bigint;
  allocated_amount_minor: bigint;
  target_date?: string | null;
  currency: string;
  is_completed: boolean;
  jar_type?: JarType;
  priority_order?: number;
  icon_name?: string | null;
  topped_up_minor?: bigint;
  spent_minor?: bigint;
  created_at: string;
  updated_at: string;
  version: bigint;
}

export interface Category {
  id: string;
  user_id: string;
  name: string;
  type: CategoryType;
  expense_nature: ExpenseNature;
  icon_name: string;
  color_token: string;
  monthly_cap_minor?: bigint | null;
  is_system: boolean;
  display_order: number;
  version: bigint;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface SinkingFundAllocation {
  id: string;
  user_id: string;
  jar_id: string;
  account_id: string;
  allocated_minor: bigint;
  version: bigint;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface CardBillReserve {
  id: string;
  user_id: string;
  credit_card_account_id: string;
  source_account_id: string;
  jar_id?: string | null;
  reserved_minor: bigint;
  billing_cycle?: string | null;
  status: CardBillReserveStatus;
  version: bigint;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface Contact {
  id: string;
  user_id: string;
  name: string;
  type: ContactType;
  phone?: string | null;
  upi_id?: string | null;
  notes?: string | null;
  default_category_id?: string | null;
  version: bigint;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface Trip {
  id: string;
  user_id: string;
  name: string;
  status: TripStatus;
  linked_jar_id?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  version: bigint;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface TripParticipant {
  id: string;
  user_id: string;
  trip_id: string;
  contact_id?: string | null;
  is_self: boolean;
  version: bigint;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface TripSplitShareEntry {
  participant_id: string;
  amount_minor: string; // String-buffered BigInt minor units for JSONB parity
  weight?: string;
}

export interface TripSplit {
  id: string;
  user_id: string;
  trip_id: string;
  transaction_id?: string | null;
  description: string;
  total_amount_minor: bigint;
  payer_contact_id?: string | null;
  payer_is_self: boolean;
  split_method: TripSplitMethod;
  splits_json: TripSplitShareEntry[];
  version: bigint;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface RecurringBill {
  id: string;
  user_id: string;
  title: string;
  contact_id?: string | null;
  account_id?: string | null;
  category_id?: string | null;
  amount_minor: bigint;
  is_variable: boolean;
  cadence: BillCadence;
  due_day: number;
  next_due_date: string;
  is_active: boolean;
  version: bigint;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface Emi {
  id: string;
  user_id: string;
  title: string;
  account_id?: string | null;
  contact_id?: string | null;
  principal_minor: bigint;
  installment_minor: bigint;
  interest_rate_bps: number;
  total_installments: number;
  paid_installments: number;
  billing_day: number;
  next_due_date: string;
  status: EmiStatus;
  version: bigint;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface VaultSecret {
  id: string;
  user_id: string;
  account_id?: string | null;
  card_type: VaultCardType;
  label: string;
  bank_slug?: string | null;
  network?: string | null;
  last4?: string | null;
  card_theme?: string | null;
  ciphertext_b64: string;
  iv_b64: string;
  salt_b64: string;
  kdf_version: number;
  key_version: number;
  version: bigint;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface QuickRepeatEntry {
  id: string;
  label: string;
  kind: 'bill' | 'emi' | 'preset';
  amount_minor?: string;
}

export interface UserSettings {
  id: string;
  user_id: string;
  currency_code: string;
  number_format: string;
  theme_mode: ThemeMode;
  default_privacy_mode: boolean;
  biometric_lock_enabled: boolean;
  vault_biometric_required: boolean;
  bill_reminder_days: number;
  quick_repeat_json: QuickRepeatEntry[];
  version: bigint;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface AuditLog {
  id: string;
  user_id: string;
  entity_type: string;
  entity_id: string;
  action: AuditAction | string;
  old_state?: Record<string, unknown> | null;
  new_state?: Record<string, unknown> | null;
  client_timestamp?: string | null;
  created_at: string;
  // Alternative aliases for PostgREST & sync engine flexibility
  table_name?: string;
  record_id?: string;
  old_data?: Record<string, unknown> | null;
  new_data?: Record<string, unknown> | null;
}

export interface SyncQueueItem {
  id: string;
  table_name: string;
  record_id: string;
  operation: SyncOperation;
  payload: string;
  status: SyncStatus;
  retry_count: number;
  created_at: string;
  // Parity alias columns for test harness & oracle compatibility
  entity_type?: string | null;
  entity_id?: string | null;
  timestamp?: string | null;
}

// Backwards-compatible alias for sync-engine
export type SyncMutation = SyncQueueItem;

// ============================================================================
// 3. Lossless String-Buffered BigInt RSC Serialization Helpers
// ============================================================================

export type StringBufferedBigInt<T> = {
  [K in keyof T]: T[K] extends bigint
    ? string
    : T[K] extends bigint | null | undefined
      ? string | null | undefined
      : T[K] extends bigint | undefined
        ? string | undefined
        : T[K];
};

export function parseBigIntMinor(value: bigint | number | string | null | undefined, fallback: bigint = 0n): bigint {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') {
    if (!Number.isInteger(value)) {
      throw new Error(`Floating-point monetary amounts are prohibited: ${value}`);
    }
    if (!Number.isSafeInteger(value)) {
      throw new Error(`Unsafe integer monetary amount must be passed as string or bigint: ${value}`);
    }
    return BigInt(value);
  }
  const trimmed = value.trim();
  if (!/^-?\d+$/.test(trimmed)) {
    throw new Error(`Invalid integer minor unit string: "${value}"`);
  }
  return BigInt(trimmed);
}

export function serializeBigIntRecord<T extends Record<string, unknown>>(record: T): StringBufferedBigInt<T> {
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(record)) {
    if (typeof val === 'bigint') {
      out[key] = val.toString();
    } else if (Array.isArray(val)) {
      out[key] = val.map((item) =>
        typeof item === 'bigint'
          ? item.toString()
          : item && typeof item === 'object'
            ? serializeBigIntRecord(item as Record<string, unknown>)
            : item
      );
    } else if (val && typeof val === 'object') {
      out[key] = serializeBigIntRecord(val as Record<string, unknown>);
    } else {
      out[key] = val;
    }
  }
  return out as StringBufferedBigInt<T>;
}

export function deserializeBigIntFields<T extends Record<string, unknown>>(
  dto: Record<string, unknown>,
  bigintKeys: ReadonlyArray<keyof T>,
  nullableKeys: ReadonlyArray<keyof T> = []
): T {
  const out: Record<string, unknown> = { ...dto };
  const nullableSet = new Set<string>(nullableKeys as readonly string[]);
  for (const key of bigintKeys) {
    const k = String(key);
    const raw = dto[k];
    if (raw === null || raw === undefined) {
      if (nullableSet.has(k)) {
        out[k] = raw === undefined ? undefined : null;
      } else {
        out[k] = 0n;
      }
      continue;
    }
    out[k] = parseBigIntMinor(raw as bigint | number | string);
  }
  return out as T;
}

export type SerializedV1Account = StringBufferedBigInt<Account>;
export type SerializedV1Transaction = StringBufferedBigInt<Transaction>;
export type SerializedSinkingFund = StringBufferedBigInt<SinkingFund>;
export type SerializedCategory = StringBufferedBigInt<Category>;
export type SerializedSinkingFundAllocation = StringBufferedBigInt<SinkingFundAllocation>;
export type SerializedCardBillReserve = StringBufferedBigInt<CardBillReserve>;
export type SerializedTripSplit = StringBufferedBigInt<TripSplit>;
export type SerializedRecurringBill = StringBufferedBigInt<RecurringBill>;
export type SerializedEmi = StringBufferedBigInt<Emi>;
export type SerializedVaultSecret = StringBufferedBigInt<VaultSecret>;
export type SerializedUserSettings = StringBufferedBigInt<UserSettings>;

// ============================================================================
// 4. Mutation Payloads & DTOs
// ============================================================================

export interface CreateAccountDTO {
  name: string;
  type: AccountType;
  currency?: string;
  balance_minor?: bigint;
  custom_label?: string | null;
  bank_slug?: string | null;
  credit_limit_minor?: bigint | null;
  statement_day?: number | null;
  due_day?: number | null;
  display_order?: number;
}

export interface CreateJournalEntryDTO {
  account_id: string;
  amount_minor: bigint;
  direction: JournalDirection;
}
export type NewJournalEntryPayload = CreateJournalEntryDTO; // Backwards-compatible alias

export interface CreateTransactionDTO {
  idempotency_key: string;
  transaction_date: string;
  description: string;
  notes?: string | null;
  category_id?: string | null;
  contact_id?: string | null;
  trip_id?: string | null;
  jar_id?: string | null;
  emi_id?: string | null;
  is_refund?: boolean;
  receipt_url?: string | null;
  entries: CreateJournalEntryDTO[];
}
export type NewTransactionPayload = CreateTransactionDTO; // Backwards-compatible alias

export interface CreateIOUDTO {
  counterparty_name: string;
  counterparty_contact?: string | null;
  direction: IOUDirection;
  principal_minor: bigint;
  currency?: string;
  due_date?: string | null;
  notes?: string | null;
}
export type NewIOUPayload = CreateIOUDTO; // Backwards-compatible alias

export interface SettleIOUDTO {
  iou_id: string;
  amount_minor: bigint;
  account_id: string;
  settlement_date?: string;
  notes?: string | null;
}

export interface CreateSinkingFundDTO {
  name: string;
  target_amount_minor: bigint;
  allocated_amount_minor?: bigint;
  target_date?: string | null;
  currency?: string;
  jar_type?: JarType;
  priority_order?: number;
  icon_name?: string | null;
}

export interface SyncMutationDTO {
  id?: string;
  table_name: string;
  record_id: string;
  operation: SyncOperation;
  payload: string;
  status?: SyncStatus;
  retry_count?: number;
  created_at?: string;
  entity_type?: string | null;
  entity_id?: string | null;
  timestamp?: string | null;
}

// ============================================================================
// 5. Auth & User Profile Domain Models
// ============================================================================

export interface UserProfile {
  id: string; // Foreign key matching auth.users(id)
  email: string;
  display_name: string | null;
  avatar_url: string | null;
  default_currency: string;
  created_at: string;
  updated_at: string;
  version: bigint;
}

export interface AuthUserSession {
  userId: string;
  email: string;
  role: 'authenticated' | 'anon';
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  profile?: UserProfile | null;
}

export type AuthStatus =
  | 'INITIALIZING'
  | 'UNAUTHENTICATED'
  | 'AUTHENTICATING'
  | 'AUTHENTICATED_ONLINE'
  | 'AUTHENTICATED_OFFLINE';

// ============================================================================
// 6. Supabase Database Generic Type Definition (@supabase/supabase-js)
// ============================================================================

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      accounts: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          type: AccountType;
          currency: string;
          balance_minor: number;
          is_archived: boolean;
          custom_label: string | null;
          bank_slug: string | null;
          credit_limit_minor: number | null;
          statement_day: number | null;
          due_day: number | null;
          display_order: number;
          created_at: string;
          updated_at: string;
          version: number;
        };
        Insert: {
          id?: string;
          user_id?: string;
          name: string;
          type: AccountType;
          currency?: string;
          balance_minor?: number | bigint;
          is_archived?: boolean;
          custom_label?: string | null;
          bank_slug?: string | null;
          credit_limit_minor?: number | bigint | null;
          statement_day?: number | null;
          due_day?: number | null;
          display_order?: number;
          created_at?: string;
          updated_at?: string;
          version?: number | bigint;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          type?: AccountType;
          currency?: string;
          balance_minor?: number | bigint;
          is_archived?: boolean;
          custom_label?: string | null;
          bank_slug?: string | null;
          credit_limit_minor?: number | bigint | null;
          statement_day?: number | null;
          due_day?: number | null;
          display_order?: number;
          created_at?: string;
          updated_at?: string;
          version?: number | bigint;
        };
        Relationships: [
          {
            foreignKeyName: 'accounts_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          }
        ];
      };
      transactions: {
        Row: {
          id: string;
          user_id: string;
          idempotency_key: string;
          transaction_date: string;
          description: string;
          notes: string | null;
          category_id: string | null;
          contact_id: string | null;
          trip_id: string | null;
          jar_id: string | null;
          emi_id: string | null;
          is_refund: boolean;
          receipt_url: string | null;
          is_reconciled: boolean;
          is_deleted: boolean;
          created_at: string;
          updated_at: string;
          version: number;
        };
        Insert: {
          id?: string;
          user_id?: string;
          idempotency_key: string;
          transaction_date: string;
          description: string;
          notes?: string | null;
          category_id?: string | null;
          contact_id?: string | null;
          trip_id?: string | null;
          jar_id?: string | null;
          emi_id?: string | null;
          is_refund?: boolean;
          receipt_url?: string | null;
          is_reconciled?: boolean;
          is_deleted?: boolean;
          created_at?: string;
          updated_at?: string;
          version?: number | bigint;
        };
        Update: {
          id?: string;
          user_id?: string;
          idempotency_key?: string;
          transaction_date?: string;
          description?: string;
          notes?: string | null;
          category_id?: string | null;
          contact_id?: string | null;
          trip_id?: string | null;
          jar_id?: string | null;
          emi_id?: string | null;
          is_refund?: boolean;
          receipt_url?: string | null;
          is_reconciled?: boolean;
          is_deleted?: boolean;
          created_at?: string;
          updated_at?: string;
          version?: number | bigint;
        };
        Relationships: [
          {
            foreignKeyName: 'transactions_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          }
        ];
      };
      journal_entries: {
        Row: {
          id: string;
          user_id: string;
          transaction_id: string;
          account_id: string;
          amount_minor: number;
          direction: JournalDirection;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          transaction_id: string;
          account_id: string;
          amount_minor: number | bigint;
          direction: JournalDirection;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          transaction_id?: string;
          account_id?: string;
          amount_minor?: number | bigint;
          direction?: JournalDirection;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'journal_entries_account_id_fkey';
            columns: ['account_id'];
            isOneToOne: false;
            referencedRelation: 'accounts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'journal_entries_transaction_id_fkey';
            columns: ['transaction_id'];
            isOneToOne: false;
            referencedRelation: 'transactions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'journal_entries_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          }
        ];
      };
      iou_records: {
        Row: {
          id: string;
          user_id: string;
          counterparty_name: string;
          counterparty_contact: string | null;
          direction: IOUDirection;
          principal_minor: number;
          remaining_balance_minor: number;
          currency: string;
          status: IOUStatus;
          due_date: string | null;
          notes: string | null;
          is_deleted: boolean;
          created_at: string;
          updated_at: string;
          version: number;
        };
        Insert: {
          id?: string;
          user_id?: string;
          counterparty_name: string;
          counterparty_contact?: string | null;
          direction: IOUDirection;
          principal_minor: number | bigint;
          remaining_balance_minor?: number | bigint;
          currency?: string;
          status?: IOUStatus;
          due_date?: string | null;
          notes?: string | null;
          is_deleted?: boolean;
          created_at?: string;
          updated_at?: string;
          version?: number | bigint;
        };
        Update: {
          id?: string;
          user_id?: string;
          counterparty_name?: string;
          counterparty_contact?: string | null;
          direction?: IOUDirection;
          principal_minor?: number | bigint;
          remaining_balance_minor?: number | bigint;
          currency?: string;
          status?: IOUStatus;
          due_date?: string | null;
          notes?: string | null;
          is_deleted?: boolean;
          created_at?: string;
          updated_at?: string;
          version?: number | bigint;
        };
        Relationships: [
          {
            foreignKeyName: 'iou_records_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          }
        ];
      };
      sinking_funds: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          target_amount_minor: number;
          allocated_amount_minor: number;
          target_date: string | null;
          currency: string;
          is_completed: boolean;
          jar_type: JarType;
          priority_order: number;
          icon_name: string | null;
          topped_up_minor: number;
          spent_minor: number;
          created_at: string;
          updated_at: string;
          version: number;
        };
        Insert: {
          id?: string;
          user_id?: string;
          name: string;
          target_amount_minor: number | bigint;
          allocated_amount_minor?: number | bigint;
          target_date?: string | null;
          currency?: string;
          is_completed?: boolean;
          jar_type?: JarType;
          priority_order?: number;
          icon_name?: string | null;
          topped_up_minor?: number | bigint;
          spent_minor?: number | bigint;
          created_at?: string;
          updated_at?: string;
          version?: number | bigint;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          target_amount_minor?: number | bigint;
          allocated_amount_minor?: number | bigint;
          target_date?: string | null;
          currency?: string;
          is_completed?: boolean;
          jar_type?: JarType;
          priority_order?: number;
          icon_name?: string | null;
          topped_up_minor?: number | bigint;
          spent_minor?: number | bigint;
          created_at?: string;
          updated_at?: string;
          version?: number | bigint;
        };
        Relationships: [
          {
            foreignKeyName: 'sinking_funds_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          }
        ];
      };
      categories: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          type: CategoryType;
          expense_nature: ExpenseNature;
          icon_name: string;
          color_token: string;
          monthly_cap_minor: number | null;
          is_system: boolean;
          display_order: number;
          version: number;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          name: string;
          type: CategoryType;
          expense_nature?: ExpenseNature;
          icon_name: string;
          color_token: string;
          monthly_cap_minor?: number | bigint | null;
          is_system?: boolean;
          display_order?: number;
          version?: number | bigint;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          type?: CategoryType;
          expense_nature?: ExpenseNature;
          icon_name?: string;
          color_token?: string;
          monthly_cap_minor?: number | bigint | null;
          is_system?: boolean;
          display_order?: number;
          version?: number | bigint;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'categories_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          }
        ];
      };
      sinking_fund_allocations: {
        Row: {
          id: string;
          user_id: string;
          jar_id: string;
          account_id: string;
          allocated_minor: number;
          version: number;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          jar_id: string;
          account_id: string;
          allocated_minor?: number | bigint;
          version?: number | bigint;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          jar_id?: string;
          account_id?: string;
          allocated_minor?: number | bigint;
          version?: number | bigint;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'sinking_fund_allocations_jar_id_fkey';
            columns: ['jar_id'];
            isOneToOne: false;
            referencedRelation: 'sinking_funds';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sinking_fund_allocations_account_id_fkey';
            columns: ['account_id'];
            isOneToOne: false;
            referencedRelation: 'accounts';
            referencedColumns: ['id'];
          }
        ];
      };
      card_bill_reserves: {
        Row: {
          id: string;
          user_id: string;
          credit_card_account_id: string;
          source_account_id: string;
          jar_id: string | null;
          reserved_minor: number;
          billing_cycle: string | null;
          status: CardBillReserveStatus;
          version: number;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          credit_card_account_id: string;
          source_account_id: string;
          jar_id?: string | null;
          reserved_minor: number | bigint;
          billing_cycle?: string | null;
          status?: CardBillReserveStatus;
          version?: number | bigint;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          credit_card_account_id?: string;
          source_account_id?: string;
          jar_id?: string | null;
          reserved_minor?: number | bigint;
          billing_cycle?: string | null;
          status?: CardBillReserveStatus;
          version?: number | bigint;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      contacts: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          type: ContactType;
          phone: string | null;
          upi_id: string | null;
          notes: string | null;
          default_category_id: string | null;
          version: number;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          name: string;
          type: ContactType;
          phone?: string | null;
          upi_id?: string | null;
          notes?: string | null;
          default_category_id?: string | null;
          version?: number | bigint;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          type?: ContactType;
          phone?: string | null;
          upi_id?: string | null;
          notes?: string | null;
          default_category_id?: string | null;
          version?: number | bigint;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      trips: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          status: TripStatus;
          linked_jar_id: string | null;
          start_date: string | null;
          end_date: string | null;
          version: number;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          name: string;
          status?: TripStatus;
          linked_jar_id?: string | null;
          start_date?: string | null;
          end_date?: string | null;
          version?: number | bigint;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          status?: TripStatus;
          linked_jar_id?: string | null;
          start_date?: string | null;
          end_date?: string | null;
          version?: number | bigint;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      trip_participants: {
        Row: {
          id: string;
          user_id: string;
          trip_id: string;
          contact_id: string | null;
          is_self: boolean;
          version: number;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          trip_id: string;
          contact_id?: string | null;
          is_self?: boolean;
          version?: number | bigint;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          trip_id?: string;
          contact_id?: string | null;
          is_self?: boolean;
          version?: number | bigint;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      trip_splits: {
        Row: {
          id: string;
          user_id: string;
          trip_id: string;
          transaction_id: string | null;
          description: string;
          total_amount_minor: number;
          payer_contact_id: string | null;
          payer_is_self: boolean;
          split_method: TripSplitMethod;
          splits_json: Json;
          version: number;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          trip_id: string;
          transaction_id?: string | null;
          description: string;
          total_amount_minor: number | bigint;
          payer_contact_id?: string | null;
          payer_is_self?: boolean;
          split_method: TripSplitMethod;
          splits_json: Json;
          version?: number | bigint;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          trip_id?: string;
          transaction_id?: string | null;
          description?: string;
          total_amount_minor?: number | bigint;
          payer_contact_id?: string | null;
          payer_is_self?: boolean;
          split_method?: TripSplitMethod;
          splits_json?: Json;
          version?: number | bigint;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      recurring_bills: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          contact_id: string | null;
          account_id: string | null;
          category_id: string | null;
          amount_minor: number;
          is_variable: boolean;
          cadence: BillCadence;
          due_day: number;
          next_due_date: string;
          is_active: boolean;
          version: number;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          title: string;
          contact_id?: string | null;
          account_id?: string | null;
          category_id?: string | null;
          amount_minor: number | bigint;
          is_variable?: boolean;
          cadence: BillCadence;
          due_day: number;
          next_due_date: string;
          is_active?: boolean;
          version?: number | bigint;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          title?: string;
          contact_id?: string | null;
          account_id?: string | null;
          category_id?: string | null;
          amount_minor?: number | bigint;
          is_variable?: boolean;
          cadence?: BillCadence;
          due_day?: number;
          next_due_date?: string;
          is_active?: boolean;
          version?: number | bigint;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      emis: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          account_id: string | null;
          contact_id: string | null;
          principal_minor: number;
          installment_minor: number;
          interest_rate_bps: number;
          total_installments: number;
          paid_installments: number;
          billing_day: number;
          next_due_date: string;
          status: EmiStatus;
          version: number;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          title: string;
          account_id?: string | null;
          contact_id?: string | null;
          principal_minor: number | bigint;
          installment_minor: number | bigint;
          interest_rate_bps?: number;
          total_installments: number;
          paid_installments?: number;
          billing_day: number;
          next_due_date: string;
          status?: EmiStatus;
          version?: number | bigint;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          title?: string;
          account_id?: string | null;
          contact_id?: string | null;
          principal_minor?: number | bigint;
          installment_minor?: number | bigint;
          interest_rate_bps?: number;
          total_installments?: number;
          paid_installments?: number;
          billing_day?: number;
          next_due_date?: string;
          status?: EmiStatus;
          version?: number | bigint;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      vault_secrets: {
        Row: {
          id: string;
          user_id: string;
          account_id: string | null;
          card_type: VaultCardType;
          label: string;
          bank_slug: string | null;
          network: string | null;
          last4: string | null;
          card_theme: string | null;
          ciphertext_b64: string;
          iv_b64: string;
          salt_b64: string;
          kdf_version: number;
          key_version: number;
          version: number;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          account_id?: string | null;
          card_type: VaultCardType;
          label: string;
          bank_slug?: string | null;
          network?: string | null;
          last4?: string | null;
          card_theme?: string | null;
          ciphertext_b64: string;
          iv_b64: string;
          salt_b64: string;
          kdf_version?: number;
          key_version?: number;
          version?: number | bigint;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          account_id?: string | null;
          card_type?: VaultCardType;
          label?: string;
          bank_slug?: string | null;
          network?: string | null;
          last4?: string | null;
          card_theme?: string | null;
          ciphertext_b64?: string;
          iv_b64?: string;
          salt_b64?: string;
          kdf_version?: number;
          key_version?: number;
          version?: number | bigint;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      user_settings: {
        Row: {
          id: string;
          user_id: string;
          currency_code: string;
          number_format: string;
          theme_mode: ThemeMode;
          default_privacy_mode: boolean;
          biometric_lock_enabled: boolean;
          vault_biometric_required: boolean;
          bill_reminder_days: number;
          quick_repeat_json: Json;
          version: number;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          currency_code?: string;
          number_format?: string;
          theme_mode?: ThemeMode;
          default_privacy_mode?: boolean;
          biometric_lock_enabled?: boolean;
          vault_biometric_required?: boolean;
          bill_reminder_days?: number;
          quick_repeat_json?: Json;
          version?: number | bigint;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          currency_code?: string;
          number_format?: string;
          theme_mode?: ThemeMode;
          default_privacy_mode?: boolean;
          biometric_lock_enabled?: boolean;
          vault_biometric_required?: boolean;
          bill_reminder_days?: number;
          quick_repeat_json?: Json;
          version?: number | bigint;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: string;
          user_id: string;
          entity_type: string;
          entity_id: string;
          action: AuditAction;
          old_state: Json | null;
          new_state: Json | null;
          client_timestamp: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          entity_type: string;
          entity_id: string;
          action: AuditAction;
          old_state?: Json | null;
          new_state?: Json | null;
          client_timestamp?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          entity_type?: string;
          entity_id?: string;
          action?: AuditAction;
          old_state?: Json | null;
          new_state?: Json | null;
          client_timestamp?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'audit_logs_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          }
        ];
      };
      profiles: {
        Row: {
          id: string;
          email: string;
          display_name: string | null;
          avatar_url: string | null;
          default_currency: string;
          created_at: string;
          updated_at: string;
          version: number;
        };
        Insert: {
          id: string;
          email: string;
          display_name?: string | null;
          avatar_url?: string | null;
          default_currency?: string;
          created_at?: string;
          updated_at?: string;
          version?: number;
        };
        Update: {
          id?: string;
          email?: string;
          display_name?: string | null;
          avatar_url?: string | null;
          default_currency?: string;
          created_at?: string;
          updated_at?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'profiles_id_fkey';
            columns: ['id'];
            isOneToOne: true;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          }
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      post_transaction: {
        Args: {
          p_user_id?: string | null;
          p_idempotency_key: string;
          p_transaction_date?: string;
          p_date?: string;
          p_description?: string;
          p_notes?: string | null;
          p_entries: Json;
        };
        Returns: string;
      };
      settle_iou: {
        Args: {
          p_iou_id: string;
          p_settlement_amount_minor: number | bigint;
          p_account_id: string;
          p_notes?: string | null;
        };
        Returns: Json;
      };
    };
    Enums: {
      account_type: AccountType;
      entry_direction: JournalDirection;
      iou_direction: IOUDirection;
      iou_status: IOUStatus;
      audit_action: AuditAction;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}

// ============================================================================
// 7. Utility Type Helpers
// ============================================================================

export type Tables<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Row'];
export type TablesInsert<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Insert'];
export type TablesUpdate<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Update'];
export type Enums<T extends keyof Database['public']['Enums']> =
  Database['public']['Enums'][T];
