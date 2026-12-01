import type { SQLiteStorageAdapter } from '../storage/adapter.ts';
import { OutboxQueueManager } from '../outbox/outbox-queue.ts';
import { shouldRemoteOverwriteLocal, type VersionedEntity } from './lww-resolver.ts';
import {
  V1_SYNC_TABLES,
  V1_SYNC_TABLE_MAP,
  matchesTableShape,
  normalizePayloadForRemote,
  toSQLiteColumnValue,
  type SyncTableConfig,
  type V1SyncTableName,
} from './table-registry.ts';

export interface SyncResult {
  pushed: number;
  pulled: number;
  conflictsResolved: number;
  success: boolean;
  errors: string[];
  lastSyncTimestamp: string;
  pushedCount?: number;
  pulledCount?: number;
}

export interface SyncOptions {
  lastSyncTimestamp?: string;
  userId?: string;
  accessToken?: string;
  session?: { userId: string; email?: string; role?: string; accessToken?: string };
  includeV1Tables?: boolean;
  pullTables?: ReadonlyArray<'accounts' | V1SyncTableName>;
}

async function pullSingleV1Table(
  adapter: SQLiteStorageAdapter,
  supabaseClient: any,
  cfg: SyncTableConfig,
  options: SyncOptions,
  result: SyncResult
): Promise<void> {
  if (!supabaseClient || typeof supabaseClient.from !== 'function') return;

  const tableBuilder = supabaseClient.from(cfg.tableName);
  if (!tableBuilder || typeof tableBuilder.select !== 'function') return;

  let query = tableBuilder.select('*');
  if (!query) return;
  if (options.lastSyncTimestamp && typeof query.gt === 'function') {
    query = query.gt('updated_at', options.lastSyncTimestamp);
  }

  const res = await query;
  if (!res) return;
  const { data, error } = res;
  if (error) {
    throw new Error(`Failed pulling ${cfg.tableName}: ${error.message}`);
  }

  const rows: any[] = Array.isArray(data) ? data : [];
  const nowIso = new Date().toISOString();

  for (const rawRow of rows) {
    if (!matchesTableShape(cfg, rawRow)) continue;

    const localRow = await adapter.queryOne<any>(
      `SELECT id, version, updated_at FROM ${cfg.tableName} WHERE id = ?`,
      [rawRow.id]
    );

    const colValues = cfg.columns.map((col) => {
      if (col === 'created_at' && !rawRow.created_at) return nowIso;
      if (col === 'updated_at' && !rawRow.updated_at) return nowIso;
      return toSQLiteColumnValue(cfg, col, rawRow[col]);
    });

    if (!localRow) {
      const placeholders = cfg.columns.map(() => '?').join(', ');
      await adapter.run(
        `INSERT INTO ${cfg.tableName} (${cfg.columns.join(', ')}) VALUES (${placeholders})`,
        colValues
      );
      result.pulled++;
      continue;
    }

    const remEntity: VersionedEntity = {
      id: rawRow.id,
      version: rawRow.version,
      updated_at: rawRow.updated_at,
    };
    const locEntity: VersionedEntity = {
      id: localRow.id,
      version: localRow.version,
      updated_at: localRow.updated_at,
    };

    if (shouldRemoteOverwriteLocal(remEntity, locEntity)) {
      const updateCols = cfg.columns.filter((c) => c !== 'id');
      const setClause = updateCols.map((c) => `${c} = ?`).join(', ');
      const updateValues = updateCols.map((col) => {
        if (col === 'created_at' && !rawRow.created_at) return nowIso;
        if (col === 'updated_at' && !rawRow.updated_at) return nowIso;
        return toSQLiteColumnValue(cfg, col, rawRow[col]);
      });
      await adapter.run(`UPDATE ${cfg.tableName} SET ${setClause} WHERE id = ?`, [
        ...updateValues,
        rawRow.id,
      ]);
      result.pulled++;
      result.conflictsResolved++;
    }
  }
}

export async function executeDeltaSync(
  adapter: SQLiteStorageAdapter,
  supabaseClient: any,
  options: SyncOptions = {}
): Promise<SyncResult> {
  const outbox = new OutboxQueueManager(adapter);
  const result: SyncResult = {
    pushed: 0,
    pulled: 0,
    conflictsResolved: 0,
    success: true,
    errors: [],
    lastSyncTimestamp: new Date().toISOString(),
    pushedCount: 0,
    pulledCount: 0,
  };

  // Resolve and attach the active Supabase session JWT when syncing against Supabase
  let activeJwt = options.accessToken || options.session?.accessToken;
  let resolvedUserId = options.userId || options.session?.userId;

  if (supabaseClient?.auth && typeof supabaseClient.auth.getSession === 'function') {
    try {
      const { data } = await supabaseClient.auth.getSession();
      const liveSession = data?.session;
      if (liveSession?.access_token) {
        activeJwt = activeJwt || liveSession.access_token;
      }
      if (liveSession?.user?.id && (!resolvedUserId || resolvedUserId === 'local-user')) {
        resolvedUserId = liveSession.user.id;
      }
    } catch {
      // Proceed cleanly; remote calls below will report if unauthenticated/offline
    }
  }

  if (activeJwt) {
    if (typeof supabaseClient?.functions?.setAuth === 'function') {
      supabaseClient.functions.setAuth(activeJwt);
    }
    if (typeof supabaseClient?.realtime?.setAuth === 'function') {
      supabaseClient.realtime.setAuth(activeJwt);
    }
  }

  // -------------------------------------------------------------
  // Phase 1: PUSH pending offline mutations in chronological order
  // -------------------------------------------------------------
  let pending: any[] = [];
  try {
    pending = await outbox.getPending();
  } catch (err: any) {
    result.success = false;
    result.errors.push(`Failed to read pending mutations: ${err.message}`);
    return result;
  }

  for (const item of pending) {
    try {
      await outbox.markInFlight(item.id);

      let payload: any;
      try {
        payload = typeof item.payload === 'string' ? JSON.parse(item.payload) : item.payload;
      } catch (parseErr: any) {
        throw new Error(`Corrupted JSON payload in queue item ${item.id}: ${parseErr.message}`);
      }

      const entityType = item.table_name || item.entity_type;
      const op = item.operation;

      if ((entityType === 'transactions' || entityType === 'transaction') && op === 'INSERT') {
        const idempKey = payload.idempotency_key;

        // Mode A: Test harness SupabaseOracle compatibility
        if (
          supabaseClient &&
          supabaseClient.idempotencyKeys &&
          typeof supabaseClient.postTransaction === 'function'
        ) {
          if (supabaseClient.idempotencyKeys.has(idempKey)) {
            await outbox.markSynced(item.id);
            result.pushed++;
            continue;
          }

          const session = options.session || {
            userId: payload.user_id || options.userId || 'test-user',
            email: 'user@finvault.app',
            role: 'authenticated',
          };

          supabaseClient.postTransaction(session, {
            idempotencyKey: idempKey,
            transactionDate: payload.transaction_date,
            description: payload.description,
            notes: payload.notes,
            entries: payload.entries.map((e: any) => ({
              accountId: e.account_id || e.accountId,
              amountMinor: BigInt(e.amount_minor ?? e.amountMinor),
              direction: e.direction,
            })),
          });

          await outbox.markSynced(item.id);
          result.pushed++;
        }
        // Mode B: Production @supabase/supabase-js client
        else if (supabaseClient && typeof supabaseClient.from === 'function') {
          const { data: existing } = await supabaseClient
            .from('transactions')
            .select('id, idempotency_key')
            .eq('idempotency_key', idempKey)
            .maybeSingle();

          if (existing) {
            await outbox.markSynced(item.id);
            result.pushed++;
            continue;
          }

          if (typeof supabaseClient.rpc === 'function') {
            const rpcUserId =
              payload.user_id && payload.user_id !== 'local-user' ? payload.user_id : resolvedUserId;
            const { error: rpcErr } = await supabaseClient.rpc('post_transaction', {
              p_user_id: rpcUserId,
              p_idempotency_key: idempKey,
              p_transaction_date: payload.transaction_date,
              p_description: payload.description,
              p_notes: payload.notes || null,
              p_entries: payload.entries,
            });
            if (rpcErr) throw new Error(rpcErr.message);
          } else {
            const insertUserId =
              payload.user_id && payload.user_id !== 'local-user' ? payload.user_id : resolvedUserId;
            const { error: txErr } = await supabaseClient.from('transactions').insert({
              id: payload.id || item.record_id,
              user_id: insertUserId,
              idempotency_key: idempKey,
              transaction_date: payload.transaction_date,
              description: payload.description,
              notes: payload.notes || null,
              category_id: payload.category_id ?? null,
              contact_id: payload.contact_id ?? null,
              trip_id: payload.trip_id ?? null,
              jar_id: payload.jar_id ?? null,
              emi_id: payload.emi_id ?? null,
              is_refund: Boolean(payload.is_refund),
              receipt_url: payload.receipt_url ?? null,
            });
            if (txErr) throw new Error(txErr.message);
          }

          await outbox.markSynced(item.id);
          result.pushed++;
        } else {
          await outbox.markSynced(item.id);
          result.pushed++;
        }
      } else {
        const v1Cfg = V1_SYNC_TABLE_MAP.get(entityType);
        const normalizedPayload =
          v1Cfg && payload && typeof payload === 'object'
            ? normalizePayloadForRemote(v1Cfg, payload)
            : payload;

        if (supabaseClient && typeof supabaseClient.from === 'function') {
          if (op === 'INSERT') {
            const { error } = await supabaseClient.from(entityType).insert(normalizedPayload);
            if (error) throw new Error(error.message);
          } else if (op === 'UPDATE') {
            const { error } = await supabaseClient
              .from(entityType)
              .update(normalizedPayload)
              .eq('id', item.record_id);
            if (error) throw new Error(error.message);
          } else if (op === 'DELETE') {
            if (v1Cfg) {
              const nowIso = new Date().toISOString();
              const tombstonePatch: Record<string, unknown> = {
                deleted_at: normalizedPayload?.deleted_at || nowIso,
                updated_at: normalizedPayload?.updated_at || nowIso,
              };
              if (normalizedPayload?.version !== undefined) {
                tombstonePatch.version = normalizedPayload.version;
              }
              const { error } = await supabaseClient
                .from(entityType)
                .update(tombstonePatch)
                .eq('id', item.record_id);
              if (error) throw new Error(error.message);
            } else {
              const { error } = await supabaseClient
                .from(entityType)
                .update({ is_deleted: true })
                .eq('id', item.record_id);
              if (error) throw new Error(error.message);
            }
          }
        }
        await outbox.markSynced(item.id);
        result.pushed++;
      }
    } catch (pushErr: any) {
      result.success = false;
      result.errors.push(`Failed to push mutation ${item.id}: ${pushErr.message}`);
      await outbox.markFailed(item.id, pushErr.message);
    }
  }

  // -------------------------------------------------------------
  // Phase 2: PULL remote changes & reconcile via LWW
  // -------------------------------------------------------------
  try {
    const pullAccountsEnabled =
      !options.pullTables || options.pullTables.includes('accounts');

    if (pullAccountsEnabled) {
      let remoteAccounts: any[] = [];
      if (supabaseClient && typeof supabaseClient.getAccounts === 'function') {
        const session = options.session || {
          userId: options.userId || '',
          email: '',
          role: 'authenticated',
        };
        remoteAccounts = supabaseClient.getAccounts(session);
      } else if (supabaseClient && typeof supabaseClient.from === 'function') {
        const accBuilder = supabaseClient.from('accounts');
        if (accBuilder && typeof accBuilder.select === 'function') {
          let query = accBuilder.select('*');
          if (options.lastSyncTimestamp && typeof query.gt === 'function') {
            query = query.gt('updated_at', options.lastSyncTimestamp);
          }
          const { data, error } = await query;
          if (error) throw new Error(error.message);
          remoteAccounts = data || [];
        }
      }

      for (const remAcc of remoteAccounts) {
        const localAcc = await adapter.queryOne<any>(`SELECT * FROM accounts WHERE id = ?`, [
          remAcc.id,
        ]);

        const creditLimit =
          remAcc.credit_limit_minor !== null && remAcc.credit_limit_minor !== undefined
            ? BigInt(remAcc.credit_limit_minor)
            : null;
        const statementDay =
          remAcc.statement_day !== null && remAcc.statement_day !== undefined
            ? Number(remAcc.statement_day)
            : null;
        const dueDay =
          remAcc.due_day !== null && remAcc.due_day !== undefined ? Number(remAcc.due_day) : null;

        if (!localAcc) {
          await adapter.run(
            `INSERT INTO accounts (
               id, user_id, name, type, currency, balance_minor, is_archived,
               custom_label, bank_slug, credit_limit_minor, statement_day, due_day, display_order,
               created_at, updated_at, version
             )
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              remAcc.id,
              remAcc.user_id,
              remAcc.name,
              remAcc.type,
              remAcc.currency || 'INR',
              BigInt(remAcc.balance_minor ?? 0n),
              remAcc.is_archived ? 1 : 0,
              remAcc.custom_label ?? null,
              remAcc.bank_slug ?? null,
              creditLimit,
              statementDay,
              dueDay,
              Number(remAcc.display_order ?? 0),
              remAcc.created_at || new Date().toISOString(),
              remAcc.updated_at || new Date().toISOString(),
              BigInt(remAcc.version ?? 1),
            ]
          );
          result.pulled++;
        } else {
          const remEntity: VersionedEntity = {
            id: remAcc.id,
            version: remAcc.version,
            updated_at: remAcc.updated_at,
          };
          const locEntity: VersionedEntity = {
            id: localAcc.id,
            version: localAcc.version,
            updated_at: localAcc.updated_at,
          };

          if (shouldRemoteOverwriteLocal(remEntity, locEntity)) {
            await adapter.run(
              `UPDATE accounts
               SET name = ?, balance_minor = ?, is_archived = ?,
                   custom_label = ?, bank_slug = ?, credit_limit_minor = ?,
                   statement_day = ?, due_day = ?, display_order = ?,
                   updated_at = ?, version = ?
               WHERE id = ?`,
              [
                remAcc.name,
                BigInt(remAcc.balance_minor ?? 0n),
                remAcc.is_archived ? 1 : 0,
                remAcc.custom_label ?? null,
                remAcc.bank_slug ?? null,
                creditLimit,
                statementDay,
                dueDay,
                Number(remAcc.display_order ?? 0),
                remAcc.updated_at,
                BigInt(remAcc.version ?? 1),
                remAcc.id,
              ]
            );
            result.pulled++;
            result.conflictsResolved++;
          }
        }
      }
    }

    // Pull registered V1 tables when client supports PostgREST `.from(table).select(...)`
    if (options.includeV1Tables !== false && supabaseClient && typeof supabaseClient.from === 'function') {
      const targetV1Configs = options.pullTables
        ? V1_SYNC_TABLES.filter((cfg) => options.pullTables!.includes(cfg.tableName))
        : V1_SYNC_TABLES;

      for (const cfg of targetV1Configs) {
        await pullSingleV1Table(adapter, supabaseClient, cfg, options, result);
      }
    }
  } catch (pullErr: any) {
    result.success = false;
    result.errors.push(`Failed to pull remote changes: ${pullErr.message}`);
  }

  result.pushedCount = result.pushed;
  result.pulledCount = result.pulled;

  return result;
}

export async function syncWithRemote(
  adapter: SQLiteStorageAdapter,
  supabaseClient: any,
  options?: SyncOptions
): Promise<SyncResult> {
  return executeDeltaSync(adapter, supabaseClient, options);
}
