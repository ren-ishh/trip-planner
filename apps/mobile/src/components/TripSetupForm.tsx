import { usePreferences } from '@/services/preferences';
import { useRef, useState } from 'react';
import { generateQuickPlan, type TravelPreference, type TripInput } from '@/services/quickPlan';
import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Alert } from '@/services/dialog';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Trip } from '@trip/shared';
import { useTripStore } from '@/store/tripStore';
import { paceWindows, type Plan } from '@/store/plan';
import { routes, sameRoutePoint, splitNights, type City } from '@/services/guide';
import { addDays, diffDays, pluralize, shortDate, todayStr } from '@/utils/dateHelpers';
import { colors as c } from '@/theme/tokens';
import { Calendar, CityPicker } from './Pickers';
import { ReorderHandle } from './ReorderHandle';
import { NumberStepper } from './NumberStepper';
import { ActionButton } from './ActionButton';
import { Field, Icon, IconButton, Tap, Txt, ui } from './Wayfinder';

type Point = City & { id: string };
type Picker = 'start' | 'end' | 'origin' | number | null;
const newPoint = (city: City) => ({ ...city, id: randomUUID() });
const travelTypes = { adults: 'Adults', children: 'Children', seniors: 'Seniors' } as const;

export function TripSetupForm({
  plan,
  template,
  seed,
}: {
  plan?: Plan;
  seed?: { destination: Trip['destinations'][number]; place: { name: string } };
  template?: (typeof routes)[number];
}) {
  const trip = plan?.trip;
  const { save, saveGenerated, busy, error } = useTripStore();
  const [advanced, setAdvanced] = useState(!!trip || !!template);
  const [preference, setPreference] = useState<TravelPreference>('auto');
  const [roundTrip, setRoundTrip] = useState(true);
  const [generating, setGenerating] = useState(false);
  const locked = useRef(false);
  const originalSuggestion = trip?.destinations.map((d) => d.name).join(' & ');
  const [title, setTitle] = useState(trip?.title === originalSuggestion ? '' : (trip?.title ?? ''));
  const [origin, setOrigin] = useState<City | undefined>(
    trip ? { name: trip.originName, location: trip.origin } : template?.origin
  );
  const [stops, setStops] = useState<Point[]>(
    () => trip?.destinations ?? template?.stops.map(newPoint) ?? (seed ? [seed.destination] : [])
  );
  const [start, setStart] = useState(trip?.startDate ?? todayStr());
  const [end, setEnd] = useState(trip?.endDate ?? addDays(start, template?.nights ?? 4));
  const [travelers, setTravelers] = useState(
    trip?.travelers ?? { adults: 1, children: 0, seniors: 0 }
  );
  const [pace, setPace] = useState<Trip['pace']>(trip?.pace ?? usePreferences.getState().pace);
  const [picker, setPicker] = useState<Picker>(null);
  const nights = diffDays(start, end);
  const [manual, setManual] = useState(() => trip?.destinations.map((d) => d.nights));
  const [adjusting, setAdjusting] = useState(false);
  const [message, setMessage] = useState('');
  const split =
    manual && manual.reduce((a, b) => a + b, 0) === nights
      ? manual
      : splitNights(origin, stops, nights);
  const suggestion = stops.map((d) => d.name).join(' & ');
  const close = () => setPicker(null);
  function moveStop(index: number, delta: number) {
    const target = Math.max(0, Math.min(stops.length - 1, index + delta));
    if (target === index) return;
    const reordered = stops.slice();
    reordered.splice(target, 0, reordered.splice(index, 1)[0]);
    setStops(reordered);
    // Night choices follow the destination, never the visual slot.
    if (manual) {
      const next = split.slice();
      next.splice(target, 0, next.splice(index, 1)[0]);
      setManual(next);
    }
  }
  function changeCity(city: City) {
    if (picker === 'origin') setOrigin(city);
    if (typeof picker === 'number') {
      if (stops.some((s, i) => i !== picker && sameRoutePoint(s, city))) {
        Alert.alert('Already on your route', 'Adjust nights below to spend longer here.');
        return;
      }
      const updated = stops.slice();
      if (!updated[picker] || !sameRoutePoint(updated[picker], city)) updated[picker] = newPoint(city);
      else updated[picker] = { ...updated[picker], ...city };
      setStops(updated);
    }
    setManual(undefined);
    setMessage('');
    close();
  }
  function adjust(index: number, value: number) {
    const next = split.slice();
    const delta = value - split[index];
    const other = next.findIndex((v, i) => i !== index && (delta < 0 || v > 0));
    if (other < 0) return;
    next[other] -= delta;
    next[index] = value;
    setManual(next);
  }
  async function submit() {
    if (!origin || !stops.length) {
      setMessage('Choose an origin and at least one destination.');
      setPicker(!origin ? 'origin' : 0);
      return;
    }
    if (locked.current) return;
    if (nights < 0 || nights > 60) { setMessage('Choose dates within 60 nights.'); return; }
    locked.current = true;
    setGenerating(!trip);
    setMessage('');
    try {
      const id = trip?.id ?? randomUUID();
      const input: TripInput = {
          id,
          title: title.trim() || suggestion,
          origin: origin.location,
          originName: origin.name,
          startDate: start,
          endDate: end,
          pace,
          travelers,
          status: trip?.status ?? 'draft',
          destinations: stops.map((stop, order) => ({ ...stop, order, nights: split[order] })),
        };
      const ok = trip
        ? await save(input, seed?.destination.id)
        : await generateQuickPlan(input, preference, roundTrip, origin.region, Object.fromEntries(stops.map(s => [s.id, s.region]))).then(({ kit, selected }) => saveGenerated(input, kit, selected, seed?.destination.id));
      if (ok) {
        if (trip && router.canGoBack()) router.back();
        else router.replace({ pathname: '/trip/[id]/plan', params: { id } });
      }
    } catch {
      setMessage('Could not generate this trip. Please try again.');
    } finally {
      locked.current = false;
      setGenerating(false);
    }
  }
  function confirm() {
    const removed = plan?.items.filter(
      (item) => !stops.some((d) => d.id === item.destinationId)
    ).length;
    if (!removed) return void submit();
    Alert.alert(
      'Remove saved places?',
      pluralize(removed, 'place') + ' from stops you removed will also be deleted.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Save changes', style: 'destructive', onPress: () => void submit() },
      ]
    );
  }
  return (
    <SafeAreaView style={ui.page}>
      <KeyboardAvoidingView
        style={ui.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[ui.between, styles.header]}>
          <IconButton
            name="arrow_back"
            label="Back"
            disabled={generating || busy}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          />
          <Txt kind="headlineMd">{trip ? 'Edit trip' : 'Plan a Trip'}</Txt>
          <Txt kind="labelSm" style={{ width: 48, textAlign: 'right' }}>
            {''}
          </Txt>
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          pointerEvents={generating ? 'none' : 'auto'}
          contentContainerStyle={[ui.content, { gap: 24 }]}
        >
          {!trip && <View style={{ gap: 6 }}>
            <Txt kind="headlineLg">Where are we going?</Txt>
            <Txt kind="bodyMd">Pick your route and dates. We’ll put together a travel plan and places to visit.</Txt>
          </View>}
          <View style={styles.group}>
            <Txt kind="titleMd">Route</Txt>
            {seed && stops.some((s) => s.id === seed.destination.id) && (
              <Txt kind="labelMd" style={ui.sage}>
                Includes {seed.place.name}
              </Txt>
            )}
            <View style={[ui.card, { paddingHorizontal: 16 }]}>
              {[origin, ...(stops.length ? stops : [undefined])].map((city, i) => (
                <View key={i} style={ui.row}>
                  <View style={styles.pin}>
                    {i > 0 && <View style={styles.up} />}
                    {i === 0 ? (
                      <View style={styles.origin} />
                    ) : (
                      <Icon name="location_on" color={c.accent} size={22} />
                    )}
                    {i < Math.max(stops.length, 1) && <View style={styles.down} />}
                  </View>
                  <Tap
                    style={[ui.flex, i > 0 && ui.line, { minHeight: 68, gap: 3 }]}
                    onPress={() => setPicker(i ? i - 1 : 'origin')}
                  >
                    <Txt kind="labelSm">{i ? (i === 1 ? 'To' : 'Stop ' + i) : 'From'}</Txt>
                    <Txt kind="labelLg" style={!city && ui.muted}>
                      {city?.name ?? (i ? 'Choose a destination' : 'Where from?')}
                    </Txt>
                  </Tap>
                  {i > 0 && stops.length > 1 ? (
                    <IconButton
                      plain
                      name="close"
                      label={'Remove ' + city?.name}
                      onPress={() => {
                        setStops(stops.filter((_, index) => index !== i - 1));
                        setManual(undefined);
                      }}
                    />
                  ) : (
                    <Icon name="chevron_right" size={18} color={c.onSurfaceMuted} />
                  )}
                </View>
              ))}
              {stops.length > 1 && <View style={[ui.line, { paddingVertical: 8 }]}>
                <Txt kind="labelSm">Reorder destinations</Txt>
                {stops.map((stop, index) => <View key={stop.id} style={ui.between}>
                  <Txt kind="labelMd" style={ui.flex}>{index + 1}. {stop.name}</Txt>
                  <ReorderHandle label={stop.name} move={delta => moveStop(index, delta)}
                    up={index > 0 ? () => moveStop(index, -1) : undefined}
                    down={index < stops.length - 1 ? () => moveStop(index, 1) : undefined} />
                </View>)}
              </View>}
              {(advanced || stops.length > 1) && <Tap style={[ui.line, ui.row, styles.add]} onPress={() => setPicker(stops.length)}>
                <Icon name="add" color={c.accentText} size={20} />
                <Txt kind="labelLg" style={ui.accent}>
                  Add another stop
                </Txt>
              </Tap>}
            </View>
          </View>
          <View style={styles.group}>
            <View style={ui.between}>
              <Txt kind="titleMd">Dates</Txt>
              <Txt kind="labelMd" style={ui.muted}>
                {nights ? pluralize(nights, 'night') : 'Day trip'}
              </Txt>
            </View>
            <View style={[ui.card, ui.between, { padding: 12 }]}>
              <Icon name="calendar_today" size={20} color={c.onSurfaceMuted} />
              {(['start', 'end'] as const).map((key) => {
                const date = key === 'start' ? start : end;
                return (
                  <View key={key} style={[ui.row, ui.flex]}>
                    {key === 'end' && (
                      <Icon name="arrow_forward" size={16} color={c.onSurfaceMuted} />
                    )}
                    <Tap style={[ui.flex, { alignItems: 'center' }]} onPress={() => setPicker(key)}>
                      <Txt kind="labelSm">
                        {key === 'start' ? 'Start' : 'End'} · {date.slice(0, 4)}
                      </Txt>
                      <Txt kind="labelLg">{shortDate(date)}</Txt>
                    </Tap>
                  </View>
                );
              })}
            </View>
          </View>
          {!trip && <>
            <View style={styles.group}>
              <Txt kind="titleMd">Getting there</Txt>
              <View style={[ui.wrap, { gap: 8 }]}>
                {([['auto', 'Recommend for me'], ['train', 'Train'], ['bus', 'Bus'], ['own_vehicle', 'Drive'], ['flight', 'Flight']] as const).map(([mode, label]) => (
                  <Tap key={mode} accessibilityState={{ selected: preference === mode }} onPress={() => setPreference(mode)}
                    style={[styles.pace, { padding: 12 }, preference === mode && { backgroundColor: c.primary }]}>
                    <Txt kind="labelMd" style={preference === mode && { color: c.surface }}>{label}</Txt>
                  </Tap>
                ))}
              </View>
              <Tap style={[ui.card, ui.between, { paddingHorizontal: 14 }]} onPress={() => setRoundTrip(!roundTrip)} accessibilityRole="checkbox" accessibilityState={{ checked: roundTrip }}>
                <View style={ui.flex}><Txt kind="labelLg">Return to starting point</Txt><Txt kind="bodySm">Use the end date for the return journey.</Txt></View>
                <Icon name={roundTrip ? 'check' : 'add'} color={c.accentText} />
              </Tap>
            </View>
            <Tap style={ui.between} onPress={() => setAdvanced(!advanced)} accessibilityState={{ expanded: advanced }}>
              <Txt kind="labelLg">{advanced ? 'Hide optional details' : 'Optional: group size, pace, extra stops'}</Txt>
              <Icon name={advanced ? 'expand_less' : 'expand_more'} />
            </Tap>
          </>}
          {(advanced || trip) && <>
          <View style={styles.group}>
            <Txt kind="titleMd">Travelers</Txt>
            <View style={[ui.card, { paddingHorizontal: 16 }]}>
              {(Object.keys(travelTypes) as (keyof Trip['travelers'])[]).map((k, i) => (
                <View key={k} style={[i > 0 && ui.line, { paddingVertical: 6 }]}>
                  <NumberStepper
                    label={travelTypes[k]}
                    value={travelers[k]}
                    min={k === 'adults' ? 1 : 0}
                    change={(value) => setTravelers({ ...travelers, [k]: value })}
                  />
                </View>
              ))}
            </View>
          </View>
          <View style={styles.group}>
            <Txt kind="titleMd">Pace</Txt>
            <View style={ui.row}>
              {(Object.keys(paceWindows) as Trip['pace'][]).map((p) => (
                <Tap
                  key={p}
                  accessibilityState={{ selected: pace === p }}
                  style={[ui.flex, styles.pace, pace === p && { backgroundColor: c.primary }]}
                  onPress={() => setPace(p)}
                >
                  <Txt kind="labelMd" style={pace === p && { color: c.surface }}>
                    {p[0].toUpperCase() + p.slice(1)}
                  </Txt>
                </Tap>
              ))}
            </View>
            <Txt kind="bodySm">{paceWindows[pace].caption}</Txt>
          </View>
          {!!stops.length && (
            <View style={styles.split}>
              <View style={ui.row}>
                <Icon name="route" color={c.accentText} />
                <Txt kind="labelLg" style={ui.flex}>
                  Smart night split
                </Txt>
                {stops.length > 1 && nights > 0 && (
                  <Tap onPress={() => setAdjusting(!adjusting)}>
                    <Txt kind="labelMd" style={ui.accent}>
                      {adjusting ? 'Done' : 'Adjust'}
                    </Txt>
                  </Tap>
                )}
              </View>
              {adjusting && stops.length > 1 ? (
                <>
                  {stops.map((s, i) => (
                    <NumberStepper
                      key={s.id}
                      label={s.name}
                      value={split[i]}
                      change={(v) => adjust(i, v)}
                      max={nights}
                    />
                  ))}
                  <Tap onPress={() => setManual(undefined)}>
                    <Txt kind="labelMd" style={ui.accent}>
                      Reset to suggested split
                    </Txt>
                  </Tap>
                </>
              ) : (
                <View style={[ui.wrap, { rowGap: 8 }]}>
                  {stops.map((s, i) => (
                    <View key={s.id} style={styles.night}>
                      <Txt kind="labelMd">
                        {s.name} · {split[i] ? pluralize(split[i], 'night') : 'Day visit'}
                      </Txt>
                    </View>
                  ))}
                </View>
              )}
            </View>
          )}
          <View style={styles.group}>
            <Txt kind="titleMd">Trip title</Txt>
            <Field
              value={title}
              onChangeText={setTitle}
              accessibilityLabel="Trip title"
              maxLength={100}
              placeholder={suggestion || 'Optional · use destination names'}
            />
          </View>
          </>}
        </ScrollView>
        <View style={ui.bar}>
          {generating && <Txt kind="bodySm">Finding real places and travel options, then arranging your days. You can use the saved plan offline.</Txt>}
          {!!(message || error) && (
            <Txt style={[ui.accent, { paddingBottom: 8 }]}>{message || error}</Txt>
          )}
          <ActionButton
            label={trip ? 'Save changes' : generating ? 'Building your plan…' : 'Generate plan'}
            end={trip ? 'check' : 'arrow_forward'}
            loading={busy || generating}
            onPress={confirm}
          />
        </View>
      </KeyboardAvoidingView>
      {(picker === 'origin' || typeof picker === 'number') && (
        <CityPicker
          label={picker === 'origin' ? 'From' : picker === 0 ? 'To' : 'Stop ' + (picker + 1)}
          close={close}
          pick={changeCity}
        />
      )}
      {(picker === 'start' || picker === 'end') && (
        <Calendar
          value={picker === 'start' ? start : end}
          minimum={picker === 'end' ? start : undefined}
          title={picker === 'start' ? 'Start date' : 'End date'}
          close={close}
          pick={(date) => {
            if (picker === 'start') {
              setStart(date);
              setEnd(addDays(date, nights));
            } else {
              setEnd(date);
              setManual(undefined);
            }
            close();
          }}
        />
      )}
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingVertical: 8 },
  group: { gap: 12 },
  origin: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: c.onSurfaceMuted },
  pin: { width: 24, alignSelf: 'stretch', justifyContent: 'center', alignItems: 'center' },
  up: {
    position: 'absolute',
    top: 0,
    bottom: '68%',
    borderLeftWidth: 2,
    borderStyle: 'dotted',
    borderColor: c.timelineLine,
  },
  down: {
    position: 'absolute',
    top: '68%',
    bottom: 0,
    borderLeftWidth: 2,
    borderStyle: 'dotted',
    borderColor: c.timelineLine,
  },
  add: { minHeight: 56, justifyContent: 'flex-start' },
  pace: {
    alignItems: 'center',
    backgroundColor: c.surface,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: c.borderSubtle,
  },
  split: { backgroundColor: c.sand, borderRadius: 20, padding: 16, gap: 10 },
  night: {
    backgroundColor: c.surface,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
  },
});
