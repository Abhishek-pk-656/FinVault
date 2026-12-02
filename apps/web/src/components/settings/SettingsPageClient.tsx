'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CalendarClock,
  Check,
  Download,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  Shield,
  Tag,
  Upload,
} from 'lucide-react';
import {
  SlidingSegmentedControl,
  SUPPORTED_CURRENCIES,
  TactileSurface,
  TactileSwitch,
  formatCurrencyMinor,
  parseDecimalToMinor,
  useFinVaultTheme,
  usePrivacyMode,
  type ThemeMode,
} from '@finvault/ui';
import type { BillCadence, ExpenseNature } from '@finvault/db-types';
import {
  decryptVaultSecretPayload,
  encryptVaultSecretPayload,
} from '../../lib/crypto/vault';
import { parseEncryptedFinVaultBackup } from '../../lib/export/exporters';
import {
  reencryptVaultSecretsAction,
  signOutAction,
  updateQuickRepeatAction,
  updateUserSettingsAction,
  upsertCategoryAction,
  upsertRecurringBillAction,
} from '../../lib/supabase/actions';
import { useFinVaultWorkspace } from '../providers/FinVaultWebProvider';
import { ExportDataModal } from './ExportDataModal';

export const SettingsPageClient: React.FC = () => {
  const router = useRouter();
  const { themeMode, setThemeMode, tokens } = useFinVaultTheme();
  const { isPrivacyMasked, setPrivacyMasked } = usePrivacyMode();
  const {
    state,
    updateState,
    currencyCode,
    numberFormat,
    syncStatusLabel,
    setSyncStatusLabel,
  } = useFinVaultWorkspace();

  const [exportOpen, setExportOpen] = useState(false);

  // Add Category form
  const [newCatName, setNewCatName] = useState('');
  const [newCatNature, setNewCatNature] = useState<ExpenseNature>('flexible');
  const [newCatCap, setNewCatCap] = useState('');

  // Quick Repeat preset
  const [qrLabel, setQrLabel] = useState('');
  const [qrAmount, setQrAmount] = useState('150');

  // Add Recurring Bill
  const [billTitle, setBillTitle] = useState('');
  const [billAmt, setBillAmt] = useState('999');
  const [billCadence] = useState<BillCadence>('monthly');
  const [billDay, setBillDay] = useState('5');

  // Rotate Vault Passphrase
  const [oldPassphrase, setOldPassphrase] = useState('');
  const [newPassphrase, setNewPassphrase] = useState('');
  const [vaultStatus, setVaultStatus] = useState<string | null>(null);
  const [isRotatingVault, setIsRotatingVault] = useState(false);

  // Restore Encrypted .finvault Backup
  const [restorePassphrase, setRestorePassphrase] = useState('');
  const [restoreFileText, setRestoreFileText] = useState('');
  const [restoreFileName, setRestoreFileName] = useState('');
  const [restoreStatus, setRestoreStatus] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  const handleCurrencyChange = async (code: string) => {
    const spec = SUPPORTED_CURRENCIES.find((c) => c.code === code);
    const fmt = spec?.defaultNumberFormat ?? 'en-IN';
    updateState((prev) => ({
      ...prev,
      userSettings: {
        ...prev.userSettings,
        currency_code: code,
        number_format: fmt,
      },
    }));
    await updateUserSettingsAction({ currency_code: code, number_format: fmt });
  };

  const handleNumberFormatChange = async (fmt: string) => {
    updateState((prev) => ({
      ...prev,
      userSettings: { ...prev.userSettings, number_format: fmt },
    }));
    await updateUserSettingsAction({ number_format: fmt });
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const capMinor = newCatCap.trim() ? parseDecimalToMinor(newCatCap, 2).toString() : null;
    const res = await upsertCategoryAction({
      name: newCatName.trim(),
      type: 'expense',
      expense_nature: newCatNature,
      icon_name: 'tag',
      color_token: '#2E7D4F',
      monthly_cap_minor: capMinor,
    });
    if (!res.success || !res.id) return;

    const nowIso = new Date().toISOString();
    updateState((prev) => ({
      ...prev,
      categories: [
        ...prev.categories,
        {
          id: res.id!,
          user_id: prev.userId,
          name: newCatName.trim(),
          type: 'expense',
          expense_nature: newCatNature,
          icon_name: 'tag',
          color_token: '#2E7D4F',
          monthly_cap_minor: capMinor,
          is_system: false,
          display_order: prev.categories.length + 1,
          version: '1',
          created_at: nowIso,
          updated_at: nowIso,
          deleted_at: null,
        },
      ],
      lastSyncedAt: nowIso,
    }));
    setNewCatName('');
    setNewCatCap('');
  };

  const handleToggleCatNature = async (catId: string) => {
    const cat = state.categories.find((c) => c.id === catId);
    if (!cat) return;
    const nextNature: ExpenseNature = cat.expense_nature === 'fixed' ? 'flexible' : 'fixed';
    updateState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) =>
        c.id === catId ? { ...c, expense_nature: nextNature } : c
      ),
    }));
    await upsertCategoryAction({
      id: cat.id,
      name: cat.name,
      type: cat.type,
      expense_nature: nextNature,
      icon_name: cat.icon_name ?? 'tag',
      color_token: cat.color_token ?? '#2E7D4F',
      monthly_cap_minor: cat.monthly_cap_minor ?? null,
    });
  };

  const handleAddQuickRepeat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qrLabel.trim()) return;
    const amt = parseDecimalToMinor(qrAmount, 2).toString();
    const nextList = [
      ...(state.userSettings.quick_repeat_json ?? []),
      {
        id: `qr-${Date.now()}`,
        label: qrLabel.trim(),
        kind: 'preset' as const,
        amount_minor: amt,
      },
    ];
    updateState((prev) => ({
      ...prev,
      userSettings: { ...prev.userSettings, quick_repeat_json: nextList },
    }));
    await updateQuickRepeatAction(
      nextList.map((item) => ({
        label: item.label,
        amount_minor: item.amount_minor ?? null,
      }))
    );
    setQrLabel('');
  };

  const handleAddRecurringBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!billTitle.trim()) return;
    const amtMinor = parseDecimalToMinor(billAmt, 2);
    const dayNum = Number(billDay || 5);
    const dueDate = `${state.asOfDate.slice(0, 7)}-${String(dayNum).padStart(2, '0')}`;
    const res = await upsertRecurringBillAction({
      title: billTitle.trim(),
      amount_minor: amtMinor.toString(),
      cadence: billCadence,
      due_day: dayNum,
      next_due_date: dueDate,
      account_id: state.accounts.find((a) => a.type === 'ASSET')?.id ?? null,
      category_id: 'cat-bills',
      is_active: true,
    });
    if (!res.success || !res.id) return;

    const nowIso = new Date().toISOString();
    updateState((prev) => ({
      ...prev,
      recurringBills: [
        ...prev.recurringBills,
        {
          id: res.id!,
          user_id: prev.userId,
          title: billTitle.trim(),
          contact_id: null,
          account_id: prev.accounts.find((a) => a.type === 'ASSET')?.id ?? null,
          category_id: 'cat-bills',
          amount_minor: amtMinor.toString(),
          is_variable: false,
          cadence: billCadence,
          due_day: dayNum,
          next_due_date: dueDate,
          is_active: true,
          version: '1',
          created_at: nowIso,
          updated_at: nowIso,
          deleted_at: null,
        },
      ],
      lastSyncedAt: nowIso,
    }));
    setBillTitle('');
  };

  const handleRotateVaultPassphrase = async (e: React.FormEvent) => {
    e.preventDefault();
    setVaultStatus(null);
    if (newPassphrase.trim().length < 4) {
      setVaultStatus('New passphrase must be at least 4 characters.');
      return;
    }
    setIsRotatingVault(true);
    try {
      const updates: Array<{
        id: string;
        ciphertext_b64: string;
        iv_b64: string;
        salt_b64: string;
        kdf_version: number;
        key_version: number;
      }> = [];

      for (const secret of state.vaultSecrets) {
        const plain = await decryptVaultSecretPayload(oldPassphrase, secret);
        const resealed = await encryptVaultSecretPayload(newPassphrase.trim(), plain);
        updates.push({ id: secret.id, ...resealed });
      }

      const res = await reencryptVaultSecretsAction(updates);
      if (!res.success) {
        setVaultStatus(res.error || 'Could not save rotated vault ciphertexts.');
        return;
      }

      updateState((prev) => ({
        ...prev,
        vaultSecrets: prev.vaultSecrets.map((s) => {
          const found = updates.find((u) => u.id === s.id);
          return found ? { ...s, ...found } : s;
        }),
      }));
      setOldPassphrase('');
      setNewPassphrase('');
      setVaultStatus(`Re-encrypted ${updates.length} vault card(s) cleanly with AES-256-GCM.`);
    } catch (err: any) {
      setVaultStatus(err?.message || 'Current vault passphrase did not match.');
    } finally {
      setIsRotatingVault(false);
    }
  };

  const handleSelectRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoreFileName(file.name);
    const text = await file.text();
    setRestoreFileText(text);
    setRestoreStatus(null);
  };

  const handleRestoreBackup = async () => {
    setRestoreStatus(null);
    if (!restoreFileText) {
      setRestoreStatus('Choose a .finvault encrypted backup file first.');
      return;
    }
    try {
      const restoredState = await parseEncryptedFinVaultBackup(restoreFileText, restorePassphrase);
      updateState(() => restoredState);
      setRestoreStatus(
        `Restored ${restoredState.accounts.length} accounts & ${restoredState.transactions.length} transactions cleanly.`
      );
      setRestorePassphrase('');
    } catch (err: any) {
      setRestoreStatus(err?.message || 'Failed to decrypt .finvault backup.');
    }
  };

  const handleSyncNow = () => {
    setIsSyncing(true);
    setSyncStatusLabel('Syncing...');
    router.refresh();
    setTimeout(() => {
      setSyncStatusLabel('Synced • just now');
      setIsSyncing(false);
    }, 350);
  };

  const handleSignOut = async () => {
    await signOutAction();
    router.push('/login');
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="text-xs font-medium" style={{ color: tokens.inkSecondary }}>
          Appearance, currency formatting, categories, vault keys &amp; data exports
        </p>

        <TactileSurface
          data-testid="settings-open-export-btn"
          onClick={() => setExportOpen(true)}
          className="h-10 rounded-full px-4 text-xs font-semibold inline-flex items-center gap-1.5"
          style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
        >
          <Download size={14} />
          <span>Export Statements</span>
        </TactileSurface>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* LEFT COLUMN */}
        <div className="space-y-6">
          {/* Preferences & Appearance Card */}
          <section
            aria-label="Preferences and Appearance"
            className="rounded-3xl p-6 space-y-5"
            style={{
              backgroundColor: tokens.card,
              border: `1px solid ${tokens.cardBorder}`,
              boxShadow: tokens.ambientShadow,
            }}
          >
            <h2 className="text-base font-semibold" style={{ color: tokens.inkPrimary }}>
              Preferences &amp; Appearance
            </h2>

            <div className="space-y-1.5">
              <span className="text-xs font-medium" style={{ color: tokens.inkSecondary }}>
                Theme Mode (160ms cross-fade)
              </span>
              <SlidingSegmentedControl<ThemeMode>
                ariaLabel="Theme appearance"
                value={themeMode}
                onChange={setThemeMode}
                options={[
                  { value: 'light', label: 'Organic Paper Light' },
                  { value: 'dark', label: 'Warm Organic Dark' },
                ]}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-xs">
                <span style={{ color: tokens.inkSecondary }}>Primary Currency</span>
                <select
                  aria-label="Primary currency"
                  value={currencyCode}
                  onChange={(e) => void handleCurrencyChange(e.target.value)}
                  className="w-full rounded-xl px-3 py-2 text-xs font-semibold"
                  style={{
                    backgroundColor: tokens.recessed,
                    border: `1px solid ${tokens.cardBorder}`,
                    color: tokens.inkPrimary,
                  }}
                >
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.symbol} {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-xs">
                <span style={{ color: tokens.inkSecondary }}>Digit Grouping</span>
                <select
                  aria-label="Number grouping format"
                  value={numberFormat}
                  onChange={(e) => void handleNumberFormatChange(e.target.value)}
                  className="w-full rounded-xl px-3 py-2 text-xs font-semibold"
                  style={{
                    backgroundColor: tokens.recessed,
                    border: `1px solid ${tokens.cardBorder}`,
                    color: tokens.inkPrimary,
                  }}
                >
                  <option value="en-IN">Lakhs / Crores (1,24,500)</option>
                  <option value="en-US">Millions (124,500)</option>
                  <option value="en-GB">UK Standard (124,500)</option>
                  <option value="de-DE">European (124.500)</option>
                </select>
              </label>
            </div>

            {/* Quick Repeat Chips */}
            <div className="pt-3 space-y-2" style={{ borderTop: `1px solid ${tokens.divider}` }}>
              <span className="text-xs font-semibold block" style={{ color: tokens.inkSecondary }}>
                Quick Repeat Presets
              </span>
              <form onSubmit={(e) => void handleAddQuickRepeat(e)} className="flex gap-2">
                <input
                  type="text"
                  placeholder="Preset label (e.g. Filter Coffee)"
                  value={qrLabel}
                  onChange={(e) => setQrLabel(e.target.value)}
                  className="flex-1 rounded-xl px-3 py-1.5 text-xs"
                  style={{
                    backgroundColor: tokens.recessed,
                    border: `1px solid ${tokens.cardBorder}`,
                    color: tokens.inkPrimary,
                  }}
                />
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label="Preset amount"
                  value={qrAmount}
                  onChange={(e) => setQrAmount(e.target.value)}
                  className="w-20 rounded-xl px-2.5 py-1.5 text-xs tabular-nums"
                  style={{
                    backgroundColor: tokens.recessed,
                    border: `1px solid ${tokens.cardBorder}`,
                    color: tokens.inkPrimary,
                  }}
                />
                <TactileSurface
                  type="submit"
                  className="rounded-xl px-3 py-1.5 text-xs font-semibold"
                  style={{ backgroundColor: tokens.activeTabCapsule, color: tokens.accent }}
                >
                  Add
                </TactileSurface>
              </form>
              <div className="flex flex-wrap gap-1.5">
                {(state.userSettings.quick_repeat_json ?? []).map((item, idx) => (
                  <span
                    key={`${item.label}-${idx}`}
                    className="rounded-full px-2.5 py-1 text-[11px] font-medium tabular-nums"
                    style={{ backgroundColor: tokens.recessed, color: tokens.inkPrimary }}
                  >
                    {item.label}
                    {item.amount_minor
                      ? ` • ${formatCurrencyMinor(BigInt(item.amount_minor), {
                          currencyCode,
                          numberFormat,
                        })}`
                      : ''}
                  </span>
                ))}
              </div>
            </div>
          </section>

          {/* Categories Manager */}
          <section
            aria-label="Categories Manager"
            className="rounded-3xl p-6 space-y-4"
            style={{
              backgroundColor: tokens.card,
              border: `1px solid ${tokens.cardBorder}`,
              boxShadow: tokens.ambientShadow,
            }}
          >
            <div className="flex items-center gap-2">
              <Tag size={16} style={{ color: tokens.accent }} />
              <h2 className="text-base font-semibold" style={{ color: tokens.inkPrimary }}>
                Categories &amp; Spending Caps
              </h2>
            </div>

            <form onSubmit={(e) => void handleAddCategory(e)} className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <input
                type="text"
                placeholder="New category..."
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                className="sm:col-span-2 rounded-xl px-3 py-2 text-xs"
                style={{
                  backgroundColor: tokens.recessed,
                  border: `1px solid ${tokens.cardBorder}`,
                  color: tokens.inkPrimary,
                }}
              />
              <select
                aria-label="Category nature"
                value={newCatNature}
                onChange={(e) => setNewCatNature(e.target.value as ExpenseNature)}
                className="rounded-xl px-2.5 py-2 text-xs"
                style={{
                  backgroundColor: tokens.recessed,
                  border: `1px solid ${tokens.cardBorder}`,
                  color: tokens.inkPrimary,
                }}
              >
                <option value="flexible">Flexible</option>
                <option value="fixed">Fixed</option>
              </select>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="Cap"
                  value={newCatCap}
                  onChange={(e) => setNewCatCap(e.target.value)}
                  className="w-full rounded-xl px-2.5 py-2 text-xs tabular-nums"
                  style={{
                    backgroundColor: tokens.recessed,
                    border: `1px solid ${tokens.cardBorder}`,
                    color: tokens.inkPrimary,
                  }}
                />
                <TactileSurface
                  type="submit"
                  aria-label="Create category"
                  className="px-3 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
                >
                  <Plus size={14} />
                </TactileSurface>
              </div>
            </form>

            <ul className="divide-y max-h-[296px] overflow-y-auto pr-1" style={{ borderColor: tokens.divider }}>
              {state.categories.map((cat) => (
                <li key={cat.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: cat.color_token || '#2E7D4F' }}
                    />
                    <span className="font-medium truncate" style={{ color: tokens.inkPrimary }}>
                      {cat.name}
                    </span>
                    {cat.monthly_cap_minor && (
                      <span className="text-[11px] tabular-nums" style={{ color: tokens.inkSecondary }}>
                        Cap {formatCurrencyMinor(BigInt(cat.monthly_cap_minor), { currencyCode, numberFormat, compact: true })}
                      </span>
                    )}
                  </div>
                  <TactileSurface
                    onClick={() => void handleToggleCatNature(cat.id)}
                    className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize shrink-0"
                    style={{
                      backgroundColor:
                        cat.expense_nature === 'fixed' ? tokens.activeTabCapsule : tokens.recessed,
                      color: cat.expense_nature === 'fixed' ? tokens.accent : tokens.inkSecondary,
                    }}
                  >
                    {cat.expense_nature}
                  </TactileSurface>
                </li>
              ))}
            </ul>
          </section>

          {/* Recurring Bills Manager */}
          <section
            aria-label="Recurring Bills Manager"
            className="rounded-3xl p-6 space-y-4"
            style={{
              backgroundColor: tokens.card,
              border: `1px solid ${tokens.cardBorder}`,
              boxShadow: tokens.ambientShadow,
            }}
          >
            <div className="flex items-center gap-2">
              <CalendarClock size={16} style={{ color: tokens.accent }} />
              <h2 className="text-base font-semibold" style={{ color: tokens.inkPrimary }}>
                Recurring Bills &amp; Reminders
              </h2>
            </div>

            <form onSubmit={(e) => void handleAddRecurringBill(e)} className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <input
                type="text"
                placeholder="Bill name (e.g. Cloud Backup)"
                value={billTitle}
                onChange={(e) => setBillTitle(e.target.value)}
                className="sm:col-span-2 rounded-xl px-3 py-2 text-xs"
                style={{
                  backgroundColor: tokens.recessed,
                  border: `1px solid ${tokens.cardBorder}`,
                  color: tokens.inkPrimary,
                }}
              />
              <input
                type="text"
                inputMode="decimal"
                placeholder="Amount"
                value={billAmt}
                onChange={(e) => setBillAmt(e.target.value)}
                className="rounded-xl px-2.5 py-2 text-xs tabular-nums"
                style={{
                  backgroundColor: tokens.recessed,
                  border: `1px solid ${tokens.cardBorder}`,
                  color: tokens.inkPrimary,
                }}
              />
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={28}
                  value={billDay}
                  onChange={(e) => setBillDay(e.target.value)}
                  className="w-full rounded-xl px-2 py-2 text-xs tabular-nums"
                  style={{
                    backgroundColor: tokens.recessed,
                    border: `1px solid ${tokens.cardBorder}`,
                    color: tokens.inkPrimary,
                  }}
                />
                <TactileSurface
                  type="submit"
                  aria-label="Add recurring bill"
                  className="px-3 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
                >
                  <Plus size={14} />
                </TactileSurface>
              </div>
            </form>

            <ul className="divide-y" style={{ borderColor: tokens.divider }}>
              {state.recurringBills.map((bill) => (
                <li key={bill.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold" style={{ color: tokens.inkPrimary }}>
                      {bill.title}
                    </div>
                    <div className="text-[11px] tabular-nums" style={{ color: tokens.inkSecondary }}>
                      Day {bill.due_day} • {bill.cadence} • Next {bill.next_due_date}
                    </div>
                  </div>
                  <span className="font-bold tabular-nums" style={{ color: tokens.inkPrimary }}>
                    {formatCurrencyMinor(BigInt(bill.amount_minor), { currencyCode, numberFormat })}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* RIGHT COLUMN */}
        <div className="space-y-6">
          {/* Security & Privacy Card */}
          <section
            aria-label="Security and Vault Controls"
            className="rounded-3xl p-6 space-y-5"
            style={{
              backgroundColor: tokens.card,
              border: `1px solid ${tokens.cardBorder}`,
              boxShadow: tokens.ambientShadow,
            }}
          >
            <div className="flex items-center gap-2">
              <Shield size={16} style={{ color: tokens.accent }} />
              <h2 className="text-base font-semibold" style={{ color: tokens.inkPrimary }}>
                Security &amp; Privacy
              </h2>
            </div>

            <div
              className="rounded-2xl px-4 py-3 flex items-center justify-between gap-3"
              style={{ backgroundColor: tokens.recessed }}
            >
              <div>
                <div className="text-xs font-semibold" style={{ color: tokens.inkPrimary }}>
                  Default Privacy Blur (140ms)
                </div>
                <div className="text-[11px]" style={{ color: tokens.inkSecondary }}>
                  Mask currency balances automatically when opening FinVault
                </div>
              </div>
              <TactileSwitch
                checked={isPrivacyMasked}
                onCheckedChange={setPrivacyMasked}
                ariaLabel="Default privacy mode"
              />
            </div>

            <form
              onSubmit={(e) => void handleRotateVaultPassphrase(e)}
              className="pt-3 space-y-3"
              style={{ borderTop: `1px solid ${tokens.divider}` }}
            >
              <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: tokens.inkPrimary }}>
                <KeyRound size={14} style={{ color: tokens.accent }} />
                <span>Rotate Card Vault Passphrase ({state.vaultSecrets.length} cards)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="password"
                  placeholder="Current passphrase"
                  value={oldPassphrase}
                  onChange={(e) => setOldPassphrase(e.target.value)}
                  className="rounded-xl px-3 py-2 text-xs"
                  style={{
                    backgroundColor: tokens.recessed,
                    border: `1px solid ${tokens.cardBorder}`,
                    color: tokens.inkPrimary,
                  }}
                />
                <input
                  type="password"
                  placeholder="New passphrase (4+ chars)"
                  value={newPassphrase}
                  onChange={(e) => setNewPassphrase(e.target.value)}
                  className="rounded-xl px-3 py-2 text-xs"
                  style={{
                    backgroundColor: tokens.recessed,
                    border: `1px solid ${tokens.cardBorder}`,
                    color: tokens.inkPrimary,
                  }}
                />
              </div>
              <TactileSurface
                type="submit"
                disabled={isRotatingVault}
                className="w-full h-10 rounded-xl text-xs font-semibold"
                style={{
                  backgroundColor: tokens.recessed,
                  border: `1px solid ${tokens.cardBorder}`,
                  color: tokens.inkPrimary,
                }}
              >
                {isRotatingVault ? 'Re-encrypting AES-GCM...' : 'Update Vault Passphrase'}
              </TactileSurface>
              {vaultStatus && (
                <p className="text-xs font-medium" style={{ color: tokens.accent }}>
                  {vaultStatus}
                </p>
              )}
            </form>
          </section>

          {/* Data Ownership: Multi-Format Export & Encrypted Restore */}
          <section
            aria-label="Data Ownership and Backup"
            className="rounded-3xl p-6 space-y-4"
            style={{
              background: `linear-gradient(180deg, ${tokens.heroWashStart} 0%, ${tokens.heroWashEnd} 100%)`,
              border: `1px solid ${tokens.heroBorder}`,
              boxShadow: tokens.ambientShadow,
            }}
          >
            <div>
              <h2 className="text-base font-semibold" style={{ color: tokens.inkPrimary }}>
                Data Ownership &amp; Backup
              </h2>
              <p className="text-xs mt-0.5" style={{ color: tokens.inkSecondary }}>
                Export CSV, multi-sheet Excel (.xlsx), formatted PDF statements, or an AES-256
                encrypted .finvault archive.
              </p>
            </div>

            <TactileSurface
              onClick={() => setExportOpen(true)}
              className="w-full h-11 rounded-[14px] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
            >
              <Download size={14} />
              <span>Open Multi-Format Export Studio</span>
            </TactileSurface>

            <div className="pt-3 space-y-2.5" style={{ borderTop: `1px solid ${tokens.heroBorder}` }}>
              <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: tokens.inkPrimary }}>
                <Upload size={14} style={{ color: tokens.accent }} />
                <span>Restore .finvault Backup</span>
              </div>
              <label className="inline-flex items-center gap-2.5 cursor-pointer">
                <input
                  type="file"
                  accept=".finvault,.json"
                  onChange={(e) => void handleSelectRestoreFile(e)}
                  className="sr-only"
                />
                <span
                  className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-opacity duration-150 hover:opacity-85"
                  style={{
                    backgroundColor: tokens.card,
                    border: `1px solid ${tokens.cardBorder}`,
                    color: tokens.inkPrimary,
                  }}
                >
                  <Upload size={13} style={{ color: tokens.accent }} />
                  <span>{restoreFileName ? restoreFileName : 'Choose .finvault File'}</span>
                </span>
              </label>
              {restoreFileName && (
                <div className="flex items-center gap-2">
                  <input
                    type="password"
                    placeholder="Backup decryption passphrase..."
                    value={restorePassphrase}
                    onChange={(e) => setRestorePassphrase(e.target.value)}
                    className="flex-1 rounded-xl px-3 py-2 text-xs"
                    style={{
                      backgroundColor: tokens.card,
                      border: `1px solid ${tokens.cardBorder}`,
                      color: tokens.inkPrimary,
                    }}
                  />
                  <TactileSurface
                    onClick={() => void handleRestoreBackup()}
                    className="rounded-xl px-3.5 py-2 text-xs font-semibold shrink-0"
                    style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
                  >
                    Restore
                  </TactileSurface>
                </div>
              )}
              {restoreStatus && (
                <p className="text-xs font-medium" style={{ color: tokens.inkPrimary }}>
                  {restoreStatus}
                </p>
              )}
            </div>
          </section>

          {/* Account & Sync Card */}
          <section
            aria-label="Account and Cloud Sync"
            className="rounded-3xl p-6 space-y-4"
            style={{
              backgroundColor: tokens.card,
              border: `1px solid ${tokens.cardBorder}`,
              boxShadow: tokens.ambientShadow,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold" style={{ color: tokens.inkPrimary }}>
                  Account &amp; Sync
                </h2>
                <p className="text-xs mt-0.5" style={{ color: tokens.inkSecondary }}>
                  {state.userEmail} {state.isDemoMode ? '• Local Sandbox' : '• Supabase Cloud'}
                </p>
              </div>
              <span
                className="rounded-full px-3 py-1 text-[11px] font-semibold inline-flex items-center gap-1"
                style={{ backgroundColor: tokens.activeTabCapsule, color: tokens.accent }}
              >
                <Check size={11} />
                <span>{syncStatusLabel}</span>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <TactileSurface
                onClick={handleSyncNow}
                className="h-10 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                style={{
                  backgroundColor: tokens.recessed,
                  border: `1px solid ${tokens.cardBorder}`,
                  color: tokens.inkPrimary,
                }}
              >
                <RefreshCw size={13} className={isSyncing ? 'animate-spin' : ''} />
                <span>Sync Now</span>
              </TactileSurface>

              <TactileSurface
                onClick={() => void handleSignOut()}
                className="h-10 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                style={{
                  backgroundColor: tokens.alertBg,
                  color: tokens.alertInk,
                }}
              >
                <LogOut size={13} />
                <span>Sign Out</span>
              </TactileSurface>
            </div>
          </section>
        </div>
      </div>

      <ExportDataModal open={exportOpen} onClose={() => setExportOpen(false)} />
    </div>
  );
};
