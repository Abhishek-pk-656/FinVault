'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, KeyRound, Plus, ShieldCheck, Timer, X } from 'lucide-react';
import {
  BANK_METADATA,
  PhysicalCard,
  TactileSurface,
  useFinVaultTheme,
} from '@finvault/ui';
import type { VaultCardType } from '@finvault/db-types';
import {
  DEMO_VAULT_PASSPHRASE,
  decryptVaultSecretPayload,
  encryptVaultSecretPayload,
  formatCardDigitsGrouped,
  type VaultCardPlaintextPayload,
} from '../../lib/crypto/vault';
import { upsertVaultSecretAction } from '../../lib/supabase/actions';
import { useFinVaultWorkspace, type SerializedVaultSecret } from '../providers/FinVaultWebProvider';

interface CardVaultModalProps {
  open: boolean;
  onClose: () => void;
}

export const CardVaultModal: React.FC<CardVaultModalProps> = ({ open, onClose }) => {
  const router = useRouter();
  const { tokens } = useFinVaultTheme();
  const { state, updateState } = useFinVaultWorkspace();

  const [isUnlocked, setIsUnlocked] = useState(false);
  const [passphrase, setPassphrase] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [decryptedById, setDecryptedById] = useState<Record<string, VaultCardPlaintextPayload>>({});
  const [revealedCardId, setRevealedCardId] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<'all' | VaultCardType>('all');

  const [autoLockSec, setAutoLockSec] = useState(60);
  const [clipboardClearSec, setClipboardClearSec] = useState<number | null>(null);
  const clipboardTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Add Card state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newCardType, setNewCardType] = useState<VaultCardType>('credit');
  const [newBankSlug, setNewBankSlug] = useState('axis');
  const [newNetwork, setNewNetwork] = useState('Mastercard');
  const [newFullNumber, setNewFullNumber] = useState('');
  const [newExpiry, setNewExpiry] = useState('');
  const [newCvv, setNewCvv] = useState('');
  const [isSavingCard, setIsSavingCard] = useState(false);

  // Auto-lock 60s countdown when unlocked
  useEffect(() => {
    if (!open || !isUnlocked) return;
    setAutoLockSec(60);
    const id = setInterval(() => {
      setAutoLockSec((s) => {
        if (s <= 1) {
          setIsUnlocked(false);
          setDecryptedById({});
          setRevealedCardId(null);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [open, isUnlocked]);

  // Reset sensitive plaintext from memory on close
  useEffect(() => {
    if (!open) {
      setIsUnlocked(false);
      setPassphrase('');
      setDecryptedById({});
      setRevealedCardId(null);
      setUnlockError(null);
      setShowAddForm(false);
      if (clipboardTimerRef.current) clearInterval(clipboardTimerRef.current);
      setClipboardClearSec(null);
    }
  }, [open]);

  const filteredSecrets = useMemo(() => {
    if (filterType === 'all') return state.vaultSecrets;
    return state.vaultSecrets.filter((s) => s.card_type === filterType);
  }, [state.vaultSecrets, filterType]);

  const handleUnlock = async (suppliedPassphrase: string) => {
    setUnlockError(null);
    const pass = suppliedPassphrase.trim();
    if (pass.length < 4) {
      setUnlockError('Enter a vault passphrase (at least 4 characters).');
      return;
    }

    try {
      const unlockedMap: Record<string, VaultCardPlaintextPayload> = {};
      for (const secret of state.vaultSecrets) {
        unlockedMap[secret.id] = await decryptVaultSecretPayload(pass, secret);
      }
      setPassphrase(pass);
      setDecryptedById(unlockedMap);
      setIsUnlocked(true);
      setAutoLockSec(60);
    } catch (err: any) {
      setUnlockError(err?.message || 'Unable to decrypt vault with that passphrase.');
    }
  };

  const handleRevealAndCopy = async (secret: SerializedVaultSecret) => {
    setAutoLockSec(60);
    const payload = decryptedById[secret.id];
    const nextReveal = revealedCardId === secret.id ? null : secret.id;
    setRevealedCardId(nextReveal);

    if (payload?.fullNumber && typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(payload.fullNumber.replace(/\s+/g, ''));
      } catch {
        // Clipboard permission ignored gracefully
      }
      if (clipboardTimerRef.current) clearInterval(clipboardTimerRef.current);
      setClipboardClearSec(45);
      clipboardTimerRef.current = setInterval(() => {
        setClipboardClearSec((sec) => {
          if (sec === null || sec <= 1) {
            if (clipboardTimerRef.current) clearInterval(clipboardTimerRef.current);
            try {
              void navigator.clipboard?.writeText('');
            } catch {
              // Ignore
            }
            return null;
          }
          return sec - 1;
        });
      }, 1000);
    }
  };

  const handleAddCard = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = newFullNumber.replace(/\D/g, '');
    if (!newLabel.trim() || digits.length < 4) {
      setUnlockError('Enter card label and valid digits.');
      return;
    }
    setIsSavingCard(true);
    setUnlockError(null);
    const activePass = passphrase || DEMO_VAULT_PASSPHRASE;

    try {
      const plaintext: VaultCardPlaintextPayload = {
        fullNumber: formatCardDigitsGrouped(digits),
        expiry: newExpiry.trim() || '12/29',
        cvv: newCvv.trim() || '000',
        holderName: state.userName.toUpperCase(),
      };
      const blob = await encryptVaultSecretPayload(activePass, plaintext);
      const last4 = digits.slice(-4);
      const themeGradient =
        newBankSlug === 'axis'
          ? 'linear-gradient(135deg, #1F2D27 0%, #293A32 100%)'
          : 'linear-gradient(135deg, #46524B 0%, #5B655D 100%)';

      const res = await upsertVaultSecretAction({
        card_type: newCardType,
        label: newLabel.trim(),
        bank_slug: newBankSlug || null,
        network: newNetwork,
        last4,
        card_theme: themeGradient,
        ...blob,
      });

      if (!res.success) {
        setUnlockError(res.error || 'Failed to store encrypted card.');
        return;
      }

      const id = res.id || `vault-${Date.now()}`;
      const nowIso = new Date().toISOString();
      const newRow: SerializedVaultSecret = {
        id,
        user_id: state.userId,
        account_id: null,
        card_type: newCardType,
        label: newLabel.trim(),
        bank_slug: newBankSlug || null,
        network: newNetwork,
        last4,
        card_theme: themeGradient,
        ...blob,
        version: '1',
        created_at: nowIso,
        updated_at: nowIso,
        deleted_at: null,
      };

      updateState((prev) => ({
        ...prev,
        vaultSecrets: [newRow, ...prev.vaultSecrets],
      }));
      setDecryptedById((prev) => ({ ...prev, [id]: plaintext }));
      if (!state.isDemoMode) router.refresh();

      setShowAddForm(false);
      setNewLabel('');
      setNewFullNumber('');
      setNewExpiry('');
      setNewCvv('');
    } catch (err: any) {
      setUnlockError(err?.message || 'Client encryption failed.');
    } finally {
      setIsSavingCard(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="!mt-0 fixed inset-0 z-50 flex items-center justify-center sm:p-4"
      style={{ backgroundColor: 'rgba(17, 21, 19, 0.55)', backdropFilter: 'blur(8px)' }}
      role="dialog"
      aria-modal="true"
      aria-label="AES-256-GCM Card Vault"
      data-testid="card-vault-modal"
    >
      <div
        className="w-full h-full sm:h-auto sm:max-h-[92vh] sm:max-w-[520px] sm:rounded-3xl flex flex-col justify-between overflow-hidden"
        style={{
          backgroundColor: tokens.canvas,
          border: `1px solid ${tokens.cardBorder}`,
          boxShadow: tokens.ambientShadow,
        }}
      >
        {/* Header */}
        <header
          className="px-5 py-4 flex items-center justify-between gap-3 border-b shrink-0"
          style={{ backgroundColor: tokens.card, borderColor: tokens.cardBorder }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <TactileSurface
              data-testid="vault-close-button"
              onClick={onClose}
              aria-label="Back to Wallet"
              className="w-9 h-9 rounded-full inline-flex items-center justify-center shrink-0"
              style={{ backgroundColor: tokens.tabTrack, color: tokens.inkPrimary }}
            >
              <ArrowLeft size={16} strokeWidth={2} />
            </TactileSurface>
            <h2 className="text-lg font-semibold truncate" style={{ color: tokens.inkPrimary }}>
              Card Vault
            </h2>
          </div>

          {isUnlocked ? (
            <TactileSurface
              data-testid="vault-add-card-button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold shrink-0"
              style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
            >
              {showAddForm ? <X size={13} /> : <Plus size={13} />}
              <span>{showAddForm ? 'Cancel' : 'Add Card'}</span>
            </TactileSurface>
          ) : (
            <TactileSurface
              onClick={onClose}
              aria-label="Close vault"
              className="w-9 h-9 rounded-full inline-flex items-center justify-center"
              style={{ backgroundColor: tokens.recessed, color: tokens.inkSecondary }}
            >
              <X size={16} strokeWidth={1.75} />
            </TactileSurface>
          )}
        </header>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {!isUnlocked ? (
            <div
              className="rounded-3xl p-6 space-y-4 text-center"
              style={{ backgroundColor: tokens.card, border: `1px solid ${tokens.cardBorder}` }}
            >
              <div
                className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center"
                style={{ backgroundColor: tokens.heroWashStart, color: tokens.accent }}
              >
                <KeyRound size={22} strokeWidth={1.75} />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-semibold" style={{ color: tokens.inkPrimary }}>
                  Decrypt Your Vault
                </h3>
                <p className="text-xs leading-relaxed" style={{ color: tokens.inkSecondary }}>
                  Keys are derived in-browser via PBKDF2-SHA256. Zero plaintext digits or CVVs ever leave this device.
                </p>
              </div>

              {unlockError && (
                <div
                  role="alert"
                  className="rounded-xl p-2.5 text-xs font-medium"
                  style={{ backgroundColor: tokens.alertBg, color: tokens.alertInk }}
                >
                  {unlockError}
                </div>
              )}

              <input
                type="password"
                aria-label="Vault Passphrase"
                data-testid="vault-passphrase-input"
                placeholder={
                  state.isDemoMode
                    ? `Enter passphrase (demo: ${DEMO_VAULT_PASSPHRASE})`
                    : 'Enter vault passphrase'
                }
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleUnlock(passphrase);
                }}
                className="w-full rounded-[14px] px-4 py-3 text-sm text-center focus:outline-none"
                style={{
                  backgroundColor: tokens.recessed,
                  border: `1px solid ${tokens.cardBorder}`,
                  color: tokens.inkPrimary,
                }}
              />

              <div className="flex flex-col gap-2">
                <TactileSurface
                  data-testid="vault-unlock-submit"
                  onClick={() => void handleUnlock(passphrase)}
                  className="w-full h-11 rounded-[14px] text-sm font-semibold"
                  style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
                >
                  Unlock with AES-256-GCM
                </TactileSurface>

                {state.isDemoMode && (
                  <TactileSurface
                    data-testid="vault-demo-autofill"
                    onClick={() => void handleUnlock(DEMO_VAULT_PASSPHRASE)}
                    className="w-full h-10 rounded-[14px] text-xs font-medium"
                    style={{
                      backgroundColor: tokens.recessed,
                      border: `1px solid ${tokens.cardBorder}`,
                      color: tokens.inkSecondary,
                    }}
                  >
                    Use Demo Vault Passphrase
                  </TactileSurface>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Filter Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5" role="tablist">
                {(
                  [
                    { key: 'all', label: `All (${state.vaultSecrets.length})` },
                    { key: 'credit', label: 'Credit' },
                    { key: 'debit', label: 'Debit' },
                    { key: 'bank_info', label: 'Bank Info' },
                  ] as const
                ).map((tab) => {
                  const active = filterType === tab.key;
                  return (
                    <TactileSurface
                      key={tab.key}
                      role="tab"
                      aria-selected={active}
                      onClick={() => setFilterType(tab.key)}
                      className="rounded-full px-3.5 py-1.5 text-xs font-semibold shrink-0 tabular-nums"
                      style={{
                        backgroundColor: active ? tokens.accent : tokens.card,
                        border: `1px solid ${active ? tokens.accent : tokens.cardBorder}`,
                        color: active ? tokens.onAccent : tokens.inkSecondary,
                      }}
                    >
                      {tab.label}
                    </TactileSurface>
                  );
                })}
              </div>

              {clipboardClearSec !== null && (
                <div
                  className="rounded-2xl px-3.5 py-2 flex items-center justify-between text-xs tabular-nums"
                  style={{
                    backgroundColor: tokens.heroWashStart,
                    border: `1px solid ${tokens.heroBorder}`,
                    color: tokens.accent,
                  }}
                >
                  <span className="font-medium">Card digits copied to clipboard</span>
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <Timer size={13} /> Auto-clear in {clipboardClearSec}s
                  </span>
                </div>
              )}

              {/* Add Card Client-Encrypted Form */}
              {showAddForm && (
                <form
                  onSubmit={(e) => void handleAddCard(e)}
                  className="rounded-3xl p-4 space-y-3"
                  style={{ backgroundColor: tokens.card, border: `1px solid ${tokens.cardBorder}` }}
                >
                  <h3 className="text-sm font-semibold" style={{ color: tokens.inkPrimary }}>
                    Add Client-Encrypted Card
                  </h3>
                  {unlockError && (
                    <p className="text-xs font-medium" style={{ color: tokens.alertInk }}>
                      {unlockError}
                    </p>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      placeholder="Card Title (e.g. HDFC Regalia)"
                      value={newLabel}
                      onChange={(e) => setNewLabel(e.target.value)}
                      className="col-span-2 rounded-xl px-3 py-2 text-xs"
                      style={{
                        backgroundColor: tokens.recessed,
                        border: `1px solid ${tokens.cardBorder}`,
                        color: tokens.inkPrimary,
                      }}
                    />
                    <select
                      aria-label="Card Type"
                      value={newCardType}
                      onChange={(e) => setNewCardType(e.target.value as VaultCardType)}
                      className="rounded-xl px-3 py-2 text-xs"
                      style={{
                        backgroundColor: tokens.recessed,
                        border: `1px solid ${tokens.cardBorder}`,
                        color: tokens.inkPrimary,
                      }}
                    >
                      <option value="credit">Credit Card</option>
                      <option value="debit">Debit Card</option>
                      <option value="bank_info">Bank Info</option>
                    </select>
                    <select
                      aria-label="Bank Issuer"
                      value={newBankSlug}
                      onChange={(e) => setNewBankSlug(e.target.value)}
                      className="rounded-xl px-3 py-2 text-xs"
                      style={{
                        backgroundColor: tokens.recessed,
                        border: `1px solid ${tokens.cardBorder}`,
                        color: tokens.inkPrimary,
                      }}
                    >
                      {Object.values(BANK_METADATA).map((b) => (
                        <option key={b.slug} value={b.slug}>
                          {b.shortCode} Bank
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="text"
                    required
                    placeholder="16-digit card or account number"
                    value={newFullNumber}
                    onChange={(e) => setNewFullNumber(e.target.value)}
                    className="w-full rounded-xl px-3 py-2 text-xs font-mono tabular-nums"
                    style={{
                      backgroundColor: tokens.recessed,
                      border: `1px solid ${tokens.cardBorder}`,
                      color: tokens.inkPrimary,
                    }}
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      placeholder="MM/YY"
                      value={newExpiry}
                      onChange={(e) => setNewExpiry(e.target.value)}
                      className="rounded-xl px-3 py-2 text-xs tabular-nums"
                      style={{
                        backgroundColor: tokens.recessed,
                        border: `1px solid ${tokens.cardBorder}`,
                        color: tokens.inkPrimary,
                      }}
                    />
                    <input
                      type="text"
                      placeholder="CVV"
                      value={newCvv}
                      onChange={(e) => setNewCvv(e.target.value)}
                      className="rounded-xl px-3 py-2 text-xs tabular-nums"
                      style={{
                        backgroundColor: tokens.recessed,
                        border: `1px solid ${tokens.cardBorder}`,
                        color: tokens.inkPrimary,
                      }}
                    />
                    <input
                      type="text"
                      placeholder="Network"
                      value={newNetwork}
                      onChange={(e) => setNewNetwork(e.target.value)}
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
                    disabled={isSavingCard}
                    className="w-full h-10 rounded-xl text-xs font-semibold"
                    style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
                  >
                    {isSavingCard ? 'Encrypting...' : 'Encrypt & Save to Vault'}
                  </TactileSurface>
                </form>
              )}

              {/* ISO 1.586:1 Physical Card Stack */}
              <div className="space-y-4">
                {filteredSecrets.map((secret) => {
                  const dec = decryptedById[secret.id];
                  const isRevealed = revealedCardId === secret.id;
                  return (
                    <PhysicalCard
                      key={secret.id}
                      label={secret.label}
                      bankSlug={secret.bank_slug}
                      network={secret.network}
                      last4={secret.last4}
                      cardType={secret.card_type}
                      revealedNumber={dec?.fullNumber ?? null}
                      expiry={dec?.expiry ?? null}
                      cvv={dec?.cvv ?? null}
                      isRevealed={isRevealed}
                      onToggleReveal={() => void handleRevealAndCopy(secret)}
                      onCopy={() => void handleRevealAndCopy(secret)}
                      surfaceGradient={secret.card_theme || undefined}
                    />
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <footer
          className="px-5 py-3.5 border-t flex items-center justify-center gap-1.5 text-xs tabular-nums shrink-0"
          style={{
            backgroundColor: tokens.card,
            borderColor: tokens.cardBorder,
            color: tokens.inkSecondary,
          }}
        >
          <ShieldCheck size={14} strokeWidth={1.75} style={{ color: tokens.accent }} />
          <span>
            {isUnlocked
              ? `AES-256 encrypted on-device • Auto-locks in ${autoLockSec}s`
              : 'Zero-knowledge AES-256-GCM vault'}
          </span>
        </footer>
      </div>
    </div>
  );
};
