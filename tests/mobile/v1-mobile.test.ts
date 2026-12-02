import { beforeEach, describe, test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import {
  CLIENT_SQLITE_SCHEMA,
  NodeSQLiteAdapter,
  initDatabase,
} from '../../packages/sync-engine/src/index.ts';
import { FinVaultMobileRepository } from '../../apps/mobile/src/lib/db/v1-repository.ts';
import {
  DEMO_VAULT_PASSPHRASE,
  decryptGenericPayload,
  decryptVaultSecretPayload,
  encryptGenericPayload,
  encryptVaultSecretPayload,
} from '../../apps/mobile/src/lib/crypto/vault.ts';

describe('FinVault Mobile V1 SQLite Repository & Hermes Vault Crypto', () => {
  let adapter: NodeSQLiteAdapter;
  let repo: FinVaultMobileRepository;
  const userId = `u-${crypto.randomUUID()}`;

  beforeEach(async () => {
    adapter = new NodeSQLiteAdapter(':memory:');
    await adapter.exec('PRAGMA foreign_keys = ON;');
    await adapter.exec(CLIENT_SQLITE_SCHEMA);
    await initDatabase(':memory:', adapter);
    repo = new FinVaultMobileRepository(adapter);
    await repo.ensureStarterDataForUser(userId);
  });

  test('VM01: seeds complete Organic Paper starter workspace idempotently across 17 tables', async () => {
    await repo.ensureStarterDataForUser(userId); // Second call must be idempotent
    const snap = await repo.loadSnapshot(userId);

    assert.equal(snap.accounts.filter((a) => !a.is_archived && a.type === 'ASSET').length, 3);
    assert.equal(snap.accounts.filter((a) => !a.is_archived && a.type === 'LIABILITY').length, 1);
    assert.equal(snap.jars.length, 3);
    assert.equal(snap.emis.length, 1);
    assert.equal(snap.contacts.length, 4);
    assert.equal(snap.trips.length, 1);
    assert.equal(snap.vaultSecrets.length, 3);
    assert.equal(snap.transactions.length, 9);
    assert.equal(snap.categories.length, 12);
    assert.equal(snap.monthlyPulse.length, 6);

    const axisVault = snap.vaultSecrets.find((v) => v.last4 === '4821')!;
    const decryptedAxis = await decryptVaultSecretPayload(DEMO_VAULT_PASSPHRASE, axisVault);
    assert.equal(decryptedAxis.fullNumber, '5241 8810 2934 4821');
  });

  test('VM02: records expense with jar auto-top-up & card bill reserve inside 50ms SLA with balanced double-entry', async () => {
    const snapBefore = await repo.loadSnapshot(userId);
    const creditCard = snapBefore.accounts.find((a) => a.type === 'LIABILITY')!;
    const assetWallet = snapBefore.accounts.find((a) => a.type === 'ASSET')!;
    const jar = snapBefore.jars[0]!;
    const cat = snapBefore.categories[0]!;

    const t0 = performance.now();
    const tx = await repo.recordExpense(userId, {
      amountMinor: 25000n,
      walletAccountId: creditCard.id,
      categoryId: cat.id,
      description: 'Test Card Expense From Jar',
      transactionDate: snapBefore.asOfDate,
      jarId: jar.id,
      jarAutoTopUpMinor: 5000n,
      jarSourceAccountId: assetWallet.id,
      isCreditCard: true,
    });
    const elapsedMs = performance.now() - t0;

    assert.ok(elapsedMs < 50, `Expected sub-50ms local write, got ${elapsedMs.toFixed(2)}ms`);

    const entries = await adapter.query<{ direction: string; amount_minor: number | bigint }>(
      `SELECT direction, amount_minor FROM journal_entries WHERE transaction_id = ?`,
      [tx.id]
    );
    let debits = 0n;
    let credits = 0n;
    for (const e of entries) {
      if (e.direction === 'DEBIT') debits += BigInt(e.amount_minor);
      else credits += BigInt(e.amount_minor);
    }
    assert.equal(debits, 25000n);
    assert.equal(credits, 25000n);

    const snapAfter = await repo.loadSnapshot(userId);
    const createdReserve = snapAfter.cardBillReserves.find(
      (r) => r.credit_card_account_id === creditCard.id && r.reserved_minor === 25000n
    );
    assert.ok(createdReserve, 'Card bill reserve must be created for jar-backed credit card expense');
  });

  test('VM03: creates and forecloses EMI schedule cleanly using BigInt integer arithmetic', async () => {
    const snap0 = await repo.loadSnapshot(userId);
    const wallet = snap0.accounts.find((a) => a.type === 'ASSET')!;

    await repo.createEmi(userId, {
      title: 'Studio Monitor EMI',
      principalMinor: 360000n,
      totalInstallments: 6,
      interestRateBps: 0,
      accountId: wallet.id,
    });

    const snap1 = await repo.loadSnapshot(userId);
    const created = snap1.emis.find((e) => e.title === 'Studio Monitor EMI')!;
    assert.equal(created.installment_minor, 60000n);
    assert.equal(created.status, 'active');

    await repo.payEmi(userId, {
      emi: created,
      walletAccountId: wallet.id,
      amountMinor: 360000n,
      foreclose: true,
    });

    const snap2 = await repo.loadSnapshot(userId);
    const closed = snap2.emis.find((e) => e.id === created.id)!;
    assert.equal(closed.status, 'foreclosed');
    assert.equal(closed.paid_installments, 6);
  });

  test('VM04: Hermes AES-256-GCM Vault encrypts without plaintext leaks and rejects wrong passphrases', async () => {
    const secretPayload = {
      fullNumber: '4532  8910  4421  9876',
      expiry: '08/29',
      cvv: '412',
      holderName: 'Aarav Sharma',
    };

    const blob = await encryptVaultSecretPayload('strong-organic-pass-2026', secretPayload);
    assert.ok(blob.ciphertext_b64.length > 24);
    assert.equal(blob.ciphertext_b64.includes('4532'), false, 'Ciphertext must not leak PAN digits');
    assert.equal(blob.ciphertext_b64.includes('Aarav'), false, 'Ciphertext must not leak cardholder');

    const decoded = await decryptVaultSecretPayload('strong-organic-pass-2026', blob);
    assert.deepEqual(decoded, secretPayload);

    await assert.rejects(
      () => decryptVaultSecretPayload('wrong-passphrase', blob),
      /Incorrect vault passphrase/i
    );

    const genericBlob = await encryptGenericPayload('backup-key-99', { totalMinor: '987654321' });
    const decodedGeneric = await decryptGenericPayload<{ totalMinor: string }>('backup-key-99', genericBlob);
    assert.equal(decodedGeneric.totalMinor, '987654321');
  });
});
