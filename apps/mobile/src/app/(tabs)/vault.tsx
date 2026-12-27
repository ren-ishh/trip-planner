import { useState } from 'react';
import { Image, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { useTripStore } from '@/store/tripStore';
import { AccountGroupInbox } from '@/components/AccountGroupSharing';
import { IncomingTicketInbox } from '@/components/IncomingTicketInbox';
import { TicketReader } from '@/components/Tickets';
import type { Ticket } from '@/services/journey';
import { vaultEntries } from '@/services/vaultEntries';
import { cover } from '@/components/Photo';
import {
  EmptyState,
  Icon,
  Tap,
  Txt,
  ui,
} from '@/components/Wayfinder';
import { colors as c, radius, hairlineCard } from '@/theme/tokens';

export default function Vault() {
  const { plans } = useTripStore();
  const [selectedTripId, setSelectedTripId] = useState<string | undefined>(undefined);

  const [active, setActive] = useState<Ticket>();
  const currentTripId = plans.find((plan) => plan.trip.id === selectedTripId)?.trip.id;
  const tickets = vaultEntries(plans, currentTripId);

  return (
    <SafeAreaView style={ui.page} edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={ui.content}
        keyboardShouldPersistTaps="handled"
      >
        <Txt kind="headlineLgMobile" style={{ color: c.onCanvas }}>
          Ticket Vault
        </Txt>
        <Txt kind="bodyMd" style={{ color: c.onSurfaceMuted, marginBottom: 16 }}>
          Private booking slips stay on this device, even when you share a trip.
        </Txt>

        <IncomingTicketInbox />
        <AccountGroupInbox />
        {/* Trip picker */}
        <View style={{ marginBottom: 20 }}>
          <Txt kind="titleMd" style={{ color: c.onSurface, marginBottom: 8 }}>
            Trip
          </Txt>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            <Tap
              onPress={() => setSelectedTripId(undefined)}
              accessibilityLabel="All trips"
              style={[
                ui.card,
                { paddingHorizontal: 14, paddingVertical: 10, borderColor: c.borderSubtle },
                !currentTripId && { borderColor: c.primary, borderWidth: 2 },
              ]}
            >
              <Txt kind="labelMd" style={{ color: currentTripId ? c.onSurfaceMuted : c.primary }}>
                All trips
              </Txt>
            </Tap>
            {plans.map((plan) => (
              <Tap
                key={plan.trip.id}
                onPress={() => setSelectedTripId(plan.trip.id)}
                accessibilityLabel={'Vault for ' + plan.trip.title}
                style={[
                  ui.card,
                  { paddingHorizontal: 14, paddingVertical: 10, borderColor: c.borderSubtle },
                  currentTripId === plan.trip.id && { borderColor: c.primary, borderWidth: 2 },
                ]}
              >
                <Txt kind="labelMd" style={{ color: currentTripId === plan.trip.id ? c.primary : c.onSurfaceMuted }}>
                  {plan.trip.title}
                </Txt>
              </Tap>
            ))}
          </ScrollView>
        </View>

        {/* Privacy card */}
        <View style={[ui.card, { padding: 18, gap: 10, marginBottom: 20 }]}>
          <View style={ui.row}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.success }} />
            <Txt kind="labelMd" style={{ color: c.onSurface, flex: 1, marginLeft: 8 }}>
              Private to this device
            </Txt>
          </View>
          <Txt kind="bodySm" style={{ color: c.onSurfaceMuted }}>
            Group links and cloud backups do not include the PDF or photo files in this vault.
          </Txt>
        </View>

        {tickets.length === 0 ? (
          <EmptyState
            icon="bookmark"
            title="No booking slips yet"
            detail="Add a PDF or photo from a transport leg, stay, or itinerary item. Everything works offline."
          >
            {plans.length === 0 && (
              <Tap
                style={[ui.card, { padding: 18, alignItems: 'center', gap: 8, marginTop: 8 }]}
                onPress={() => router.push('/trip/new')}
                accessibilityLabel="Plan a trip"
              >
                <Icon name="add" size={20} color={c.accentText} />
                <Txt kind="labelLg" style={{ color: c.accentText }}>
                  Plan your first trip
                </Txt>
              </Tap>
            )}
          </EmptyState>
        ) : (
          tickets.map(({ trip, ticket }) => (
            <Tap
              key={trip.id + '/' + ticket.id}
              onPress={() => setActive(ticket)}
              accessibilityLabel={'Ticket ' + ticket.label}
              style={[styles.ticketCard, { marginBottom: 12 }]}
            >
              <View style={styles.cardRow}>
                <View style={styles.cardThumb}>
                  <Image
                    source={cover(trip.destinations[0]?.name ?? trip.originName)}
                    style={styles.thumbImage}
                  />
                </View>
                <View style={styles.cardBody}>
                  <Txt kind="labelLg" numberOfLines={1} style={{ color: c.onSurface }}>
                    {ticket.label}
                  </Txt>
                  <Txt kind="bodySm" style={{ color: c.onSurfaceMuted }}>
                    {currentTripId ? ticket.name : ticket.name + ' · ' + trip.title}
                  </Txt>
                  <View style={ui.row}>
                    <Icon name="bookmark" size={16} color={c.onSurfaceMuted} />
                    <Txt kind="labelSm" style={{ color: c.onSurfaceMuted, marginLeft: 4 }}>
                      {ticket.ext.toUpperCase()}
                    </Txt>
                    <View style={styles.privacyBadge}>
                      <View
                        style={[
                          styles.privacyDot,
                          { backgroundColor: c.onSurfaceMuted },
                        ]}
                      />
                      <Txt kind="labelSm" style={{ color: c.onSurfaceMuted }}>
                        Private
                      </Txt>
                    </View>
                  </View>
                </View>
              </View>
            </Tap>
          ))
        )}
      </ScrollView>
      {active && <TicketReader key={active.id} ticket={active} close={() => setActive(undefined)} />}
    </SafeAreaView>
  );
}

const styles = {
  ticketCard: {
    ...hairlineCard,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
  },
  cardRow: {
    flexDirection: 'row',
    width: '100%',
    alignItems: 'center',
    gap: 12,
  },
  cardThumb: {
    width: 72,
    height: 72,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: c.stoneTrack,
  },
  thumbImage: {
    width: 72,
    height: 72,
  },
  cardBody: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  privacyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  privacyDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
} as const;
