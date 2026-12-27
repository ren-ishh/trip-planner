import { Coordinates, readPoint } from './Pickers';
import { TravelTime } from './BookingDetails';
import { distanceLabel, usePreferences } from '@/services/preferences';
import { Distance } from '@/components/Distance';
import { savedTrains } from '@/storage/trains';
import { HHMM, PlacesResponse, type LatLng, type Place } from '@trip/shared';
import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { Alert } from '@/services/dialog';
import { apiGet } from '@/services/api';
import {
  beginBooking,
  blankLeg,
  booking,
  centrality,
  clock,
  drive,
  minute,
  modes,
  pointAlong,
  roadSchema,
  trains,
  type Kit,
  type Leg,
  type Segment,
} from '@/services/journey';
import { directionsLink } from '@/services/itinerary';
import { useTripStore } from '@/store/tripStore';
import { colors } from '@/theme/tokens';
import { formatDate, formatDuration } from '@/utils/dateHelpers';
import { ActionButton } from './ActionButton';
import { MapCredits } from './DiscoveryStatus';
import { usePlan } from './TripContext';
import { Chip, Field, Icon, Sheet, Tap, Txt, ui } from './Wayfinder';

export function openLink(url: string) {
  void Linking.openURL(url).catch(() =>
    Alert.alert('Couldn’t open this link', 'Check your browser or maps app.'),
  );
}

export function TransportEditor({ s, close }: { s: Segment; close: () => void }) {
  const { trip, kit } = usePlan();
  const saved = kit?.legs[s.id] ?? blankLeg();
  const [leg, set] = useState<Leg>(saved);
  const [km, setKm] = useState(saved.km?.toString() ?? '');
  const [efficiency, setEfficiency] = useState(String(saved.efficiency));
  const [fuel, setFuel] = useState(String(saved.price));
  const [toll, setToll] = useState(saved.toll?.toString() ?? '');
  const [loading, busy] = useState(false);
  const [issue, error] = useState('');
  const edit = useTripStore((state) => state.editKit);
  const driving = leg.mode === 'own_vehicle';
  const train = leg.mode === 'train';
  const [options, setOptions] = useState(() => trains(s));
  useEffect(() => {
    if (!train) return;
    let open = true;
    void savedTrains(s)
      .then((rows) => {
        if (open) setOptions(rows);
      })
      .catch(() => {
        /* bundled times remain usable */
      });
    return () => {
      open = false;
    };
  }, [train, s]);
  const numeric = (v: string) => Number(v.trim().replace(',', '.'));
  const ready =
    !driving ||
    (numeric(efficiency) > 0 &&
      numeric(fuel) >= 0 &&
      !!fuel.trim() &&
      (!km || numeric(km) > 0) &&
      numeric(toll) >= 0 &&
      [efficiency, fuel, toll, km].every((v) => Number.isFinite(numeric(v))));
  const value = driving
    ? {
        ...leg,
        km: km ? numeric(km) : undefined,
        efficiency: numeric(efficiency),
        price: numeric(fuel),
        toll: toll ? numeric(toll) : undefined,
      }
    : leg;
  const cost = drive(s, value);
  const valid =
    ready &&
    HHMM.safeParse(leg.departure).success &&
    (!leg.arrival || HHMM.safeParse(leg.arrival).success);
  function change(mode: Leg['mode']) {
    if (mode === leg.mode) return;
    set({
      ...leg,
      mode,
      window: undefined,
      arrival: undefined,
      train: undefined,
      meal: mode === 'own_vehicle' ? saved.meal : undefined,
    });
    error('');
  }
  async function route() {
    busy(true);
    error('');
    try {
      const road = await apiGet('/roads', roadSchema, {
        ...s.from.location,
        toLat: s.to.location.lat,
        toLng: s.to.location.lng,
      });
      set((prev) => ({ ...prev, road }));
      setKm('');
    } catch {
      error('No road route available. Enter your distance or use the estimate.');
    } finally {
      busy(false);
    }
  }
  const numberField = (
    label: string,
    text: string,
    change: (v: string) => void,
    placeholder?: string,
  ) => (
    <View style={[ui.flex, { gap: 4 }]}>
      <Txt kind="labelSm">{label}</Txt>
      <Field
        accessibilityLabel={label}
        value={text}
        onChangeText={change}
        maxLength={8}
        keyboardType="decimal-pad"
        placeholder={placeholder}
      />
    </View>
  );
  const save = async () => {
    if (!valid) return;
    if (await edit(trip.id, (k) => ({ ...k, legs: { ...k.legs, [s.id]: value } }))) close();
  };
  return (
    <Sheet title={s.from.name + ' → ' + s.to.name} close={close}>
      <Txt kind="bodySm">{formatDate(s.date)} · Local times</Txt>
      <View style={ui.wrap}>
        {(Object.keys(modes) as Leg['mode'][]).map((mode) => (
          <Chip
            key={mode}
            active={leg.mode === mode}
            label={modes[mode]}
            onPress={() => change(mode)}
          />
        ))}
      </View>
      {driving ? (
        <>
          <ActionButton
            secondary
            label={leg.road ? 'Refresh road route' : 'Find road route'}
            icon="route"
            loading={loading}
            onPress={route}
          />
          {!!issue && <Txt style={ui.accent}>{issue}</Txt>}
          {leg.road && <MapCredits />}
          <View style={ui.row}>
            {numberField(
              'Distance · km',
              km,
              setKm,
              String(drive(s, { ...value, km: undefined }).km),
            )}
            {numberField('Mileage · km/L', efficiency, setEfficiency)}
          </View>
          <View style={ui.row}>
            {numberField('Fuel · ₹/L', fuel, setFuel)}
            {numberField('Tolls · ₹', toll, setToll, 'Unknown')}
          </View>
          {ready && (
            <View style={[ui.card, { padding: 14, gap: 5 }]}>
              <Txt kind="headlineMd">
                ₹{cost.cost.toLocaleString('en-IN')} · {cost.fuel.toFixed(1)} L
              </Txt>
              <Txt kind="bodySm">
                <Distance km={cost.km} /> · {formatDuration(cost.minutes)} ·{' '}
                {km ? 'Your distance' : leg.road ? 'Road route' : 'Approximate distance'}
              </Txt>
              <Txt kind="labelSm">
                Check fuel and mileage estimates.{' '}
                {toll ? 'Includes entered tolls.' : 'Toll charges excluded.'}
              </Txt>
            </View>
          )}
        </>
      ) : train ? (
        <>
          <Txt kind="labelLg">Reference timings · Dec 2026</Txt>
          <Txt kind="bodySm">
            {options.length
              ? 'Verify departure days, times and availability on IRCTC.'
              : 'No saved train for this route and day. Enter the times from your ticket.'}
          </Txt>
          {options.map((t) => (
            <Tap
              key={t.number}
              style={[
                ui.card,
                {
                  padding: 14,
                  gap: 4,
                  backgroundColor: leg.train === t.number ? colors.successTint : colors.surface,
                },
              ]}
              onPress={() =>
                set({ ...leg, train: t.number, departure: t.departure, arrival: t.arrival })
              }
            >
              <Txt kind="labelLg">
                {t.departure} {t.from} → {t.arrival} {t.to}
              </Txt>
              <Txt kind="bodySm">
                Train {t.number}
                {leg.train === t.number ? ' · Selected' : ''}
              </Txt>
            </Tap>
          ))}
          <Field
            placeholder="Train number"
            keyboardType="number-pad"
            maxLength={8}
            value={leg.train ?? ''}
            onChangeText={(train) => set({ ...leg, train })}
          />
        </>
      ) : (
        <>
          <Txt kind="labelLg">Preferred departure</Txt>
          <View style={ui.wrap}>
            {(['Morning', 'Afternoon', 'Evening', 'Overnight'] as const).map((v, i) => (
              <Chip
                key={v}
                label={v}
                active={leg.window === v}
                onPress={() =>
                  set({ ...leg, window: v, departure: ['08:00', '13:00', '18:00', '22:00'][i] })
                }
              />
            ))}
          </View>
          <Txt kind="bodySm">
            Set a target time here. Confirm the service and fare on the booking site.
          </Txt>
        </>
      )}
      <View style={ui.row}>
        <View style={[ui.flex, { gap: 5 }]}>
          <Txt kind="labelSm">Depart · HH:MM</Txt>
          <Field
            accessibilityLabel="Departure"
            value={leg.departure}
            maxLength={5}
            onChangeText={(departure) => set({ ...leg, departure, window: undefined })}
          />
        </View>
        {!driving && (
          <View style={[ui.flex, { gap: 5 }]}>
            <Txt kind="labelSm">Arrive · optional</Txt>
            <Field
              accessibilityLabel="Arrival"
              placeholder="HH:MM"
              value={leg.arrival ?? ''}
              maxLength={5}
              onChangeText={(v) => set({ ...leg, arrival: v || undefined })}
            />
          </View>
        )}
      </View>
      {!valid && <Txt style={ui.accent}>Check the numbers and use 24-hour times like 08:30.</Txt>}
      {valid && !driving && <TravelTime s={s} leg={value} />}
      <ActionButton label="Save journey" icon="check" onPress={save} disabled={!valid || loading} />
      <ActionButton
        secondary
        label={
          driving
            ? 'Directions'
            : train
              ? 'Check IRCTC'
              : 'Search ' + modes[leg.mode].toLowerCase() + 's'
        }
        disabled={!valid || loading}
        onPress={async () => {
          if (value.mode === 'own_vehicle') return openLink(booking('road', s, value));
          if (await edit(trip.id, (k) => beginBooking(k, s, 'leg', value))) {
            close();
            openLink(booking(value.mode, s, value));
          }
        }}
      />
      {train &&
        options.map((t) => (
          <Tap
            key={t.number}
            onPress={() => openLink('https://erail.in/train-enquiry/' + t.number)}
          >
            <Txt style={ui.accent}>Timetable source · eRail {t.number}</Txt>
          </Tap>
        ))}
    </Sheet>
  );
}

const mealtimes = { Breakfast: '08:00', Lunch: '13:00', Dinner: '19:00' };
type Meal = keyof typeof mealtimes;
export function NearbyEditor({
  s,
  kind,
  close,
}: {
  s: Segment;
  kind: 'stay' | 'meal';
  close: () => void;
}) {
  const { trip, items, kit } = usePlan();
  const unit = usePreferences((s) => s.unit);
  const edit = useTripStore((state) => state.editKit);
  const leg = kit?.legs[s.id] ?? blankLeg();
  const stay = kind === 'stay';
  const [type, choose] = useState<Meal>((leg.meal?.type as Meal) ?? 'Lunch');
  const [time, setTime] = useState(leg.meal?.time ?? mealtimes[type]);
  const existing = stay ? kit?.stays[s.to.id] : leg.meal;
  const [name, setName] = useState(existing?.name ?? '');
  const [lat, setLat] = useState(existing?.location?.lat.toString() ?? '');
  const [lng, setLng] = useState(existing?.location?.lng.toString() ?? '');
  const point = readPoint(lat, lng);
  const [results, setResults] = useState<Place[]>([]);
  const [loading, busy] = useState(false);
  const [message, setMessage] = useState('');
  const targets = items.filter((i) => i.destinationId === s.to.id).map((i) => i.place.location);
  const start = minute(leg.departure);
  const duration = drive(s, leg).minutes;
  const fraction = (minute(time) - start) / Math.max(1, duration);
  const valid = stay || HHMM.safeParse(time).success;
  const onRoute = leg.road && fraction >= 0 && fraction <= 1;
  async function find() {
    busy(true);
    setMessage('');
    try {
      const center =
        stay && targets.length
          ? {
              lat: targets.reduce((a, t) => a + t.lat, 0) / targets.length,
              lng: targets.reduce((a, t) => a + t.lng, 0) / targets.length,
            }
          : !stay && onRoute && leg.road
            ? pointAlong(leg.road.points, fraction)
            : s.to.location;
      const { places } = await apiGet('/places/top', PlacesResponse, {
        ...center,
        city: s.to.name,
        kind,
      });
      setResults(places);
      if (!places.length) setMessage('No matches nearby. Enter a name below.');
    } catch {
      setMessage('Search unavailable. You can enter a booking manually.');
    } finally {
      busy(false);
    }
  }
  async function pick(title: string, location?: LatLng, osm?: boolean) {
    const selected = { name: title.trim(), location, osm };
    if (!selected.name || !valid) return;
    const update = (k: Kit) =>
      stay
        ? { ...k, stays: { ...k.stays, [s.to.id]: selected } }
        : { ...k, legs: { ...k.legs, [s.id]: { ...leg, meal: { ...selected, time, type } } } };
    if (await edit(trip.id, update)) close();
  }
  const ranked = results
    .map((place) => ({ place, score: stay ? centrality(place.location, targets) : null }))
    .sort((a, b) => (a.score?.km ?? 0) - (b.score?.km ?? 0));
  return (
    <Sheet title={stay ? 'Stay in ' + s.to.name : 'Plan a meal'} close={close}>
      {stay ? (
        <Txt kind="bodySm">
          {targets.length
            ? 'Ranked by average straight-line distance to your sights. A score of 100 is closest. Verify rates and availability before booking.'
            : 'Select sights to rank stays. For now, search near the city center.'}
        </Txt>
      ) : (
        <>
          <View style={ui.wrap}>
            {(Object.keys(mealtimes) as Meal[]).map((m) => (
              <Chip
                key={m}
                label={m}
                disabled={loading}
                active={type === m}
                onPress={() => {
                  choose(m);
                  setTime(mealtimes[m]);
                  setResults([]);
                  setMessage('');
                }}
              />
            ))}
          </View>
          <Field
            accessibilityLabel="Meal time"
            value={time}
            maxLength={5}
            editable={!loading}
            onChangeText={(t) => {
              setTime(t);
              setResults([]);
            }}
          />
          <Txt kind="bodySm">
            {!valid
              ? 'Enter a time like 13:00.'
              : onRoute
                ? 'Search near your estimated position at ' + time + '. Check the detour in Maps.'
                : 'Searching near ' +
                  s.to.name +
                  '. For en-route results, find a road route and pick a time during the drive.'}
          </Txt>
          <Txt kind="labelSm">
            Drive · {leg.departure} to about {clock(start + duration)}
          </Txt>
        </>
      )}
      <ActionButton
        label={stay ? 'Find nearby stays' : 'Find places to eat'}
        icon="search"
        onPress={find}
        disabled={!valid}
        loading={loading}
      />
      {!!message && (
        <Txt kind="bodySm" style={ui.accent}>
          {message}
        </Txt>
      )}
      <View style={ui.row}>
        <Field
          style={ui.flex}
          maxLength={100}
          value={name}
          onChangeText={setName}
          placeholder={stay ? 'Hotel name' : 'Restaurant name'}
        />
        <Tap
          disabled={!name.trim() || !valid || (!!(lat || lng) && !point)}
          onPress={() => pick(name, point ?? undefined, existing?.osm)}
        >
          <Txt style={ui.accent}>Save</Txt>
        </Tap>
      </View>
      <Txt kind="bodySm">Coordinates · optional</Txt>
      <Coordinates {...{ lat, lng, setLat, setLng }} />
      {!!(lat || lng) && !point && (
        <Txt style={ui.accent}>Enter both coordinates or clear them.</Txt>
      )}
      {!!ranked.length && <MapCredits />}
      {ranked.map(({ place, score }) => (
        <View key={place.id} style={[ui.line, ui.row]}>
          <Tap
            style={[ui.flex, { gap: 5, paddingVertical: 14 }]}
            onPress={() => pick(place.name, place.location, place.source === 'osm')}
          >
            <Txt kind="labelLg">{place.name}</Txt>
            <Txt kind="bodySm">
              {score
                ? 'Centrality ' +
                  score.score +
                  '/100 · ' +
                  distanceLabel(score.km, unit) +
                  ' average'
                : onRoute && !stay
                  ? 'Near your route'
                  : s.to.name}
            </Txt>
            <Txt kind="labelMd" style={ui.accent}>
              Choose this {stay ? 'stay' : 'stop'}
            </Txt>
          </Tap>
          <Tap
            accessibilityLabel={'Directions to ' + place.name}
            onPress={() => openLink(directionsLink(place.location))}
          >
            <Icon name="near_me" color={colors.accentText} />
          </Tap>
        </View>
      ))}
    </Sheet>
  );
}
