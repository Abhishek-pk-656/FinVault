import React, { useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CloudUpload,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Shield,
  Tag,
  X,
} from 'lucide-react-native';
import type { BillCadence, ExpenseNature, ThemeMode } from '@finvault/db-types';
import { SUPPORTED_CURRENCIES } from '@finvault/ui/currency';
import { parseDecimalToMinor } from '@finvault/ui/money';
import { FONT_FAMILIES } from '../lib/theme/tokens';
import { DEMO_VAULT_PASSPHRASE } from '../lib/crypto/vault';
import {
  shareCsvStatementMobile,
  shareEncryptedFinVaultBackup,
  sharePdfStatementMobile,
} from '../lib/export/mobile-exporters';
import { useAuth } from '../providers/AuthProvider';
import { useSyncStatus } from '../providers/SyncProvider';
import { useMobileTheme } from '../providers/MobileThemeProvider';
import { useMobilePrivacy } from '../providers/MobilePrivacyProvider';
import { useFinVaultMobile } from '../providers/FinVaultMobileProvider';
import { TactilePressable } from '../components/motion/TactilePressable';
import { SlidingSegmentBar } from '../components/motion/SlidingSegmentBar';
import { TactileSwitch } from '../components/motion/TactileSwitch';
import { FluidDragHandleBar, FluidSheet } from '../components/motion/FluidSheet';
import { cardStaggerEnter } from '../components/motion/physics';
import { haptics } from '../components/motion/haptics';

export const SettingsScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { session, userEmail, isOfflineGuest, signInWithGoogle, signOut } = useAuth();
  const { isSyncing, pendingCount, triggerSync } = useSyncStatus();
  const { themeMode, setThemeMode, tokens } = useMobileTheme();
  const reducedMotion = useReducedMotion();
  const {
    currencyCode,
    numberFormat,
    isPrivacyMasked,
    setCurrencyPrefs,
    setPrivacyMasked,
  } = useMobilePrivacy();
  const { snapshot, isSettingsOpen, closeSettings, mutateWorkspace } = useFinVaultMobile();

  // Category Creator
  const [newCatName, setNewCatName] = useState('');
  const [newCatNature, setNewCatNature] = useState<ExpenseNature>('flexible');

  // Recurring Bill Creator
  const [billTitle, setBillTitle] = useState('');
  const [billAmtStr, setBillAmtStr] = useState('');
  const [billDueDay, setBillDueDay] = useState('10');
  const [billCadence, setBillCadence] = useState<BillCadence>('monthly');

  // Encrypted Backup Passphrase
  const [backupPassphrase, setBackupPassphrase] = useState(DEMO_VAULT_PASSPHRASE);
  const [exportBusy, setExportBusy] = useState(false);

  const handleThemeChange = (next: ThemeMode) => {
    setThemeMode(next);
    void mutateWorkspace(async (repo, uid) => {
      await repo.updateUserSettings(uid, { theme_mode: next });
    });
  };

  const handleCurrencyPick = (code: string, defFmt: 'en-IN' | 'en-US' | 'en-GB' | 'de-DE') => {
    haptics.selection();
    setCurrencyPrefs(code, defFmt);
    void mutateWorkspace(async (repo, uid) => {
      await repo.updateUserSettings(uid, { currency_code: code, number_format: defFmt });
    });
  };

  const handleNumberFormatPick = (fmtNext: 'en-IN' | 'en-US') => {
    haptics.selection();
    setCurrencyPrefs(currencyCode, fmtNext);
    void mutateWorkspace(async (repo, uid) => {
      await repo.updateUserSettings(uid, { number_format: fmtNext });
    });
  };

  const handleAddCategory = async () => {
    if (!newCatName.trim()) return;
    await mutateWorkspace(async (repo, uid) => {
      await repo.upsertCategory(uid, {
        name: newCatName.trim(),
        nature: newCatNature,
      });
    });
    haptics.success();
    setNewCatName('');
  };

  const handleAddRecurringBill = async () => {
    if (!billTitle.trim() || !billAmtStr.trim()) {
      Alert.alert('Missing Bill Details', 'Enter bill title and amount.');
      return;
    }
    try {
      const minor = parseDecimalToMinor(billAmtStr.trim());
      const dueDay = Math.min(28, Math.max(1, parseInt(billDueDay, 10) || 10));
      const assetAccId = (snapshot?.accounts ?? []).find((a) => !a.is_archived && a.type === 'ASSET')?.id ?? null;

      await mutateWorkspace(async (repo, uid) => {
        await repo.upsertRecurringBill(uid, {
          title: billTitle.trim(),
          amountMinor: minor,
          dueDay,
          cadence: billCadence,
          accountId: assetAccId,
        });
      });

      haptics.success();
      setBillTitle('');
      setBillAmtStr('');
    } catch (err) {
      haptics.error();
      Alert.alert('Bill Error', err instanceof Error ? err.message : 'Unable to save bill');
    }
  };

  const runExport = async (kind: 'csv' | 'pdf' | 'finvault') => {
    if (!snapshot) return;
    setExportBusy(true);
    try {
      if (kind === 'csv') await shareCsvStatementMobile(snapshot);
      else if (kind === 'pdf') await sharePdfStatementMobile(snapshot);
      else await shareEncryptedFinVaultBackup(snapshot, backupPassphrase || DEMO_VAULT_PASSPHRASE);
      haptics.success();
    } catch (err) {
      haptics.error();
      Alert.alert('Export Error', err instanceof Error ? err.message : 'Unable to export');
    } finally {
      setExportBusy(false);
    }
  };

  return (
    <FluidSheet
      visible={isSettingsOpen}
      onClose={closeSettings}
      variant="full-screen"
    >
      <View testID="settings-modal" style={[styles.container, { backgroundColor: tokens.canvas }]}>
        <View style={{ paddingTop: Math.max(insets.top, 18) }}>
          <FluidDragHandleBar onDismiss={closeSettings} />
        </View>
        {/* Visual Group 1: Settings Header */}
        <View
          style={[
            styles.header,
            {
              paddingTop: 6,
              borderBottomColor: tokens.divider,
            },
          ]}
        >
          <Text testID="settings-heading" style={[styles.headerTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
            Settings & Exports
          </Text>
          <TactilePressable
            testID="settings-close-btn"
            onPress={closeSettings}
            style={[styles.closeBtn, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder }]}
          >
            <X size={18} strokeWidth={1.75} color={tokens.inkPrimary} />
          </TactilePressable>
        </View>

        <ScrollView
          style={styles.flex1}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 36 }]}
          showsVerticalScrollIndicator={false}
        >
          {/* Visual Group 2: Account, Appearance & Currency */}
          <Animated.View
            entering={cardStaggerEnter(0, reducedMotion)}
            style={[styles.card, { backgroundColor: tokens.heroWashStart, borderColor: tokens.heroBorder }]}
          >
            <Text style={[styles.cardEyebrow, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.bold }]}>
              CLOUD ACCOUNT & DELTA SYNC
            </Text>
            <Text style={[styles.accountLine, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
              {session ? userEmail || 'Signed in with Google' : isOfflineGuest ? 'Offline Local Mode' : 'Not Connected'}
            </Text>
            <Text style={[styles.subLine, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
              {pendingCount > 0 ? `${pendingCount} mutations queued for cloud sync` : 'Local SQLite outbox clean'}
            </Text>

            <View style={styles.btnRow}>
              {!session ? (
                <TactilePressable
                  haptic="medium"
                  onPress={() => void signInWithGoogle()}
                  style={[styles.primarySmall, { backgroundColor: tokens.accent }]}
                >
                  <CloudUpload size={14} strokeWidth={1.75} color={tokens.onAccent} />
                  <Text style={[styles.primarySmallText, { color: tokens.onAccent, fontFamily: FONT_FAMILIES.bold }]}>
                    Sign in with Google
                  </Text>
                </TactilePressable>
              ) : (
                <>
                  <TactilePressable
                    haptic="light"
                    disabled={isSyncing}
                    onPress={() => void triggerSync()}
                    style={[styles.secondarySmall, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}
                  >
                    <RefreshCw size={14} strokeWidth={1.75} color={tokens.accent} />
                    <Text style={[styles.secondarySmallText, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.semibold }]}>
                      {isSyncing ? 'Syncing...' : 'Sync Now'}
                    </Text>
                  </TactilePressable>

                  <TactilePressable
                    haptic="light"
                    onPress={() => {
                      closeSettings();
                      void signOut();
                    }}
                    style={[styles.secondarySmall, { backgroundColor: tokens.alertBg, borderColor: tokens.alertBg }]}
                  >
                    <LogOut size={14} strokeWidth={1.75} color={tokens.alert} />
                    <Text style={[styles.secondarySmallText, { color: tokens.alert, fontFamily: FONT_FAMILIES.semibold }]}>
                      Sign Out
                    </Text>
                  </TactilePressable>
                </>
              )}
            </View>
          </Animated.View>

          <Animated.View
            entering={cardStaggerEnter(1, reducedMotion)}
            style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}
          >
            <Text style={[styles.cardTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
              Appearance Theme
            </Text>
            <SlidingSegmentBar
              value={themeMode}
              onChange={handleThemeChange}
              options={[
                { value: 'light', label: 'Paper Light', testID: 'theme-light-btn' },
                { value: 'dark', label: 'Warm Dark', testID: 'theme-dark-btn' },
                { value: 'system', label: 'System', testID: 'theme-system-btn' },
              ]}
            />
          </Animated.View>

          <Animated.View
            entering={cardStaggerEnter(2, reducedMotion)}
            style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}
          >
            <Text style={[styles.cardTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
              Display Currency & Grouping
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>
              {SUPPORTED_CURRENCIES.map((c) => {
                const active = currencyCode === c.code;
                return (
                  <TactilePressable
                    key={c.code}
                    onPress={() => handleCurrencyPick(c.code, c.defaultNumberFormat)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? tokens.activeTabCapsule : tokens.recessed,
                        borderColor: active ? tokens.heroBorder : tokens.cardBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: active ? tokens.accent : tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold }]}>
                      {c.code === 'AED' ? 'AED' : `${c.symbol} ${c.code}`}
                    </Text>
                  </TactilePressable>
                );
              })}
            </ScrollView>
            <SlidingSegmentBar
              value={numberFormat === 'en-US' ? 'en-US' : 'en-IN'}
              onChange={handleNumberFormatPick}
              options={[
                { value: 'en-IN', label: 'Indian (1,00,000)' },
                { value: 'en-US', label: 'Intl (100,000)' },
              ]}
            />
          </Animated.View>

          {/* Visual Group 3: Privacy Switches, Categories, Recurring Bills & Exports */}
          <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}>
            <View style={styles.switchRow}>
              <View style={styles.switchLabelWrap}>
                <Shield size={16} strokeWidth={1.75} color={tokens.accent} />
                <Text style={[styles.switchLabel, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.semibold }]}>
                  Privacy Masking
                </Text>
              </View>
              <TactileSwitch
                checked={isPrivacyMasked}
                onCheckedChange={(v) => {
                  setPrivacyMasked(v);
                  void mutateWorkspace((repo, uid) => repo.updateUserSettings(uid, { default_privacy_mode: v }));
                }}
                accessibilityLabel="Privacy Masking"
              />
            </View>

            <View style={styles.switchRow}>
              <View style={styles.switchLabelWrap}>
                <Lock size={16} strokeWidth={1.75} color={tokens.inkSecondary} />
                <Text style={[styles.switchLabel, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.semibold }]}>
                  Require Biometric Lock
                </Text>
              </View>
              <TactileSwitch
                checked={Boolean(snapshot?.userSettings.biometric_lock_enabled)}
                onCheckedChange={(v) => {
                  void mutateWorkspace((repo, uid) => repo.updateUserSettings(uid, { biometric_lock_enabled: v }));
                }}
                accessibilityLabel="Require Biometric Lock"
              />
            </View>
          </View>

          <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}>
            <View style={styles.titleRow}>
              <Tag size={15} strokeWidth={1.75} color={tokens.accent} />
              <Text style={[styles.cardTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                Categories (Fixed vs Flexible)
              </Text>
            </View>

            <View style={styles.inlineRow}>
              <TextInput
                value={newCatName}
                onChangeText={setNewCatName}
                placeholder="New category"
                placeholderTextColor={tokens.inkQuiet}
                style={[styles.input, styles.flex1, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium }]}
              />
              <TactilePressable
                onPress={() => setNewCatNature((n) => (n === 'fixed' ? 'flexible' : 'fixed'))}
                style={[styles.natureBadge, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder }]}
              >
                <Text style={[styles.chipText, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.semibold }]}>
                  {newCatNature === 'fixed' ? 'Fixed' : 'Flexible'}
                </Text>
              </TactilePressable>
              <TactilePressable
                haptic="medium"
                onPress={() => void handleAddCategory()}
                style={[styles.iconAddBtn, { backgroundColor: tokens.accent }]}
              >
                <Plus size={16} strokeWidth={2} color={tokens.onAccent} />
              </TactilePressable>
            </View>

            {(snapshot?.categories ?? []).slice(0, 8).map((cat) => (
              <View key={cat.id} style={styles.catRow}>
                <Text style={[styles.catName, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium }]}>
                  {cat.name}
                </Text>
                <TactilePressable
                  onPress={() =>
                    void mutateWorkspace((repo, uid) =>
                      repo.upsertCategory(uid, {
                        id: cat.id,
                        name: cat.name,
                        nature: cat.expense_nature === 'fixed' ? 'flexible' : 'fixed',
                      })
                    )
                  }
                  style={[styles.naturePill, { backgroundColor: cat.expense_nature === 'fixed' ? tokens.heroWashStart : tokens.recessed }]}
                >
                  <Text style={[styles.natureText, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold }]}>
                    {cat.expense_nature === 'fixed' ? 'Fixed' : 'Flexible'}
                  </Text>
                </TactilePressable>
              </View>
            ))}
          </View>

          <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}>
            <Text style={[styles.cardTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
              Add Recurring Bill
            </Text>
            <TextInput
              value={billTitle}
              onChangeText={setBillTitle}
              placeholder="Bill Title (e.g. JioFiber, Rent)"
              placeholderTextColor={tokens.inkQuiet}
              style={[styles.input, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium }]}
            />
            <View style={styles.inlineRow}>
              <TextInput
                value={billAmtStr}
                onChangeText={setBillAmtStr}
                keyboardType="decimal-pad"
                placeholder="Amount"
                placeholderTextColor={tokens.inkQuiet}
                style={[styles.input, styles.flex1, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium }]}
              />
              <TextInput
                value={billDueDay}
                onChangeText={setBillDueDay}
                keyboardType="number-pad"
                placeholder="Day"
                placeholderTextColor={tokens.inkQuiet}
                style={[styles.input, { width: 72, backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium }]}
              />
            </View>
            <SlidingSegmentBar
              value={billCadence}
              onChange={setBillCadence}
              options={[
                { value: 'monthly', label: 'Monthly' },
                { value: 'quarterly', label: 'Quarterly' },
                { value: 'yearly', label: 'Yearly' },
              ]}
            />
            <TactilePressable
              haptic="medium"
              onPress={() => void handleAddRecurringBill()}
              style={[styles.primaryBtn, { backgroundColor: tokens.accent }]}
            >
              <Text style={[styles.primaryBtnText, { color: tokens.onAccent, fontFamily: FONT_FAMILIES.bold }]}>
                Save Recurring Bill
              </Text>
            </TactilePressable>
          </View>

          <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}>
            <Text style={[styles.cardTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
              Export Offline Ledger & Backup
            </Text>
            <TextInput
              value={backupPassphrase}
              onChangeText={setBackupPassphrase}
              secureTextEntry
              placeholder="Passphrase for .finvault archive"
              placeholderTextColor={tokens.inkQuiet}
              style={[styles.input, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium }]}
            />

            <View style={styles.exportBtns}>
              <TactilePressable
                testID="export-csv-btn"
                disabled={exportBusy}
                onPress={() => void runExport('csv')}
                style={[styles.exportBtn, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder }]}
              >
                <FileSpreadsheet size={15} strokeWidth={1.75} color={tokens.accent} />
                <Text style={[styles.exportText, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.semibold }]}>
                  CSV
                </Text>
              </TactilePressable>

              <TactilePressable
                testID="export-pdf-btn"
                disabled={exportBusy}
                onPress={() => void runExport('pdf')}
                style={[styles.exportBtn, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder }]}
              >
                <FileText size={15} strokeWidth={1.75} color={tokens.accent} />
                <Text style={[styles.exportText, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.semibold }]}>
                  PDF
                </Text>
              </TactilePressable>

              <TactilePressable
                testID="export-finvault-btn"
                disabled={exportBusy}
                onPress={() => void runExport('finvault')}
                style={[styles.exportBtn, { backgroundColor: tokens.heroWashStart, borderColor: tokens.heroBorder }]}
              >
                <Download size={15} strokeWidth={1.75} color={tokens.accent} />
                <Text style={[styles.exportText, { color: tokens.accent, fontFamily: FONT_FAMILIES.bold }]}>
                  .finvault
                </Text>
              </TactilePressable>
            </View>
          </View>
        </ScrollView>
      </View>
    </FluidSheet>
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
  headerTitle: {
    fontSize: 20,
    letterSpacing: -0.3,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 14,
    gap: 14,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 15,
    gap: 10,
  },
  cardEyebrow: {
    fontSize: 10,
    letterSpacing: 0.7,
  },
  accountLine: {
    fontSize: 16,
  },
  subLine: {
    fontSize: 12,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  primarySmall: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  primarySmallText: {
    fontSize: 13,
  },
  secondarySmall: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  secondarySmallText: {
    fontSize: 13,
  },
  cardTitle: {
    fontSize: 15,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginRight: 8,
  },
  chipText: {
    fontSize: 12,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  switchLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  switchLabel: {
    fontSize: 14,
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
  natureBadge: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 10,
  },
  iconAddBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  catName: {
    fontSize: 13,
  },
  naturePill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  natureText: {
    fontSize: 11,
  },
  primaryBtn: {
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryBtnText: {
    fontSize: 14,
  },
  exportBtns: {
    flexDirection: 'row',
    gap: 8,
  },
  exportBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 11,
  },
  exportText: {
    fontSize: 13,
  },
});
