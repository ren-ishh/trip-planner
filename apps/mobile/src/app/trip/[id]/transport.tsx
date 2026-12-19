import { useState, useCallback } from 'react';
import { Alert, ScrollView, View, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { useTripStore } from '@/store/tripStore';
import { usePlan } from '@/components/TripContext';
import { type Plan } from '@/store/plan';
import { segmentsFor, drive, booking, blankLeg, modes, trains } from '@/services/journey';
import type { Trip } from '@trip/shared';
import { addDays, pluralize, formatDuration, shortDate } from '@/utils/dateHelpers';
import { cover } from '@/components/Photo';
import { Image } from 'react-native';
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

type TransportMode = 'own_vehicle' | 'train' | 'flight' | 'bus';

type LegForm = {
  mode: TransportMode;
  departure: string;
  arrival?: string;
  window?: string;
  train?: string;
  km?: number;
  efficiency: number;
  price: number;
  toll?: number;
  meal?: { name: string; type: string; time: string };
};

const WINDOWS = ['Morning', 'Afternoon', 'Evening', 'Night'] as const;

function blankLegForm(): LegForm {
  return { mode: 'own_vehicle', departure: '07:00', efficiency: 15, price: 100 };
}

export default function Transport() {
  const plan = usePlan();
  const { trip, kit } = plan;
  const { editKit, busy } = useTripStore();
  const segments = segmentsFor(trip);

  const [legs, setLegs] = useState<Map<string, LegForm>>(() => {
    const next = new Map<string, LegForm>();
    for (const s of segments) {
      const existing = kit?.legs[s.id];
      next.set(s.id, existing
        ? {
            mode: String(existing.mode ?? 'own_vehicle') as TransportMode,
            departure: existing.departure,
            arrival: existing.arrival,
            window: existing.window,
            train: existing.train,
            km: existing.km,
            efficiency: existing.efficiency,
            price: existing.price,
            toll: existing.toll,
            meal: existing.meal,
          }
        : blankLegForm());
    }
    return next;
  });

  const updateLeg = useCallback((id: string, patch: Partial<LegForm>) => {
    setLegs((prev) => {
      const next = new Map(prev);
      const current = prev.get(id);
      if (current) {
        next.set(id, { ...current, ...patch } as LegForm);
      }
      return next;
    });
  }, []);

  const save = useCallback(async () => {
    const nextLegs: Record<string, any> = {};
    for (const [id, leg] of legs) {
      nextLegs[id] = {
        mode: leg.mode,
        departure: leg.departure,
        arrival: leg.arrival,
        window: leg.window,
        train: leg.train,
        km: leg.km,
        efficiency: leg.efficiency,
        price: leg.price,
        toll: leg.toll,
        meal: leg.meal,
      };
    }
    const ok = await editKit(trip.id, (current) => ({
      ...current,
      legs: { ...current.legs, ...nextLegs },
    }));
    if (ok) router.dismissTo('/');
  }, [trip.id, legs, editKit]);

  const openRoad = useCallback((s: { id: string; from: { name: string; location: { lat: number; lng: number } }; to: { name: string; location: { lat: number; lng: number } }; date: string; end: string; nights: number }) => {
    const leg = legs.get(s.id) ?? blankLegForm();
    void Linking.openURL(
      booking('road', s as any, leg as any)
    ).catch(() =>
      Alert.alert('Could not open directions', 'Check your maps app and try again.')
    );
  }, [legs]);

  const openBooking = useCallback((kind: 'train' | 'flight' | 'bus', s: { id: string; from: { name: string }; to: { name: string }; date: string; end: string; nights: number }) => {
    const leg = legs.get(s.id) ?? blankLegForm();
    void Linking.openURL(
      booking(kind, s as any, leg as any)
    ).catch(() =>
      Alert.alert('Could not open booking', 'Check your browser and try again.')
    );
  }, [legs]);

  return (
    <SafeAreaView style={ui.page} edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={ui.content}
        keyboardShouldPersistTaps="handled"
      >
        <Txt kind="headlineLgMobile" style={{ color: c.onCanvas }}>
          Transport
        </Txt>
        <Txt kind="bodyMd" style={{ color: c.onSurfaceMuted, marginBottom: 20 }}>
          Choose how you travel between each stop. Mixed modes are allowed per leg.
        </Txt>

        {segments.length === 0 ? (
          <EmptyState icon="route" title="No legs to plan" detail="Add destinations in Trip Setup first." />
        ) : (
          segments.map((s, i) => {
            const leg = legs.get(s.id) ?? blankLegForm();
            const isDrive = leg.mode === 'own_vehicle';
            const d = drive(s, leg as any);
            const segmentTrains = trains(s);
            return (
              <View key={s.id} style={[hairlineCard, { padding: 18, gap: 14, marginBottom: 12, backgroundColor: c.surface }]}>
                <View style={ui.between}>
                  <View style={ui.flex}>
                    <Txt kind="labelLg" style={{ color: c.onSurface }}>
                      {s.from.name} → {s.to.name}
                    </Txt>
                    <Txt kind="bodySm" style={{ color: c.onSurfaceMuted }}>
                      {shortDate(s.date)} · {s.to.nights > 0 ? pluralize(s.to.nights, 'night') + ' stay' : 'Day visit'}
                    </Txt>
                  </View>
                  <StatusPill
                    label={leg.mode.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase())}
                    tone={isDrive ? 'stone' : 'sage'}
                  />
                </View>

                {/* Mode selector */}
                <View style={ui.row}>
                  {(['own_vehicle', 'train', 'flight', 'bus'] as const).map((m) => (
                    <Tap
                      key={m}
                      accessibilityState={{ selected: leg.mode === m }}
                      style={[
                        ui.flex,
                        {
                          backgroundColor: leg.mode === m ? c.primary : c.surface,
                          borderWidth: 1,
                          borderColor: leg.mode === m ? c.primary : c.borderSubtle,
                          borderRadius: radius.md,
                          paddingVertical: 10,
                          alignItems: 'center',
                        },
                      ]}
                      onPress={() => updateLeg(s.id, { mode: m as TransportMode })}
                    >
                      <Txt kind="labelMd" style={{ color: leg.mode === m ? c.surface : c.onSurface }}>
                        {modes[m]}
                      </Txt>
                    </Tap>
                  ))}
                </View>

                {isDrive ? (
                  <>
                    <View style={ui.row}>
                      <Field
                        value={leg.departure}
                        onChangeText={(v) => updateLeg(s.id, { departure: v })}
                        maxLength={5}
                        placeholder="Departure"
                        accessibilityLabel="Departure time"
                        style={ui.flex}
                      />
                      <Txt kind="bodySm" style={{ color: c.onSurfaceMuted, marginLeft: 8 }}>
                        {d.km.toFixed(1)} km · {formatDuration(d.minutes)}
                      </Txt>
                    </View>
                    <View style={[hairlineCard, { padding: 14, gap: 10, backgroundColor: c.surface }]}>
                      <Txt kind="titleMd" style={{ color: c.onSurface }}>
                        Vehicle & fuel
                      </Txt>
                      <View style={ui.row}>
                        <Field
                          value={String(leg.efficiency)}
                          onChangeText={(v) => updateLeg(s.id, { efficiency: Number(v) || 15 })}
                          keyboardType="numeric"
                          placeholder="km/L"
                          accessibilityLabel="Mileage"
                          style={{ flex: 1 }}
                        />
                        <Field
                          value={String(leg.price)}
                          onChangeText={(v) => updateLeg(s.id, { price: Number(v) || 100 })}
                          keyboardType="numeric"
                          placeholder="₹/L"
                          accessibilityLabel="Fuel price"
                          style={{ flex: 1 }}
                        />
                        <Field
                          value={String(leg.toll ?? 0)}
                          onChangeText={(v) => updateLeg(s.id, { toll: Number(v) || 0 })}
                          keyboardType="numeric"
                          placeholder="Tolls"
                          accessibilityLabel="Toll cost"
                          style={{ flex: 1 }}
                        />
                      </View>
                      <View style={[ui.between, { marginTop: 8 }]}>
                        <Txt kind="labelMd" style={{ color: c.onSurfaceMuted }}>
                          Estimated fuel
                        </Txt>
                        <Txt kind="labelLg" style={{ color: c.onSurface }}>
                          {d.fuel.toFixed(1)} L
                        </Txt>
                      </View>
                      <View style={[ui.between, { marginTop: 4 }]}>
                        <Txt kind="labelMd" style={{ color: c.onSurfaceMuted }}>
                          Total leg cost
                        </Txt>
                        <Txt kind="labelLg" style={{ color: c.primary }}>
                          ₹{d.cost}
                        </Txt>
                      </View>
                      <ActionButton
                        label="Open route in Google Maps"
                        icon="near_me"
                        onPress={() => openRoad(s as any)}
                        secondary
                      />
                    </View>
                  </>
                ) : leg.mode === 'train' ? (
                  <>
                    <View style={ui.row}>
                      <Field
                        value={leg.departure}
                        onChangeText={(v) => updateLeg(s.id, { departure: v })}
                        maxLength={5}
                        placeholder="Departure"
                        accessibilityLabel="Departure time"
                        style={ui.flex}
                      />
                    </View>
                    <View style={[hairlineCard, { padding: 14, gap: 10, backgroundColor: c.surface }]}>
                      <Txt kind="titleMd" style={{ color: c.onSurface }}>
                        Trains {s.from.name} → {s.to.name}
                      </Txt>
                      {segmentTrains.length === 0 ? (
                        <Txt kind="bodyMd" style={{ color: c.onSurfaceMuted, textAlign: 'center', paddingVertical: 12 }}>
                          No scheduled trains on this corridor for this date.
                        </Txt>
                      ) : (
                        segmentTrains.map((t: { number: string; from: string; departure: string; to: string; arrival: string }) => (
                          <Tap
                            key={t.number + t.departure}
                            onPress={() =>
                              updateLeg(s.id, {
                                train: t.number,
                                departure: t.departure,
                                arrival: t.arrival,
                              })
                            }
                            accessibilityLabel={'Train ' + t.number + ' ' + t.departure + '–' + t.arrival}
                            style={[ui.line, { paddingVertical: 10, borderBottomWidth: 1, borderColor: c.borderSubtle }]}
                          >
                            <View style={ui.between}>
                              <View style={ui.flex}>
                                <Txt kind="labelLg" style={{ color: c.onSurface }}>
                                  {t.number}
                                </Txt>
                                <Txt kind="bodySm" style={{ color: c.onSurfaceMuted }}>
                                  {t.from} → {t.to}
                                </Txt>
                              </View>
                              <View style={[ui.row, { gap: 4 }]}>
                                <Txt kind="labelMd" style={{ color: c.onSurface }}>
                                  {t.departure}
                                </Txt>
                                <Txt kind="labelMd" style={{ color: c.onSurfaceMuted }}>
                                  {t.arrival}
                                </Txt>
                              </View>
                            </View>
                          </Tap>
                        ))
                      )}
                      <ActionButton
                        label="Book on IRCTC"
                        icon="arrow_forward"
                        onPress={() => openBooking('train', s as any)}
                        secondary
                      />
                    </View>
                  </>
                ) : (
                  <>
                    <View style={ui.row}>
                      <Field
                        value={leg.departure}
                        onChangeText={(v) => updateLeg(s.id, { departure: v })}
                        maxLength={5}
                        placeholder="Departure"
                        accessibilityLabel="Departure time"
                        style={ui.flex}
                      />
                    </View>
                    <View style={[hairlineCard, { padding: 14, gap: 8, backgroundColor: c.surface }]}>
                      <Txt kind="titleMd" style={{ color: c.onSurface }}>
                        Travel window
                      </Txt>
                      <View style={ui.row}>
                        {WINDOWS.map((w) => (
                          <Chip
                            key={w}
                            label={w}
                            active={leg.window === w}
                            onPress={() => updateLeg(s.id, { window: w })}
                          />
                        ))}
                      </View>
                      {leg.meal && (
                        <View style={[ui.line, { paddingVertical: 10, gap: 8 }]}>
                          <Txt kind="labelMd" style={{ color: c.onSurface }}>
                            {leg.meal.type}: {leg.meal.name} at {leg.meal.time}
                          </Txt>
                          <Tap
                            onPress={() => updateLeg(s.id, { meal: undefined })}
                            accessibilityLabel="Remove meal stop"
                            style={{ padding: 6, opacity: 0.8 }}
                          >
                            <Txt kind="labelSm" style={{ color: c.accentText }}>
                              Remove
                            </Txt>
                          </Tap>
                        </View>
                      )}
                      <View style={[ui.row, { gap: 8 }]}>
                        <Field
                          value={leg.meal?.name ?? ''}
                          onChangeText={(v) =>
                            updateLeg(s.id, {
                              meal: leg.meal
                                ? { ...leg.meal, name: v }
                                : { name: v, type: 'Meal stop', time: leg.departure },
                            })
                          }
                          placeholder="Restaurant or dhaba name"
                          accessibilityLabel="Meal stop name"
                          style={{ flex: 1 }}
                        />
                        <Chip
                          label="+ Add"
                          active={false}
                          onPress={() => {
                            const base = leg.meal ?? { name: '', type: 'Meal stop', time: leg.departure };
                            updateLeg(s.id, { meal: { ...base, name: base.name || 'Meal stop' } });
                          }}
                        />
                      </View>
                      <ActionButton
                        label={"Book " + (leg.mode === 'flight' ? 'flight' : 'bus ticket')}
                        icon="arrow_forward"
                        onPress={() => openBooking(leg.mode as 'train' | 'flight' | 'bus', s as any)}
                        secondary
                      />
                    </View>
                  </>
                )}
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
          {busy ? (
            <ActionButton label="Saving…" loading disabled onPress={() => {}} />
          ) : (
            <ActionButton
              label="Save transport plan"
              icon="check"
              onPress={save}
            />
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
