'use client';

import type { SerializedTransaction, SerializedV1CockpitState } from '../money/serialization';
import { encryptGenericPayload, decryptGenericPayload, type EncryptedVaultBlob } from '../crypto/vault';
import { formatCurrencyMinor } from '@finvault/ui/currency';

export interface ExportFilterOptions {
  fromDate?: string;
  toDate?: string;
  accountId?: string;
  categoryId?: string;
}

export interface TransactionClassification {
  kind: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  primaryWalletId: string;
  walletName: string;
  amountMinor: bigint;
  signedAmountMinor: bigint;
}

/**
 * Classifies a double-entry transaction cleanly using only BigInt integer math.
 */
export function classifyTransaction(
  tx: SerializedTransaction,
  state: SerializedV1CockpitState
): TransactionClassification {
  const accMap = new Map(state.accounts.map((a) => [a.id, a]));
  const entries = tx.entries ?? [];
  let hasIncome = false;
  let hasExpense = false;
  let incomeAmt = 0n;
  let expenseAmt = 0n;
  let debitWalletId = '';
  let creditWalletId = '';

  for (const e of entries) {
    const acc = accMap.get(e.account_id);
    if (!acc) continue;
    const amt = BigInt(e.amount_minor || '0');
    if (acc.type === 'INCOME') {
      hasIncome = true;
      incomeAmt += e.direction === 'CREDIT' ? amt : -amt;
    } else if (acc.type === 'EXPENSE') {
      hasExpense = true;
      expenseAmt += e.direction === 'DEBIT' ? amt : -amt;
    } else if (acc.type === 'ASSET' || acc.type === 'LIABILITY') {
      if (e.direction === 'DEBIT' && !debitWalletId) debitWalletId = acc.id;
      if (e.direction === 'CREDIT' && !creditWalletId) creditWalletId = acc.id;
    }
  }

  if (hasIncome) {
    const wid = debitWalletId || creditWalletId;
    const amt = incomeAmt > 0n ? incomeAmt : -incomeAmt;
    return {
      kind: 'INCOME',
      primaryWalletId: wid,
      walletName: accMap.get(wid)?.name ?? 'Wallet',
      amountMinor: amt,
      signedAmountMinor: amt,
    };
  }

  if (hasExpense) {
    const wid = creditWalletId || debitWalletId;
    const amt = expenseAmt > 0n ? expenseAmt : -expenseAmt;
    return {
      kind: 'EXPENSE',
      primaryWalletId: wid,
      walletName: accMap.get(wid)?.name ?? 'Wallet',
      amountMinor: amt,
      signedAmountMinor: -amt,
    };
  }

  const wid = creditWalletId || debitWalletId;
  const transferAmt = entries[0] ? BigInt(entries[0].amount_minor || '0') : 0n;
  const fromName = accMap.get(creditWalletId)?.name ?? 'From';
  const toName = accMap.get(debitWalletId)?.name ?? 'To';
  return {
    kind: 'TRANSFER',
    primaryWalletId: wid,
    walletName: `${fromName} -> ${toName}`,
    amountMinor: transferAmt,
    signedAmountMinor: 0n,
  };
}

export function filterTransactionsForExport(
  state: SerializedV1CockpitState,
  filters: ExportFilterOptions
): SerializedTransaction[] {
  return state.transactions.filter((tx) => {
    if (tx.is_deleted) return false;
    if (filters.fromDate && tx.transaction_date < filters.fromDate) return false;
    if (filters.toDate && tx.transaction_date > filters.toDate) return false;
    if (filters.categoryId && tx.category_id !== filters.categoryId) return false;
    if (filters.accountId) {
      const touchesAccount = (tx.entries ?? []).some((e) => e.account_id === filters.accountId);
      if (!touchesAccount) return false;
    }
    return true;
  });
}

export function minorToPlainDecimal(minor: bigint): string {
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

export function buildTransactionsCsvString(
  state: SerializedV1CockpitState,
  filters: ExportFilterOptions = {}
): string {
  const catMap = new Map(state.categories.map((c) => [c.id, c.name]));
  const contactMap = new Map(state.contacts.map((c) => [c.id, c.name]));
  const tripMap = new Map(state.trips.map((t) => [t.id, t.name]));
  const rows = filterTransactionsForExport(state, filters);

  const header = [
    'Date',
    'Description',
    'Type',
    'Amount',
    'Currency',
    'Account',
    'Category',
    'Contact',
    'Trip',
    'Refund',
    'Notes',
  ];

  const lines = [header.join(',')];
  for (const tx of rows) {
    const info = classifyTransaction(tx, state);
    const vals = [
      tx.transaction_date,
      tx.description,
      info.kind,
      minorToPlainDecimal(info.kind === 'EXPENSE' ? -info.amountMinor : info.amountMinor),
      state.userSettings.currency_code || 'INR',
      info.walletName,
      tx.category_id ? catMap.get(tx.category_id) ?? 'Uncategorized' : 'Transfer',
      tx.contact_id ? contactMap.get(tx.contact_id) ?? '' : '',
      tx.trip_id ? tripMap.get(tx.trip_id) ?? '' : '',
      tx.is_refund ? 'Yes' : 'No',
      tx.notes ?? '',
    ];
    lines.push(vals.map((v) => escapeCsvCell(String(v))).join(','));
  }

  return lines.join('\r\n');
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function columnLetters(zeroBasedIdx: number): string {
  let n = zeroBasedIdx;
  let s = '';
  while (n >= 0) {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = ((n - (n % 26)) / 26) - 1;
  }
  return s;
}

type CellVal = string | { num: string };

function buildWorksheetXml(rows: CellVal[][]): string {
  const xmlRows = rows
    .map((cols, rIdx) => {
      const rNum = rIdx + 1;
      const cells = cols
        .map((cell, cIdx) => {
          const ref = `${columnLetters(cIdx)}${rNum}`;
          if (typeof cell === 'object' && cell !== null && 'num' in cell) {
            return `<c r="${ref}" t="n"><v>${escapeXml(cell.num)}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(String(cell))}</t></is></c>`;
        })
        .join('');
      return `<row r="${rNum}">${cells}</row>`;
    })
    .join('');

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<sheetData>${xmlRows}</sheetData></worksheet>`
  );
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function packZipStore(entries: Array<{ name: string; data: Uint8Array }>): Uint8Array {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const data = entry.data;
    const sum = crc32(data);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const ldv = new DataView(localHeader.buffer);
    ldv.setUint32(0, 0x04034b50, true);
    ldv.setUint16(4, 20, true);
    ldv.setUint16(6, 0x0800, true);
    ldv.setUint16(8, 0, true); // store (uncompressed)
    ldv.setUint16(10, 0, true);
    ldv.setUint16(12, 0x5421, true);
    ldv.setUint32(14, sum, true);
    ldv.setUint32(18, data.length, true);
    ldv.setUint32(22, data.length, true);
    ldv.setUint16(26, nameBytes.length, true);
    ldv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cdv = new DataView(centralHeader.buffer);
    cdv.setUint32(0, 0x02014b50, true);
    cdv.setUint16(4, 20, true);
    cdv.setUint16(6, 20, true);
    cdv.setUint16(8, 0x0800, true);
    cdv.setUint16(10, 0, true);
    cdv.setUint16(12, 0, true);
    cdv.setUint16(14, 0x5421, true);
    cdv.setUint32(16, sum, true);
    cdv.setUint32(20, data.length, true);
    cdv.setUint32(24, data.length, true);
    cdv.setUint16(28, nameBytes.length, true);
    cdv.setUint16(30, 0, true);
    cdv.setUint16(32, 0, true);
    cdv.setUint16(34, 0, true);
    cdv.setUint16(36, 0, true);
    cdv.setUint32(38, 0, true);
    cdv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    localParts.push(localHeader, data);
    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  let centralSize = 0;
  for (const c of centralParts) centralSize += c.length;

  const endRecord = new Uint8Array(22);
  const edv = new DataView(endRecord.buffer);
  edv.setUint32(0, 0x06054b50, true);
  edv.setUint16(4, 0, true);
  edv.setUint16(6, 0, true);
  edv.setUint16(8, entries.length, true);
  edv.setUint16(10, entries.length, true);
  edv.setUint32(12, centralSize, true);
  edv.setUint32(16, offset, true);
  edv.setUint16(20, 0, true);

  const totalLen = offset + centralSize + endRecord.length;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const part of localParts) {
    out.set(part, pos);
    pos += part.length;
  }
  for (const part of centralParts) {
    out.set(part, pos);
    pos += part.length;
  }
  out.set(endRecord, pos);
  return out;
}

/**
 * Generates a genuine multi-sheet OOXML .xlsx workbook with 4 sheets:
 * Summary, Transactions, Accounts_Jars, Contacts_Splits.
 */
export function buildXlsxBytes(
  state: SerializedV1CockpitState,
  filters: ExportFilterOptions = {}
): Uint8Array {
  const catMap = new Map(state.categories.map((c) => [c.id, c.name]));
  const contactMap = new Map(state.contacts.map((c) => [c.id, c.name]));
  const rows = filterTransactionsForExport(state, filters);

  let totalIncome = 0n;
  let totalExpense = 0n;
  const txRows: CellVal[][] = [
    ['Date', 'Description', 'Type', 'Amount', 'Account', 'Category', 'Contact', 'Refund', 'Notes'],
  ];

  for (const tx of rows) {
    const info = classifyTransaction(tx, state);
    if (info.kind === 'INCOME') totalIncome += info.amountMinor;
    if (info.kind === 'EXPENSE') totalExpense += info.amountMinor;
    txRows.push([
      tx.transaction_date,
      tx.description,
      info.kind,
      { num: minorToPlainDecimal(info.kind === 'EXPENSE' ? -info.amountMinor : info.amountMinor) },
      info.walletName,
      tx.category_id ? catMap.get(tx.category_id) ?? 'Uncategorized' : 'Transfer',
      tx.contact_id ? contactMap.get(tx.contact_id) ?? '' : '',
      tx.is_refund ? 'Yes' : 'No',
      tx.notes ?? '',
    ]);
  }

  const summaryRows: CellVal[][] = [
    ['FinVault Personal Finance Statement'],
    ['Account Holder', state.userName],
    ['Email', state.userEmail],
    ['Currency', state.userSettings.currency_code || 'INR'],
    ['Exported Date', state.asOfDate],
    ['Filtered Transactions', { num: String(rows.length) }],
    ['Filtered Income', { num: minorToPlainDecimal(totalIncome) }],
    ['Filtered Expenses', { num: minorToPlainDecimal(totalExpense) }],
    ['Filtered Net Savings', { num: minorToPlainDecimal(totalIncome - totalExpense) }],
  ];

  const accountRows: CellVal[][] = [['Kind', 'Name / Label', 'Type', 'Balance / Allocated', 'Target']];
  for (const a of state.accounts) {
    if (a.type === 'ASSET' || a.type === 'LIABILITY') {
      accountRows.push([
        'Account',
        `${a.name}${a.custom_label ? ` (${a.custom_label})` : ''}`,
        a.type,
        { num: minorToPlainDecimal(BigInt(a.balance_minor)) },
        a.credit_limit_minor ? { num: minorToPlainDecimal(BigInt(a.credit_limit_minor)) } : '',
      ]);
    }
  }
  for (const j of state.jars) {
    accountRows.push([
      'Savings Jar',
      j.name,
      j.jar_type,
      { num: minorToPlainDecimal(BigInt(j.allocated_amount_minor)) },
      { num: minorToPlainDecimal(BigInt(j.target_amount_minor)) },
    ]);
  }

  const contactRows: CellVal[][] = [['Record Type', 'Counterparty / Trip', 'Direction / Status', 'Remaining Balance']];
  for (const iou of state.ious) {
    if (iou.is_deleted) continue;
    contactRows.push([
      'IOU',
      iou.counterparty_name,
      `${iou.direction} (${iou.status})`,
      { num: minorToPlainDecimal(BigInt(iou.remaining_balance_minor)) },
    ]);
  }

  const enc = new TextEncoder();
  const sheets = [
    { name: 'Summary', rows: summaryRows },
    { name: 'Transactions', rows: txRows },
    { name: 'Accounts_Jars', rows: accountRows },
    { name: 'Contacts_Splits', rows: contactRows },
  ];

  const contentTypes =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    sheets
      .map(
        (_, i) =>
          `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
      )
      .join('') +
    '</Types>';

  const rootRels =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '</Relationships>';

  const workbookXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheets>' +
    sheets.map((s, i) => `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') +
    '</sheets></workbook>';

  const workbookRels =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    sheets
      .map(
        (_, i) =>
          `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
      )
      .join('') +
    '</Relationships>';

  const zipFiles = [
    { name: '[Content_Types].xml', data: enc.encode(contentTypes) },
    { name: '_rels/.rels', data: enc.encode(rootRels) },
    { name: 'xl/workbook.xml', data: enc.encode(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', data: enc.encode(workbookRels) },
    ...sheets.map((s, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      data: enc.encode(buildWorksheetXml(s.rows)),
    })),
  ];

  return packZipStore(zipFiles);
}

function escapePdfText(raw: string): string {
  // Strip non-Latin1 safely for standard Helvetica encoding
  let ascii = '';
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code >= 32 && code <= 126) {
      ascii += raw[i]!;
    } else if (raw[i] === '\u20b9') {
      ascii += 'INR ';
    } else {
      ascii += ' ';
    }
  }
  return ascii.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

/**
 * Generates a clean multi-page formatted PDF statement (%PDF-1.4) with Helvetica layout.
 */
export function buildStatementPdfBytes(
  state: SerializedV1CockpitState,
  filters: ExportFilterOptions = {}
): Uint8Array {
  const rows = filterTransactionsForExport(state, filters);
  const catMap = new Map(state.categories.map((c) => [c.id, c.name]));
  const currency = state.userSettings.currency_code || 'INR';
  const format = state.userSettings.number_format === 'en-US' ? 'en-US' : 'en-IN';

  let incomeMinor = 0n;
  let expenseMinor = 0n;
  for (const tx of rows) {
    const info = classifyTransaction(tx, state);
    if (info.kind === 'INCOME') incomeMinor += info.amountMinor;
    if (info.kind === 'EXPENSE') expenseMinor += info.amountMinor;
  }

  const linesPerPage = 38;
  const pageChunks: SerializedTransaction[][] = [];
  for (let i = 0; i < rows.length; i += linesPerPage) {
    pageChunks.push(rows.slice(i, i + linesPerPage));
  }
  if (pageChunks.length === 0) pageChunks.push([]);

  const objects: string[] = [];
  // Obj 1: Catalog, Obj 2: Pages, Obj 3: Helvetica font, Obj 4: Helvetica-Bold font
  objects.push('1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n');

  const pageObjIds: number[] = [];
  const pageStreams: string[] = [];

  for (let p = 0; p < pageChunks.length; p++) {
    const chunk = pageChunks[p]!;
    const cmds: string[] = [];
    // Soft ivory backdrop accent bar
    cmds.push('0.96 0.95 0.92 rg 36 742 540 50 re f');
    cmds.push('0.18 0.40 0.25 rg 36 742 6 50 re f');
    cmds.push('BT /F2 16 Tf 0.09 0.13 0.11 rg 52 770 Td (FinVault Ledger Statement) Tj ET');
    cmds.push(
      `BT /F1 9 Tf 0.35 0.40 0.36 rg 52 754 Td (${escapePdfText(
        `${state.userName} (${state.userEmail})  |  As of ${state.asOfDate}  |  Page ${p + 1} of ${pageChunks.length}`
      )}) Tj ET`
    );

    let y = 716;
    if (p === 0) {
      const summaryLine = `Transactions: ${rows.length}   Income: ${formatCurrencyMinor(incomeMinor, {
        currencyCode: currency,
        numberFormat: format,
      })}   Expenses: ${formatCurrencyMinor(expenseMinor, {
        currencyCode: currency,
        numberFormat: format,
      })}`;
      cmds.push(`BT /F2 10 Tf 0.09 0.13 0.11 rg 40 ${y} Td (${escapePdfText(summaryLine)}) Tj ET`);
      y -= 22;
    }

    cmds.push(`BT /F2 9 Tf 0.35 0.40 0.36 rg 40 ${y} Td (Date) Tj 105 0 Td (Description) Tj 210 0 Td (Category) Tj 100 0 Td (Account) Tj 75 0 Td (Amount) Tj ET`);
    y -= 6;
    cmds.push(`0.85 0.82 0.76 RG 1 w 40 ${y} m 576 ${y} l S`);
    y -= 14;

    for (const tx of chunk) {
      const info = classifyTransaction(tx, state);
      const catName = tx.category_id ? catMap.get(tx.category_id) ?? 'General' : 'Transfer';
      const amtText = formatCurrencyMinor(
        info.kind === 'EXPENSE' ? -info.amountMinor : info.amountMinor,
        { currencyCode: currency, numberFormat: format, showSign: true }
      );
      const descClip = tx.description.length > 34 ? `${tx.description.slice(0, 31)}...` : tx.description;
      const acctClip = info.walletName.length > 14 ? `${info.walletName.slice(0, 12)}..` : info.walletName;
      cmds.push(
        `BT /F1 8.5 Tf 0.09 0.13 0.11 rg 40 ${y} Td (${escapePdfText(
          tx.transaction_date
        )}) Tj 65 0 Td (${escapePdfText(descClip)}) Tj 210 0 Td (${escapePdfText(
          catName.slice(0, 16)
        )}) Tj 100 0 Td (${escapePdfText(acctClip)}) Tj 75 0 Td (${escapePdfText(amtText)}) Tj ET`
      );
      y -= 15;
    }

    pageStreams.push(cmds.join('\n'));
  }

  const firstPageObjNum = 5;
  for (let p = 0; p < pageStreams.length; p++) {
    pageObjIds.push(firstPageObjNum + p * 2);
  }

  objects.push(
    `2 0 obj << /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >> endobj\n`
  );
  objects.push('3 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n');
  objects.push('4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj\n');

  for (let p = 0; p < pageStreams.length; p++) {
    const pageId = firstPageObjNum + p * 2;
    const contentId = pageId + 1;
    const stream = pageStreams[p]!;
    objects.push(
      `${pageId} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >> endobj\n`
    );
    objects.push(
      `${contentId} 0 obj << /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`
    );
  }

  const enc = new TextEncoder();
  const header = '%PDF-1.4\n';
  let body = '';
  const offsets: number[] = [0];
  let runningOffset = header.length;

  for (const obj of objects) {
    offsets.push(runningOffset);
    body += obj;
    runningOffset += obj.length;
  }

  const xrefOffset = runningOffset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  const trailer = `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return enc.encode(header + body + xref + trailer);
}

export interface EncryptedBackupEnvelope {
  format: 'finvault-v1-encrypted-backup';
  version: 1;
  exportedAt: string;
  userEmail: string;
  blob: EncryptedVaultBlob;
}

export async function buildEncryptedFinVaultBackup(
  state: SerializedV1CockpitState,
  passphrase: string
): Promise<string> {
  const blob = await encryptGenericPayload(passphrase, state);
  const envelope: EncryptedBackupEnvelope = {
    format: 'finvault-v1-encrypted-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    userEmail: state.userEmail,
    blob,
  };
  return JSON.stringify(envelope, null, 2);
}

export async function parseEncryptedFinVaultBackup(
  rawJson: string,
  passphrase: string
): Promise<SerializedV1CockpitState> {
  const parsed = JSON.parse(rawJson) as EncryptedBackupEnvelope;
  if (!parsed || parsed.format !== 'finvault-v1-encrypted-backup' || !parsed.blob) {
    throw new Error('Selected file is not a valid .finvault encrypted backup.');
  }
  const state = await decryptGenericPayload<SerializedV1CockpitState>(passphrase, parsed.blob);
  if (!state || !Array.isArray(state.accounts) || !Array.isArray(state.transactions)) {
    throw new Error('Decrypted backup payload is missing core ledger structures.');
  }
  return state;
}

export function triggerBrowserDownload(
  filename: string,
  content: string | Uint8Array,
  mimeType: string
) {
  const blobPart =
    typeof content === 'string'
      ? content
      : new Uint8Array(content.buffer.slice(content.byteOffset, content.byteOffset + content.byteLength) as ArrayBuffer);
  const blob = new Blob([blobPart], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
