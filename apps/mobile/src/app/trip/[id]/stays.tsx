import { useState, useCallback } from 'react';
import { Alert, ScrollView, View, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { useTripStore } from '@/store/tripStore';
import { usePlan } from '@/components/TripContext';
import { type Plan } from '@/store/plan';
import { segmentsFor, centrality, booking } from '@/services/journey';
import { shortDate, pluralize } from '@/utils/dateHelpers';
import { ActionButton } from '@/components/ActionButton';
import {
  Chip,
  EmptyState,
  Field,
  Icon,
  StatusPill,
  Tap,
  Txt,
  ui,
} from '@/components/Wayfinder';
import { colors as c, radius, hairlineCard } from '@/theme/tokens';

type StayForm = {
  name: string;
  lat: string;
  lng: string;
  checkIn: string;
  checkOut: string;
};

export default function Stays() {
  const plan = usePlan();
  const { trip, items, kit } = plan;
  const { editKit } = useTripStore();
  const segments = segmentsFor(trip);

  const [stays, setStays] = useState<Map<string, StayForm>>(() => {
    const next = new Map<string, StayForm>();
    for (const s of segments) {
      const existing = kit?.stays[s.to.id];
      next.set(s.to.id, {
        name: String(existing?.name ?? ''),
        lat: existing ? String(existing.location?.lat ?? s.to.location.lat) : String(s.to.location.lat),
        lng: existing ? String(existing.location?.lng ?? s.to.location.lng) : String(s.to.location.lng),
        checkIn: shortDate(s.date),
        checkOut: shortDate(s.end),
      });
    }
    return next;
  });

  const updateStay = useCallback((id: string, patch: Partial<StayForm>) => {
    setStays((prev) => {
      const next = new Map(prev);
      const current = prev.get(id);
      if (current) {
        next.set(id, { ...current, ...patch } as StayForm);
      }
      return next;
    });
  }, []);

  const save = useCallback(async () => {
    const nextStays: Record<string, any> = {};
    for (const [id, stay] of stays) {
      const s = segments.find((seg) => seg.to.id === id);
      if (!s) continue;
      const placeLocs = items
        .filter((i) => i.destinationId === id)
        .map((i) => i.place.location);
      const cen = placeLocs.length && stay.lat.trim() && stay.lng.trim()
        ? centrality({ lat: Number(stay.lat), lng: Number(stay.lng) }, placeLocs)
        : null;
      nextStays[id] = {
        name: stay.name || s.to.name + ' stay',
        location: { lat: Number(stay.lat) || s.to.location.lat, lng: Number(stay.lng) || s.to.location.lng },
        centrality_score: cen?.score ?? null,
        avg_poi_distance_km: cen?.km ?? null,
        check_in_date: stay.checkIn,
        check_out_date: stay.checkOut,
      };
    }
    const ok = await editKit(trip.id, (current) => ({
      ...current,
      stays: { ...current.stays, ...nextStays },
    }));
    if (ok) router.dismissTo('/');
  }, [trip.id, stays, items, segments, editKit]);

  const openStayBooking = useCallback((id: string) => {
    const s = segments.find((seg) => seg.to.id === id);
    if (!s) return;
    const stay = stays.get(id);
    void Linking.openURL(
      booking('stay', s as any, {} as any, stay?.name || s.to.name)
    ).catch(() => Alert.alert('Could not open booking', 'Check your browser and try again.'));
  }, [segments, stays]);

  return (
    <SafeAreaView style={ui.page} edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={ui.content}
        keyboardShouldPersistTaps="handled"
      >
        <Txt kind="headlineLgMobile" style={{ color: c.onCanvas }}>
          Stays
        </Txt>
        <Txt kind="bodyMd" style={{ color: c.onSurfaceMuted, marginBottom: 20 }}>
          Pick where to sleep at each stop. Centrality score shows how close your stay is to your
          selected sightseeing places — higher is better.
        </Txt>

        {segments.length === 0 ? (
          <EmptyState icon="luggage" title="No destinations" detail="Add stops in Trip Setup first." />
        ) : (
          segments.map((s) => {
            const stay = stays.get(s.to.id) ?? { name: '', lat: '', lng: '', checkIn: shortDate(s.date), checkOut: shortDate(s.end) };
            const placeLocs = items
              .filter((i) => i.destinationId === s.to.id)
              .map((i) => i.place.location);
            const cen = placeLocs.length && stay.lat.trim() && stay.lng.trim()
              ? centrality({ lat: Number(stay.lat), lng: Number(stay.lng) }, placeLocs)
              : null;
            const scoreColor = cen?.score != null
              ? cen.score >= 70 ? c.success : cen.score >= 40 ? c.accent : c.onSurfaceMuted
              : c.onSurfaceMuted;
            return (
              <View key={s.to.id} style={[hairlineCard, { padding: 18, gap: 12, marginBottom: 12, backgroundColor: c.surface }]}>
                <View style={ui.between}>
                  <View style={ui.flex}>
                    <Txt kind="labelLg" style={{ color: c.onSurface }}>
                      {s.to.name}
                    </Txt>
                    <Txt kind="bodySm" style={{ color: c.onSurfaceMuted }}>
                      {shortDate(s.date)} – {shortDate(s.end)} · {pluralize(s.to.nights, 'night')}
                    </Txt>
                  </View>
                  <View style={[ui.row, { gap: 8 }]}>
                    {cen ? (
                      <View style={[styles.pill, { backgroundColor: c.successTint }]}>
                        <View style={[styles.dot, { backgroundColor: scoreColor }]} />
                        <Txt kind="labelMd" style={{ color: scoreColor }}>
                          Centrality {cen.score}
                        </Txt>
                      </View>
                    ) : (
                      <StatusPill label="No POIs yet" tone="stone" />
                    )}
                  </View>
                </View>

                <View style={ui.row}>
                  <Field
                    value={stay.name}
                    onChangeText={(v) => updateStay(s.to.id, { name: v })}
                    placeholder="Hotel / homestay name"
                    accessibilityLabel="Stay name"
                    style={ui.flex}
                  />
                </View>

                <View style={ui.row}>
                  <Field
                    value={stay.lat}
                    onChangeText={(v) => updateStay(s.to.id, { lat: v })}
                    keyboardType="numeric"
                    placeholder="Latitude"
                    accessibilityLabel="Latitude"
                    style={{ flex: 1 }}
                  />
                  <Field
                    value={stay.lng}
                    onChangeText={(v) => updateStay(s.to.id, { lng: v })}
                    keyboardType="numeric"
                    placeholder="Longitude"
                    accessibilityLabel="Longitude"
                    style={{ flex: 1, marginLeft: 8 }}
                  />
                </View>

                <View style={ui.row}>
                  <Field
                    value={stay.checkIn}
                    onChangeText={(v) => updateStay(s.to.id, { checkIn: v })}
                    placeholder="Check-in"
                    accessibilityLabel="Check-in date"
                    style={{ flex: 1 }}
                  />
                  <Field
                    value={stay.checkOut}
                    onChangeText={(v) => updateStay(s.to.id, { checkOut: v })}
                    placeholder="Check-out"
                    accessibilityLabel="Check-out date"
                    style={{ flex: 1, marginLeft: 8 }}
                  />
                </View>

                {cen && (
                  <View style={[ui.between, { marginTop: 8 }]}>
                    <Txt kind="labelMd" style={{ color: c.onSurfaceMuted }}>
                      Avg. distance to your places
                    </Txt>
                    <Txt kind="labelLg" style={{ color: c.onSurface }}>
                      {cen.km.toFixed(1)} km
                    </Txt>
                  </View>
                )}

                {!cen && placeLocs.length === 0 && (
                  <Txt kind="bodySm" style={{ color: c.onSurfaceMuted, marginTop: 4 }}>
                    Add sightseeing places in the Places tab to see a centrality score.
                  </Txt>
                )}

                <ActionButton
                  label="Book stay"
                  icon="arrow_forward"
                  onPress={() => openStayBooking(s.to.id)}
                  secondary
                />
              </View>
            );
          })
        )}

        <View style={{
          paddingTop: 12,
          paddingBottom: 12,
          paddingHorizontal: 20,
          backgroundColor: c.canvas,
          borderTopWidth: 1,
          borderColor: c.borderSubtle,
        }}>
          <ActionButton
            label="Save stays"
            icon="check"
            onPress={save}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = {
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9999,
  },
  dot: {
    height: 6,
    width: 6,
    borderRadius: 3,
  },
} as const;
