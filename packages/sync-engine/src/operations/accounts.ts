import type { SQLiteStorageAdapter } from '../storage/adapter.ts';
import type { Account } from '@finvault/db-types';

function mapAccountRow(r: any): Account {
  return {
    id: r.id,
    user_id: r.user_id,
    name: r.name,
    type: r.type,
    currency: r.currency,
    balance_minor: BigInt(r.balance_minor),
    is_archived: Boolean(r.is_archived),
    custom_label: r.custom_label ?? null,
    bank_slug: r.bank_slug ?? null,
    credit_limit_minor:
      r.credit_limit_minor !== null && r.credit_limit_minor !== undefined
        ? BigInt(r.credit_limit_minor)
        : null,
    statement_day:
      r.statement_day !== null && r.statement_day !== undefined ? Number(r.statement_day) : null,
    due_day: r.due_day !== null && r.due_day !== undefined ? Number(r.due_day) : null,
    display_order: r.display_order !== null && r.display_order !== undefined ? Number(r.display_order) : 0,
    created_at: r.created_at,
    updated_at: r.updated_at,
    version: BigInt(r.version ?? 1),
  };
}

export class AccountsOperations {
  private adapter: SQLiteStorageAdapter;

  constructor(adapter: SQLiteStorageAdapter) {
    this.adapter = adapter;
  }

  public async getAccounts(userId?: string): Promise<Account[]> {
    let sql = `SELECT * FROM accounts WHERE is_archived = 0`;
    const params: unknown[] = [];
    if (userId) {
      sql += ` AND user_id = ?`;
      params.push(userId);
    }
    sql += ` ORDER BY display_order ASC, created_at ASC`;
    const rows = await this.adapter.query<any>(sql, params);
    return rows.map(mapAccountRow);
  }

  public async getAccountById(id: string): Promise<Account | null> {
    const row = await this.adapter.queryOne<any>(`SELECT * FROM accounts WHERE id = ?`, [id]);
    if (!row) return null;
    return mapAccountRow(row);
  }
}
