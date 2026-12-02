'use client';

import React, { useMemo } from 'react';
import { ArrowLeft, CalendarClock, Plus, Store } from 'lucide-react';
import {
  TactileSurface,
  formatCurrencyMinor,
  useFinVaultTheme,
  usePrivacyMode,
} from '@finvault/ui';
import { classifyTransaction } from '../../lib/export/exporters';
import {
  useFinVaultWorkspace,
  type SerializedContact,
} from '../providers/FinVaultWebProvider';

interface BusinessDetailPanelProps {
  contact: SerializedContact;
  onBackMobile?: () => void;
}

export const BusinessDetailPanel: React.FC<BusinessDetailPanelProps> = ({
  contact,
  onBackMobile,
}) => {
  const { tokens } = useFinVaultTheme();
  const { isPrivacyMasked, privacyStyle } = usePrivacyMode();
  const { state, currencyCode, numberFormat, openQuickAdd } = useFinVaultWorkspace();

  const fmt = (minor: bigint) =>
    formatCurrencyMinor(minor, { currencyCode, numberFormat, privacyMasked: isPrivacyMasked });

  const currentMonth = state.asOfDate.slice(0, 7);

  const { matchedTxs, monthSpend, allTimeSpend, linkedBills } = useMemo(() => {
    const lower = contact.name.trim().toLowerCase();
    const txs = state.transactions
      .filter((tx) => {
        if (tx.is_deleted) return false;
        if (tx.contact_id === contact.id) return true;
        return tx.description.toLowerCase().includes(lower);
      })
      .sort((a, b) => (a.transaction_date < b.transaction_date ? 1 : -1));

    let mSum = 0n;
    let aSum = 0n;
    for (const tx of txs) {
      const info = classifyTransaction(tx, state);
      if (info.kind !== 'EXPENSE') continue;
      aSum += info.amountMinor;
      if (tx.transaction_date.slice(0, 7) === currentMonth) mSum += info.amountMinor;
    }

    const bills = state.recurringBills.filter(
      (b) => b.is_active && (b.contact_id === contact.id || b.title.toLowerCase().includes(lower))
    );

    return { matchedTxs: txs, monthSpend: mSum, allTimeSpend: aSum, linkedBills: bills };
  }, [state, contact, currentMonth]);

  const category = state.categories.find((c) => c.id === contact.default_category_id);

  return (
    <section
      aria-label={`Business ${contact.name}`}
      className="rounded-3xl overflow-hidden flex flex-col"
      style={{
        backgroundColor: tokens.card,
        border: `1px solid ${tokens.cardBorder}`,
        boxShadow: tokens.ambientShadow,
      }}
    >
      {/* Header */}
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
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: tokens.activeTabCapsule, color: tokens.accent }}
          >
            <Store size={18} strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold truncate" style={{ color: tokens.inkPrimary }}>
              {contact.name}
            </h2>
            <p className="text-xs truncate" style={{ color: tokens.inkSecondary }}>
              {contact.upi_id || 'Business Merchant'}
              {category ? ` • ${category.name}` : ''}
            </p>
          </div>
        </div>

        <TactileSurface
          onClick={() =>
            openQuickAdd({
              mode: 'expense',
              contactId: contact.id,
              categoryId: contact.default_category_id ?? undefined,
              description: contact.name,
            })
          }
          className="rounded-full px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
          style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
        >
          <Plus size={13} />
          <span>Log Payment</span>
        </TactileSurface>
      </div>

      {/* Spend Summary */}
      <div className="p-5 grid grid-cols-2 gap-3">
        <div
          className="rounded-2xl p-4"
          style={{
            background: `linear-gradient(180deg, ${tokens.heroWashStart} 0%, ${tokens.heroWashEnd} 100%)`,
            border: `1px solid ${tokens.heroBorder}`,
          }}
        >
          <span className="text-xs font-medium" style={{ color: tokens.inkSecondary }}>
            This Month
          </span>
          <div
            className="text-xl font-extrabold tabular-nums mt-0.5"
            style={{ ...privacyStyle, color: tokens.inkPrimary }}
          >
            {fmt(monthSpend)}
          </div>
        </div>
        <div
          className="rounded-2xl p-4"
          style={{
            backgroundColor: tokens.recessed,
            border: `1px solid ${tokens.cardBorder}`,
          }}
        >
          <span className="text-xs font-medium" style={{ color: tokens.inkSecondary }}>
            All-Time Spend
          </span>
          <div
            className="text-xl font-extrabold tabular-nums mt-0.5"
            style={{ ...privacyStyle, color: tokens.inkPrimary }}
          >
            {fmt(allTimeSpend)}
          </div>
        </div>
      </div>

      {/* Linked Recurring Bills */}
      {linkedBills.length > 0 && (
        <div className="px-5 pb-4 space-y-2">
          <h3 className="text-xs font-semibold" style={{ color: tokens.inkSecondary }}>
            Recurring Bills
          </h3>
          <div className="space-y-2">
            {linkedBills.map((bill) => (
              <div
                key={bill.id}
                className="rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2"
                style={{
                  backgroundColor: tokens.recessed,
                  border: `1px solid ${tokens.cardBorder}`,
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <CalendarClock size={15} style={{ color: tokens.accent }} />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate" style={{ color: tokens.inkPrimary }}>
                      {bill.title}
                    </div>
                    <div className="text-[11px] tabular-nums" style={{ color: tokens.inkSecondary }}>
                      Due {bill.next_due_date} • {bill.cadence}
                    </div>
                  </div>
                </div>
                <TactileSurface
                  onClick={() =>
                    openQuickAdd({
                      mode: 'expense',
                      recurringBillId: bill.id,
                      amountMinor: bill.amount_minor,
                      walletId: bill.account_id ?? undefined,
                      categoryId: bill.category_id ?? undefined,
                      description: bill.title,
                      contactId: contact.id,
                    })
                  }
                  className="rounded-full px-3 py-1 text-xs font-semibold shrink-0"
                  style={{ backgroundColor: tokens.activeTabCapsule, color: tokens.accent }}
                >
                  Pay {fmt(BigInt(bill.amount_minor))}
                </TactileSurface>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Chronological Merchant History */}
      <div className="px-5 pb-5 space-y-2">
        <h3 className="text-xs font-semibold" style={{ color: tokens.inkSecondary }}>
          Merchant Transactions
        </h3>
        {matchedTxs.length === 0 ? (
          <p className="text-xs py-4" style={{ color: tokens.inkQuiet }}>
            No payments recorded for {contact.name} yet.
          </p>
        ) : (
          <ul className="divide-y" style={{ borderColor: tokens.divider }}>
            {matchedTxs.map((tx) => {
              const info = classifyTransaction(tx, state);
              return (
                <li key={tx.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium truncate" style={{ color: tokens.inkPrimary }}>
                      {tx.description}
                    </div>
                    <div className="text-[11px] tabular-nums" style={{ color: tokens.inkSecondary }}>
                      {tx.transaction_date} • {info.walletName}
                    </div>
                  </div>
                  <span
                    className="font-semibold tabular-nums shrink-0"
                    style={{ ...privacyStyle, color: tokens.inkPrimary }}
                  >
                    {fmt(info.amountMinor)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
};
