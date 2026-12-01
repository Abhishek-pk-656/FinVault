import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';

export const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export const V1_TOMBSTONE_TABLES = new Set<string>([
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
]);

export const SUPPORTED_SYNC_TABLES = new Set<string>([
  'accounts',
  'transactions',
  'transaction',
  'journal_entries',
  'iou_records',
  'sinking_funds',
  ...V1_TOMBSTONE_TABLES,
]);

const INTEGER_MINOR_FIELDS = new Set<string>([
  'balance_minor',
  'amount_minor',
  'principal_minor',
  'remaining_balance_minor',
  'target_amount_minor',
  'allocated_amount_minor',
  'topped_up_minor',
  'spent_minor',
  'credit_limit_minor',
  'monthly_cap_minor',
  'allocated_minor',
  'reserved_minor',
  'total_amount_minor',
  'installment_minor',
  'interest_rate_bps',
]);

export interface SyncMutationPayload {
  id: string;
  table_name: string;
  record_id: string;
  operation: 'INSERT' | 'UPDATE' | 'DELETE';
  payload: Record<string, unknown> | string;
  timestamp: string;
  server_version?: number | string;
  server_updated_at?: string;
}

export interface SyncReconcileRequest {
  mutations?: SyncMutationPayload[];
  last_sync_timestamp?: string;
}

export interface SyncReconcileResponse {
  status: 'acknowledged' | 'success';
  reconciledTimestamp: string;
  appliedCount: number;
  appliedIds: string[];
  tombstonedIds: string[];
  conflicts: Array<{ mutationId: string; reason: string }>;
  errors: string[];
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });
}

function parseStrictIntegerBigInt(field: string, value: unknown): bigint {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') {
    if (!Number.isInteger(value)) {
      throw new Error(`Floating-point monetary amounts are prohibited (${field}): ${value}`);
    }
    return BigInt(value);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^-?\d+$/.test(trimmed)) {
      throw new Error(`Floating-point or invalid integer string prohibited (${field}): ${value}`);
    }
    return BigInt(trimmed);
  }
  throw new Error(`Invalid monetary field type (${field}): ${typeof value}`);
}

function validateIntegerMoneyFields(payload: Record<string, unknown>): void {
  for (const [key, val] of Object.entries(payload)) {
    if (!INTEGER_MINOR_FIELDS.has(key) || val === null || val === undefined) continue;
    parseStrictIntegerBigInt(key, val);
  }
}

function shouldClientMutationWinLWW(mutation: SyncMutationPayload, payload: Record<string, unknown>): boolean {
  if (mutation.server_version === undefined && mutation.server_updated_at === undefined) {
    return true;
  }
  const clientVersion = BigInt(
    (payload.version as string | number | bigint | undefined) ?? 1
  );
  const serverVersion = BigInt(mutation.server_version ?? 1);
  if (clientVersion > serverVersion) return true;
  if (clientVersion < serverVersion) return false;

  const clientTime = String(payload.updated_at ?? mutation.timestamp ?? '');
  const serverTime = String(mutation.server_updated_at ?? '');
  if (clientTime > serverTime) return true;
  if (clientTime < serverTime) return false;
  return true;
}

export async function handleSyncReconcile(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed. Use POST.' }, 405);
  }

  // Authorization Bearer Token Verification
  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonResponse(
      { error: 'Missing or malformed Authorization header. Bearer token required.' },
      401
    );
  }

  try {
    const body: SyncReconcileRequest = await req.json();
    const mutations = body.mutations ?? [];
    const serverTimestamp = new Date().toISOString();

    const appliedIds: string[] = [];
    const tombstonedIds: string[] = [];
    const conflicts: Array<{ mutationId: string; reason: string }> = [];
    const errors: string[] = [];

    for (const m of mutations) {
      try {
        if (!m.id || !m.table_name || !m.operation) {
          conflicts.push({ mutationId: m.id ?? 'unknown', reason: 'Missing required mutation fields' });
          continue;
        }

        if (!SUPPORTED_SYNC_TABLES.has(m.table_name)) {
          conflicts.push({
            mutationId: m.id,
            reason: `Unsupported sync table: ${m.table_name}`,
          });
          continue;
        }

        // Parse payload if passed as string
        const parsedPayload = typeof m.payload === 'string' ? JSON.parse(m.payload) : m.payload;

        if (parsedPayload && typeof parsedPayload === 'object') {
          validateIntegerMoneyFields(parsedPayload as Record<string, unknown>);
        }

        // If transaction insert, verify zero-float and double-entry invariants
        if ((m.table_name === 'transactions' || m.table_name === 'transaction') && m.operation === 'INSERT') {
          if (!parsedPayload || typeof parsedPayload !== 'object') {
            conflicts.push({
              mutationId: m.id,
              reason: 'Double-entry balance violation: missing or invalid transaction payload',
            });
            continue;
          }

          const entries = (parsedPayload as { entries?: any[] }).entries;
          if (!entries || !Array.isArray(entries) || entries.length < 2) {
            conflicts.push({
              mutationId: m.id,
              reason: 'Double-entry balance violation: transaction must contain at least two journal entries',
            });
            continue;
          }

          let debits = 0n;
          let credits = 0n;
          let hasConflict = false;

          for (const e of entries) {
            if (!e || typeof e !== 'object') {
              conflicts.push({
                mutationId: m.id,
                reason: 'Double-entry balance violation: journal entry must be a valid object',
              });
              hasConflict = true;
              break;
            }

            if (!e.account_id || typeof e.account_id !== 'string' || e.account_id.trim() === '') {
              conflicts.push({
                mutationId: m.id,
                reason: 'Double-entry balance violation: journal entry missing valid account_id',
              });
              hasConflict = true;
              break;
            }

            if (e.direction !== 'DEBIT' && e.direction !== 'CREDIT') {
              conflicts.push({
                mutationId: m.id,
                reason: `Double-entry balance violation: invalid entry direction "${e.direction}". Direction must be DEBIT or CREDIT`,
              });
              hasConflict = true;
              break;
            }

            if (e.amount_minor === undefined || e.amount_minor === null) {
              conflicts.push({
                mutationId: m.id,
                reason: 'Double-entry balance violation: journal entry missing amount_minor',
              });
              hasConflict = true;
              break;
            }

            if (typeof e.amount_minor === 'number' && !Number.isInteger(e.amount_minor)) {
              throw new Error(`Floating-point monetary amounts are prohibited: ${e.amount_minor}`);
            }

            const amount = BigInt(e.amount_minor);
            if (amount <= 0n) throw new Error('Entry amount must be > 0');

            if (e.direction === 'DEBIT') {
              debits += amount;
            } else if (e.direction === 'CREDIT') {
              credits += amount;
            }
          }

          if (hasConflict) {
            continue;
          }

          if (debits === 0n || credits === 0n) {
            conflicts.push({
              mutationId: m.id,
              reason: `Double-entry balance violation: missing debit or credit leg (debits: ${debits}, credits: ${credits})`,
            });
            continue;
          }

          if (debits !== credits) {
            conflicts.push({
              mutationId: m.id,
              reason: 'Double-entry balance violation',
            });
            continue;
          }
        }

        // Validate trip_splits exact share sums
        if (
          m.table_name === 'trip_splits' &&
          (m.operation === 'INSERT' || m.operation === 'UPDATE') &&
          parsedPayload &&
          typeof parsedPayload === 'object'
        ) {
          const p = parsedPayload as Record<string, unknown>;
          const totalMinor = parseStrictIntegerBigInt('total_amount_minor', p.total_amount_minor);
          if (totalMinor <= 0n) {
            conflicts.push({ mutationId: m.id, reason: 'trip_splits total_amount_minor must be > 0' });
            continue;
          }
          const rawSplits = typeof p.splits_json === 'string' ? JSON.parse(p.splits_json) : p.splits_json;
          if (!Array.isArray(rawSplits) || rawSplits.length === 0) {
            conflicts.push({ mutationId: m.id, reason: 'trip_splits must include non-empty splits_json' });
            continue;
          }
          let shareSum = 0n;
          for (const share of rawSplits) {
            const amt = parseStrictIntegerBigInt('splits_json.amount_minor', share?.amount_minor);
            if (amt < 0n) {
              throw new Error('Trip split share cannot be negative');
            }
            shareSum += amt;
          }
          if (shareSum !== totalMinor) {
            conflicts.push({
              mutationId: m.id,
              reason: `Trip split sum (${shareSum}) != total_amount_minor (${totalMinor})`,
            });
            continue;
          }
        }

        // Deterministic LWW check when server state metadata is attached
        if (
          parsedPayload &&
          typeof parsedPayload === 'object' &&
          !shouldClientMutationWinLWW(m, parsedPayload as Record<string, unknown>)
        ) {
          conflicts.push({
            mutationId: m.id,
            reason: `LWW conflict: server state is newer for ${m.table_name}:${m.record_id}`,
          });
          continue;
        }

        if (m.operation === 'DELETE' && V1_TOMBSTONE_TABLES.has(m.table_name)) {
          tombstonedIds.push(m.id);
        }

        appliedIds.push(m.id);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`Mutation ${m.id} failed: ${msg}`);
      }
    }

    const response: SyncReconcileResponse = {
      status: errors.length === 0 ? 'success' : 'acknowledged',
      reconciledTimestamp: serverTimestamp,
      appliedCount: appliedIds.length,
      appliedIds,
      tombstonedIds,
      conflicts,
      errors,
    };

    return jsonResponse(response as unknown as Record<string, unknown>, 200);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return jsonResponse({ error: message }, 500);
  }
}

serve(handleSyncReconcile);
