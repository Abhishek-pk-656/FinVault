import type { AccountType, CardBillReserveStatus, EmiStatus } from '@finvault/db-types';

// ============================================================================
// Pure Deterministic BigInt Liquidity, Jar Priority & Auto Top-Up Calculators
// ============================================================================

export interface LiquidityAccountInput {
  id: string;
  name?: string;
  type: AccountType;
  balance_minor: bigint | number | string;
  is_archived?: boolean;
  custom_label?: string | null;
}

export interface LiquidityAllocationInput {
  id?: string;
  jar_id: string;
  account_id: string;
  allocated_minor: bigint | number | string;
  deleted_at?: string | null;
}

export interface LiquidityReserveInput {
  id?: string;
  credit_card_account_id?: string;
  source_account_id: string;
  jar_id?: string | null;
  reserved_minor: bigint | number | string;
  status?: CardBillReserveStatus | string;
  deleted_at?: string | null;
}

export interface LiquidityBillInput {
  id?: string;
  account_id?: string | null;
  amount_minor: bigint | number | string;
  next_due_date?: string;
  is_active?: boolean;
  deleted_at?: string | null;
}

export interface LiquidityEmiInput {
  id?: string;
  account_id?: string | null;
  installment_minor: bigint | number | string;
  next_due_date?: string;
  status?: EmiStatus | string;
  deleted_at?: string | null;
}

export interface LiquidityJarInput {
  id: string;
  name?: string;
  priority_order?: number;
  topped_up_minor?: bigint | number | string;
  spent_minor?: bigint | number | string;
  target_amount_minor?: bigint | number | string;
}

export interface AccountLiquiditySummary {
  accountId: string;
  accountType: AccountType;
  realBalance: bigint;
  jarReserved: bigint;
  cardBillReserve: bigint;
  upcomingDue: bigint;
  freeBalance: bigint;
}

export interface CalculateAccountLiquidityInput {
  accounts: ReadonlyArray<LiquidityAccountInput>;
  allocations?: ReadonlyArray<LiquidityAllocationInput>;
  cardBillReserves?: ReadonlyArray<LiquidityReserveInput>;
  recurringBills?: ReadonlyArray<LiquidityBillInput>;
  emis?: ReadonlyArray<LiquidityEmiInput>;
  asOfDate?: string;
  upcomingWindowDays?: number;
}

export interface AccountLiquidityResult {
  accounts: AccountLiquiditySummary[];
  byAccount: Record<string, AccountLiquiditySummary>;
}

export interface JarAllocationPriorityState {
  jarId: string;
  accountId: string;
  priorityOrder: number;
  allocatedMinor: bigint;
  activeMinor: bigint;
  pausedMinor: bigint;
  state: 'active' | 'partial' | 'paused';
}

export interface JarPriorityState {
  jarId: string;
  name?: string;
  priorityOrder: number;
  totalAllocatedMinor: bigint;
  activeMinor: bigint;
  pausedMinor: bigint;
  toppedUpMinor: bigint;
  spentMinor: bigint;
  remainingActiveMinor: bigint;
  isPaused: boolean;
  status: 'active' | 'partial' | 'paused';
  allocations: JarAllocationPriorityState[];
}

export interface CalculateJarPriorityStatesInput {
  accounts: ReadonlyArray<LiquidityAccountInput>;
  jars: ReadonlyArray<LiquidityJarInput>;
  allocations: ReadonlyArray<LiquidityAllocationInput>;
  cardBillReserves?: ReadonlyArray<LiquidityReserveInput>;
}

export interface LiquidityRibbonSegment {
  key: 'free' | 'jar_allocated' | 'card_bill_reserve';
  label: string;
  amountMinor: bigint;
  shareBps: number;
}

export interface SafeToSpendSummary {
  totalRealBalanceMinor: bigint;
  totalJarReservedMinor: bigint;
  totalJarActiveMinor: bigint;
  totalJarPausedMinor: bigint;
  totalCardBillReserveMinor: bigint;
  totalUpcomingDueMinor: bigint;
  netFreeMinor: bigint;
  safeToSpendMinor: bigint;
  ribbon: LiquidityRibbonSegment[];
  pausedSliceMinor: bigint;
}

export interface PlanJarAutoTopUpInput {
  spentMinor: bigint;
  jarAvailableMinor: bigint;
  sourceAccountFreeMinor: bigint;
}

export interface JarAutoTopUpPlan {
  spentMinor: bigint;
  jarAvailableMinor: bigint;
  jarDeductedMinor: bigint;
  shortfallMinor: bigint;
  needsAutoTopUp: boolean;
  canCoverFromFree: boolean;
  uncoveredShortfallMinor: bigint;
  jarRemainingAfterMinor: bigint;
  sourceAccountFreeAfterMinor: bigint;
  atomicBreakdown: {
    fromJarMinor: bigint;
    fromAccountFreeMinor: bigint;
    totalExpenseMinor: bigint;
  };
}

function toStrictBigInt(val: bigint | number | string | undefined | null, field: string): bigint {
  if (val === undefined || val === null) return 0n;
  if (typeof val === 'bigint') return val;
  if (typeof val === 'number') {
    if (!Number.isInteger(val)) {
      throw new Error(`Floating-point monetary value prohibited for ${field}: ${val}`);
    }
    return BigInt(val);
  }
  const trimmed = val.trim();
  if (!/^-?\d+$/.test(trimmed)) {
    throw new Error(`Invalid integer string for ${field}: "${val}"`);
  }
  return BigInt(trimmed);
}

function addDaysToIsoDate(isoDate: string, days: number): string {
  const base = new Date(`${isoDate.slice(0, 10)}T00:00:00.000Z`);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

function isWithinUpcomingWindow(
  dueDate: string | undefined,
  asOfDate?: string,
  upcomingWindowDays?: number
): boolean {
  if (asOfDate === undefined || upcomingWindowDays === undefined) return true;
  if (!dueDate) return false;
  const cutoff = addDaysToIsoDate(asOfDate, upcomingWindowDays);
  const normalizedDue = dueDate.slice(0, 10);
  return normalizedDue <= cutoff;
}

function distributeBpsExact(amounts: ReadonlyArray<bigint>): number[] {
  const total = amounts.reduce((sum, a) => sum + (a > 0n ? a : 0n), 0n);
  if (total <= 0n) {
    return amounts.map(() => 0);
  }
  const TOTAL_BPS = 10000n;
  const base = amounts.map((a) => {
    const pos = a > 0n ? a : 0n;
    const numerator = pos * TOTAL_BPS;
    return {
      quotient: numerator / total,
      remainder: numerator % total,
    };
  });

  const assigned = base.reduce((sum, b) => sum + b.quotient, 0n);
  let remaining = TOTAL_BPS - assigned;

  const order = base
    .map((b, idx) => ({ idx, remainder: b.remainder }))
    .sort((a, b) => {
      if (b.remainder > a.remainder) return 1;
      if (b.remainder < a.remainder) return -1;
      return a.idx - b.idx;
    });

  const result = base.map((b) => Number(b.quotient));
  for (let i = 0; i < order.length && remaining > 0n; i++) {
    result[order[i]!.idx]! += 1;
    remaining -= 1n;
  }
  return result;
}

export function calculateAccountLiquidity(
  input: CalculateAccountLiquidityInput
): AccountLiquidityResult {
  const allocations = input.allocations ?? [];
  const reserves = input.cardBillReserves ?? [];
  const bills = input.recurringBills ?? [];
  const emis = input.emis ?? [];

  const jarReservedByAcc = new Map<string, bigint>();
  for (const alloc of allocations) {
    if (alloc.deleted_at) continue;
    const amt = toStrictBigInt(alloc.allocated_minor, 'allocated_minor');
    if (amt < 0n) throw new Error(`Allocation cannot be negative: ${amt}`);
    jarReservedByAcc.set(
      alloc.account_id,
      (jarReservedByAcc.get(alloc.account_id) ?? 0n) + amt
    );
  }

  const reserveByAcc = new Map<string, bigint>();
  for (const res of reserves) {
    if (res.deleted_at) continue;
    if (res.status && res.status !== 'active') continue;
    const amt = toStrictBigInt(res.reserved_minor, 'reserved_minor');
    if (amt < 0n) throw new Error(`Card bill reserve cannot be negative: ${amt}`);
    reserveByAcc.set(
      res.source_account_id,
      (reserveByAcc.get(res.source_account_id) ?? 0n) + amt
    );
  }

  const dueByAcc = new Map<string, bigint>();
  for (const bill of bills) {
    if (bill.deleted_at || bill.is_active === false || !bill.account_id) continue;
    if (!isWithinUpcomingWindow(bill.next_due_date, input.asOfDate, input.upcomingWindowDays)) {
      continue;
    }
    const amt = toStrictBigInt(bill.amount_minor, 'bill.amount_minor');
    if (amt < 0n) throw new Error(`Bill amount cannot be negative: ${amt}`);
    dueByAcc.set(bill.account_id, (dueByAcc.get(bill.account_id) ?? 0n) + amt);
  }

  for (const emi of emis) {
    if (emi.deleted_at || (emi.status && emi.status !== 'active') || !emi.account_id) continue;
    if (!isWithinUpcomingWindow(emi.next_due_date, input.asOfDate, input.upcomingWindowDays)) {
      continue;
    }
    const amt = toStrictBigInt(emi.installment_minor, 'emi.installment_minor');
    if (amt < 0n) throw new Error(`EMI installment cannot be negative: ${amt}`);
    dueByAcc.set(emi.account_id, (dueByAcc.get(emi.account_id) ?? 0n) + amt);
  }

  const summaries: AccountLiquiditySummary[] = [];
  const byAccount: Record<string, AccountLiquiditySummary> = {};

  for (const acc of input.accounts) {
    if (acc.is_archived) continue;
    const realBalance = toStrictBigInt(acc.balance_minor, 'account.balance_minor');
    const jarReserved = jarReservedByAcc.get(acc.id) ?? 0n;
    const cardBillReserve = reserveByAcc.get(acc.id) ?? 0n;
    const upcomingDue = dueByAcc.get(acc.id) ?? 0n;
    const freeBalance = realBalance - jarReserved - cardBillReserve;

    const summary: AccountLiquiditySummary = {
      accountId: acc.id,
      accountType: acc.type,
      realBalance,
      jarReserved,
      cardBillReserve,
      upcomingDue,
      freeBalance,
    };
    summaries.push(summary);
    byAccount[acc.id] = summary;
  }

  return { accounts: summaries, byAccount };
}

export function calculateJarPriorityStates(
  input: CalculateJarPriorityStatesInput
): JarPriorityState[] {
  const reserves = input.cardBillReserves ?? [];
  const jarMap = new Map<string, LiquidityJarInput>(input.jars.map((j) => [j.id, j]));
  const accMap = new Map<string, LiquidityAccountInput>(
    input.accounts.filter((a) => !a.is_archived).map((a) => [a.id, a])
  );

  const reserveByAcc = new Map<string, bigint>();
  for (const res of reserves) {
    if (res.deleted_at) continue;
    if (res.status && res.status !== 'active') continue;
    const amt = toStrictBigInt(res.reserved_minor, 'reserved_minor');
    reserveByAcc.set(
      res.source_account_id,
      (reserveByAcc.get(res.source_account_id) ?? 0n) + amt
    );
  }

  // Group active allocations by source wallet
  const allocsByAccount = new Map<string, LiquidityAllocationInput[]>();
  for (const alloc of input.allocations) {
    if (alloc.deleted_at) continue;
    const list = allocsByAccount.get(alloc.account_id) ?? [];
    list.push(alloc);
    allocsByAccount.set(alloc.account_id, list);
  }

  const allocStatesByJar = new Map<string, JarAllocationPriorityState[]>();

  for (const [accountId, accAllocs] of allocsByAccount.entries()) {
    const account = accMap.get(accountId);
    const realBalance = account
      ? toStrictBigInt(account.balance_minor, 'account.balance_minor')
      : 0n;
    const cardReserve = reserveByAcc.get(accountId) ?? 0n;

    const sortedAllocs = [...accAllocs].sort((a, b) => {
      const prioA = jarMap.get(a.jar_id)?.priority_order ?? 0;
      const prioB = jarMap.get(b.jar_id)?.priority_order ?? 0;
      if (prioA !== prioB) return prioA - prioB;
      return a.jar_id.localeCompare(b.jar_id);
    });

    const totalJarAllocated = sortedAllocs.reduce(
      (sum, a) => sum + toStrictBigInt(a.allocated_minor, 'allocated_minor'),
      0n
    );
    const freeBalance = realBalance - totalJarAllocated - cardReserve;
    let availablePool = realBalance - cardReserve;
    if (availablePool < 0n) availablePool = 0n;

    for (const alloc of sortedAllocs) {
      const allocatedMinor = toStrictBigInt(alloc.allocated_minor, 'allocated_minor');
      if (allocatedMinor < 0n) {
        throw new Error(`Allocation cannot be negative: ${allocatedMinor}`);
      }
      const priorityOrder = jarMap.get(alloc.jar_id)?.priority_order ?? 0;

      let activeMinor: bigint;
      let pausedMinor: bigint;

      if (freeBalance >= 0n) {
        // Healthy wallet: auto-restore all jars on this account
        activeMinor = allocatedMinor;
        pausedMinor = 0n;
      } else {
        // Deficit wallet: protect higher-priority jars first, pause excess on lower-priority jars
        activeMinor = availablePool >= allocatedMinor ? allocatedMinor : availablePool;
        pausedMinor = allocatedMinor - activeMinor;
        availablePool -= activeMinor;
      }

      const state: 'active' | 'partial' | 'paused' =
        pausedMinor === 0n ? 'active' : activeMinor === 0n ? 'paused' : 'partial';

      const list = allocStatesByJar.get(alloc.jar_id) ?? [];
      list.push({
        jarId: alloc.jar_id,
        accountId,
        priorityOrder,
        allocatedMinor,
        activeMinor,
        pausedMinor,
        state,
      });
      allocStatesByJar.set(alloc.jar_id, list);
    }
  }

  const orderedJars = [...input.jars].sort((a, b) => {
    const pa = a.priority_order ?? 0;
    const pb = b.priority_order ?? 0;
    if (pa !== pb) return pa - pb;
    return a.id.localeCompare(b.id);
  });

  // Include any jars referenced by allocations even if omitted from input.jars
  for (const jarId of allocStatesByJar.keys()) {
    if (!jarMap.has(jarId)) {
      orderedJars.push({ id: jarId, priority_order: 0 });
    }
  }

  return orderedJars.map((jar) => {
    const jarAllocs = allocStatesByJar.get(jar.id) ?? [];
    const totalAllocatedMinor = jarAllocs.reduce((s, a) => s + a.allocatedMinor, 0n);
    const activeMinor = jarAllocs.reduce((s, a) => s + a.activeMinor, 0n);
    const pausedMinor = jarAllocs.reduce((s, a) => s + a.pausedMinor, 0n);
    const toppedUpMinor = toStrictBigInt(jar.topped_up_minor, 'jar.topped_up_minor');
    const spentMinor = toStrictBigInt(jar.spent_minor, 'jar.spent_minor');

    const status: 'active' | 'partial' | 'paused' =
      pausedMinor === 0n ? 'active' : activeMinor === 0n ? 'paused' : 'partial';

    return {
      jarId: jar.id,
      name: jar.name,
      priorityOrder: jar.priority_order ?? 0,
      totalAllocatedMinor,
      activeMinor,
      pausedMinor,
      toppedUpMinor,
      spentMinor,
      remainingActiveMinor: activeMinor,
      isPaused: pausedMinor > 0n,
      status,
      allocations: jarAllocs,
    };
  });
}

export function calculateSafeToSpend(
  input: CalculateAccountLiquidityInput & { jars?: ReadonlyArray<LiquidityJarInput> }
): SafeToSpendSummary {
  const liquidity = calculateAccountLiquidity(input);
  const jarStates = calculateJarPriorityStates({
    accounts: input.accounts,
    jars: input.jars ?? [],
    allocations: input.allocations ?? [],
    cardBillReserves: input.cardBillReserves,
  });

  const assetAccounts = liquidity.accounts.filter((a) => a.accountType === 'ASSET');
  const totalRealBalanceMinor = assetAccounts.reduce((s, a) => s + a.realBalance, 0n);
  const totalJarReservedMinor = assetAccounts.reduce((s, a) => s + a.jarReserved, 0n);
  const totalCardBillReserveMinor = assetAccounts.reduce((s, a) => s + a.cardBillReserve, 0n);
  const totalUpcomingDueMinor = liquidity.accounts.reduce((s, a) => s + a.upcomingDue, 0n);
  const netFreeMinor = assetAccounts.reduce((s, a) => s + a.freeBalance, 0n);
  const safeToSpendMinor = netFreeMinor > 0n ? netFreeMinor : 0n;

  const assetIds = new Set(assetAccounts.map((a) => a.accountId));
  let totalJarActiveMinor = 0n;
  let totalJarPausedMinor = 0n;
  for (const jar of jarStates) {
    for (const alloc of jar.allocations) {
      if (assetIds.has(alloc.accountId)) {
        totalJarActiveMinor += alloc.activeMinor;
        totalJarPausedMinor += alloc.pausedMinor;
      }
    }
  }

  const rawAmounts = [safeToSpendMinor, totalJarActiveMinor, totalCardBillReserveMinor];
  const bps = distributeBpsExact(rawAmounts);

  const ribbon: LiquidityRibbonSegment[] = [
    {
      key: 'free',
      label: 'Free Cash',
      amountMinor: safeToSpendMinor,
      shareBps: bps[0]!,
    },
    {
      key: 'jar_allocated',
      label: 'Jar Allocated',
      amountMinor: totalJarActiveMinor,
      shareBps: bps[1]!,
    },
    {
      key: 'card_bill_reserve',
      label: 'Card Bill Reserve',
      amountMinor: totalCardBillReserveMinor,
      shareBps: bps[2]!,
    },
  ];

  return {
    totalRealBalanceMinor,
    totalJarReservedMinor,
    totalJarActiveMinor,
    totalJarPausedMinor,
    totalCardBillReserveMinor,
    totalUpcomingDueMinor,
    netFreeMinor,
    safeToSpendMinor,
    ribbon,
    pausedSliceMinor: totalJarPausedMinor,
  };
}

export function planJarAutoTopUp(input: PlanJarAutoTopUpInput): JarAutoTopUpPlan {
  const spentMinor = toStrictBigInt(input.spentMinor, 'spentMinor');
  const jarAvailableMinor = toStrictBigInt(input.jarAvailableMinor, 'jarAvailableMinor');
  const sourceAccountFreeMinor = toStrictBigInt(
    input.sourceAccountFreeMinor,
    'sourceAccountFreeMinor'
  );

  if (spentMinor <= 0n) {
    throw new Error(`Spent amount must be strictly positive: ${spentMinor}`);
  }
  if (jarAvailableMinor < 0n) {
    throw new Error(`Jar available balance cannot be negative: ${jarAvailableMinor}`);
  }

  const jarDeductedMinor = spentMinor <= jarAvailableMinor ? spentMinor : jarAvailableMinor;
  const shortfallMinor = spentMinor > jarAvailableMinor ? spentMinor - jarAvailableMinor : 0n;
  const needsAutoTopUp = shortfallMinor > 0n;
  const canCoverFromFree = sourceAccountFreeMinor >= shortfallMinor;
  const positiveFree = sourceAccountFreeMinor > 0n ? sourceAccountFreeMinor : 0n;
  const uncoveredShortfallMinor = canCoverFromFree
    ? 0n
    : shortfallMinor > positiveFree
      ? shortfallMinor - positiveFree
      : 0n;

  return {
    spentMinor,
    jarAvailableMinor,
    jarDeductedMinor,
    shortfallMinor,
    needsAutoTopUp,
    canCoverFromFree,
    uncoveredShortfallMinor,
    jarRemainingAfterMinor: jarAvailableMinor - jarDeductedMinor,
    sourceAccountFreeAfterMinor: sourceAccountFreeMinor - shortfallMinor,
    atomicBreakdown: {
      fromJarMinor: jarDeductedMinor,
      fromAccountFreeMinor: shortfallMinor,
      totalExpenseMinor: spentMinor,
    },
  };
}
