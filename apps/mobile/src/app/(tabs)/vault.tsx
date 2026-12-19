import { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { useTripStore } from '@/store/tripStore';
import { type Plan } from '@/store/plan';
import { pluralize } from '@/utils/dateHelpers';
import { cover } from '@/components/Photo';
import { Image } from 'react-native';
import {
  EmptyState,
  Icon,
  Tap,
  Txt,
  ui,
} from '@/components/Wayfinder';
import { colors as c, radius, hairlineCard } from '@/theme/tokens';

type Ticket = {
  id: string;
  label: string;
  name: string;
  is_private: boolean;
  ext: 'jpg' | 'png' | 'pdf';
};

export default function Vault() {
  const { plans } = useTripStore();
  const [selectedTripId, setSelectedTripId] = useState<string | undefined>(undefined);

  const upcoming = plans.filter(
    (p) => p.trip.status === 'draft' || p.trip.status === 'confirmed' || p.trip.status === 'active'
  );

  const trip = selectedTripId && plans.find((p) => p.trip.id === selectedTripId);
  const tickets: Ticket[] = trip
    ? ((trip.kit?.tickets ?? []) as Ticket[])
    : [];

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
          Booking slips stay private to this device unless you share a trip.
        </Txt>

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
                !selectedTripId && { borderColor: c.primary, borderWidth: 2 },
              ]}
            >
              <Txt kind="labelMd" style={{ color: selectedTripId ? c.onSurfaceMuted : c.primary }}>
                All trips
              </Txt>
            </Tap>
            {upcoming.map((plan) => (
              <Tap
                key={plan.trip.id}
                onPress={() => setSelectedTripId(plan.trip.id)}
                accessibilityLabel={'Vault for ' + plan.trip.title}
                style={[
                  ui.card,
                  { paddingHorizontal: 14, paddingVertical: 10, borderColor: c.borderSubtle },
                  selectedTripId === plan.trip.id && { borderColor: c.primary, borderWidth: 2 },
                ]}
              >
                <Txt kind="labelMd" style={{ color: selectedTripId === plan.trip.id ? c.primary : c.onSurfaceMuted }}>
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
              Private vs. Group Shared
            </Txt>
          </View>
          <Txt kind="bodySm" style={{ color: c.onSurfaceMuted }}>
            Every ticket is private to this device by default (lock badge). A trip only becomes
            visible to others when you create a group share link from the trip's Travel tab.
            Private slips are never uploaded without your explicit action.
          </Txt>
        </View>

        {!trip ? (
          <EmptyState
            icon="bookmark"
            title="Pick a trip"
            detail="Select a trip above to see its booking slips."
          />
        ) : tickets.length === 0 ? (
          <EmptyState
            icon="bookmark"
            title="No booking slips yet"
            detail="Add a PDF or photo from a transport leg, stay, or itinerary item. Everything works offline."
          >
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
          </EmptyState>
        ) : (
          tickets.map((ticket) => (
            <Tap
              key={ticket.id}
              onPress={() => {
                // ticket local URI would open here; file picker not available in M1 deps
                Alert.alert(
                  ticket.name,
                  ticket.ext === 'pdf'
                    ? 'PDF slip saved locally. Open from Files.'
                    : 'Photo slip saved locally.'
                );
              }}
              accessibilityLabel={'Ticket ' + ticket.label}
              style={[styles.ticketCard, { marginBottom: 12 }]}
            >
              <View style={styles.cardRow}>
                <View style={styles.cardThumb}>
                  <Image
                    source={cover(trip.trip.destinations[0]?.name ?? trip.trip.originName)}
                    style={styles.thumbImage}
                  />
                </View>
                <View style={styles.cardBody}>
                  <Txt kind="labelLg" numberOfLines={1} style={{ color: c.onSurface }}>
                    {ticket.label}
                  </Txt>
                  <Txt kind="bodySm" style={{ color: c.onSurfaceMuted }}>
                    {ticket.name}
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
                          { backgroundColor: ticket.is_private ? c.onSurfaceMuted : c.success },
                        ]}
                      />
                      <Txt kind="labelSm" style={{ color: ticket.is_private ? c.onSurfaceMuted : c.success }}>
                        {ticket.is_private ? 'Private' : 'Shared'}
                      </Txt>
                    </View>
                  </View>
                </View>
              </View>
            </Tap>
          ))
        )}
      </ScrollView>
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
