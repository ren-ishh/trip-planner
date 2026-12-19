import { useState } from 'react';
import { ScrollView, View } from 'react-native';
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

export default function Vault() {
  const { plans } = useTripStore();
  const upcoming = plans.filter(
    (p) => p.trip.status === 'draft' || p.trip.status === 'confirmed' || p.trip.status === 'active'
  );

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
        <Txt kind="bodyMd" style={{ color: c.onSurfaceMuted, marginBottom: 20 }}>
          Offline booking slips for your trips. Slips stay private to this device unless you
          choose to share a trip.
        </Txt>

        {/* Privacy card */}
        <View style={[ui.card, { padding: 18, gap: 10, marginBottom: 20 }]}>
          <View style={ui.row}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.success }} />
            <Txt kind="labelMd" style={{ color: c.onSurface, flex: 1, marginLeft: 8 }}>
              Private vs. Group Shared
            </Txt>
          </View>
          <Txt kind="bodySm" style={{ color: c.onSurfaceMuted }}>
            Every ticket and booking slip you save is private to this device by default. A trip
            only becomes visible to others when you create a group share link from the trip's
            Travel tab. Private slips are never uploaded without your explicit action.
          </Txt>
        </View>

        {!upcoming.length ? (
          <EmptyState
            icon="bookmark"
            title="No upcoming bookings yet"
            detail="Add a trip and save booking slips here. Everything works offline."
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
          upcoming.map((plan) => {
            const { trip, items, kit } = plan;
            const tickets = kit?.tickets ?? [];
            return (
              <Tap
                key={trip.id}
                onPress={() =>
                  router.push({ pathname: '/trip/[id]/travel', params: { id: trip.id, section: 'vault' } })
                }
                accessibilityLabel={'Vault for ' + trip.title}
                style={[styles.tripCard, { marginBottom: 12 }]}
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
                      {trip.title}
                    </Txt>
                    <Txt kind="bodySm" style={{ color: c.onSurfaceMuted }}>
                      {trip.status[0].toUpperCase() + trip.status.slice(1)}
                    </Txt>
                    <View style={ui.row}>
                      <Icon name="bookmark" size={16} color={c.onSurfaceMuted} />
                      <Txt kind="labelSm" style={{ color: c.onSurfaceMuted, marginLeft: 4 }}>
                        {pluralize(tickets.length, 'slip')}
                      </Txt>
                    </View>
                  </View>
                  <Icon name="chevron_right" color={c.onSurfaceMuted} size={16} />
                </View>
              </Tap>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = {
  tripCard: {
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
} as const;
