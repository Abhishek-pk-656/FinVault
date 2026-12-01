import type { TripSplitMethod } from '@finvault/db-types';

// ============================================================================
// Pure Deterministic BigInt Split Distribution & Debt Simplification
// ============================================================================

export interface SplitParticipantInput {
  participantId: string;
  amountMinor?: bigint | number | string;
  percentBps?: bigint | number;
  percent?: bigint | number;
  shares?: bigint | number;
}

export interface DistributedSplitShare {
  participantId: string;
  amountMinor: bigint;
}

export interface DistributeSplitInput {
  totalAmountMinor: bigint | number | string;
  method: TripSplitMethod;
  participants: ReadonlyArray<SplitParticipantInput>;
}

export interface DistributeSplitResult {
  totalAmountMinor: bigint;
  method: TripSplitMethod;
  shares: DistributedSplitShare[];
}

export interface TripDebtSplitInput {
  totalAmountMinor: bigint | number | string;
  payerParticipantId: string;
  shares: ReadonlyArray<{ participantId: string; amountMinor: bigint | number | string }>;
}

export interface ParticipantNetBalance {
  participantId: string;
  netBalanceMinor: bigint; // > 0 means owed money (creditor); < 0 means owes money (debtor)
}

export interface SimplifiedDebtTransfer {
  fromParticipantId: string;
  toParticipantId: string;
  amountMinor: bigint;
}

function toExactBigInt(val: bigint | number | string | undefined, field: string): bigint {
  if (val === undefined) {
    throw new Error(`Missing required integer field: ${field}`);
  }
  if (typeof val === 'bigint') return val;
  if (typeof val === 'number') {
    if (!Number.isInteger(val)) {
      throw new Error(`Floating-point values are prohibited for ${field}: ${val}`);
    }
    return BigInt(val);
  }
  const trimmed = val.trim();
  if (!/^-?\d+$/.test(trimmed)) {
    throw new Error(`Invalid integer string for ${field}: "${val}"`);
  }
  return BigInt(trimmed);
}

function distributeByWeights(
  totalAmountMinor: bigint,
  weights: ReadonlyArray<{ participantId: string; weight: bigint }>
): DistributedSplitShare[] {
  const totalWeight = weights.reduce((s, w) => s + w.weight, 0n);
  if (totalWeight <= 0n) {
    throw new Error('Total split weights must be strictly positive');
  }

  const base = weights.map((w, idx) => {
    const numerator = totalAmountMinor * w.weight;
    return {
      idx,
      participantId: w.participantId,
      quotient: numerator / totalWeight,
      remainder: numerator % totalWeight,
    };
  });

  const allocated = base.reduce((s, b) => s + b.quotient, 0n);
  let left = totalAmountMinor - allocated;

  const order = [...base].sort((a, b) => {
    if (b.remainder > a.remainder) return 1;
    if (b.remainder < a.remainder) return -1;
    return a.idx - b.idx;
  });

  const finalAmounts = base.map((b) => b.quotient);
  for (let i = 0; i < order.length && left > 0n; i++) {
    finalAmounts[order[i]!.idx]! += 1n;
    left -= 1n;
  }

  return base.map((b, i) => ({
    participantId: b.participantId,
    amountMinor: finalAmounts[i]!,
  }));
}

export function distributeSplitMinorUnits(input: DistributeSplitInput): DistributeSplitResult {
  const totalAmountMinor = toExactBigInt(input.totalAmountMinor, 'totalAmountMinor');
  if (totalAmountMinor <= 0n) {
    throw new Error(`Split totalAmountMinor must be > 0n: ${totalAmountMinor}`);
  }
  if (!input.participants || input.participants.length === 0) {
    throw new Error('Split requires at least one participant');
  }

  const seenIds = new Set<string>();
  for (const p of input.participants) {
    if (!p.participantId) throw new Error('Participant ID is required');
    if (seenIds.has(p.participantId)) {
      throw new Error(`Duplicate participant in split: ${p.participantId}`);
    }
    seenIds.add(p.participantId);
  }

  let shares: DistributedSplitShare[];

  if (input.method === 'equal') {
    const count = BigInt(input.participants.length);
    const base = totalAmountMinor / count;
    const remainder = totalAmountMinor % count;
    shares = input.participants.map((p, idx) => ({
      participantId: p.participantId,
      amountMinor: base + (BigInt(idx) < remainder ? 1n : 0n),
    }));
  } else if (input.method === 'exact') {
    shares = input.participants.map((p) => {
      const amt = toExactBigInt(p.amountMinor, `participants[${p.participantId}].amountMinor`);
      if (amt < 0n) {
        throw new Error(`Exact split amount cannot be negative for ${p.participantId}: ${amt}`);
      }
      return { participantId: p.participantId, amountMinor: amt };
    });
    const sum = shares.reduce((s, item) => s + item.amountMinor, 0n);
    if (sum !== totalAmountMinor) {
      throw new Error(
        `Exact split sum (${sum}) does not equal totalAmountMinor (${totalAmountMinor})`
      );
    }
  } else if (input.method === 'percent') {
    const weights = input.participants.map((p) => {
      let bps: bigint;
      if (p.percentBps !== undefined) {
        bps = toExactBigInt(p.percentBps, `participants[${p.participantId}].percentBps`);
      } else if (p.percent !== undefined) {
        bps = toExactBigInt(p.percent, `participants[${p.participantId}].percent`) * 100n;
      } else {
        throw new Error(`Missing percentBps or percent for participant ${p.participantId}`);
      }
      if (bps < 0n) {
        throw new Error(`Percentage weight cannot be negative for ${p.participantId}`);
      }
      return { participantId: p.participantId, weight: bps };
    });

    const totalBps = weights.reduce((s, w) => s + w.weight, 0n);
    if (totalBps !== 10000n) {
      throw new Error(`Percent split must sum to 10000 bps (100%), got ${totalBps}`);
    }
    shares = distributeByWeights(totalAmountMinor, weights);
  } else if (input.method === 'shares') {
    const weights = input.participants.map((p) => {
      const shareCount = toExactBigInt(p.shares, `participants[${p.participantId}].shares`);
      if (shareCount < 0n) {
        throw new Error(`Share count cannot be negative for ${p.participantId}`);
      }
      return { participantId: p.participantId, weight: shareCount };
    });
    shares = distributeByWeights(totalAmountMinor, weights);
  } else {
    throw new Error(`Unsupported split method: ${input.method}`);
  }

  const verifySum = shares.reduce((s, item) => s + item.amountMinor, 0n);
  if (verifySum !== totalAmountMinor) {
    throw new Error(
      `Split distribution invariant failed: sum (${verifySum}) != total (${totalAmountMinor})`
    );
  }

  return {
    totalAmountMinor,
    method: input.method,
    shares,
  };
}

export function computeGroupNetBalances(
  splits: ReadonlyArray<TripDebtSplitInput>
): ParticipantNetBalance[] {
  const balances = new Map<string, bigint>();

  for (const split of splits) {
    const total = toExactBigInt(split.totalAmountMinor, 'split.totalAmountMinor');
    if (total <= 0n) {
      throw new Error(`Trip split total must be positive: ${total}`);
    }

    let shareSum = 0n;
    for (const share of split.shares) {
      const amt = toExactBigInt(share.amountMinor, `share[${share.participantId}]`);
      if (amt < 0n) {
        throw new Error(`Split share cannot be negative: ${amt}`);
      }
      shareSum += amt;
      balances.set(share.participantId, (balances.get(share.participantId) ?? 0n) - amt);
    }

    if (shareSum !== total) {
      throw new Error(`Split shares (${shareSum}) do not sum to total (${total})`);
    }

    balances.set(
      split.payerParticipantId,
      (balances.get(split.payerParticipantId) ?? 0n) + total
    );
  }

  return Array.from(balances.entries())
    .map(([participantId, netBalanceMinor]) => ({ participantId, netBalanceMinor }))
    .sort((a, b) => a.participantId.localeCompare(b.participantId));
}

export function simplifyGroupDebts(
  input: ReadonlyArray<TripDebtSplitInput> | { balances: ReadonlyArray<ParticipantNetBalance> }
): SimplifiedDebtTransfer[] {
  const netList: ReadonlyArray<ParticipantNetBalance> =
    'balances' in input ? input.balances : computeGroupNetBalances(input);

  const totalNet = netList.reduce(
    (s, b) => s + toExactBigInt(b.netBalanceMinor, `balance[${b.participantId}]`),
    0n
  );
  if (totalNet !== 0n) {
    throw new Error(`Group net balances must sum to 0n, got ${totalNet}`);
  }

  const creditors = netList
    .filter((b) => toExactBigInt(b.netBalanceMinor, 'net') > 0n)
    .map((b) => ({
      participantId: b.participantId,
      remaining: toExactBigInt(b.netBalanceMinor, 'net'),
    }))
    .sort((a, b) => {
      if (b.remaining > a.remaining) return 1;
      if (b.remaining < a.remaining) return -1;
      return a.participantId.localeCompare(b.participantId);
    });

  const debtors = netList
    .filter((b) => toExactBigInt(b.netBalanceMinor, 'net') < 0n)
    .map((b) => ({
      participantId: b.participantId,
      remaining: -toExactBigInt(b.netBalanceMinor, 'net'),
    }))
    .sort((a, b) => {
      if (b.remaining > a.remaining) return 1;
      if (b.remaining < a.remaining) return -1;
      return a.participantId.localeCompare(b.participantId);
    });

  const transfers: SimplifiedDebtTransfer[] = [];

  // Pass 1: Match exact equal-and-opposite creditor/debtor pairs to minimize edge count
  for (const cred of creditors) {
    if (cred.remaining === 0n) continue;
    const exactDebtor = debtors.find((d) => d.remaining === cred.remaining);
    if (exactDebtor) {
      transfers.push({
        fromParticipantId: exactDebtor.participantId,
        toParticipantId: cred.participantId,
        amountMinor: cred.remaining,
      });
      cred.remaining = 0n;
      exactDebtor.remaining = 0n;
    }
  }

  // Pass 2: Greedy max-creditor vs max-debtor settlement for remaining balances
  let cIdx = 0;
  let dIdx = 0;

  while (cIdx < creditors.length && dIdx < debtors.length) {
    const cred = creditors[cIdx]!;
    const debt = debtors[dIdx]!;
    if (cred.remaining === 0n) {
      cIdx++;
      continue;
    }
    if (debt.remaining === 0n) {
      dIdx++;
      continue;
    }

    const settleAmt = cred.remaining <= debt.remaining ? cred.remaining : debt.remaining;
    transfers.push({
      fromParticipantId: debt.participantId,
      toParticipantId: cred.participantId,
      amountMinor: settleAmt,
    });

    cred.remaining -= settleAmt;
    debt.remaining -= settleAmt;

    if (cred.remaining === 0n) cIdx++;
    if (debt.remaining === 0n) dIdx++;
  }

  return transfers;
}
