import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import {
  CheckCircle2,
  KeyRound,
  Lock,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react-native';
import type { VaultCardType, VaultSecret } from '@finvault/db-types';
import { authenticateWithBiometrics } from '../lib/auth/biometrics';
import {
  DEMO_VAULT_PASSPHRASE,
  decryptVaultSecretPayload,
  encryptVaultSecretPayload,
  formatCardDigitsGrouped,
  type VaultCardPlaintextPayload,
} from '../lib/crypto/vault';
import { FONT_FAMILIES } from '../lib/theme/tokens';
import { useMobileTheme } from '../providers/MobileThemeProvider';
import { useFinVaultMobile } from '../providers/FinVaultMobileProvider';
import { TactilePressable } from '../components/motion/TactilePressable';
import { SlidingSegmentBar } from '../components/motion/SlidingSegmentBar';
import { PhysicalCard } from '../components/ui/PhysicalCard';
import { haptics } from '../components/motion/haptics';

type VaultFilter = 'all' | 'credit' | 'debit' | 'bank_info';

const BANK_CHOICES = [
  { slug: 'hdfc', label: 'HDFC' },
  { slug: 'icici', label: 'ICICI' },
  { slug: 'sbi', label: 'SBI' },
  { slug: 'axis', label: 'Axis' },
  { slug: 'kotak', label: 'Kotak' },
  { slug: 'other', label: 'Other' },
] as const;

export const CardVaultModal: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { tokens } = useMobileTheme();
  const { snapshot, isVaultOpen, closeVault, mutateWorkspace } = useFinVaultMobile();

  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [biometricPassed, setBiometricPassed] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [filter, setFilter] = useState<VaultFilter>('all');
  const [passphrase, setPassphrase] = useState(DEMO_VAULT_PASSPHRASE);
  const [passphraseInput, setPassphraseInput] = useState('');
  const [showPassphrasePrompt, setShowPassphrasePrompt] = useState(false);

  const [decryptedMap, setDecryptedMap] = useState<Record<string, VaultCardPlaintextPayload>>({});
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [inactivitySec, setInactivitySec] = useState(60);
  const [clipboardSec, setClipboardSec] = useState(0);
  const [copiedBanner, setCopiedBanner] = useState<string | null>(null);

  // Add card form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newType, setNewType] = useState<VaultCardType>('credit');
  const [newLabel, setNewLabel] = useState('');
  const [newBankSlug, setNewBankSlug] = useState('hdfc');
  const [newNetwork, setNewNetwork] = useState('Visa');
  const [newFullNumber, setNewFullNumber] = useState('');
  const [newExpiry, setNewExpiry] = useState('');
  const [newCvv, setNewCvv] = useState('');
  const [newHolderName, setNewHolderName] = useState('');
  const [newIfsc, setNewIfsc] = useState('');
  const [savingCard, setSavingCard] = useState(false);

  const clipboardTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const lockAndResetState = useCallback(() => {
    setDecryptedMap({});
    setRevealedIds({});
    setBiometricPassed(false);
    setAuthError(null);
    setShowAddForm(false);
    setShowPassphrasePrompt(false);
    setInactivitySec(60);
  }, []);

  const runBiometricUnlock = useCallback(async () => {
    setIsAuthenticating(true);
    setAuthError(null);
    const res = await authenticateWithBiometrics();
    setIsAuthenticating(false);
    if (res.success) {
      haptics.success();
      setBiometricPassed(true);
      setInactivitySec(60);
    } else {
      haptics.error();
      setAuthError(res.error || 'Biometric verification required');
    }
  }, []);

  useEffect(() => {
    if (isVaultOpen) {
      lockAndResetState();
      void runBiometricUnlock();
    } else {
      lockAndResetState();
    }
  }, [isVaultOpen, lockAndResetState, runBiometricUnlock]);

  // 60-second inactivity auto-lock countdown
  useEffect(() => {
    if (!isVaultOpen || !biometricPassed) return;
    const timer = setInterval(() => {
      setInactivitySec((prev) => {
        if (prev <= 1) {
          setRevealedIds({});
          setDecryptedMap({});
          setBiometricPassed(false);
          setAuthError('Vault locked after 60s inactivity.');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isVaultOpen, biometricPassed]);

  useEffect(() => {
    return () => {
      if (clipboardTimerRef.current) clearInterval(clipboardTimerRef.current);
    };
  }, []);

  const touchActivity = useCallback(() => {
    setInactivitySec(60);
  }, []);

  const startClipboardCountdown = useCallback((label: string) => {
    if (clipboardTimerRef.current) clearInterval(clipboardTimerRef.current);
    setCopiedBanner(`${label} copied`);
    setClipboardSec(45);
    clipboardTimerRef.current = setInterval(() => {
      setClipboardSec((prev) => {
        if (prev <= 1) {
          if (clipboardTimerRef.current) clearInterval(clipboardTimerRef.current);
          void Clipboard.setStringAsync('');
          setCopiedBanner(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, []);

  const handleToggleReveal = useCallback(
    async (card: VaultSecret) => {
      touchActivity();
      if (revealedIds[card.id]) {
        haptics.selection();
        setRevealedIds((prev) => ({ ...prev, [card.id]: false }));
        return;
      }

      if (decryptedMap[card.id]) {
        haptics.light();
        setRevealedIds((prev) => ({ ...prev, [card.id]: true }));
        return;
      }

      try {
        const plain = await decryptVaultSecretPayload(passphrase, card);
        haptics.success();
        setDecryptedMap((prev) => ({ ...prev, [card.id]: plain }));
        setRevealedIds((prev) => ({ ...prev, [card.id]: true }));
      } catch {
        haptics.error();
        setShowPassphrasePrompt(true);
      }
    },
    [decryptedMap, passphrase, revealedIds, touchActivity]
  );

  const handleCopyCardDigits = useCallback(
    async (card: VaultSecret) => {
      touchActivity();
      try {
        const plain =
          decryptedMap[card.id] ?? (await decryptVaultSecretPayload(passphrase, card));
        setDecryptedMap((prev) => ({ ...prev, [card.id]: plain }));
        const rawDigits = plain.accountNumber || plain.fullNumber || '';
        if (!rawDigits) return;
        await Clipboard.setStringAsync(rawDigits.replace(/\s+/g, ''));
        haptics.success();
        startClipboardCountdown(card.label);
      } catch {
        haptics.error();
        setShowPassphrasePrompt(true);
      }
    },
    [decryptedMap, passphrase, startClipboardCountdown, touchActivity]
  );

  const handleApplyPassphrase = useCallback(async () => {
    const trimmed = passphraseInput.trim();
    if (trimmed.length < 4) {
      Alert.alert('Passphrase Too Short', 'Enter at least 4 characters.');
      return;
    }
    touchActivity();
    setPassphrase(trimmed);
    setDecryptedMap({});
    setRevealedIds({});
    setShowPassphrasePrompt(false);
    setPassphraseInput('');
    haptics.success();
  }, [passphraseInput, touchActivity]);

  const handleSaveNewCard = useCallback(async () => {
    touchActivity();
    const digitsOnly = newFullNumber.replace(/\D/g, '');
    if (!newLabel.trim() || digitsOnly.length < 4) {
      Alert.alert('Missing Details', 'Provide a card label and full card/account number.');
      return;
    }
    setSavingCard(true);
    try {
      const payload: VaultCardPlaintextPayload = {
        fullNumber: formatCardDigitsGrouped(digitsOnly),
        expiry: newExpiry.trim() || 'N/A',
        cvv: newCvv.trim() || '---',
        holderName: newHolderName.trim() || 'FinVault Member',
        accountNumber: newType === 'bank_info' ? digitsOnly : undefined,
        ifsc: newIfsc.trim() || undefined,
      };
      const blob = await encryptVaultSecretPayload(passphrase, payload);
      const last4 = digitsOnly.slice(-4);

      await mutateWorkspace(async (repo, uid) => {
        await repo.insertVaultSecret(uid, {
          cardType: newType,
          label: newLabel.trim(),
          bankSlug: newBankSlug,
          network: newType === 'bank_info' ? 'Bank' : newNetwork,
          last4,
          ciphertext_b64: blob.ciphertext_b64,
          iv_b64: blob.iv_b64,
          salt_b64: blob.salt_b64,
        });
      });

      haptics.success();
      setShowAddForm(false);
      setNewLabel('');
      setNewFullNumber('');
      setNewExpiry('');
      setNewCvv('');
      setNewIfsc('');
    } catch (err) {
      haptics.error();
      Alert.alert('Vault Encryption Error', err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSavingCard(false);
    }
  }, [
    mutateWorkspace,
    newBankSlug,
    newCvv,
    newExpiry,
    newFullNumber,
    newHolderName,
    newIfsc,
    newLabel,
    newNetwork,
    newType,
    passphrase,
    touchActivity,
  ]);

  const allCards = useMemo(() => snapshot?.vaultSecrets ?? [], [snapshot]);
  const filteredCards = useMemo(
    () => (filter === 'all' ? allCards : allCards.filter((c) => c.card_type === filter)),
    [allCards, filter]
  );

  return (
    <Modal
      visible={isVaultOpen}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={closeVault}
    >
      <View
        testID="card-vault-modal"
        style={[styles.container, { backgroundColor: tokens.canvas }]}
      >
        {/* Header */}
        <View
          style={[
            styles.header,
            {
              paddingTop: Math.max(insets.top, 24) + 8,
              borderBottomColor: tokens.divider,
            },
          ]}
        >
          <View style={styles.headerLeft}>
            <ShieldCheck size={20} strokeWidth={1.75} color={tokens.accent} />
            <Text style={[styles.title, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
              Card Vault
            </Text>
          </View>

          <View style={styles.headerRight}>
            {biometricPassed && (
              <View style={[styles.timerPill, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder }]}>
                <Lock size={12} strokeWidth={1.75} color={tokens.inkSecondary} />
                <Text style={[styles.timerText, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold }]}>
                  {inactivitySec}s
                </Text>
              </View>
            )}
            <TactilePressable
              testID="card-vault-close-btn"
              onPress={closeVault}
              accessibilityLabel="Close Card Vault"
              style={[styles.closeBtn, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder }]}
            >
              <X size={18} strokeWidth={1.75} color={tokens.inkPrimary} />
            </TactilePressable>
          </View>
        </View>

        {!biometricPassed ? (
          <View style={styles.gateWrap}>
            <View style={[styles.gateCard, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}>
              <View style={[styles.gateIconWrap, { backgroundColor: tokens.heroWashStart, borderColor: tokens.heroBorder }]}>
                <Lock size={26} strokeWidth={1.75} color={tokens.accent} />
              </View>
              <Text style={[styles.gateTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                Biometric Vault Gate
              </Text>
              <Text style={[styles.gateSub, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.regular }]}>
                Card numbers, CVVs, and bank IFSC codes are AES-256-GCM encrypted on-device and protected by hardware biometrics.
              </Text>
              {authError && (
                <Text style={[styles.errorText, { color: tokens.alert, fontFamily: FONT_FAMILIES.medium }]}>
                  {authError}
                </Text>
              )}
              {isAuthenticating ? (
                <ActivityIndicator color={tokens.accent} style={{ marginTop: 14 }} />
              ) : (
                <TactilePressable
                  testID="vault-biometric-retry-btn"
                  haptic="medium"
                  onPress={runBiometricUnlock}
                  style={[styles.unlockBtn, { backgroundColor: tokens.accent }]}
                >
                  <ShieldCheck size={17} strokeWidth={1.75} color={tokens.onAccent} />
                  <Text style={[styles.unlockBtnText, { color: tokens.onAccent, fontFamily: FONT_FAMILIES.bold }]}>
                    Unlock Vault
                  </Text>
                </TactilePressable>
              )}
            </View>
          </View>
        ) : (
          <ScrollView
            style={styles.flex1}
            contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 36 }]}
          >
            {/* Status + Passphrase & Add toolbar */}
            <View style={styles.toolbarRow}>
              <TactilePressable
                onPress={() => {
                  touchActivity();
                  setShowPassphrasePrompt((v) => !v);
                }}
                style={[styles.toolBtn, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder }]}
              >
                <KeyRound size={14} strokeWidth={1.75} color={tokens.inkSecondary} />
                <Text style={[styles.toolBtnText, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.semibold }]}>
                  Passphrase
                </Text>
              </TactilePressable>

              <TactilePressable
                testID="vault-add-card-btn"
                haptic="medium"
                onPress={() => {
                  touchActivity();
                  setShowAddForm((v) => !v);
                }}
                style={[styles.addBtn, { backgroundColor: tokens.accent }]}
              >
                <Plus size={15} strokeWidth={2} color={tokens.onAccent} />
                <Text style={[styles.addBtnText, { color: tokens.onAccent, fontFamily: FONT_FAMILIES.bold }]}>
                  Add Card
                </Text>
              </TactilePressable>
            </View>

            {copiedBanner && clipboardSec > 0 && (
              <View style={[styles.banner, { backgroundColor: tokens.heroWashStart, borderColor: tokens.heroBorder }]}>
                <CheckCircle2 size={15} strokeWidth={1.75} color={tokens.accent} />
                <Text style={[styles.bannerText, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium }]}>
                  {copiedBanner} • Clipboard auto-clears in {clipboardSec}s
                </Text>
              </View>
            )}

            {showPassphrasePrompt && (
              <View style={[styles.formCard, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}>
                <Text style={[styles.formTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                  Active Encryption Passphrase
                </Text>
                <Text style={[styles.formHint, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.regular }]}>
                  Cards encrypted locally with PBKDF2-SHA256 (150k iters) + AES-256-GCM.
                </Text>
                <View style={styles.inlineRow}>
                  <TextInput
                    value={passphraseInput}
                    onChangeText={setPassphraseInput}
                    secureTextEntry
                    placeholder="Enter vault passphrase"
                    placeholderTextColor={tokens.inkQuiet}
                    style={[
                      styles.input,
                      styles.flex1,
                      {
                        backgroundColor: tokens.recessed,
                        borderColor: tokens.cardBorder,
                        color: tokens.inkPrimary,
                        fontFamily: FONT_FAMILIES.medium,
                      },
                    ]}
                  />
                  <TactilePressable
                    onPress={handleApplyPassphrase}
                    style={[styles.saveSmallBtn, { backgroundColor: tokens.accent }]}
                  >
                    <Text style={[styles.saveSmallText, { color: tokens.onAccent, fontFamily: FONT_FAMILIES.bold }]}>
                      Apply
                    </Text>
                  </TactilePressable>
                </View>
              </View>
            )}

            {showAddForm && (
              <View style={[styles.formCard, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}>
                <Text style={[styles.formTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                  Store Encrypted Card or Bank Details
                </Text>

                <SlidingSegmentBar
                  value={newType}
                  onChange={(v) => {
                    touchActivity();
                    setNewType(v);
                  }}
                  options={[
                    { value: 'credit', label: 'Credit' },
                    { value: 'debit', label: 'Debit' },
                    { value: 'bank_info', label: 'Bank Info' },
                  ]}
                />

                <TextInput
                  testID="vault-new-label-input"
                  value={newLabel}
                  onChangeText={setNewLabel}
                  placeholder="Label (e.g. HDFC Regalia Gold)"
                  placeholderTextColor={tokens.inkQuiet}
                  style={[
                    styles.input,
                    { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium },
                  ]}
                />

                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bankChipRow}>
                  {BANK_CHOICES.map((b) => {
                    const active = newBankSlug === b.slug;
                    return (
                      <TactilePressable
                        key={b.slug}
                        haptic="selection"
                        onPress={() => setNewBankSlug(b.slug)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? tokens.activeTabCapsule : tokens.recessed,
                            borderColor: active ? tokens.heroBorder : tokens.cardBorder,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            { color: active ? tokens.accent : tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold },
                          ]}
                        >
                          {b.label}
                        </Text>
                      </TactilePressable>
                    );
                  })}
                </ScrollView>

                <TextInput
                  testID="vault-new-number-input"
                  value={newFullNumber}
                  onChangeText={setNewFullNumber}
                  keyboardType="number-pad"
                  placeholder={newType === 'bank_info' ? 'Full Account Number' : '16-digit Card Number'}
                  placeholderTextColor={tokens.inkQuiet}
                  style={[
                    styles.input,
                    { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium },
                  ]}
                />

                {newType !== 'bank_info' ? (
                  <View style={styles.inlineRow}>
                    <TextInput
                      value={newExpiry}
                      onChangeText={setNewExpiry}
                      placeholder="MM/YY"
                      placeholderTextColor={tokens.inkQuiet}
                      style={[
                        styles.input,
                        styles.flex1,
                        { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium },
                      ]}
                    />
                    <TextInput
                      value={newCvv}
                      onChangeText={setNewCvv}
                      keyboardType="number-pad"
                      secureTextEntry
                      placeholder="CVV"
                      placeholderTextColor={tokens.inkQuiet}
                      style={[
                        styles.input,
                        styles.flex1,
                        { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium },
                      ]}
                    />
                    <TextInput
                      value={newNetwork}
                      onChangeText={setNewNetwork}
                      placeholder="Visa"
                      placeholderTextColor={tokens.inkQuiet}
                      style={[
                        styles.input,
                        styles.flex1,
                        { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium },
                      ]}
                    />
                  </View>
                ) : (
                  <TextInput
                    value={newIfsc}
                    onChangeText={setNewIfsc}
                    autoCapitalize="characters"
                    placeholder="IFSC Code (e.g. HDFC0000142)"
                    placeholderTextColor={tokens.inkQuiet}
                    style={[
                      styles.input,
                      { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium },
                    ]}
                  />
                )}

                <TextInput
                  value={newHolderName}
                  onChangeText={setNewHolderName}
                  placeholder="Cardholder / Account Holder Name"
                  placeholderTextColor={tokens.inkQuiet}
                  style={[
                    styles.input,
                    { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium },
                  ]}
                />

                <TactilePressable
                  testID="vault-save-card-btn"
                  haptic="medium"
                  disabled={savingCard}
                  onPress={handleSaveNewCard}
                  style={[styles.primarySaveBtn, { backgroundColor: tokens.accent }]}
                >
                  <Text style={[styles.unlockBtnText, { color: tokens.onAccent, fontFamily: FONT_FAMILIES.bold }]}>
                    {savingCard ? 'Encrypting...' : 'Encrypt & Store in Vault'}
                  </Text>
                </TactilePressable>
              </View>
            )}

            {/* Filter Segment */}
            <SlidingSegmentBar
              value={filter}
              onChange={(v) => {
                touchActivity();
                setFilter(v);
              }}
              options={[
                { value: 'all', label: 'All' },
                { value: 'credit', label: 'Credit' },
                { value: 'debit', label: 'Debit' },
                { value: 'bank_info', label: 'Bank Info' },
              ]}
            />

            {/* Cards Stack */}
            <View style={styles.cardsStack}>
              {filteredCards.map((card, idx) => {
                const plain = decryptedMap[card.id];
                const isRevealed = Boolean(revealedIds[card.id] && plain);
                return (
                  <PhysicalCard
                    key={card.id}
                    testID={`vault-card-${idx}`}
                    label={card.label}
                    cardType={card.card_type}
                    bankSlug={card.bank_slug}
                    network={card.network}
                    last4={card.last4}
                    masked={!isRevealed}
                    revealedNumber={plain?.accountNumber || plain?.fullNumber}
                    revealedExpiry={plain?.expiry}
                    revealedCvv={plain?.cvv}
                    holderName={plain?.holderName}
                    ifsc={plain?.ifsc}
                    onToggleReveal={() => void handleToggleReveal(card)}
                    onCopyNumber={() => void handleCopyCardDigits(card)}
                  />
                );
              })}

              {filteredCards.length === 0 && (
                <View style={[styles.emptyCard, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}>
                  <Text style={[styles.emptyText, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                    No encrypted cards in this category yet. Tap Add Card to store credentials safely offline.
                  </Text>
                </View>
              )}
            </View>
          </ScrollView>
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 20,
    letterSpacing: -0.3,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  timerText: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gateWrap: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  gateCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
  },
  gateIconWrap: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  gateTitle: {
    fontSize: 19,
    marginBottom: 8,
  },
  gateSub: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 18,
  },
  errorText: {
    fontSize: 12,
    marginBottom: 10,
    textAlign: 'center',
  },
  unlockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 22,
    width: '100%',
  },
  unlockBtnText: {
    fontSize: 14,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 14,
    gap: 14,
  },
  toolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  toolBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  toolBtnText: {
    fontSize: 13,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  addBtnText: {
    fontSize: 13,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  bannerText: {
    fontSize: 12,
    flex: 1,
  },
  formCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 15,
    gap: 10,
  },
  formTitle: {
    fontSize: 15,
  },
  formHint: {
    fontSize: 12,
    lineHeight: 17,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  saveSmallBtn: {
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  saveSmallText: {
    fontSize: 13,
  },
  bankChipRow: {
    flexGrow: 0,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 8,
  },
  chipText: {
    fontSize: 12,
  },
  primarySaveBtn: {
    borderRadius: 13,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  cardsStack: {
    gap: 14,
    marginTop: 4,
  },
  emptyCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
});
