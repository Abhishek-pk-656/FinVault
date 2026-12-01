/**
 * V1 Syncable Table Registry
 * Centralizes column metadata, SQLite column adapters, zero-float validation,
 * and deleted_at tombstoning across all 11 new V1 tables.
 */

export type V1SyncTableName =
  | 'categories'
  | 'sinking_fund_allocations'
  | 'card_bill_reserves'
  | 'contacts'
  | 'trips'
  | 'trip_participants'
  | 'trip_splits'
  | 'recurring_bills'
  | 'emis'
  | 'vault_secrets'
  | 'user_settings';

export interface SyncTableConfig {
  tableName: V1SyncTableName;
  columns: readonly string[];
  requiredShapeKeys: readonly string[];
  bigintColumns: ReadonlySet<string>;
  nullableBigintColumns: ReadonlySet<string>;
  booleanColumns: ReadonlySet<string>;
  integerColumns: ReadonlySet<string>;
  jsonColumns: ReadonlySet<string>;
}

const COMMON_META_COLUMNS = ['id', 'user_id', 'version', 'created_at', 'updated_at', 'deleted_at'] as const;

export const V1_SYNC_TABLES: readonly SyncTableConfig[] = [
  {
    tableName: 'categories',
    columns: [
      ...COMMON_META_COLUMNS,
      'name',
      'type',
      'expense_nature',
      'icon_name',
      'color_token',
      'monthly_cap_minor',
      'is_system',
      'display_order',
    ],
    requiredShapeKeys: ['name', 'type', 'icon_name', 'color_token'],
    bigintColumns: new Set(['version']),
    nullableBigintColumns: new Set(['monthly_cap_minor']),
    booleanColumns: new Set(['is_system']),
    integerColumns: new Set(['display_order']),
    jsonColumns: new Set(),
  },
  {
    tableName: 'contacts',
    columns: [...COMMON_META_COLUMNS, 'name', 'type', 'phone', 'upi_id', 'notes', 'default_category_id'],
    requiredShapeKeys: ['name', 'type'],
    bigintColumns: new Set(['version']),
    nullableBigintColumns: new Set(),
    booleanColumns: new Set(),
    integerColumns: new Set(),
    jsonColumns: new Set(),
  },
  {
    tableName: 'sinking_fund_allocations',
    columns: [...COMMON_META_COLUMNS, 'jar_id', 'account_id', 'allocated_minor'],
    requiredShapeKeys: ['jar_id', 'account_id', 'allocated_minor'],
    bigintColumns: new Set(['version', 'allocated_minor']),
    nullableBigintColumns: new Set(),
    booleanColumns: new Set(),
    integerColumns: new Set(),
    jsonColumns: new Set(),
  },
  {
    tableName: 'card_bill_reserves',
    columns: [
      ...COMMON_META_COLUMNS,
      'credit_card_account_id',
      'source_account_id',
      'jar_id',
      'reserved_minor',
      'billing_cycle',
      'status',
    ],
    requiredShapeKeys: ['credit_card_account_id', 'source_account_id', 'reserved_minor'],
    bigintColumns: new Set(['version', 'reserved_minor']),
    nullableBigintColumns: new Set(),
    booleanColumns: new Set(),
    integerColumns: new Set(),
    jsonColumns: new Set(),
  },
  {
    tableName: 'trips',
    columns: [...COMMON_META_COLUMNS, 'name', 'status', 'linked_jar_id', 'start_date', 'end_date'],
    requiredShapeKeys: ['name', 'status'],
    bigintColumns: new Set(['version']),
    nullableBigintColumns: new Set(),
    booleanColumns: new Set(),
    integerColumns: new Set(),
    jsonColumns: new Set(),
  },
  {
    tableName: 'trip_participants',
    columns: [...COMMON_META_COLUMNS, 'trip_id', 'contact_id', 'is_self'],
    requiredShapeKeys: ['trip_id'],
    bigintColumns: new Set(['version']),
    nullableBigintColumns: new Set(),
    booleanColumns: new Set(['is_self']),
    integerColumns: new Set(),
    jsonColumns: new Set(),
  },
  {
    tableName: 'trip_splits',
    columns: [
      ...COMMON_META_COLUMNS,
      'trip_id',
      'transaction_id',
      'description',
      'total_amount_minor',
      'payer_contact_id',
      'payer_is_self',
      'split_method',
      'splits_json',
    ],
    requiredShapeKeys: ['trip_id', 'total_amount_minor', 'split_method'],
    bigintColumns: new Set(['version', 'total_amount_minor']),
    nullableBigintColumns: new Set(),
    booleanColumns: new Set(['payer_is_self']),
    integerColumns: new Set(),
    jsonColumns: new Set(['splits_json']),
  },
  {
    tableName: 'recurring_bills',
    columns: [
      ...COMMON_META_COLUMNS,
      'title',
      'contact_id',
      'account_id',
      'category_id',
      'amount_minor',
      'is_variable',
      'cadence',
      'due_day',
      'next_due_date',
      'is_active',
    ],
    requiredShapeKeys: ['title', 'cadence', 'due_day', 'next_due_date'],
    bigintColumns: new Set(['version', 'amount_minor']),
    nullableBigintColumns: new Set(),
    booleanColumns: new Set(['is_variable', 'is_active']),
    integerColumns: new Set(['due_day']),
    jsonColumns: new Set(),
  },
  {
    tableName: 'emis',
    columns: [
      ...COMMON_META_COLUMNS,
      'title',
      'account_id',
      'contact_id',
      'principal_minor',
      'installment_minor',
      'interest_rate_bps',
      'total_installments',
      'paid_installments',
      'billing_day',
      'next_due_date',
      'status',
    ],
    requiredShapeKeys: ['title', 'principal_minor', 'installment_minor'],
    bigintColumns: new Set(['version', 'principal_minor', 'installment_minor']),
    nullableBigintColumns: new Set(),
    booleanColumns: new Set(),
    integerColumns: new Set(['interest_rate_bps', 'total_installments', 'paid_installments', 'billing_day']),
    jsonColumns: new Set(),
  },
  {
    tableName: 'vault_secrets',
    columns: [
      ...COMMON_META_COLUMNS,
      'account_id',
      'card_type',
      'label',
      'bank_slug',
      'network',
      'last4',
      'card_theme',
      'ciphertext_b64',
      'iv_b64',
      'salt_b64',
      'kdf_version',
      'key_version',
    ],
    requiredShapeKeys: ['card_type', 'ciphertext_b64', 'iv_b64', 'salt_b64'],
    bigintColumns: new Set(['version']),
    nullableBigintColumns: new Set(),
    booleanColumns: new Set(),
    integerColumns: new Set(['kdf_version', 'key_version']),
    jsonColumns: new Set(),
  },
  {
    tableName: 'user_settings',
    columns: [
      ...COMMON_META_COLUMNS,
      'currency_code',
      'number_format',
      'theme_mode',
      'default_privacy_mode',
      'biometric_lock_enabled',
      'vault_biometric_required',
      'bill_reminder_days',
      'quick_repeat_json',
    ],
    requiredShapeKeys: ['currency_code', 'number_format', 'theme_mode'],
    bigintColumns: new Set(['version']),
    nullableBigintColumns: new Set(),
    booleanColumns: new Set(['default_privacy_mode', 'biometric_lock_enabled', 'vault_biometric_required']),
    integerColumns: new Set(['bill_reminder_days']),
    jsonColumns: new Set(['quick_repeat_json']),
  },
];

export const V1_SYNC_TABLE_MAP = new Map<string, SyncTableConfig>(
  V1_SYNC_TABLES.map((cfg) => [cfg.tableName, cfg])
);

export const V1_SYNC_TABLE_NAMES: readonly V1SyncTableName[] = V1_SYNC_TABLES.map((t) => t.tableName);

export function matchesTableShape(cfg: SyncTableConfig, row: Record<string, unknown> | null | undefined): boolean {
  if (!row || typeof row !== 'object') return false;
  return cfg.requiredShapeKeys.every((key) => row[key] !== undefined);
}

export function toSQLiteColumnValue(cfg: SyncTableConfig, col: string, value: unknown): unknown {
  if (value === undefined) return null;
  if (value === null) return null;

  if (cfg.bigintColumns.has(col)) {
    if (typeof value === 'number' && !Number.isInteger(value)) {
      throw new Error(`Floating-point integer column rejected (${cfg.tableName}.${col}): ${value}`);
    }
    return BigInt(value as string | number | bigint);
  }
  if (cfg.nullableBigintColumns.has(col)) {
    if (typeof value === 'number' && !Number.isInteger(value)) {
      throw new Error(`Floating-point nullable integer column rejected (${cfg.tableName}.${col}): ${value}`);
    }
    return BigInt(value as string | number | bigint);
  }
  if (cfg.booleanColumns.has(col)) {
    return value === true || value === 1 || value === 1n || value === 'true' ? 1 : 0;
  }
  if (cfg.integerColumns.has(col)) {
    const num = Number(value);
    if (!Number.isInteger(num)) {
      throw new Error(`Non-integer numeric column rejected (${cfg.tableName}.${col}): ${value}`);
    }
    return num;
  }
  if (cfg.jsonColumns.has(col)) {
    return typeof value === 'string' ? value : JSON.stringify(value);
  }
  return value;
}

export function normalizePayloadForRemote(cfg: SyncTableConfig, payload: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...payload };
  for (const col of cfg.columns) {
    if (!(col in out)) continue;
    const val = out[col];
    if (val === undefined) continue;
    if ((cfg.bigintColumns.has(col) || cfg.nullableBigintColumns.has(col)) && val !== null) {
      if (typeof val === 'number' && !Number.isInteger(val)) {
        throw new Error(`Floating-point monetary amounts are prohibited (${cfg.tableName}.${col}): ${val}`);
      }
      out[col] = typeof val === 'bigint' ? val.toString() : String(BigInt(val as string | number));
    } else if (cfg.booleanColumns.has(col) && val !== null) {
      out[col] = val === true || val === 1 || val === 1n || val === 'true';
    } else if (cfg.jsonColumns.has(col) && typeof val === 'string') {
      out[col] = JSON.parse(val);
    }
  }
  return out;
}
