'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Check,
  Copy,
  Handshake,
  Plus,
  Slash,
} from 'lucide-react';
import {
  TactileSurface,
  formatCurrencyMinor,
  useFinVaultTheme,
  usePrivacyMode,
} from '@finvault/ui';
import { writeOffIouAction } from '../../lib/supabase/actions';
import { classifyTransaction } from '../../lib/export/exporters';
import {
  useFinVaultWorkspace,
  type SerializedContact,
} from '../providers/FinVaultWebProvider';

interface PersonChatLedgerProps {
  contact: SerializedContact;
  onBackMobile?: () => void;
}

export const PersonChatLedger: React.FC<PersonChatLedgerProps> = ({
  contact,
  onBackMobile,
}) => {
  const router = useRouter();
  const { tokens } = useFinVaultTheme();
  const { isPrivacyMasked, privacyStyle } = usePrivacyMode();
  const { state, updateState, currencyCode, numberFormat, openQuickAdd } =
    useFinVaultWorkspace();

  const [copiedSummary, setCopiedSummary] = useState(false);
  const [confirmWriteOffId, setConfirmWriteOffId] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const fmt = (minor: bigint, showSign = false) =>
    formatCurrencyMinor(minor, {
      currencyCode,
      numberFormat,
      showSign,
      privacyMasked: isPrivacyMasked,
    });

  // Match open/historical IOUs + ledger transactions linked to this contact
  const { matchingIous, linkedTxs, netMinor, openIou } = useMemo(() => {
    const lowerName = contact.name.trim().toLowerCase();
    const matched = state.ious.filter(
      (i) => !i.is_deleted && i.counterparty_name.trim().toLowerCase() === lowerName
    );
    let net = 0n;
    for (const iou of matched) {
      if (iou.status === 'SETTLED' || iou.status === 'WRITTEN_OFF') continue;
      const rem = BigInt(iou.remaining_balance_minor);
      if (iou.direction === 'LENT') net += rem;
      else net -= rem;
    }

    const active = matched.find((i) => i.status !== 'SETTLED' && i.status !== 'WRITTEN_OFF') ?? null;

    const txs = state.transactions
      .filter((tx) => {
        if (tx.is_deleted) return false;
        if (tx.contact_id === contact.id) return true;
        return tx.description.toLowerCase().includes(lowerName);
      })
      .sort((a, b) => (a.transaction_date > b.transaction_date ? 1 : -1));

    return { matchingIous: matched, linkedTxs: txs, netMinor: net, openIou: active };
  }, [state.ious, state.transactions, contact.id, contact.name]);

  const handleCopyWhatsappSummary = async () => {
    const netText =
      netMinor > 0n
        ? `${contact.name} owes you ${formatCurrencyMinor(netMinor, { currencyCode, numberFormat })}`
        : netMinor < 0n
          ? `You owe ${contact.name} ${formatCurrencyMinor(-netMinor, { currencyCode, numberFormat })}`
          : `All settled between you and ${contact.name}`;

    const lines = [
      `FinVault Ledger Summary — ${contact.name}`,
      `Status: ${netText}`,
      ...matchingIous.map(
        (i) =>
          `• ${i.direction === 'LENT' ? 'Lent' : 'Borrowed'}: ${formatCurrencyMinor(
            BigInt(i.principal_minor),
            { currencyCode, numberFormat }
          )} (Remaining: ${formatCurrencyMinor(BigInt(i.remaining_balance_minor), {
            currencyCode,
            numberFormat,
          })}${i.notes ? ` — ${i.notes}` : ''})`
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      // Ignore clipboard fallback
    }
  };

  const handleWriteOff = async (iouId: string) => {
    setIsBusy(true);
    try {
      const res = await writeOffIouAction({ iou_id: iouId });
      if (!res.success) return;
      if (state.isDemoMode) {
        const nowIso = new Date().toISOString();
        updateState((prev) => ({
          ...prev,
          ious: prev.ious.map((i) =>
            i.id === iouId
              ? { ...i, remaining_balance_minor: '0', status: 'WRITTEN_OFF', updated_at: nowIso }
              : i
          ),
          lastSyncedAt: nowIso,
        }));
      } else {
        router.refresh();
      }
      setConfirmWriteOffId(null);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <section
      aria-label={`Ledger with ${contact.name}`}
      className="rounded-3xl overflow-hidden flex flex-col"
      style={{
        backgroundColor: tokens.card,
        border: `1px solid ${tokens.cardBorder}`,
        boxShadow: tokens.ambientShadow,
      }}
    >
      {/* Person Header */}
      <div
        className="p-5 flex items-center justify-between gap-3 flex-wrap"
        style={{ borderBottom: `1px solid ${tokens.divider}` }}
      >
        <div className="flex items-center gap-3 min-w-0">
          {onBackMobile && (
            <button
              type="button"
              onClick={onBackMobile}
              aria-label="Back to contacts list"
              className="lg:hidden p-1.5 rounded-full"
              style={{ backgroundColor: tokens.recessed, color: tokens.inkPrimary }}
            >
              <ArrowLeft size={16} />
            </button>
          )}
          <div
            className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0"
            style={{
              backgroundColor: tokens.activeTabCapsule,
              color: tokens.accent,
            }}
          >
            {contact.name.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold truncate" style={{ color: tokens.inkPrimary }}>
              {contact.name}
            </h2>
            <p className="text-xs truncate" style={{ color: tokens.inkSecondary }}>
              {contact.upi_id || contact.phone || 'Personal Contact'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <TactileSurface
            onClick={() => void handleCopyWhatsappSummary()}
            className="rounded-full px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
            style={{
              backgroundColor: tokens.recessed,
              border: `1px solid ${tokens.cardBorder}`,
              color: tokens.inkPrimary,
            }}
          >
            {copiedSummary ? <Check size={13} style={{ color: tokens.accent }} /> : <Copy size={13} />}
            <span>{copiedSummary ? 'Copied Summary' : 'WhatsApp Summary'}</span>
          </TactileSurface>

          {openIou && (
            <TactileSurface
              onClick={() =>
                setConfirmWriteOffId((prev) => (prev === openIou.id ? null : openIou.id))
              }
              aria-label="Write off balance"
              className="rounded-full px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1"
              style={{
                backgroundColor: tokens.alertBg,
                color: tokens.alertInk,
              }}
            >
              <Slash size={12} />
              <span>Write Off</span>
            </TactileSurface>
          )}
        </div>
      </div>

      {/* Hero Net Balance Banner */}
      <div className="p-5 pb-3">
        <div
          className="rounded-2xl p-4 flex items-center justify-between gap-3 flex-wrap"
          style={{
            background:
              netMinor < 0n
                ? tokens.alertBg
                : `linear-gradient(180deg, ${tokens.heroWashStart} 0%, ${tokens.heroWashEnd} 100%)`,
            border: `1px solid ${netMinor < 0n ? tokens.alert : tokens.heroBorder}`,
          }}
        >
          <div>
            <span className="text-xs font-semibold" style={{ color: tokens.inkSecondary }}>
              {netMinor > 0n
                ? 'Owed to You'
                : netMinor < 0n
                  ? 'You Owe'
                  : 'Net Bilateral Balance'}
            </span>
            <div
              className="text-2xl font-extrabold tabular-nums mt-0.5"
              style={{
                ...privacyStyle,
                color: netMinor < 0n ? tokens.alertInk : netMinor > 0n ? tokens.accent : tokens.inkPrimary,
              }}
            >
              {netMinor === 0n
                ? 'All Settled'
                : fmt(netMinor < 0n ? -netMinor : netMinor)}
            </div>
          </div>

          {contact.notes && (
            <span
              className="text-xs rounded-full px-3 py-1"
              style={{ backgroundColor: tokens.card, color: tokens.inkSecondary }}
            >
              {contact.notes}
            </span>
          )}
        </div>

        {confirmWriteOffId && (
          <div
            className="mt-3 rounded-2xl p-3 flex items-center justify-between gap-2 flex-wrap"
            style={{ backgroundColor: tokens.alertBg, border: `1px solid ${tokens.alert}` }}
          >
            <span className="text-xs font-medium" style={{ color: tokens.alertInk }}>
              Close remaining balance as uncollectible / written off?
            </span>
            <div className="flex items-center gap-2">
              <TactileSurface
                onClick={() => void handleWriteOff(confirmWriteOffId)}
                disabled={isBusy}
                className="rounded-xl px-3 py-1.5 text-xs font-semibold"
                style={{ backgroundColor: tokens.alert, color: tokens.onAccent }}
              >
                Confirm Write Off
              </TactileSurface>
              <TactileSurface
                onClick={() => setConfirmWriteOffId(null)}
                className="rounded-xl px-3 py-1.5 text-xs font-semibold"
                style={{ backgroundColor: tokens.card, color: tokens.inkPrimary }}
              >
                Cancel
              </TactileSurface>
            </div>
          </div>
        )}
      </div>

      {/* Chat-Style Bilateral Ledger Feed */}
      <div className="px-5 py-3 space-y-3 min-h-[260px] max-h-[420px] overflow-y-auto">
        {matchingIous.map((iou) => {
          const isLent = iou.direction === 'LENT';
          const principal = BigInt(iou.principal_minor);
          const remaining = BigInt(iou.remaining_balance_minor);
          const repaid = principal > remaining ? principal - remaining : 0n;

          return (
            <div key={iou.id} className="space-y-2">
              <div
                className={`rounded-2xl p-3.5 max-w-[85%] space-y-1 ${
                  isLent ? 'ml-auto' : 'mr-auto'
                }`}
                style={{
                  backgroundColor: isLent ? tokens.activeTabCapsule : tokens.recessed,
                  border: `1px solid ${isLent ? tokens.heroBorder : tokens.cardBorder}`,
                }}
              >
                <div className="flex items-center justify-between gap-4">
                  <span
                    className="text-xs font-semibold"
                    style={{ color: isLent ? tokens.accent : tokens.alertInk }}
                  >
                    {isLent ? `You lent ${contact.name}` : `${contact.name} covered you`}
                  </span>
                  <span
                    className="text-sm font-bold tabular-nums"
                    style={{ ...privacyStyle, color: tokens.inkPrimary }}
                  >
                    {fmt(principal)}
                  </span>
                </div>
                {iou.notes && (
                  <p className="text-xs" style={{ color: tokens.inkSecondary }}>
                    {iou.notes}
                  </p>
                )}
                <div className="text-[11px] tabular-nums" style={{ color: tokens.inkQuiet }}>
                  {iou.created_at.slice(0, 10)}
                  {iou.due_date ? ` • Due ${iou.due_date}` : ''}
                </div>
              </div>

              {(repaid > 0n || iou.status === 'SETTLED' || iou.status === 'WRITTEN_OFF') && (
                <div
                  className="mx-auto w-fit rounded-full px-3.5 py-1 text-[11px] font-medium tabular-nums"
                  style={{
                    backgroundColor: tokens.recessed,
                    border: `1px solid ${tokens.cardBorder}`,
                    color: tokens.inkSecondary,
                  }}
                >
                  {iou.status === 'WRITTEN_OFF'
                    ? 'Balance written off'
                    : iou.status === 'SETTLED'
                      ? `Settled cleanly (${fmt(principal)})`
                      : `Partial repayment: ${fmt(repaid)} settled · ${fmt(remaining)} remaining`}
                </div>
              )}
            </div>
          );
        })}

        {linkedTxs.map((tx) => {
          const info = classifyTransaction(tx, state);
          return (
            <div
              key={tx.id}
              className="rounded-2xl p-3.5 max-w-[85%] ml-auto space-y-1"
              style={{
                backgroundColor: tokens.recessed,
                border: `1px solid ${tokens.cardBorder}`,
              }}
            >
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs font-semibold" style={{ color: tokens.inkPrimary }}>
                  {tx.description}
                </span>
                <span
                  className="text-xs font-bold tabular-nums"
                  style={{ ...privacyStyle, color: tokens.inkPrimary }}
                >
                  {fmt(info.amountMinor)}
                </span>
              </div>
              <div className="text-[11px] tabular-nums" style={{ color: tokens.inkQuiet }}>
                {tx.transaction_date} • {info.walletName}
              </div>
            </div>
          );
        })}

        {matchingIous.length === 0 && linkedTxs.length === 0 && (
          <p className="text-xs text-center py-8" style={{ color: tokens.inkSecondary }}>
            No entries recorded with {contact.name} yet. Log a split, loan, or expense below.
          </p>
        )}
      </div>

      {/* Sticky Frosted Action Footer */}
      <div
        className="p-4 flex items-center gap-2.5"
        style={{
          backgroundColor: tokens.frostedChrome,
          borderTop: `1px solid ${tokens.divider}`,
        }}
      >
        <TactileSurface
          onClick={() =>
            openQuickAdd({
              mode: 'people',
              peopleSubMode: 'lend',
              contactId: contact.id,
            })
          }
          className="flex-1 h-11 rounded-[14px] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          style={{
            backgroundColor: tokens.recessed,
            border: `1px solid ${tokens.cardBorder}`,
            color: tokens.inkPrimary,
          }}
        >
          <Plus size={14} />
          <span>Add Transaction</span>
        </TactileSurface>

        <TactileSurface
          onClick={() =>
            openQuickAdd({
              mode: 'people',
              peopleSubMode: 'settle',
              iouId: openIou?.id,
              contactId: contact.id,
            })
          }
          className="flex-1 h-11 rounded-[14px] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          style={{
            backgroundColor: tokens.accent,
            color: tokens.onAccent,
          }}
        >
          <Handshake size={14} />
          <span>{openIou ? 'Settle Up' : 'Record Split'}</span>
        </TactileSurface>
      </div>
    </section>
  );
};
