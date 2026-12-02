import * as FileSystem from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { formatCurrencyMinor, type NumberFormatLocale } from '@finvault/ui/currency';
import {
  classifyMobileTransaction,
  type MobileWorkspaceSnapshot,
} from '../db/v1-repository';
import { encryptGenericPayload } from '../crypto/vault';

function minorToDecimalText(minor: bigint): string {
  const neg = minor < 0n;
  const abs = neg ? -minor : minor;
  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, '0');
  return `${neg ? '-' : ''}${whole.toString()}.${frac}`;
}

function escapeCsvCell(raw: string): string {
  if (/[",\n\r]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function shareCsvStatementMobile(snapshot: MobileWorkspaceSnapshot): Promise<void> {
  const catMap = new Map(snapshot.categories.map((c) => [c.id, c.name]));
  const header = ['Date', 'Description', 'Type', 'Amount', 'Account', 'Category'];
  const lines = [header.join(',')];

  for (const tx of snapshot.transactions) {
    if (tx.is_deleted) continue;
    const info = classifyMobileTransaction(tx, snapshot.accounts);
    const signedAmt = info.kind === 'EXPENSE' ? -info.amountMinor : info.amountMinor;
    const row = [
      tx.transaction_date,
      tx.description,
      info.kind,
      minorToDecimalText(signedAmt),
      info.walletName,
      tx.category_id ? catMap.get(tx.category_id) ?? 'General' : 'Transfer',
    ];
    lines.push(row.map((v) => escapeCsvCell(String(v))).join(','));
  }

  const baseDir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
  if (!baseDir) throw new Error('File storage directory unavailable');
  const fileUri = `${baseDir}finvault-ledger-${snapshot.asOfDate}.csv`;
  await FileSystem.writeAsStringAsync(fileUri, lines.join('\r\n'), {
    encoding: FileSystem.EncodingType.UTF8,
  });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(fileUri, { mimeType: 'text/csv', dialogTitle: 'Export FinVault CSV' });
  }
}

export async function sharePdfStatementMobile(snapshot: MobileWorkspaceSnapshot): Promise<void> {
  const currency = snapshot.userSettings.currency_code || 'INR';
  const fmtLocale: NumberFormatLocale =
    snapshot.userSettings.number_format === 'en-US' ? 'en-US' : 'en-IN';
  const catMap = new Map(snapshot.categories.map((c) => [c.id, c.name]));

  const rowsHtml = snapshot.transactions
    .filter((t) => !t.is_deleted)
    .slice(0, 100)
    .map((tx) => {
      const info = classifyMobileTransaction(tx, snapshot.accounts);
      const signedAmt = info.kind === 'EXPENSE' ? -info.amountMinor : info.amountMinor;
      const amtStr = formatCurrencyMinor(signedAmt, {
        currencyCode: currency,
        numberFormat: fmtLocale,
        showSign: info.kind !== 'TRANSFER',
      });
      return `<tr>
        <td>${escapeHtml(tx.transaction_date)}</td>
        <td>${escapeHtml(tx.description)}</td>
        <td>${escapeHtml(tx.category_id ? catMap.get(tx.category_id) ?? 'General' : 'Transfer')}</td>
        <td>${escapeHtml(info.walletName)}</td>
        <td style="text-align:right;font-variant-numeric:tabular-nums;">${escapeHtml(amtStr)}</td>
      </tr>`;
    })
    .join('');

  const html = `
  <!DOCTYPE html>
  <html>
    <head>
      <meta charset="utf-8" />
      <style>
        body { font-family: -apple-system, sans-serif; color: #18211C; background: #FCFBF8; padding: 24px; }
        .header { background: #E3ECE0; border: 1px solid #CEDAC9; border-radius: 14px; padding: 16px; margin-bottom: 20px; }
        h1 { margin: 0 0 4px 0; font-size: 20px; color: #18211C; }
        p { margin: 0; font-size: 12px; color: #5B655D; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; }
        th, td { padding: 8px 6px; border-bottom: 1px solid #EDE9DF; text-align: left; }
        th { color: #5B655D; font-weight: 600; }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>FinVault Statement</h1>
        <p>As of ${escapeHtml(snapshot.asOfDate)} &bull; Currency: ${escapeHtml(currency)}</p>
      </div>
      <table>
        <thead>
          <tr><th>Date</th><th>Description</th><th>Category</th><th>Account</th><th style="text-align:right;">Amount</th></tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </body>
  </html>`;

  const { uri } = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Share PDF Statement' });
  }
}

export async function shareEncryptedFinVaultBackup(
  snapshot: MobileWorkspaceSnapshot,
  passphrase: string
): Promise<void> {
  const safePayload = {
    asOfDate: snapshot.asOfDate,
    accounts: snapshot.accounts.map((a) => ({ ...a, balance_minor: a.balance_minor.toString(), version: a.version.toString() })),
    transactions: snapshot.transactions.map((t) => ({
      ...t,
      version: t.version.toString(),
      entries: t.entries.map((e) => ({ ...e, amount_minor: e.amount_minor.toString() })),
    })),
    jars: snapshot.jars.map((j) => ({
      ...j,
      target_amount_minor: j.target_amount_minor.toString(),
      allocated_amount_minor: j.allocated_amount_minor.toString(),
      topped_up_minor: (j.topped_up_minor ?? 0n).toString(),
      spent_minor: (j.spent_minor ?? 0n).toString(),
      version: j.version.toString(),
    })),
  };

  const blob = await encryptGenericPayload(passphrase, safePayload);
  const envelope = JSON.stringify(
    {
      format: 'finvault-v1-encrypted-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      blob,
    },
    null,
    2
  );

  const baseDir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
  if (!baseDir) throw new Error('File storage directory unavailable');
  const fileUri = `${baseDir}finvault-backup-${snapshot.asOfDate}.finvault`;
  await FileSystem.writeAsStringAsync(fileUri, envelope, {
    encoding: FileSystem.EncodingType.UTF8,
  });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(fileUri, {
      mimeType: 'application/json',
      dialogTitle: 'Export Encrypted .finvault Archive',
    });
  }
}
