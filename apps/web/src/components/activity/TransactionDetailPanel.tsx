'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  Copy,
  Pencil,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  TactileSurface,
  formatCurrencyMinor,
  useFinVaultTheme,
  usePrivacyMode,
} from '@finvault/ui';
import {
  deleteTransactionAction,
  updateTransactionAction,
} from '../../lib/supabase/actions';
import { classifyTransaction } from '../../lib/export/exporters';
import {
  useFinVaultWorkspace,
  type SerializedTransaction,
} from '../providers/FinVaultWebProvider';

interface TransactionDetailPanelProps {
  transaction: SerializedTransaction | null;
  onDeselectMobile?: () => void;
}

export const TransactionDetailPanel: React.FC<TransactionDetailPanelProps> = ({
  transaction,
  onDeselectMobile,
}) => {
  const router = useRouter();
  const { tokens } = useFinVaultTheme();
  const { isPrivacyMasked, privacyStyle } = usePrivacyMode();
  const { state, updateState, currencyCode, numberFormat, openQuickAdd } =
    useFinVaultWorkspace();

  const [isEditing, setIsEditing] = useState(false);
  const [editDesc, setEditDesc] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editCategoryId, setEditCategoryId] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    setIsEditing(false);
    setConfirmDelete(false);
    if (transaction) {
      setEditDesc(transaction.description);
      setEditDate(transaction.transaction_date);
      setEditCategoryId(transaction.category_id ?? '');
      setEditNotes(transaction.notes ?? '');
    }
  }, [transaction]);

  if (!transaction) {
    return (
      <section
        aria-label="Transaction Details"
        className="rounded-3xl p-6 text-center space-y-2"
        style={{
          backgroundColor: tokens.card,
          border: `1px solid ${tokens.cardBorder}`,
          boxShadow: tokens.ambientShadow,
        }}
      >
        <h3 className="text-sm font-semibold" style={{ color: tokens.inkPrimary }}>
          Transaction Detail
        </h3>
        <p className="text-xs leading-5" style={{ color: tokens.inkSecondary }}>
          Select any ledger entry to inspect its double-entry breakdown, edit metadata, duplicate,
          record a refund, or post a balanced reversal.
        </p>
      </section>
    );
  }

  const info = classifyTransaction(transaction, state);
  const category = state.categories.find((c) => c.id === transaction.category_id);
  const contact = state.contacts.find((c) => c.id === transaction.contact_id);
  const trip = state.trips.find((t) => t.id === transaction.trip_id);
  const jar = state.jars.find((j) => j.id === transaction.jar_id);

  const fmtSigned = formatCurrencyMinor(
    info.kind === 'EXPENSE' ? -info.amountMinor : info.amountMinor,
    {
      currencyCode,
      numberFormat,
      showSign: info.kind !== 'TRANSFER',
      privacyMasked: isPrivacyMasked,
    }
  );

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editDesc.trim()) return;
    setIsBusy(true);
    try {
      const res = await updateTransactionAction({
        id: transaction.id,
        description: editDesc.trim(),
        transaction_date: editDate,
        category_id: editCategoryId || null,
        notes: editNotes.trim() || null,
      });
      if (!res.success) return;

      if (state.isDemoMode) {
        const nowIso = new Date().toISOString();
        updateState((prev) => ({
          ...prev,
          transactions: prev.transactions.map((t) =>
            t.id === transaction.id
              ? {
                  ...t,
                  description: editDesc.trim(),
                  transaction_date: editDate,
                  category_id: editCategoryId || null,
                  notes: editNotes.trim() || null,
                  updated_at: nowIso,
                }
              : t
          ),
          lastSyncedAt: nowIso,
        }));
      } else {
        router.refresh();
      }
      setIsEditing(false);
    } finally {
      setIsBusy(false);
    }
  };

  const handleDuplicate = () => {
    openQuickAdd({
      mode: info.kind === 'INCOME' ? 'income' : info.kind === 'TRANSFER' ? 'transfer' : 'expense',
      amountMinor: info.amountMinor.toString(),
      walletId: info.primaryWalletId || undefined,
      categoryId: transaction.category_id ?? undefined,
      description: transaction.description,
      jarId: transaction.jar_id ?? undefined,
      tripId: transaction.trip_id ?? undefined,
      contactId: transaction.contact_id ?? undefined,
    });
  };

  const handleAddRefund = () => {
    openQuickAdd({
      mode: 'income',
      amountMinor: info.amountMinor.toString(),
      walletId: info.primaryWalletId || undefined,
      categoryId: 'cat-refund',
      description: `Refund: ${transaction.description}`,
      isRefund: true,
      contactId: transaction.contact_id ?? undefined,
    });
  };

  const handleDeleteReversal = async () => {
    setIsBusy(true);
    try {
      const res = await deleteTransactionAction({ id: transaction.id });
      if (!res.success) return;

      if (state.isDemoMode) {
        const nowIso = new Date().toISOString();
        updateState((prev) => {
          // Reverse effect on liquid wallet accounts cleanly in demo state
          const accDelta = new Map<string, bigint>();
          for (const e of transaction.entries ?? []) {
            const acc = prev.accounts.find((a) => a.id === e.account_id);
            if (!acc) continue;
            const amt = BigInt(e.amount_minor || '0');
            if (acc.type === 'ASSET') {
              const orig = e.direction === 'DEBIT' ? amt : -amt;
              accDelta.set(acc.id, (accDelta.get(acc.id) ?? 0n) - orig);
            } else if (acc.type === 'LIABILITY') {
              const orig = e.direction === 'CREDIT' ? amt : -amt;
              accDelta.set(acc.id, (accDelta.get(acc.id) ?? 0n) - orig);
            }
          }

          return {
            ...prev,
            accounts: prev.accounts.map((a) => {
              const delta = accDelta.get(a.id);
              if (!delta) return a;
              return {
                ...a,
                balance_minor: (BigInt(a.balance_minor) + delta).toString(),
                updated_at: nowIso,
              };
            }),
            transactions: prev.transactions.map((t) =>
              t.id === transaction.id ? { ...t, is_deleted: true, updated_at: nowIso } : t
            ),
            lastSyncedAt: nowIso,
          };
        });
      } else {
        router.refresh();
      }
      setConfirmDelete(false);
      onDeselectMobile?.();
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <section
      aria-label="Transaction Details"
      className="rounded-3xl p-5 sm:p-6 space-y-4"
      style={{
        backgroundColor: tokens.card,
        border: `1px solid ${tokens.cardBorder}`,
        boxShadow: tokens.ambientShadow,
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1">
          <span
            className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
            style={{
              backgroundColor:
                info.kind === 'INCOME' ? tokens.activeTabCapsule : tokens.recessed,
              color: info.kind === 'INCOME' ? tokens.accent : tokens.inkSecondary,
            }}
          >
            {transaction.is_refund ? 'Refund' : info.kind}
          </span>
          <h3 className="text-base font-bold" style={{ color: tokens.inkPrimary }}>
            {transaction.description}
          </h3>
          <p className="text-xs tabular-nums" style={{ color: tokens.inkSecondary }}>
            {transaction.transaction_date} • {info.walletName}
          </p>
        </div>

        {onDeselectMobile && (
          <button
            type="button"
            onClick={onDeselectMobile}
            aria-label="Close detail"
            className="lg:hidden p-1"
          >
            <X size={18} style={{ color: tokens.inkSecondary }} />
          </button>
        )}
      </div>

      <div
        className="rounded-2xl p-4"
        style={{
          background: `linear-gradient(180deg, ${tokens.heroWashStart} 0%, ${tokens.heroWashEnd} 100%)`,
          border: `1px solid ${tokens.heroBorder}`,
        }}
      >
        <div
          className="text-2xl font-extrabold tabular-nums"
          style={{
            ...privacyStyle,
            color: info.kind === 'INCOME' ? tokens.accent : tokens.inkPrimary,
          }}
        >
          {fmtSigned}
        </div>
        <div className="text-[11px] mt-1 flex flex-wrap gap-1.5" style={{ color: tokens.inkSecondary }}>
          <span>{category?.name ?? 'Transfer'}</span>
          {contact && <span>• {contact.name}</span>}
          {trip && <span>• {trip.name}</span>}
          {jar && <span>• Jar: {jar.name}</span>}
        </div>
      </div>

      {isEditing ? (
        <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-3">
          <input
            type="text"
            required
            aria-label="Edit description"
            value={editDesc}
            onChange={(e) => setEditDesc(e.target.value)}
            className="w-full rounded-xl px-3 py-2 text-xs font-medium"
            style={{
              backgroundColor: tokens.recessed,
              border: `1px solid ${tokens.cardBorder}`,
              color: tokens.inkPrimary,
            }}
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              aria-label="Edit date"
              value={editDate}
              onChange={(e) => setEditDate(e.target.value)}
              className="rounded-xl px-2.5 py-2 text-xs tabular-nums"
              style={{
                backgroundColor: tokens.recessed,
                border: `1px solid ${tokens.cardBorder}`,
                color: tokens.inkPrimary,
              }}
            />
            <select
              aria-label="Edit category"
              value={editCategoryId}
              onChange={(e) => setEditCategoryId(e.target.value)}
              className="rounded-xl px-2.5 py-2 text-xs"
              style={{
                backgroundColor: tokens.recessed,
                border: `1px solid ${tokens.cardBorder}`,
                color: tokens.inkPrimary,
              }}
            >
              <option value="">Uncategorized</option>
              {state.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <input
            type="text"
            placeholder="Notes or #tags..."
            value={editNotes}
            onChange={(e) => setEditNotes(e.target.value)}
            className="w-full rounded-xl px-3 py-2 text-xs"
            style={{
              backgroundColor: tokens.recessed,
              border: `1px solid ${tokens.cardBorder}`,
              color: tokens.inkPrimary,
            }}
          />
          <div className="flex items-center gap-2">
            <TactileSurface
              type="submit"
              disabled={isBusy}
              className="flex-1 h-9 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1"
              style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
            >
              <Check size={14} />
              <span>Save Changes</span>
            </TactileSurface>
            <TactileSurface
              onClick={() => setIsEditing(false)}
              className="h-9 px-3 rounded-xl text-xs font-semibold"
              style={{ backgroundColor: tokens.recessed, color: tokens.inkSecondary }}
            >
              Cancel
            </TactileSurface>
          </div>
        </form>
      ) : (
        <>
          {transaction.notes && (
            <p
              className="text-xs rounded-2xl px-3.5 py-2.5"
              style={{ backgroundColor: tokens.recessed, color: tokens.inkSecondary }}
            >
              {transaction.notes}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2">
            <TactileSurface
              onClick={() => setIsEditing(true)}
              className="h-10 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              style={{
                backgroundColor: tokens.recessed,
                border: `1px solid ${tokens.cardBorder}`,
                color: tokens.inkPrimary,
              }}
            >
              <Pencil size={13} />
              <span>Edit</span>
            </TactileSurface>

            <TactileSurface
              onClick={handleDuplicate}
              className="h-10 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              style={{
                backgroundColor: tokens.recessed,
                border: `1px solid ${tokens.cardBorder}`,
                color: tokens.inkPrimary,
              }}
            >
              <Copy size={13} />
              <span>Duplicate</span>
            </TactileSurface>

            {info.kind === 'EXPENSE' && (
              <TactileSurface
                onClick={handleAddRefund}
                className="h-10 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 col-span-2"
                style={{
                  backgroundColor: tokens.activeTabCapsule,
                  border: `1px solid ${tokens.heroBorder}`,
                  color: tokens.accent,
                }}
              >
                <RotateCcw size={13} />
                <span>Add Refund Against Expense</span>
              </TactileSurface>
            )}
          </div>

          {!confirmDelete ? (
            <TactileSurface
              onClick={() => setConfirmDelete(true)}
              className="w-full h-9 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              style={{
                backgroundColor: tokens.alertBg,
                color: tokens.alertInk,
              }}
            >
              <Trash2 size={13} />
              <span>Delete &amp; Reverse</span>
            </TactileSurface>
          ) : (
            <div
              className="rounded-2xl p-3 space-y-2"
              style={{
                backgroundColor: tokens.alertBg,
                border: `1px solid ${tokens.alert}`,
              }}
            >
              <p className="text-[11px] font-medium" style={{ color: tokens.alertInk }}>
                Posts a balanced double-entry reversal and archives this entry.
              </p>
              <div className="flex items-center gap-2">
                <TactileSurface
                  onClick={() => void handleDeleteReversal()}
                  disabled={isBusy}
                  className="flex-1 h-8 rounded-xl text-xs font-semibold"
                  style={{ backgroundColor: tokens.alert, color: tokens.onAccent }}
                >
                  Confirm Reversal
                </TactileSurface>
                <TactileSurface
                  onClick={() => setConfirmDelete(false)}
                  className="h-8 px-3 rounded-xl text-xs font-semibold"
                  style={{ backgroundColor: tokens.card, color: tokens.inkPrimary }}
                >
                  Keep
                </TactileSurface>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
};
