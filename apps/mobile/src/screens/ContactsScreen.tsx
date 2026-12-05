import React, { useMemo, useState } from 'react';
import {
  Alert,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CheckCircle2,
  Plane,
  Plus,
  Share2,
  Store,
  User,
  X,
} from 'lucide-react-native';
import type { Contact, Trip } from '@finvault/db-types';
import { parseDecimalToMinor } from '@finvault/ui/money';
import { distributeSplitMinorUnits, simplifyGroupDebts } from '@finvault/sync-engine/splits';
import { FONT_FAMILIES } from '../lib/theme/tokens';
import { useMobileTheme } from '../providers/MobileThemeProvider';
import { useMobilePrivacy } from '../providers/MobilePrivacyProvider';
import { useFinVaultMobile } from '../providers/FinVaultMobileProvider';
import { TactilePressable } from '../components/motion/TactilePressable';
import { SlidingSegmentBar } from '../components/motion/SlidingSegmentBar';
import { FluidDragHandleBar, FluidSheet } from '../components/motion/FluidSheet';
import { cardStaggerEnter } from '../components/motion/physics';
import { TopUtilityBar } from '../components/ui/TopUtilityBar';
import { BilateralIouAxis } from '../components/ui/BilateralIouAxis';
import { haptics } from '../components/motion/haptics';

type ContactsFilter = 'all' | 'person' | 'business' | 'trips';

export const ContactsScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { tokens } = useMobileTheme();
  const reducedMotion = useReducedMotion();
  const { fmt } = useMobilePrivacy();
  const { snapshot, openQuickAdd, openSettings, mutateWorkspace } = useFinVaultMobile();

  const [filter, setFilter] = useState<ContactsFilter>('all');

  // Create Contact / Trip Modal
  const [showNewModal, setShowNewModal] = useState(false);
  const [newKind, setNewKind] = useState<'person' | 'business' | 'trip'>('person');
  const [newName, setNewName] = useState('');
  const [newPhoneOrUpi, setNewPhoneOrUpi] = useState('');
  const [tripParticipantIds, setTripParticipantIds] = useState<string[]>([]);

  // Detail Modals
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null);
  const [selectedTrip, setSelectedTrip] = useState<Trip | null>(null);
  const [tripSubTab, setTripSubTab] = useState<'expenses' | 'balances'>('expenses');
  const [tripExpDesc, setTripExpDesc] = useState('');
  const [tripExpAmtStr, setTripExpAmtStr] = useState('');
  const [showTripAddExpense, setShowTripAddExpense] = useState(false);

  const openIous = useMemo(
    () => (snapshot?.ious ?? []).filter((i) => i.status === 'OPEN' || i.status === 'PARTIAL'),
    [snapshot?.ious]
  );

  // Compute Net Bilateral IOU balance (LENT positive, BORROWED negative)
  const netIouByContactId = useMemo(() => {
    const map = new Map<string, bigint>();
    const contacts = snapshot?.contacts ?? [];
    for (const iou of openIous) {
      const matched = contacts.find(
        (c) =>
          (iou.counterparty_contact && iou.counterparty_contact === c.id) ||
          iou.counterparty_name.toLowerCase() === c.name.toLowerCase()
      );
      if (!matched) continue;
      const cur = map.get(matched.id) ?? 0n;
      const delta = iou.direction === 'LENT' ? iou.remaining_balance_minor : -iou.remaining_balance_minor;
      map.set(matched.id, cur + delta);
    }
    return map;
  }, [openIous, snapshot?.contacts]);

  const totalNetIouMinor = useMemo(() => {
    let sum = 0n;
    for (const iou of openIous) {
      sum += iou.direction === 'LENT' ? iou.remaining_balance_minor : -iou.remaining_balance_minor;
    }
    return sum;
  }, [openIous]);

  const peopleContacts = useMemo(
    () => (snapshot?.contacts ?? []).filter((c) => c.type === 'person'),
    [snapshot?.contacts]
  );

  const filteredContacts = useMemo(() => {
    const list = snapshot?.contacts ?? [];
    if (filter === 'person') return list.filter((c) => c.type === 'person');
    if (filter === 'business') return list.filter((c) => c.type === 'business');
    if (filter === 'trips') return [];
    return list;
  }, [snapshot?.contacts, filter]);

  const visibleTrips = useMemo(() => {
    if (filter === 'person' || filter === 'business') return [];
    return snapshot?.trips ?? [];
  }, [snapshot?.trips, filter]);

  // Selected Person IOUs
  const selectedContactIous = useMemo(() => {
    if (!selectedContact) return [];
    return (snapshot?.ious ?? []).filter(
      (i) =>
        i.counterparty_contact === selectedContact.id ||
        i.counterparty_name.toLowerCase() === selectedContact.name.toLowerCase()
    );
  }, [selectedContact, snapshot?.ious]);

  const selectedBusinessBills = useMemo(() => {
    if (!selectedContact || selectedContact.type !== 'business') return [];
    return (snapshot?.recurringBills ?? []).filter(
      (b) => b.contact_id === selectedContact.id || b.title.toLowerCase().includes(selectedContact.name.toLowerCase())
    );
  }, [selectedContact, snapshot?.recurringBills]);

  // Trip Workspace State
  const tripDetails = useMemo(() => {
    if (!selectedTrip || !snapshot) return null;
    const participants = snapshot.tripParticipants.filter((p) => p.trip_id === selectedTrip.id);
    const contactMap = new Map(snapshot.contacts.map((c) => [c.id, c.name]));

    const participantNames = new Map<string, string>();
    let selfPartId = '';
    for (const p of participants) {
      if (p.is_self) {
        participantNames.set(p.id, 'You');
        selfPartId = p.id;
      } else {
        participantNames.set(p.id, (p.contact_id ? contactMap.get(p.contact_id) : null) ?? 'Friend');
      }
    }

    const splits = snapshot.tripSplits.filter((s) => s.trip_id === selectedTrip.id);
    let simplified: Array<{ fromId: string; toId: string; fromName: string; toName: string; amountMinor: bigint }> = [];

    if (splits.length > 0 && participants.length > 0) {
      try {
        const normalizedSplits = splits.map((s) => {
          const payerPart = s.payer_is_self
            ? selfPartId
            : participants.find((p) => p.contact_id === s.payer_contact_id)?.id ?? selfPartId;
          const rawShares: unknown =
            typeof s.splits_json === 'string' ? JSON.parse(s.splits_json) : s.splits_json;
          const parsedShares = Array.isArray(rawShares) ? rawShares : [];
          return {
            totalAmountMinor: s.total_amount_minor,
            payerParticipantId: payerPart,
            shares: parsedShares.map((sh: any) => ({
              participantId: String(sh.participant_id ?? sh.participantId ?? ''),
              amountMinor: BigInt(sh.amount_minor ?? sh.amountMinor ?? 0),
            })),
          };
        });
        const transfers = simplifyGroupDebts(normalizedSplits);
        simplified = transfers.map((tr) => ({
          fromId: tr.fromParticipantId,
          toId: tr.toParticipantId,
          fromName: participantNames.get(tr.fromParticipantId) ?? 'Member',
          toName: participantNames.get(tr.toParticipantId) ?? 'Member',
          amountMinor: tr.amountMinor,
        }));
      } catch {
        simplified = [];
      }
    }

    return {
      participants,
      participantNames,
      selfPartId,
      splits,
      simplified,
    };
  }, [selectedTrip, snapshot]);

  const handleCreateNewEntity = async () => {
    if (!newName.trim()) {
      Alert.alert('Name Required', 'Enter a name first.');
      return;
    }
    try {
      await mutateWorkspace(async (repo, uid) => {
        if (newKind === 'trip') {
          await repo.createTrip(uid, {
            name: newName.trim(),
            participantContactIds: tripParticipantIds,
          });
        } else {
          await repo.createContact(uid, {
            name: newName.trim(),
            type: newKind,
            phoneOrUpi: newPhoneOrUpi.trim() || undefined,
          });
        }
      });
      haptics.success();
      setShowNewModal(false);
      setNewName('');
      setNewPhoneOrUpi('');
      setTripParticipantIds([]);
    } catch (err) {
      haptics.error();
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to save');
    }
  };

  const handleSharePersonLedger = async (contact: Contact, netMinor: bigint) => {
    const dir =
      netMinor > 0n
        ? `${contact.name} owes you ${fmt(netMinor)}`
        : netMinor < 0n
          ? `You owe ${contact.name} ${fmt(-netMinor)}`
          : `All settled with ${contact.name}`;
    const lines = selectedContactIous
      .slice(0, 8)
      .map((i) => `- ${i.notes || i.counterparty_name}: ${fmt(i.remaining_balance_minor)} (${i.status})`);
    await Share.share({
      message: `FinVault Ledger — ${contact.name}\n${dir}\n\n${lines.join('\n')}`,
    });
  };

  const handleAddTripExpense = async () => {
    if (!selectedTrip || !tripDetails) return;
    try {
      const amtMinor = parseDecimalToMinor(tripExpAmtStr.trim() || '0');
      if (amtMinor <= 0n || !tripExpDesc.trim()) {
        Alert.alert('Invalid Entry', 'Enter description and positive amount.');
        return;
      }
      const dist = distributeSplitMinorUnits({
        totalAmountMinor: amtMinor,
        method: 'equal',
        participants: tripDetails.participants.map((p) => ({ participantId: p.id })),
      });
      await mutateWorkspace(async (repo, uid) => {
        await repo.addTripExpenseSplit(uid, {
          tripId: selectedTrip.id,
          description: tripExpDesc.trim(),
          totalAmountMinor: amtMinor,
          payerParticipantId: tripDetails.selfPartId,
          payerIsSelf: true,
          payerContactId: null,
          shares: dist.shares.map((s) => ({
            participantId: s.participantId,
            amountMinor: s.amountMinor.toString(),
          })),
          method: 'equal',
        });
      });
      haptics.success();
      setTripExpDesc('');
      setTripExpAmtStr('');
      setShowTripAddExpense(false);
    } catch (err) {
      haptics.error();
      Alert.alert('Trip Split Error', err instanceof Error ? err.message : 'Failed to split');
    }
  };

  return (
    <View testID="contacts-screen" style={[styles.container, { backgroundColor: tokens.canvas }]}>
      {/* Visual Group 1: Top Header & Bilateral IOU Card */}
      <TopUtilityBar
        title="People & Splits"
        headingTestID="contacts-heading"
        onOpenSettings={openSettings}
      />

      <ScrollView
        style={styles.flex1}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 120 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View
          entering={cardStaggerEnter(0, reducedMotion)}
          testID="bilateral-iou-card"
          style={[styles.heroCard, { backgroundColor: tokens.heroWashStart, borderColor: tokens.heroBorder }]}
        >
          <View style={styles.heroHead}>
            <Text style={[styles.heroEyebrow, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold }]}>
              NET BILATERAL BALANCE
            </Text>
            <TactilePressable
              testID="contacts-new-btn"
              haptic="medium"
              onPress={() => setShowNewModal(true)}
              style={[styles.addBtn, { backgroundColor: tokens.accent }]}
            >
              <Plus size={14} strokeWidth={2} color={tokens.onAccent} />
              <Text style={[styles.addBtnText, { color: tokens.onAccent, fontFamily: FONT_FAMILIES.bold }]}>
                New
              </Text>
            </TactilePressable>
          </View>

          <BilateralIouAxis netMinor={totalNetIouMinor} />
        </Animated.View>

        {/* Visual Group 2: Filter Pills */}
        <SlidingSegmentBar
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'All' },
            { value: 'person', label: 'People' },
            { value: 'business', label: 'Businesses' },
            { value: 'trips', label: 'Trips' },
          ]}
        />

        {/* Visual Group 3: Unified Contacts & Trips List */}
        <View style={styles.listColumn}>
          {visibleTrips.map((trip, idx) => (
            <TactilePressable
              key={trip.id}
              testID={`trip-card-${idx}`}
              haptic="light"
              onPress={() => {
                setSelectedTrip(trip);
                setTripSubTab('expenses');
              }}
              style={[styles.rowCard, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}
            >
              <View style={[styles.avatarCircle, { backgroundColor: tokens.heroWashStart, borderColor: tokens.heroBorder }]}>
                <Plane size={17} strokeWidth={1.75} color={tokens.accent} />
              </View>
              <View style={styles.rowMid}>
                <Text style={[styles.rowTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                  {trip.name}
                </Text>
                <Text style={[styles.rowSub, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                  Group Trip • {trip.status === 'active' ? 'Active' : 'Settled'}
                </Text>
              </View>
              <Text style={[styles.pillTag, { color: tokens.accent, fontFamily: FONT_FAMILIES.semibold }]}>
                Open
              </Text>
            </TactilePressable>
          ))}

          {filteredContacts.map((contact, idx) => {
            const netMinor = netIouByContactId.get(contact.id) ?? 0n;
            const isBiz = contact.type === 'business';
            return (
              <TactilePressable
                key={contact.id}
                testID={`contact-card-${idx}`}
                haptic="light"
                onPress={() => setSelectedContact(contact)}
                style={[styles.rowCard, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}
              >
                <View style={[styles.avatarCircle, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder }]}>
                  {isBiz ? (
                    <Store size={17} strokeWidth={1.75} color={tokens.inkSecondary} />
                  ) : (
                    <User size={17} strokeWidth={1.75} color={tokens.accent} />
                  )}
                </View>

                <View style={styles.rowMid}>
                  <Text style={[styles.rowTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                    {contact.name}
                  </Text>
                  <Text style={[styles.rowSub, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                    {isBiz ? 'Business' : contact.upi_id || contact.phone || 'Person'}
                  </Text>
                </View>

                <View style={styles.rowRight}>
                  {netMinor === 0n ? (
                    <Text style={[styles.settledText, { color: tokens.inkQuiet, fontFamily: FONT_FAMILIES.medium }]}>
                      Settled
                    </Text>
                  ) : (
                    <>
                      <Text
                        style={[
                          styles.amtText,
                          { color: netMinor > 0n ? tokens.accent : tokens.alert, fontFamily: FONT_FAMILIES.bold },
                        ]}
                      >
                        {fmt(netMinor > 0n ? netMinor : -netMinor)}
                      </Text>
                      <Text style={[styles.dirHint, { color: tokens.inkQuiet, fontFamily: FONT_FAMILIES.medium }]}>
                        {netMinor > 0n ? 'owes you' : 'you owe'}
                      </Text>
                    </>
                  )}
                </View>
              </TactilePressable>
            );
          })}
        </View>
      </ScrollView>

      {/* Velocity-Aware New Contact / Business / Trip Sheet */}
      <FluidSheet
        visible={showNewModal}
        onClose={() => setShowNewModal(false)}
        dragEntireSheet
        sheetStyle={[
          styles.sheetCard,
          { backgroundColor: tokens.card, borderColor: tokens.cardBorder, paddingBottom: Math.max(insets.bottom, 20) },
        ]}
      >
            <View style={styles.sheetHead}>
              <Text style={[styles.sheetTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                Create Person, Business or Trip
              </Text>
              <TactilePressable onPress={() => setShowNewModal(false)}>
                <X size={20} strokeWidth={1.75} color={tokens.inkSecondary} />
              </TactilePressable>
            </View>

            <SlidingSegmentBar
              value={newKind}
              onChange={setNewKind}
              options={[
                { value: 'person', label: 'Person' },
                { value: 'business', label: 'Business' },
                { value: 'trip', label: 'Trip' },
              ]}
            />

            <TextInput
              value={newName}
              onChangeText={setNewName}
              placeholder={newKind === 'trip' ? 'Trip Name (e.g. Coorg Weekend)' : 'Full Name'}
              placeholderTextColor={tokens.inkQuiet}
              style={[styles.input, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium }]}
            />

            {newKind !== 'trip' ? (
              <TextInput
                value={newPhoneOrUpi}
                onChangeText={setNewPhoneOrUpi}
                placeholder="Phone number or UPI ID"
                placeholderTextColor={tokens.inkQuiet}
                style={[styles.input, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium }]}
              />
            ) : (
              <View style={styles.participantPickWrap}>
                <Text style={[styles.dirHint, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold }]}>
                  Include Friends
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>
                  {peopleContacts.map((p) => {
                    const selected = tripParticipantIds.includes(p.id);
                    return (
                      <TactilePressable
                        key={p.id}
                        onPress={() =>
                          setTripParticipantIds((prev) =>
                            selected ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                          )
                        }
                        style={[
                          styles.chip,
                          {
                            backgroundColor: selected ? tokens.activeTabCapsule : tokens.recessed,
                            borderColor: selected ? tokens.heroBorder : tokens.cardBorder,
                          },
                        ]}
                      >
                        <Text style={[styles.chipText, { color: selected ? tokens.accent : tokens.inkSecondary, fontFamily: FONT_FAMILIES.semibold }]}>
                          {p.name}
                        </Text>
                      </TactilePressable>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            <TactilePressable
              haptic="medium"
              onPress={() => void handleCreateNewEntity()}
              style={[styles.primaryBtn, { backgroundColor: tokens.accent }]}
            >
              <Text style={[styles.primaryBtnText, { color: tokens.onAccent, fontFamily: FONT_FAMILIES.bold }]}>
                Create {newKind === 'trip' ? 'Trip Space' : 'Contact'}
              </Text>
            </TactilePressable>
      </FluidSheet>

      {/* Contact Chat Ledger / Business Detail Screen */}
      <FluidSheet
        visible={Boolean(selectedContact)}
        onClose={() => setSelectedContact(null)}
        variant="full-screen"
      >
        {selectedContact && (
          <View style={[styles.container, { backgroundColor: tokens.canvas }]}>
            <View style={{ paddingTop: Math.max(insets.top, 18) }}>
              <FluidDragHandleBar onDismiss={() => setSelectedContact(null)} />
            </View>
            <View style={[styles.fullHeader, { paddingTop: 6, borderBottomColor: tokens.divider }]}>
              <View>
                <Text style={[styles.sheetTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                  {selectedContact.name}
                </Text>
                <Text style={[styles.rowSub, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                  {selectedContact.type === 'business'
                    ? 'Business Account'
                    : selectedContact.upi_id || selectedContact.phone || 'Chat Ledger'}
                </Text>
              </View>

              <View style={styles.fullHeadActions}>
                {selectedContact.type === 'person' && (
                  <TactilePressable
                    onPress={() =>
                      void handleSharePersonLedger(
                        selectedContact,
                        netIouByContactId.get(selectedContact.id) ?? 0n
                      )
                    }
                    style={[styles.iconCircle, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder }]}
                  >
                    <Share2 size={16} strokeWidth={1.75} color={tokens.inkPrimary} />
                  </TactilePressable>
                )}
                <TactilePressable
                  onPress={() => setSelectedContact(null)}
                  style={[styles.iconCircle, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder }]}
                >
                  <X size={18} strokeWidth={1.75} color={tokens.inkPrimary} />
                </TactilePressable>
              </View>
            </View>

            <ScrollView style={styles.flex1} contentContainerStyle={styles.chatScroll}>
              {selectedContact.type === 'person' ? (
                selectedContactIous.length === 0 ? (
                  <Text style={[styles.settledText, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium, textAlign: 'center', marginTop: 24 }]}>
                    No splits or IOUs with {selectedContact.name} yet.
                  </Text>
                ) : (
                  selectedContactIous.map((iou) => {
                    const isLent = iou.direction === 'LENT';
                    const isSettled = iou.status === 'SETTLED' || iou.status === 'WRITTEN_OFF';
                    return (
                      <View
                        key={iou.id}
                        style={[
                          styles.bubbleWrap,
                          { alignItems: isSettled ? 'center' : isLent ? 'flex-end' : 'flex-start' },
                        ]}
                      >
                        <View
                          style={[
                            styles.bubbleCard,
                            {
                              backgroundColor: isSettled
                                ? tokens.recessed
                                : isLent
                                  ? tokens.heroWashStart
                                  : tokens.card,
                              borderColor: isLent ? tokens.heroBorder : tokens.cardBorder,
                            },
                          ]}
                        >
                          <Text style={[styles.bubbleAmt, { color: isLent ? tokens.accent : tokens.alert, fontFamily: FONT_FAMILIES.bold }]}>
                            {isLent ? '+' : '-'}{fmt(iou.principal_minor)}
                          </Text>
                          <Text style={[styles.bubbleNote, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium }]}>
                            {iou.notes || (isLent ? 'Lent / Split Share' : 'Borrowed')}
                          </Text>
                          <Text style={[styles.bubbleStatus, { color: tokens.inkQuiet, fontFamily: FONT_FAMILIES.medium }]}>
                            {iou.status} • Rem: {fmt(iou.remaining_balance_minor)}
                          </Text>

                          {!isSettled && (
                            <View style={styles.bubbleActions}>
                              <TactilePressable
                                onPress={() => {
                                  const cid = selectedContact.id;
                                  const wholeAmt = (iou.remaining_balance_minor / 100n).toString();
                                  setSelectedContact(null);
                                  openQuickAdd({
                                    mode: 'people',
                                    contactId: cid,
                                    iouId: iou.id,
                                    peopleSubMode: 'settle',
                                    amountMinor: wholeAmt,
                                    description: `Settle ${selectedContact.name}`,
                                  });
                                }}
                                style={[styles.smallTagBtn, { backgroundColor: tokens.accent }]}
                              >
                                <Text style={[styles.smallTagText, { color: tokens.onAccent, fontFamily: FONT_FAMILIES.bold }]}>
                                  Settle Up
                                </Text>
                              </TactilePressable>

                              <TactilePressable
                                onPress={() => {
                                  Alert.alert('Write Off Balance?', 'Marks remaining IOU as written off.', [
                                    { text: 'Cancel', style: 'cancel' },
                                    {
                                      text: 'Write Off',
                                      style: 'destructive',
                                      onPress: () =>
                                        void mutateWorkspace((repo) => repo.writeOffIou(iou.id)),
                                    },
                                  ]);
                                }}
                                style={[styles.smallTagBtn, { backgroundColor: tokens.alertBg }]}
                              >
                                <Text style={[styles.smallTagText, { color: tokens.alert, fontFamily: FONT_FAMILIES.semibold }]}>
                                  Write Off
                                </Text>
                              </TactilePressable>
                            </View>
                          )}
                        </View>
                      </View>
                    );
                  })
                )
              ) : (
                <View style={styles.cardsColumn}>
                  <Text style={[styles.heroEyebrow, { color: tokens.inkQuiet, fontFamily: FONT_FAMILIES.bold }]}>
                    RECURRING BILLS
                  </Text>
                  {selectedBusinessBills.map((b) => (
                    <View
                      key={b.id}
                      style={[styles.rowCard, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}
                    >
                      <View style={styles.rowMid}>
                        <Text style={[styles.rowTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                          {b.title}
                        </Text>
                        <Text style={[styles.rowSub, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                          Due day {b.due_day} • {b.cadence}
                        </Text>
                      </View>
                      <Text style={[styles.amtText, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                        {fmt(b.amount_minor)}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>

            <View
              style={[
                styles.stickyFooter,
                {
                  backgroundColor: tokens.card,
                  borderTopColor: tokens.cardBorder,
                  paddingBottom: Math.max(insets.bottom, 16),
                },
              ]}
            >
              <TactilePressable
                haptic="medium"
                onPress={() => {
                  const contact = selectedContact;
                  setSelectedContact(null);
                  openQuickAdd(
                    contact.type === 'person'
                      ? { mode: 'people', contactId: contact.id, peopleSubMode: 'split' }
                      : { mode: 'expense', contactId: contact.id, description: contact.name }
                  );
                }}
                style={[styles.primaryBtn, { backgroundColor: tokens.accent }]}
              >
                <Text style={[styles.primaryBtnText, { color: tokens.onAccent, fontFamily: FONT_FAMILIES.bold }]}>
                  {selectedContact.type === 'person' ? '+ Add Split / Lend' : '+ Log Business Payment'}
                </Text>
              </TactilePressable>
            </View>
          </View>
        )}
      </FluidSheet>

      {/* Trip Space Screen */}
      <FluidSheet
        visible={Boolean(selectedTrip && tripDetails)}
        onClose={() => setSelectedTrip(null)}
        variant="full-screen"
      >
        {selectedTrip && tripDetails && (
          <View style={[styles.container, { backgroundColor: tokens.canvas }]}>
            <View style={[styles.fullHeader, { paddingTop: Math.max(insets.top, 24) + 8, borderBottomColor: tokens.divider }]}>
              <View>
                <Text style={[styles.sheetTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                  {selectedTrip.name}
                </Text>
                <Text style={[styles.rowSub, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                  {tripDetails.participants.length} Participants • {tripDetails.splits.length} Splits
                </Text>
              </View>
              <View style={styles.fullHeadActions}>
                <TactilePressable
                  onPress={() =>
                    void Share.share({
                      message: `FinVault Trip: ${selectedTrip.name}\n` +
                        tripDetails.simplified
                          .map((s) => `${s.fromName} -> ${s.toName}: ${fmt(s.amountMinor)}`)
                          .join('\n'),
                    })
                  }
                  style={[styles.iconCircle, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder }]}
                >
                  <Share2 size={16} strokeWidth={1.75} color={tokens.inkPrimary} />
                </TactilePressable>
                <TactilePressable
                  onPress={() => setSelectedTrip(null)}
                  style={[styles.iconCircle, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder }]}
                >
                  <X size={18} strokeWidth={1.75} color={tokens.inkPrimary} />
                </TactilePressable>
              </View>
            </View>

            <View style={{ paddingHorizontal: 18, paddingVertical: 10 }}>
              <SlidingSegmentBar
                value={tripSubTab}
                onChange={setTripSubTab}
                options={[
                  { value: 'expenses', label: 'Expenses' },
                  { value: 'balances', label: 'Balances' },
                ]}
              />
            </View>

            <ScrollView style={styles.flex1} contentContainerStyle={styles.chatScroll}>
              {tripSubTab === 'expenses' ? (
                <>
                  {showTripAddExpense && (
                    <View style={[styles.tripForm, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}>
                      <TextInput
                        value={tripExpDesc}
                        onChangeText={setTripExpDesc}
                        placeholder="Expense title (e.g. Beach Villa)"
                        placeholderTextColor={tokens.inkQuiet}
                        style={[styles.input, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.medium }]}
                      />
                      <TextInput
                        value={tripExpAmtStr}
                        onChangeText={setTripExpAmtStr}
                        keyboardType="decimal-pad"
                        placeholder="Total amount paid by You"
                        placeholderTextColor={tokens.inkQuiet}
                        style={[styles.input, { backgroundColor: tokens.recessed, borderColor: tokens.cardBorder, color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}
                      />
                      <TactilePressable
                        haptic="medium"
                        onPress={() => void handleAddTripExpense()}
                        style={[styles.primaryBtn, { backgroundColor: tokens.accent }]}
                      >
                        <Text style={[styles.primaryBtnText, { color: tokens.onAccent, fontFamily: FONT_FAMILIES.bold }]}>
                          Split Equally & Add
                        </Text>
                      </TactilePressable>
                    </View>
                  )}

                  {tripDetails.splits.map((s) => (
                    <View
                      key={s.id}
                      style={[styles.rowCard, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}
                    >
                      <View style={styles.rowMid}>
                        <Text style={[styles.rowTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                          {s.description}
                        </Text>
                        <Text style={[styles.rowSub, { color: tokens.inkSecondary, fontFamily: FONT_FAMILIES.medium }]}>
                          Paid by {s.payer_is_self ? 'You' : 'Friend'} • {s.split_method}
                        </Text>
                      </View>
                      <Text style={[styles.amtText, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                        {fmt(s.total_amount_minor)}
                      </Text>
                    </View>
                  ))}
                </>
              ) : tripDetails.simplified.length === 0 ? (
                <View style={[styles.rowCard, { backgroundColor: tokens.heroWashStart, borderColor: tokens.heroBorder }]}>
                  <CheckCircle2 size={20} strokeWidth={1.75} color={tokens.accent} />
                  <Text style={[styles.rowTitle, { color: tokens.accent, fontFamily: FONT_FAMILIES.bold }]}>
                    All Trip Balances Settled
                  </Text>
                </View>
              ) : (
                tripDetails.simplified.map((edge, idx) => (
                  <View
                    key={`${edge.fromId}-${edge.toId}-${idx}`}
                    style={[styles.rowCard, { backgroundColor: tokens.card, borderColor: tokens.cardBorder }]}
                  >
                    <View style={styles.rowMid}>
                      <Text style={[styles.rowTitle, { color: tokens.inkPrimary, fontFamily: FONT_FAMILIES.bold }]}>
                        {edge.fromName} owes {edge.toName}
                      </Text>
                      <Text style={[styles.amtText, { color: tokens.alert, fontFamily: FONT_FAMILIES.bold }]}>
                        {fmt(edge.amountMinor)}
                      </Text>
                    </View>

                    <TactilePressable
                      haptic="medium"
                      onPress={() => {
                        const fromPart = tripDetails.participants.find((p) => p.id === edge.fromId);
                        void mutateWorkspace((repo, uid) =>
                          repo.settleTripBalance(
                            uid,
                            selectedTrip.id,
                            edge.fromId,
                            edge.toId,
                            edge.amountMinor,
                            Boolean(fromPart?.is_self),
                            fromPart?.contact_id ?? null
                          )
                        ).then(() => haptics.success());
                      }}
                      style={[styles.smallTagBtn, { backgroundColor: tokens.accent }]}
                    >
                      <Text style={[styles.smallTagText, { color: tokens.onAccent, fontFamily: FONT_FAMILIES.bold }]}>
                        Mark Settled
                      </Text>
                    </TactilePressable>
                  </View>
                ))
              )}
            </ScrollView>

            <View
              style={[
                styles.stickyFooter,
                {
                  backgroundColor: tokens.card,
                  borderTopColor: tokens.cardBorder,
                  paddingBottom: Math.max(insets.bottom, 16),
                },
              ]}
            >
              <TactilePressable
                haptic="medium"
                onPress={() => {
                  setTripSubTab('expenses');
                  setShowTripAddExpense((v) => !v);
                }}
                style={[styles.primaryBtn, { backgroundColor: tokens.accent }]}
              >
                <Text style={[styles.primaryBtnText, { color: tokens.onAccent, fontFamily: FONT_FAMILIES.bold }]}>
                  {showTripAddExpense ? 'Cancel Split Form' : '+ Add Trip Expense'}
                </Text>
              </TactilePressable>
            </View>
          </View>
        )}
      </FluidSheet>
    </View>
  );
};

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  container: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 18,
    gap: 14,
  },
  heroCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  heroHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroEyebrow: {
    fontSize: 10,
    letterSpacing: 0.7,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  addBtnText: {
    fontSize: 12,
  },
  listColumn: {
    gap: 10,
  },
  cardsColumn: {
    gap: 10,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 17,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 12,
    gap: 12,
  },
  avatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowMid: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    fontSize: 14,
  },
  rowSub: {
    fontSize: 11,
    marginTop: 2,
  },
  rowRight: {
    alignItems: 'flex-end',
  },
  amtText: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  dirHint: {
    fontSize: 10,
  },
  settledText: {
    fontSize: 12,
  },
  pillTag: {
    fontSize: 12,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 21, 19, 0.48)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 18,
    gap: 12,
  },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheetTitle: {
    fontSize: 18,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  participantPickWrap: {
    gap: 6,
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
  primaryBtn: {
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryBtnText: {
    fontSize: 14,
  },
  fullHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  fullHeadActions: {
    flexDirection: 'row',
    gap: 8,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatScroll: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    gap: 10,
  },
  bubbleWrap: {
    width: '100%',
  },
  bubbleCard: {
    maxWidth: '82%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 13,
    gap: 4,
  },
  bubbleAmt: {
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  bubbleNote: {
    fontSize: 13,
  },
  bubbleStatus: {
    fontSize: 11,
  },
  bubbleActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  smallTagBtn: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  smallTagText: {
    fontSize: 11,
  },
  stickyFooter: {
    borderTopWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 12,
  },
  tripForm: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
});
