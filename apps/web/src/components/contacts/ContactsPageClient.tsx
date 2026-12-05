'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Luggage, Plus, Search, Store, Users, X } from 'lucide-react';
import {
  BilateralIouAxis,
  SlidingSegmentedControl,
  TactileSurface,
  formatCurrencyMinor,
  useFinVaultTheme,
  usePrivacyMode,
} from '@finvault/ui';
import { createContactAction, createTripAction } from '../../lib/supabase/actions';
import { classifyTransaction } from '../../lib/export/exporters';
import { RollingCurrency } from '../motion/RollingCurrency';
import { useFinVaultWorkspace } from '../providers/FinVaultWebProvider';
import { PersonChatLedger } from './PersonChatLedger';
import { BusinessDetailPanel } from './BusinessDetailPanel';
import { TripBucketSpace } from './TripBucketSpace';

type FilterKind = 'all' | 'people' | 'businesses' | 'trips';
type ActiveSelection =
  | { kind: 'contact'; id: string }
  | { kind: 'trip'; id: string }
  | null;

export const ContactsPageClient: React.FC = () => {
  const router = useRouter();
  const { tokens } = useFinVaultTheme();
  const { isPrivacyMasked, privacyStyle } = usePrivacyMode();
  const { state, updateState, currencyCode, numberFormat } = useFinVaultWorkspace();

  const [filterKind, setFilterKind] = useState<FilterKind>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selection, setSelection] = useState<ActiveSelection>(() => {
    const firstPerson = state.contacts.find((c) => c.type === 'person');
    if (firstPerson) return { kind: 'contact', id: firstPerson.id };
    if (state.contacts[0]) return { kind: 'contact', id: state.contacts[0].id };
    if (state.trips[0]) return { kind: 'trip', id: state.trips[0].id };
    return null;
  });
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  // + New Modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createKind, setCreateKind] = useState<'person' | 'business' | 'trip'>('person');
  const [newName, setNewName] = useState('');
  const [newUpiOrPhone, setNewUpiOrPhone] = useState('');
  const [newTripJarId, setNewTripJarId] = useState('');
  const [newTripContactIds, setNewTripContactIds] = useState<string[]>([]);
  const [isCreating, setIsCreating] = useState(false);

  const fmt = (minor: bigint) =>
    formatCurrencyMinor(minor, { currencyCode, numberFormat, privacyMasked: isPrivacyMasked });

  // Global bilateral IOU summary
  const { owedToYouMinor, youOweMinor, netIouMinor, personNetMap } = useMemo(() => {
    let lent = 0n;
    let borrowed = 0n;
    const perPerson = new Map<string, bigint>();

    for (const iou of state.ious) {
      if (iou.is_deleted || iou.status === 'SETTLED' || iou.status === 'WRITTEN_OFF') continue;
      const rem = BigInt(iou.remaining_balance_minor || '0');
      const key = iou.counterparty_name.trim().toLowerCase();
      if (iou.direction === 'LENT') {
        lent += rem;
        perPerson.set(key, (perPerson.get(key) ?? 0n) + rem);
      } else {
        borrowed += rem;
        perPerson.set(key, (perPerson.get(key) ?? 0n) - rem);
      }
    }

    return {
      owedToYouMinor: lent,
      youOweMinor: borrowed,
      netIouMinor: lent - borrowed,
      personNetMap: perPerson,
    };
  }, [state.ious]);

  // Business monthly spend lookup
  const businessSpendMap = useMemo(() => {
    const curMonth = state.asOfDate.slice(0, 7);
    const map = new Map<string, bigint>();
    const businesses = state.contacts.filter((c) => c.type === 'business');
    for (const b of businesses) {
      const lower = b.name.trim().toLowerCase();
      let sum = 0n;
      for (const tx of state.transactions) {
        if (tx.is_deleted || tx.transaction_date.slice(0, 7) !== curMonth) continue;
        if (tx.contact_id === b.id || tx.description.toLowerCase().includes(lower)) {
          const info = classifyTransaction(tx, state);
          if (info.kind === 'EXPENSE') sum += info.amountMinor;
        }
      }
      map.set(b.id, sum);
    }
    return map;
  }, [state]);

  const peopleList = useMemo(
    () =>
      state.contacts.filter((c) => {
        if (c.deleted_at || c.type !== 'person') return false;
        if (!searchQuery.trim()) return true;
        return c.name.toLowerCase().includes(searchQuery.trim().toLowerCase());
      }),
    [state.contacts, searchQuery]
  );

  const businessList = useMemo(
    () =>
      state.contacts.filter((c) => {
        if (c.deleted_at || c.type !== 'business') return false;
        if (!searchQuery.trim()) return true;
        return c.name.toLowerCase().includes(searchQuery.trim().toLowerCase());
      }),
    [state.contacts, searchQuery]
  );

  const tripList = useMemo(
    () =>
      state.trips.filter((t) => {
        if (t.deleted_at) return false;
        if (!searchQuery.trim()) return true;
        return t.name.toLowerCase().includes(searchQuery.trim().toLowerCase());
      }),
    [state.trips, searchQuery]
  );

  const selectedContact =
    selection?.kind === 'contact'
      ? state.contacts.find((c) => c.id === selection.id) ?? null
      : null;
  const selectedTrip =
    selection?.kind === 'trip'
      ? state.trips.find((t) => t.id === selection.id) ?? null
      : null;

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setIsCreating(true);
    const nowIso = new Date().toISOString();

    try {
      if (createKind === 'trip') {
        const pickedPeople = state.contacts.filter((c) => newTripContactIds.includes(c.id));
        const participantDefs = [
          { contact_id: null, display_name: 'You', is_self: true },
          ...pickedPeople.map((p) => ({
            contact_id: p.id,
            display_name: p.name,
            is_self: false,
          })),
        ];
        const res = await createTripAction({
          name: newName.trim(),
          linked_jar_id: newTripJarId || null,
          participant_contacts: participantDefs,
        });
        if (!res.success || !res.id) return;

        if (state.isDemoMode) {
          const tripId = res.id;
          updateState((prev) => ({
            ...prev,
            trips: [
              {
                id: tripId,
                user_id: prev.userId,
                name: newName.trim(),
                status: 'active',
                linked_jar_id: newTripJarId || null,
                start_date: prev.asOfDate,
                end_date: null,
                version: '1',
                created_at: nowIso,
                updated_at: nowIso,
                deleted_at: null,
              },
              ...prev.trips,
            ],
            tripParticipants: [
              ...prev.tripParticipants,
              ...participantDefs.map((p, idx) => ({
                id: `tp-${Date.now()}-${idx}`,
                user_id: prev.userId,
                trip_id: tripId,
                contact_id: p.contact_id,
                display_name: p.display_name,
                is_self: p.is_self,
                version: '1',
                created_at: nowIso,
                updated_at: nowIso,
                deleted_at: null,
              })),
            ],
            lastSyncedAt: nowIso,
          }));
          setSelection({ kind: 'trip', id: tripId });
        } else {
          router.refresh();
        }
      } else {
        const res = await createContactAction({
          name: newName.trim(),
          type: createKind,
          upi_id: newUpiOrPhone.trim().includes('@') ? newUpiOrPhone.trim() : null,
          phone: newUpiOrPhone.trim().includes('@') ? null : newUpiOrPhone.trim() || null,
        });
        if (!res.success || !res.id) return;

        if (state.isDemoMode) {
          const cid = res.id;
          updateState((prev) => ({
            ...prev,
            contacts: [
              {
                id: cid,
                user_id: prev.userId,
                name: newName.trim(),
                type: createKind,
                phone: newUpiOrPhone.trim().includes('@') ? null : newUpiOrPhone.trim() || null,
                upi_id: newUpiOrPhone.trim().includes('@') ? newUpiOrPhone.trim() : null,
                notes: null,
                default_category_id: createKind === 'business' ? 'cat-dining' : null,
                version: '1',
                created_at: nowIso,
                updated_at: nowIso,
                deleted_at: null,
              },
              ...prev.contacts,
            ],
            lastSyncedAt: nowIso,
          }));
          setSelection({ kind: 'contact', id: cid });
        } else {
          router.refresh();
        }
      }

      setShowCreateModal(false);
      setNewName('');
      setNewUpiOrPhone('');
      setNewTripJarId('');
      setNewTripContactIds([]);
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="text-xs font-medium" style={{ color: tokens.inkSecondary }}>
          People ledgers, shared trips &amp; recurring businesses
        </p>

        <TactileSurface
          data-testid="contacts-new-button"
          onClick={() => setShowCreateModal(true)}
          className="h-10 rounded-full px-4 text-xs font-semibold inline-flex items-center gap-1.5"
          style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
        >
          <Plus size={14} strokeWidth={2} />
          <span>New</span>
        </TactileSurface>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT 5 COLS: Summary + Directory */}
        <div
          className={`lg:col-span-5 space-y-4 ${
            mobileShowDetail ? 'hidden lg:block' : 'block'
          }`}
        >
          {/* Soft Sage Bilateral IOU Axis Hero Card */}
          <section
            aria-label="IOU Position Summary"
            data-motion-group="true"
            className="rounded-3xl p-5 space-y-3.5"
            style={{
              background: `linear-gradient(180deg, ${tokens.heroWashStart} 0%, ${tokens.heroWashEnd} 100%)`,
              border: `1px solid ${tokens.heroBorder}`,
              boxShadow: tokens.ambientShadow,
            }}
          >
            <div className="grid grid-cols-2 gap-3 tabular-nums">
              <div>
                <span className="text-[11px] font-medium" style={{ color: tokens.inkSecondary }}>
                  You Owe
                </span>
                <div className="text-lg font-extrabold" style={{ ...privacyStyle, color: tokens.alertInk }}>
                  <RollingCurrency
                    valueMinor={youOweMinor}
                    currencyCode={currencyCode}
                    numberFormat={numberFormat}
                    privacyMasked={isPrivacyMasked}
                  />
                </div>
              </div>
              <div className="text-right">
                <span className="text-[11px] font-medium" style={{ color: tokens.inkSecondary }}>
                  Owed to You
                </span>
                <div className="text-lg font-extrabold" style={{ ...privacyStyle, color: tokens.accent }}>
                  <RollingCurrency
                    valueMinor={owedToYouMinor}
                    currencyCode={currencyCode}
                    numberFormat={numberFormat}
                    privacyMasked={isPrivacyMasked}
                  />
                </div>
              </div>
            </div>

            <BilateralIouAxis
              netMinor={netIouMinor}
              currencyCode={currencyCode}
              numberFormat={numberFormat}
              privacyMasked={isPrivacyMasked}
            />
          </section>

          {/* Search & Filter Chips */}
          <div className="space-y-2.5">
            <div
              className="rounded-2xl px-3.5 py-2 flex items-center gap-2"
              style={{
                backgroundColor: tokens.card,
                border: `1px solid ${tokens.cardBorder}`,
              }}
            >
              <Search size={14} style={{ color: tokens.inkSecondary }} />
              <input
                type="search"
                aria-label="Search contacts and trips"
                placeholder="Search people, businesses, trips..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent text-xs focus:outline-none"
                style={{ color: tokens.inkPrimary }}
              />
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'people', label: 'People' },
                  { id: 'businesses', label: 'Businesses' },
                  { id: 'trips', label: 'Trips' },
                ] as const
              ).map((chip) => {
                const active = filterKind === chip.id;
                return (
                  <TactileSurface
                    key={chip.id}
                    onClick={() => setFilterKind(chip.id)}
                    className="rounded-full px-3 py-1 text-xs font-semibold"
                    style={{
                      backgroundColor: active ? tokens.activeTabCapsule : tokens.card,
                      border: `1px solid ${active ? tokens.heroBorder : tokens.cardBorder}`,
                      color: active ? tokens.accent : tokens.inkSecondary,
                    }}
                  >
                    {chip.label}
                  </TactileSurface>
                );
              })}
            </div>
          </div>

          {/* Unified Directory Card */}
          <section
            aria-label="Contacts Directory"
            className="rounded-3xl px-4 py-1 divide-y"
            style={{
              backgroundColor: tokens.card,
              border: `1px solid ${tokens.cardBorder}`,
              boxShadow: tokens.ambientShadow,
            }}
          >
            {(filterKind === 'all' || filterKind === 'people') &&
              peopleList.map((person) => {
                const net = personNetMap.get(person.name.trim().toLowerCase()) ?? 0n;
                const active = selection?.kind === 'contact' && selection.id === person.id;

                return (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => {
                      setSelection({ kind: 'contact', id: person.id });
                      setMobileShowDetail(true);
                    }}
                    className="w-full py-3.5 px-2 -mx-2 rounded-2xl flex items-center justify-between gap-3 text-left transition-colors duration-150"
                    style={{ backgroundColor: active ? tokens.activeTabCapsule : 'transparent' }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                        style={{
                          backgroundColor: tokens.recessed,
                          color: tokens.inkPrimary,
                        }}
                      >
                        {person.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate" style={{ color: tokens.inkPrimary }}>
                          {person.name}
                        </div>
                        <div className="text-[11px]" style={{ color: tokens.inkSecondary }}>
                          {net > 0n ? 'Owes you' : net < 0n ? 'You owe' : 'Settled'}
                        </div>
                      </div>
                    </div>

                    <span
                      className="text-xs font-bold tabular-nums shrink-0"
                      style={{
                        ...privacyStyle,
                        color: net > 0n ? tokens.accent : net < 0n ? tokens.alertInk : tokens.inkQuiet,
                      }}
                    >
                      {net === 0n ? '₹0' : fmt(net < 0n ? -net : net)}
                    </span>
                  </button>
                );
              })}

            {(filterKind === 'all' || filterKind === 'businesses') &&
              businessList.map((biz) => {
                const spent = businessSpendMap.get(biz.id) ?? 0n;
                const active = selection?.kind === 'contact' && selection.id === biz.id;

                return (
                  <button
                    key={biz.id}
                    type="button"
                    onClick={() => {
                      setSelection({ kind: 'contact', id: biz.id });
                      setMobileShowDetail(true);
                    }}
                    className="w-full py-3.5 px-2 -mx-2 rounded-2xl flex items-center justify-between gap-3 text-left transition-colors duration-150"
                    style={{ backgroundColor: active ? tokens.activeTabCapsule : 'transparent' }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: tokens.recessed, color: tokens.inkSecondary }}
                      >
                        <Store size={15} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate" style={{ color: tokens.inkPrimary }}>
                          {biz.name}
                        </div>
                        <div className="text-[11px]" style={{ color: tokens.inkSecondary }}>
                          Business
                        </div>
                      </div>
                    </div>
                    <span
                      className="text-xs font-semibold tabular-nums shrink-0"
                      style={{ ...privacyStyle, color: tokens.inkPrimary }}
                    >
                      {fmt(spent)} / mo
                    </span>
                  </button>
                );
              })}

            {(filterKind === 'all' || filterKind === 'trips') &&
              tripList.map((trip) => {
                const active = selection?.kind === 'trip' && selection.id === trip.id;
                const count = state.tripParticipants.filter(
                  (p) => p.trip_id === trip.id && !p.deleted_at
                ).length;

                return (
                  <button
                    key={trip.id}
                    type="button"
                    onClick={() => {
                      setSelection({ kind: 'trip', id: trip.id });
                      setMobileShowDetail(true);
                    }}
                    className="w-full py-3.5 px-2 -mx-2 rounded-2xl flex items-center justify-between gap-3 text-left transition-colors duration-150"
                    style={{ backgroundColor: active ? tokens.activeTabCapsule : 'transparent' }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: tokens.activeTabCapsule, color: tokens.accent }}
                      >
                        <Luggage size={15} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate" style={{ color: tokens.inkPrimary }}>
                          {trip.name}
                        </div>
                        <div className="text-[11px]" style={{ color: tokens.inkSecondary }}>
                          Trip Space • {count || 1} members
                        </div>
                      </div>
                    </div>
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize"
                      style={{ backgroundColor: tokens.recessed, color: tokens.inkSecondary }}
                    >
                      {trip.status}
                    </span>
                  </button>
                );
              })}

            {peopleList.length === 0 && businessList.length === 0 && tripList.length === 0 && (
              <p className="text-xs py-6 text-center" style={{ color: tokens.inkSecondary }}>
                No matching contacts or trips found.
              </p>
            )}
          </section>
        </div>

        {/* RIGHT 7 COLS: Active Person Chat Ledger, Business Detail, or Trip Bucket */}
        <div className={`lg:col-span-7 ${mobileShowDetail ? 'block' : 'hidden lg:block'}`}>
          {selectedTrip ? (
            <TripBucketSpace
              trip={selectedTrip}
              onBackMobile={() => setMobileShowDetail(false)}
            />
          ) : selectedContact?.type === 'business' ? (
            <BusinessDetailPanel
              contact={selectedContact}
              onBackMobile={() => setMobileShowDetail(false)}
            />
          ) : selectedContact ? (
            <PersonChatLedger
              contact={selectedContact}
              onBackMobile={() => setMobileShowDetail(false)}
            />
          ) : (
            <section
              className="rounded-3xl p-8 text-center space-y-2"
              style={{
                backgroundColor: tokens.card,
                border: `1px solid ${tokens.cardBorder}`,
              }}
            >
              <Users size={24} className="mx-auto" style={{ color: tokens.accent }} />
              <p className="text-sm font-semibold" style={{ color: tokens.inkPrimary }}>
                Select a Person, Business, or Trip
              </p>
              <p className="text-xs" style={{ color: tokens.inkSecondary }}>
                Inspect bilateral chat ledgers, monthly vendor spend, or simplified trip splits.
              </p>
            </section>
          )}
        </div>
      </div>

      {/* Create Person / Business / Trip Modal */}
      {showCreateModal && (
        <div
          className="!mt-0 fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(17, 21, 19, 0.48)', backdropFilter: 'blur(6px)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Add Contact or Trip"
        >
          <form
            onSubmit={(e) => void handleCreateSubmit(e)}
            className="w-full max-w-md rounded-3xl p-6 space-y-4"
            style={{ backgroundColor: tokens.card, border: `1px solid ${tokens.cardBorder}` }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold" style={{ color: tokens.inkPrimary }}>
                Create New
              </h3>
              <button type="button" onClick={() => setShowCreateModal(false)} aria-label="Close">
                <X size={18} style={{ color: tokens.inkSecondary }} />
              </button>
            </div>

            <SlidingSegmentedControl<'person' | 'business' | 'trip'>
              ariaLabel="Entry type"
              value={createKind}
              onChange={setCreateKind}
              options={[
                { value: 'person', label: 'Person' },
                { value: 'business', label: 'Business' },
                { value: 'trip', label: 'Trip' },
              ]}
            />

            <input
              type="text"
              required
              placeholder={
                createKind === 'trip'
                  ? 'Trip Name (e.g. Coorg Weekend)'
                  : createKind === 'business'
                    ? 'Business Name (e.g. Bescom Power)'
                    : 'Full Name (e.g. Vikram Rao)'
              }
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full rounded-xl px-3.5 py-2.5 text-sm"
              style={{
                backgroundColor: tokens.recessed,
                border: `1px solid ${tokens.cardBorder}`,
                color: tokens.inkPrimary,
              }}
            />

            {createKind !== 'trip' ? (
              <input
                type="text"
                placeholder="UPI ID or Phone (optional)"
                value={newUpiOrPhone}
                onChange={(e) => setNewUpiOrPhone(e.target.value)}
                className="w-full rounded-xl px-3.5 py-2.5 text-sm"
                style={{
                  backgroundColor: tokens.recessed,
                  border: `1px solid ${tokens.cardBorder}`,
                  color: tokens.inkPrimary,
                }}
              />
            ) : (
              <div className="space-y-3">
                <label className="block space-y-1 text-xs">
                  <span style={{ color: tokens.inkSecondary }}>Link Savings Jar (optional)</span>
                  <select
                    value={newTripJarId}
                    onChange={(e) => setNewTripJarId(e.target.value)}
                    className="w-full rounded-xl px-3 py-2 text-xs"
                    style={{
                      backgroundColor: tokens.recessed,
                      border: `1px solid ${tokens.cardBorder}`,
                      color: tokens.inkPrimary,
                    }}
                  >
                    <option value="">No linked Jar</option>
                    {state.jars.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.name}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="space-y-1.5">
                  <span className="text-xs" style={{ color: tokens.inkSecondary }}>
                    Include People (You are added automatically)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {state.contacts
                      .filter((c) => c.type === 'person')
                      .map((person) => {
                        const checked = newTripContactIds.includes(person.id);
                        return (
                          <TactileSurface
                            key={person.id}
                            onClick={() =>
                              setNewTripContactIds((prev) =>
                                checked
                                  ? prev.filter((id) => id !== person.id)
                                  : [...prev, person.id]
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium"
                            style={{
                              backgroundColor: checked ? tokens.activeTabCapsule : tokens.recessed,
                              border: `1px solid ${checked ? tokens.accent : tokens.cardBorder}`,
                              color: checked ? tokens.accent : tokens.inkPrimary,
                            }}
                          >
                            {checked && <Check size={11} />}
                            <span>{person.name}</span>
                          </TactileSurface>
                        );
                      })}
                  </div>
                </div>
              </div>
            )}

            <TactileSurface
              type="submit"
              disabled={isCreating}
              className="w-full h-11 rounded-[14px] text-sm font-semibold"
              style={{ backgroundColor: tokens.accent, color: tokens.onAccent }}
            >
              {isCreating ? 'Creating...' : 'Save'}
            </TactileSurface>
          </form>
        </div>
      )}
    </div>
  );
};
