import React, { createContext, useContext, useEffect, useState } from 'react';
import * as SQLite from 'expo-sqlite';
import {
  initDatabase,
  ClientLedgerOperations,
  executeDeltaSync,
  type SQLiteStorageAdapter,
} from '@finvault/sync-engine';
import { ExpoSQLiteAdapter } from '../lib/storage/expo-sqlite-adapter';
import { FinVaultMobileRepository } from '../lib/db/v1-repository';
import { supabase } from '../lib/supabase/client';
import { useAuth } from './AuthProvider';

interface DatabaseContextValue {
  isReady: boolean;
  isProvisioned: boolean;
  adapter: SQLiteStorageAdapter | null;
  operations: ClientLedgerOperations | null;
  repository: FinVaultMobileRepository | null;
  error: Error | null;
}

const DatabaseContext = createContext<DatabaseContextValue>({
  isReady: false,
  isProvisioned: false,
  adapter: null,
  operations: null,
  repository: null,
  error: null,
});

export const DatabaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { userId, session, isAuthLoading } = useAuth();
  const [isReady, setIsReady] = useState(false);
  const [isProvisioned, setIsProvisioned] = useState(false);
  const [adapter, setAdapter] = useState<SQLiteStorageAdapter | null>(null);
  const [operations, setOperations] = useState<ClientLedgerOperations | null>(null);
  const [repository, setRepository] = useState<FinVaultMobileRepository | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let mounted = true;

    async function initDb() {
      try {
        const sqliteDb = await SQLite.openDatabaseAsync('finvault.db');
        const sqliteAdapter = new ExpoSQLiteAdapter(sqliteDb);
        await initDatabase('finvault.db', sqliteAdapter);
        const ops = new ClientLedgerOperations(sqliteAdapter);
        const repo = new FinVaultMobileRepository(sqliteAdapter);

        if (mounted) {
          setAdapter(sqliteAdapter);
          setOperations(ops);
          setRepository(repo);
          setIsReady(true);
        }
      } catch (err: unknown) {
        if (mounted) {
          setError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    }

    initDb();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isReady || !adapter || !operations || !repository || isAuthLoading) return;
    let mounted = true;
    setIsProvisioned(false);

    async function ensureUserAccounts() {
      if (!adapter || !operations || !repository) return;
      try {
        let accounts = await operations.getAccounts(userId);

        if (accounts.length === 0 && session?.access_token && userId !== 'local-user') {
          try {
            await executeDeltaSync(adapter, supabase, {
              userId,
              accessToken: session.access_token,
            });
            accounts = await operations.getAccounts(userId);
          } catch (syncErr) {
            console.warn('[FinVault DB] Initial remote pull failed (continuing offline):', syncErr);
          }
        }

        await repository.ensureStarterDataForUser(userId);

        if (mounted) {
          setIsProvisioned(true);
        }
      } catch (err: unknown) {
        if (mounted) {
          setError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    }

    void ensureUserAccounts();
    return () => {
      mounted = false;
    };
  }, [isReady, adapter, operations, repository, isAuthLoading, userId, session?.access_token]);

  return (
    <DatabaseContext.Provider
      value={{ isReady, isProvisioned, adapter, operations, repository, error }}
    >
      {children}
    </DatabaseContext.Provider>
  );
};

export function useFinVaultDatabase() {
  const ctx = useContext(DatabaseContext);
  if (!ctx) {
    throw new Error('useFinVaultDatabase must be used within DatabaseProvider');
  }
  return ctx;
}
