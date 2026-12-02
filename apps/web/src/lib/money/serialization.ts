import type {
  Account,
  Transaction,
  JournalEntry,
  IOURecord,
  SinkingFund,
  SinkingFundAllocation,
  CardBillReserve,
  Category,
  Contact,
  Trip,
  RecurringBill,
  Emi,
  VaultSecret,
  UserSettings,
  AccountType,
  JournalDirection,
  IOUDirection,
  IOUStatus,
  JarType,
  CategoryType,
  ExpenseNature,
  CardBillReserveStatus,
  ContactType,
  TripStatus,
  BillCadence,
  EmiStatus,
  VaultCardType,
  ThemeMode,
  QuickRepeatEntry,
} from '@finvault/db-types';

/**
 * Serialized DTO representations for Client Components
 * All BigInt minor units and version counters are serialized to string.
 */
export interface SerializedAccount {
  id: string;
  user_id: string;
  name: string;
  type: AccountType;
  currency: string;
  balance_minor: string;
  is_archived: boolean;
  custom_label?: string | null;
  bank_slug?: string | null;
  credit_limit_minor?: string | null;
  statement_day?: number | null;
  due_day?: number | null;
  display_order?: number;
  created_at: string;
  updated_at: string;
  version: string;
}

export interface SerializedTransaction {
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
  version: string;
  entries?: SerializedJournalEntry[];
}

export interface SerializedJournalEntry {
  id: string;
  user_id: string;
  transaction_id: string;
  account_id: string;
  amount_minor: string;
  direction: JournalDirection;
  created_at: string;
}

export interface SerializedIOURecord {
  id: string;
  user_id: string;
  counterparty_name: string;
  counterparty_contact?: string | null;
  direction: IOUDirection;
  principal_minor: string;
  remaining_balance_minor: string;
  currency: string;
  status: IOUStatus;
  due_date?: string | null;
  notes?: string | null;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
  version: string;
}

export interface SerializedSinkingFund {
  id: string;
  user_id: string;
  name: string;
  target_amount_minor: string;
  allocated_amount_minor: string;
  target_date?: string | null;
  currency: string;
  is_completed: boolean;
  jar_type: JarType;
  priority_order: number;
  icon_name?: string | null;
  topped_up_minor: string;
  spent_minor: string;
  created_at: string;
  updated_at: string;
  version: string;
}

export interface SerializedSinkingFundAllocation {
  id: string;
  user_id: string;
  jar_id: string;
  account_id: string;
  allocated_minor: string;
  version: string;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface SerializedCardBillReserve {
  id: string;
  user_id: string;
  credit_card_account_id: string;
  source_account_id: string;
  jar_id?: string | null;
  reserved_minor: string;
  billing_cycle?: string | null;
  status: CardBillReserveStatus;
  version: string;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface SerializedCategory {
  id: string;
  user_id: string;
  name: string;
  type: CategoryType;
  expense_nature: ExpenseNature;
  icon_name: string;
  color_token: string;
  monthly_cap_minor?: string | null;
  is_system: boolean;
  display_order: number;
  version: string;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface SerializedContact {
  id: string;
  user_id: string;
  name: string;
  type: ContactType;
  phone?: string | null;
  upi_id?: string | null;
  notes?: string | null;
  default_category_id?: string | null;
  version: string;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface SerializedTrip {
  id: string;
  user_id: string;
  name: string;
  status: TripStatus;
  linked_jar_id?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  version: string;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface SerializedTripParticipant {
  id: string;
  user_id: string;
  trip_id: string;
  contact_id?: string | null;
  display_name: string;
  is_self: boolean;
  version: string;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface SerializedTripSplit {
  id: string;
  user_id: string;
  trip_id: string;
  transaction_id: string;
  participant_id: string;
  paid_minor: string;
  owed_minor: string;
  split_method: string;
  version: string;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface SerializedRecurringBill {
  id: string;
  user_id: string;
  title: string;
  contact_id?: string | null;
  account_id?: string | null;
  category_id?: string | null;
  amount_minor: string;
  is_variable: boolean;
  cadence: BillCadence;
  due_day: number;
  next_due_date: string;
  is_active: boolean;
  version: string;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface SerializedEmi {
  id: string;
  user_id: string;
  title: string;
  account_id?: string | null;
  contact_id?: string | null;
  principal_minor: string;
  installment_minor: string;
  interest_rate_bps: number;
  total_installments: number;
  paid_installments: number;
  billing_day: number;
  next_due_date: string;
  status: EmiStatus;
  version: string;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface SerializedVaultSecret {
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
  version: string;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
  /** Optional demo plaintext hint for local demo vault preview before user passphrase re-encryption */
  demo_plaintext?: {
    fullNumber: string;
    expiry: string;
    cvv: string;
    holderName?: string;
    accountNumber?: string;
    ifsc?: string;
  } | null;
}

export interface SerializedUserSettings {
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
  version: string;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface SerializedMonthlyPulsePoint {
  label: string;
  monthKey: string;
  incomeMinor: string;
  expenseMinor: string;
  isCurrent: boolean;
}

export interface SerializedV1CockpitState {
  isDemoMode: boolean;
  userId: string;
  userEmail: string;
  userName: string;
  asOfDate: string;
  accounts: SerializedAccount[];
  transactions: SerializedTransaction[];
  ious: SerializedIOURecord[];
  jars: SerializedSinkingFund[];
  allocations: SerializedSinkingFundAllocation[];
  cardBillReserves: SerializedCardBillReserve[];
  categories: SerializedCategory[];
  contacts: SerializedContact[];
  trips: SerializedTrip[];
  tripParticipants: SerializedTripParticipant[];
  tripSplits: SerializedTripSplit[];
  recurringBills: SerializedRecurringBill[];
  emis: SerializedEmi[];
  vaultSecrets: SerializedVaultSecret[];
  userSettings: SerializedUserSettings;
  monthlyPulse: SerializedMonthlyPulsePoint[];
  lastSyncedAt: string;
}

export interface SerializedNetWorthSummary {
  totalAssetsMinor: string;
  totalLiabilitiesMinor: string;
  netWorthMinor: string;
  safeToSpendMinor: string;
  currency: string;
}

export interface SerializedCashFlowSummary {
  inflowsMinor: string;
  outflowsMinor: string;
  netSavingsMinor: string;
  savingsRateBps: number;
  period: string;
}

export interface SerializedCashFlowItem {
  id: string;
  name: string;
  category: string;
  amountMinor: string;
}

export type SerializedInflowItem = SerializedCashFlowItem;
export type SerializedOutflowItem = SerializedCashFlowItem;

// ============================================================================
// Serialization / Deserialization Mappers
// ============================================================================

export function serializeAccount(acc: Account): SerializedAccount {
  return {
    ...acc,
    balance_minor: acc.balance_minor.toString(),
    credit_limit_minor:
      acc.credit_limit_minor !== undefined && acc.credit_limit_minor !== null
        ? acc.credit_limit_minor.toString()
        : null,
    version: acc.version.toString(),
  };
}

export function deserializeAccount(dto: SerializedAccount | Record<string, any>): Account {
  return {
    id: dto.id,
    user_id: dto.user_id,
    name: dto.name,
    type: dto.type,
    currency: dto.currency || 'INR',
    balance_minor: BigInt(dto.balance_minor ?? 0),
    is_archived: Boolean(dto.is_archived),
    custom_label: dto.custom_label ?? null,
    bank_slug: dto.bank_slug ?? null,
    credit_limit_minor:
      dto.credit_limit_minor !== undefined && dto.credit_limit_minor !== null
        ? BigInt(dto.credit_limit_minor)
        : null,
    statement_day: dto.statement_day ?? null,
    due_day: dto.due_day ?? null,
    display_order: dto.display_order ?? 0,
    created_at: dto.created_at,
    updated_at: dto.updated_at,
    version: BigInt(dto.version ?? 1),
  };
}

export function serializeTransaction(tx: Transaction & { entries?: JournalEntry[] }): SerializedTransaction {
  return {
    ...tx,
    version: tx.version.toString(),
    entries: tx.entries?.map(serializeJournalEntry),
  };
}

export function deserializeTransaction(dto: SerializedTransaction): Transaction {
  return {
    id: dto.id,
    user_id: dto.user_id,
    idempotency_key: dto.idempotency_key,
    transaction_date: dto.transaction_date,
    description: dto.description,
    notes: dto.notes ?? null,
    category_id: dto.category_id ?? null,
    contact_id: dto.contact_id ?? null,
    trip_id: dto.trip_id ?? null,
    jar_id: dto.jar_id ?? null,
    emi_id: dto.emi_id ?? null,
    is_refund: Boolean(dto.is_refund),
    receipt_url: dto.receipt_url ?? null,
    is_reconciled: Boolean(dto.is_reconciled),
    is_deleted: Boolean(dto.is_deleted),
    created_at: dto.created_at,
    updated_at: dto.updated_at,
    version: BigInt(dto.version ?? 1),
  };
}

export function serializeJournalEntry(entry: JournalEntry): SerializedJournalEntry {
  return {
    ...entry,
    amount_minor: entry.amount_minor.toString(),
  };
}

export function deserializeJournalEntry(dto: SerializedJournalEntry | Record<string, any>): JournalEntry {
  return {
    id: dto.id,
    user_id: dto.user_id,
    transaction_id: dto.transaction_id,
    account_id: dto.account_id,
    amount_minor: BigInt(dto.amount_minor ?? 0),
    direction: dto.direction,
    created_at: dto.created_at,
  };
}

export function serializeIOURecord(iou: IOURecord): SerializedIOURecord {
  return {
    ...iou,
    principal_minor: iou.principal_minor.toString(),
    remaining_balance_minor: iou.remaining_balance_minor.toString(),
    version: iou.version.toString(),
  };
}

export function deserializeIOURecord(dto: SerializedIOURecord | Record<string, any>): IOURecord {
  return {
    id: dto.id,
    user_id: dto.user_id,
    counterparty_name: dto.counterparty_name,
    counterparty_contact: dto.counterparty_contact ?? null,
    direction: dto.direction,
    principal_minor: BigInt(dto.principal_minor ?? 0),
    remaining_balance_minor: BigInt(dto.remaining_balance_minor ?? 0),
    currency: dto.currency || 'INR',
    status: dto.status,
    due_date: dto.due_date ?? null,
    notes: dto.notes ?? null,
    is_deleted: Boolean(dto.is_deleted),
    created_at: dto.created_at,
    updated_at: dto.updated_at,
    version: BigInt(dto.version ?? 1),
  };
}

export function serializeSinkingFund(jar: SinkingFund): SerializedSinkingFund {
  return {
    ...jar,
    target_amount_minor: jar.target_amount_minor.toString(),
    allocated_amount_minor: jar.allocated_amount_minor.toString(),
    jar_type: jar.jar_type ?? 'goal',
    priority_order: jar.priority_order ?? 0,
    topped_up_minor: (jar.topped_up_minor ?? 0n).toString(),
    spent_minor: (jar.spent_minor ?? 0n).toString(),
    version: jar.version.toString(),
  };
}

export function serializeSinkingFundAllocation(
  alloc: SinkingFundAllocation
): SerializedSinkingFundAllocation {
  return {
    ...alloc,
    allocated_minor: alloc.allocated_minor.toString(),
    version: alloc.version.toString(),
  };
}

export function serializeCardBillReserve(res: CardBillReserve): SerializedCardBillReserve {
  return {
    ...res,
    reserved_minor: res.reserved_minor.toString(),
    version: res.version.toString(),
  };
}

export function serializeCategory(cat: Category): SerializedCategory {
  return {
    ...cat,
    monthly_cap_minor:
      cat.monthly_cap_minor !== undefined && cat.monthly_cap_minor !== null
        ? cat.monthly_cap_minor.toString()
        : null,
    version: cat.version.toString(),
  };
}

export function serializeContact(contact: Contact): SerializedContact {
  return {
    ...contact,
    version: contact.version.toString(),
  };
}

export function serializeTrip(trip: Trip): SerializedTrip {
  return {
    ...trip,
    version: trip.version.toString(),
  };
}

export function serializeRecurringBill(bill: RecurringBill): SerializedRecurringBill {
  return {
    ...bill,
    amount_minor: bill.amount_minor.toString(),
    version: bill.version.toString(),
  };
}

export function serializeEmi(emi: Emi): SerializedEmi {
  return {
    ...emi,
    principal_minor: emi.principal_minor.toString(),
    installment_minor: emi.installment_minor.toString(),
    version: emi.version.toString(),
  };
}

export function serializeVaultSecret(secret: VaultSecret): SerializedVaultSecret {
  return {
    ...secret,
    version: secret.version.toString(),
  };
}

export function serializeUserSettings(settings: UserSettings): SerializedUserSettings {
  return {
    ...settings,
    version: settings.version.toString(),
  };
}

/**
 * Universal deep serializer converting any BigInt properties to strings
 */
export function deepSerializeBigInt<T>(input: T): any {
  if (input === null || input === undefined) return input;
  if (typeof input === 'bigint') return input.toString();
  if (Array.isArray(input)) return input.map(deepSerializeBigInt);
  if (typeof input === 'object') {
    const res: Record<string, any> = {};
    for (const [k, v] of Object.entries(input)) {
      res[k] = deepSerializeBigInt(v);
    }
    return res;
  }
  return input;
}
