'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, FileSpreadsheet, FileText, Lock, X } from 'lucide-react';
import { TactileSurface, useFinVaultTheme } from '@finvault/ui';
import {
  buildEncryptedFinVaultBackup,
  buildStatementPdfBytes,
  buildTransactionsCsvString,
  buildXlsxBytes,
  filterTransactionsForExport,
  triggerBrowserDownload,
} from '../../lib/export/exporters';
import { animateOverlayEnter } from '../../lib/motion';
import { useOverlayDepth } from '../providers/MotionShellProvider';
import { useFinVaultWorkspace } from '../providers/FinVaultWebProvider';

interface ExportDataModalProps {
  open: boolean;
  onClose: () => void;
  defaultFromDate?: string;
  defaultToDate?: string;
  defaultAccountId?: string;
  defaultCategoryId?: string;
}

export const ExportDataModal: React.FC<ExportDataModalProps> = ({
  open,
  onClose,
  defaultFromDate = '',
  defaultToDate = '',
  defaultAccountId = '',
  defaultCategoryId = '',
}) => {
  const { tokens } = useFinVaultTheme();
  const { state } = useFinVaultWorkspace();

  const [fromDate, setFromDate] = useState(defaultFromDate);
  const [toDate, setToDate] = useState(defaultToDate);
  const [accountId, setAccountId] = useState(defaultAccountId);
  const [categoryId, setCategoryId] = useState(defaultCategoryId);
  const [backupPassphrase, setBackupPassphrase] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [mounted, setMounted] = useState(false);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useOverlayDepth(open);

  useEffect(() => {
    if (!open || !mounted) return;
    return animateOverlayEnter(panelRef.current, backdropRef.current, { centered: true });
  }, [open, mounted]);

  if (!open || !mounted || typeof document === 'undefined') return null;

  const filters = {
    fromDate: fromDate || undefined,
    toDate: toDate || undefined,
    accountId: accountId || undefined,
    categoryId: categoryId || undefined,
  };

  const matchedCount = filterTransactionsForExport(state, filters).length;

  const handleDownloadCsv = () => {
    const csv = buildTransactionsCsvString(state, filters);
    triggerBrowserDownload(`finvault-ledger-${state.asOfDate}.csv`, csv, 'text/csv;charset=utf-8');
    setStatusMsg(`Exported ${matchedCount} transactions as CSV.`);
  };

  const handleDownloadXlsx = () => {
    const bytes = buildXlsxBytes(state, filters);
    triggerBrowserDownload(
      `finvault-workbook-${state.asOfDate}.xlsx`,
      bytes,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    setStatusMsg(`Exported 4-sheet XLSX workbook (${matchedCount} rows).`);
  };

  const handleDownloadPdf = () => {
    const bytes = buildStatementPdfBytes(state, filters);
    triggerBrowserDownload(`finvault-statement-${state.asOfDate}.pdf`, bytes, 'application/pdf');
    setStatusMsg(`Exported formatted PDF statement (${matchedCount} rows).`);
  };

  const handleDownloadEncrypted = async () => {
    setStatusMsg(null);
    if (backupPassphrase.trim().length < 4) {
      setStatusMsg('Enter a passphrase (at least 4 characters) to encrypt the .finvault backup.');
      return;
    }
    setIsExporting(true);
    try {
      const payload = await buildEncryptedFinVaultBackup(state, backupPassphrase.trim());
      triggerBrowserDownload(
        `finvault-backup-${state.asOfDate}.finvault`,
        payload,
        'application/json'
      );
      setStatusMsg('Exported AES-256-GCM encrypted .finvault archive.');
      setBackupPassphrase('');
    } finally {
      setIsExporting(false);
    }
  };

  const liquidAccounts = state.accounts.filter(
    (a) => a.type === 'ASSET' || a.type === 'LIABILITY'
  );

  return createPortal(
    <div
      ref={backdropRef}
      className="!mt-0 fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(17, 21, 19, 0.48)', backdropFilter: 'blur(6px)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Export Financial Data"
    >
      <div
        ref={panelRef}
        className="w-full max-w-lg rounded-3xl p-6 space-y-4 max-h-[92vh] overflow-y-auto"
        style={{ backgroundColor: tokens.card, border: `1px solid ${tokens.cardBorder}` }}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-semibold" style={{ color: tokens.inkPrimary }}>
              Export Data &amp; Statements
            </h3>
            <p className="text-xs tabular-nums" style={{ color: tokens.inkSecondary }}>
              {matchedCount} transactions match current filters
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close export modal">
            <X size={18} style={{ color: tokens.inkSecondary }} />
          </button>
        </div>

        {/* Filter Controls */}
        <div
          className="rounded-2xl p-3.5 grid grid-cols-2 gap-2.5 text-xs"
          style={{ backgroundColor: tokens.recessed }}
        >
          <label className="space-y-1">
            <span style={{ color: tokens.inkSecondary }}>From Date</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full rounded-xl px-2.5 py-1.5 text-xs tabular-nums"
              style={{
                backgroundColor: tokens.card,
                border: `1px solid ${tokens.cardBorder}`,
                color: tokens.inkPrimary,
              }}
            />
          </label>
          <label className="space-y-1">
            <span style={{ color: tokens.inkSecondary }}>To Date</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full rounded-xl px-2.5 py-1.5 text-xs tabular-nums"
              style={{
                backgroundColor: tokens.card,
                border: `1px solid ${tokens.cardBorder}`,
                color: tokens.inkPrimary,
              }}
            />
          </label>
          <label className="space-y-1">
            <span style={{ color: tokens.inkSecondary }}>Account</span>
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="w-full rounded-xl px-2.5 py-1.5 text-xs"
              style={{
                backgroundColor: tokens.card,
                border: `1px solid ${tokens.cardBorder}`,
                color: tokens.inkPrimary,
              }}
            >
              <option value="">All Accounts</option>
              {liquidAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span style={{ color: tokens.inkSecondary }}>Category</span>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full rounded-xl px-2.5 py-1.5 text-xs"
              style={{
                backgroundColor: tokens.card,
                border: `1px solid ${tokens.cardBorder}`,
                color: tokens.inkPrimary,
              }}
            >
              <option value="">All Categories</option>
              {state.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Standard Document Formats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <TactileSurface
            data-testid="export-csv-btn"
            onClick={handleDownloadCsv}
            className="rounded-2xl p-3 flex flex-col items-start gap-1.5 text-left"
            style={{
              backgroundColor: tokens.recessed,
              border: `1px solid ${tokens.cardBorder}`,
              color: tokens.inkPrimary,
            }}
          >
            <Download size={16} style={{ color: tokens.accent }} />
            <div className="text-xs font-semibold">CSV Table</div>
            <div className="text-[11px]" style={{ color: tokens.inkSecondary }}>
              Clean UTF-8 ledger rows
            </div>
          </TactileSurface>

          <TactileSurface
            data-testid="export-xlsx-btn"
            onClick={handleDownloadXlsx}
            className="rounded-2xl p-3 flex flex-col items-start gap-1.5 text-left"
            style={{
              backgroundColor: tokens.recessed,
              border: `1px solid ${tokens.cardBorder}`,
              color: tokens.inkPrimary,
            }}
          >
            <FileSpreadsheet size={16} style={{ color: tokens.accent }} />
            <div className="text-xs font-semibold">Excel (.xlsx)</div>
            <div className="text-[11px]" style={{ color: tokens.inkSecondary }}>
              4-sheet workbook
            </div>
          </TactileSurface>

          <TactileSurface
            data-testid="export-pdf-btn"
            onClick={handleDownloadPdf}
            className="rounded-2xl p-3 flex flex-col items-start gap-1.5 text-left"
            style={{
              backgroundColor: tokens.recessed,
              border: `1px solid ${tokens.cardBorder}`,
              color: tokens.inkPrimary,
            }}
          >
            <FileText size={16} style={{ color: tokens.accent }} />
            <div className="text-xs font-semibold">PDF Statement</div>
            <div className="text-[11px]" style={{ color: tokens.inkSecondary }}>
              Formatted multi-page
            </div>
          </TactileSurface>
        </div>

        {/* Encrypted Backup Archive */}
        <div
          className="rounded-2xl p-4 space-y-2.5"
          style={{
            background: `linear-gradient(180deg, ${tokens.heroWashStart} 0%, ${tokens.heroWashEnd} 100%)`,
            border: `1px solid ${tokens.heroBorder}`,
          }}
        >
          <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: tokens.inkPrimary }}>
            <Lock size={14} style={{ color: tokens.accent }} />
            <span>AES-256-GCM Encrypted .finvault Archive</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="password"
              placeholder="Encryption passphrase..."
              value={backupPassphrase}
              onChange={(e) => setBackupPassphrase(e.target.value)}
              className="flex-1 rounded-xl px-3 py-2 text-xs"
              style={{
                backgroundColor: tokens.card,
                border: `1px solid ${tokens.cardBorder}`,
                color: tokens.inkPrimary,
              }}
            />
            <TactileSurface
              data-testid="export-encrypted-btn"
              onClick={() => void handleDownloadEncrypted()}
              disabled={isExporting}
              className="rounded-xl px-3.5 py-2 text-xs font-semibold shrink-0"
              style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
            >
              {isExporting ? 'Sealing...' : 'Download .finvault'}
            </TactileSurface>
          </div>
        </div>

        {statusMsg && (
          <p className="text-xs font-medium" style={{ color: tokens.accent }}>
            {statusMsg}
          </p>
        )}
      </div>
    </div>,
    document.body
  );
};
