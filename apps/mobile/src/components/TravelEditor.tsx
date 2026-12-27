import { resolveMapsPin, shortMapsLink } from '@/services/resolveMapsLink';
import { mapsPin } from '@/services/mapsLink';
import { CityPicker, Coordinates, readPoint } from './Pickers';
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
  evEstimate,
  timing,
  journeyOptions,
  journeyOptionsSchema,
  minute,
  modes,
  pointAlong,
  pitStopsFor,
  savePitStop,
  type PitStop,
  roadSchema,
  serviceSearch,
  trains,
  transferSchema,
  type JourneyPoint,
  type TransferPoints,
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

export function TransportEditor({ s, close, initialMode }: { s: Segment; close: () => void; initialMode?: Leg['mode'] }) {
  const { trip, kit } = usePlan();
  const suggestion = s.id==='return'?kit?.quickPlan?.returning:kit?.quickPlan?.suggestions[s.id];
  const saved = kit?.legs[s.id] ?? { ...blankLeg(), mode: initialMode ?? suggestion?.mode ?? 'own_vehicle' };
  const matchingSuggestion = suggestion?.mode === saved.mode ? suggestion : undefined;
  const [boarding, setBoarding] = useState<JourneyPoint>(() => kit?.transferPoints?.[s.id]?.mode === saved.mode ? kit.transferPoints[s.id].boarding : matchingSuggestion?.boarding ?? { name: '' });
  const [alighting, setAlighting] = useState<JourneyPoint>(() => kit?.transferPoints?.[s.id]?.mode === saved.mode ? kit.transferPoints[s.id].alighting : matchingSuggestion?.alighting ?? { name: '' });
  const [searchFrom, setSearchFrom] = useState(kit?.transferPoints?.[s.id]?.searchFrom ?? matchingSuggestion?.searchFrom ?? s.from.name);
  const [searchTo, setSearchTo] = useState(kit?.transferPoints?.[s.id]?.searchTo ?? matchingSuggestion?.searchTo ?? s.to.name);
  const [picking, setPicking] = useState<'boarding' | 'alighting'>();
  const saving = useTripStore((state) => state.busy);
  const saveError = useTripStore((state) => state.error);
  const [providerReady, setProviderReady] = useState<string>();
  const [leg, set] = useState<Leg>(saved);
  const earlierOptions=journeyOptions(kit,s,saved);
  const [more,setMore]=useState(false);
  const [firstMile,setFirstMile]=useState(earlierOptions?.firstMileMin?.toString()??'');
  const [lastMile,setLastMile]=useState(earlierOptions?.lastMileMin?.toString()??'');
  const [arrivalDay,setArrivalDay]=useState(earlierOptions?.arrivalDayOffset?.toString()??'');
  const [zoneDifference,setZoneDifference]=useState(earlierOptions?.timezoneDifferenceMin?.toString()??'');
  const [evRange,setEvRange]=useState(earlierOptions?.ev?.rangeKm?.toString()??'');
  const [evReserve,setEvReserve]=useState(earlierOptions?.ev?.reservePercent?.toString()??'20');
  const [chargeTime,setChargeTime]=useState(earlierOptions?.ev?.chargeMin?.toString()??'40');
  const [departureFilter,setDepartureFilter]=useState('All');
  const [km, setKm] = useState(saved.km?.toString() ?? '');
  const [efficiency, setEfficiency] = useState(String(saved.efficiency));
  const [fuel, setFuel] = useState(String(saved.price));
  const [toll, setToll] = useState(saved.toll?.toString() ?? '');
  const [loading, busy] = useState(false);
  const [issue, error] = useState('');
  const edit = useTripStore((state) => state.editKit);
  const driving = leg.mode === 'own_vehicle';
  const train = leg.mode === 'train';
  const bus = leg.mode === 'bus';
  const publicTransport = !driving;
  const pointKind = train ? 'railway station' : bus ? 'bus stand' : 'airport';
  const transfer = transferSchema.safeParse({
    mode: leg.mode, boarding: { ...boarding, name: boarding.name.trim() },
    alighting: { ...alighting, name: alighting.name.trim() },
    searchFrom: searchFrom.trim() || undefined, searchTo: searchTo.trim() || undefined,
  });
  const transfersReady = driving || (transfer.success && (!bus || (!!searchFrom.trim() && !!searchTo.trim())));
  const activeTransfer: TransferPoints | undefined = publicTransport && transfer.success ? transfer.data : undefined;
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
  const optionNumber = (text:string)=>text.trim()?numeric(text):undefined;
  const parsedOptions=journeyOptionsSchema.safeParse({
    mode:leg.mode,
    firstMileMin:driving?undefined:optionNumber(firstMile),
    lastMileMin:driving?undefined:optionNumber(lastMile),
    arrivalDayOffset:driving?undefined:optionNumber(arrivalDay),
    timezoneDifferenceMin:optionNumber(zoneDifference),
    ev:driving&&evRange.trim()?{rangeKm:numeric(evRange),reservePercent:numeric(evReserve),chargeMin:numeric(chargeTime)}:undefined,
  });
  const extra=parsedOptions.success?parsedOptions.data:undefined;
  const physicalTimeValid=!leg.arrival||driving||!!(extra && timing(s,value,extra).arrival!==null);
  const electric=extra?.ev?evEstimate(cost.km,extra.ev):undefined;
  const filteredTrains=options.filter(t=>departureFilter==='All'||(minute(t.departure)>=({Morning:360,Afternoon:720,Evening:1080,Overnight:0}[departureFilter]??0)&&minute(t.departure)<({Morning:720,Afternoon:1080,Evening:1440,Overnight:360}[departureFilter]??1440)));
  const valid =
    ready && parsedOptions.success && physicalTimeValid &&
    HHMM.safeParse(leg.departure).success &&
    (!leg.arrival || HHMM.safeParse(leg.arrival).success) && transfersReady;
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
    setProviderReady(undefined);
    setFirstMile('');setLastMile('');setArrivalDay('');setZoneDifference('');
    setEvRange('');
    setBoarding({ name: '' });
    setAlighting({ name: '' });
    setSearchFrom(s.from.name);
    setSearchTo(s.to.name);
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
  function withTransfer(k: Kit): Kit {
    const transferPoints = { ...k.transferPoints };
    if (activeTransfer) transferPoints[s.id] = activeTransfer;
    else delete transferPoints[s.id];
    const savedOptions={...k.journeyOptions};
    if(extra) savedOptions[s.id]=extra; else delete savedOptions[s.id];
    return { ...k, transferPoints, journeyOptions:savedOptions };
  }
  const save = async () => {
    if (!valid || saving) return;
    if (await edit(trip.id, (k) => withTransfer({ ...k, legs: { ...k.legs, [s.id]: value } }))) close();
  };
  function setPoint(side: 'boarding' | 'alighting', point: JourneyPoint) {
    (side === 'boarding' ? setBoarding : setAlighting)(point);
  }
  return (
    <>
    <Sheet title={s.from.name + ' → ' + s.to.name} close={close} fullHeight footer={
      <>
        {(!valid && transfersReady) && <Txt style={ui.accent}>Check the numbers and use 24-hour times like 08:30.</Txt>}
        {!transfersReady && <Txt kind="bodySm">Add your boarding and arrival points first.</Txt>}
        {!!saveError && <Txt style={ui.accent} accessibilityLiveRegion="polite">{saveError}</Txt>}
        <ActionButton label="Save journey" icon="check" onPress={save} disabled={!valid || loading} loading={saving} />
      </>
    }>
      <Txt kind="bodySm">{formatDate(s.date)} · Local times</Txt>
      <Txt kind="labelLg">1. How are you traveling?</Txt>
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
      {publicTransport && (
        <View style={[ui.card, { padding: 14, gap: 10 }]}>
          <Txt kind="titleMd">2. Where will you board and get off?</Txt>
          <Txt kind="bodySm">Look up actual mapped stations or terminals, or enter the names from your ticket. Map results do not confirm that a service stops there.</Txt>
          {bus && (
            <>
              <Txt kind="labelLg">Bus ticket search cities</Txt>
              <Txt kind="bodySm">For a campus, village or address, use the nearest city served by buses.</Txt>
              <View style={{ gap: 4 }}><Txt kind="labelSm">Search buses from</Txt>
                <Field accessibilityLabel="Search buses from" value={searchFrom} onChangeText={setSearchFrom} maxLength={100} /></View>
              <View style={{ gap: 4 }}><Txt kind="labelSm">Search buses to</Txt>
                <Field accessibilityLabel="Search buses to" value={searchTo} onChangeText={setSearchTo} maxLength={100} /></View>
              <ActionButton secondary label="Check live bus options" disabled={!searchFrom.trim() || !searchTo.trim()}
                onPress={() => openLink(serviceSearch(s, leg, { searchFrom: searchFrom.trim(), searchTo: searchTo.trim() }))} />
            </>
          )}
          {(['boarding', 'alighting'] as const).map((side) => {
            const isFrom = side === 'boarding';
            const point = isFrom ? boarding : alighting;
            const label = isFrom ? 'Boarding ' + pointKind : 'Arrival ' + pointKind;
            return (
              <View key={side} style={{ gap: 5 }}>
                <Txt kind="labelSm">{label} · {isFrom ? s.from.name : s.to.name}</Txt>
                <Field accessibilityLabel={label} placeholder={isFrom ? 'Where do you board?' : 'Where do you get off?'}
                  value={point.name} onChangeText={(name) => setPoint(side, { name })} maxLength={100} />
                <ActionButton secondary label={isFrom ? 'Find boarding point' : 'Find arrival point'} icon="search" onPress={() => setPicking(side)} />
                {!!point.location && <Txt kind="labelSm" style={ui.sage}>Mapped location selected</Txt>}
              </View>
            );
          })}
          {train && (
            <>
              <ActionButton secondary label="Check live train options" onPress={() => openLink(serviceSearch(s, leg))} />
              <Txt kind="bodySm">In IRCTC, enter {boarding.name || 'your departure station'} → {alighting.name || 'your arrival station'} and {formatDate(s.date)}. No live seat data is available in Wayfinder.</Txt>
            </>
          )}
          {!train && !bus && <ActionButton secondary label="Check flight options" onPress={() => openLink(serviceSearch(s, leg))} />}
        </View>
      )}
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
              : 'No reference timetable for this route and day. This does not mean trains are unavailable. Check IRCTC.'}
          </Txt>
          <View style={ui.wrap}>{['All','Morning','Afternoon','Evening','Overnight'].map(v=><Chip key={v} label={v} active={departureFilter===v} onPress={()=>setDepartureFilter(v)} />)}</View>
          {!!options.length && !filteredTrains.length && <Txt kind="bodySm">No reference train in this time window. Check IRCTC for other services.</Txt>}
          {filteredTrains.map((t) => (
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
              onPress={() => {
                set({ ...leg, train: t.number, departure: t.departure, arrival: t.arrival });
                setBoarding({ name: t.from });
                setAlighting({ name: t.to });
              }}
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
      <Txt kind="labelLg">{driving ? "2. When will you leave?" : "3. Enter service times"}</Txt>
      {!driving && <Txt kind="bodySm">Use the timetable or ticket. Leave arrival blank if it is not known yet; the planner will not invent a duration.</Txt>}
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
      <Tap style={ui.between} onPress={()=>setMore(!more)} accessibilityState={{expanded:more}}>
        <Txt kind="labelMd" style={ui.accent}>{driving?'Optional EV and time-zone estimate':'Optional door-to-door and arrival-day details'}</Txt>
        <Icon name={more?'expand_less':'expand_more'} />
      </Tap>
      {more && <View style={[ui.card,{padding:14,gap:8}]}>
        {!driving && <>
          <Txt kind="bodySm">Enter realistic local transfer minutes from Maps or your own experience. Leave unknown times blank.</Txt>
          <View style={ui.row}>{numberField('To boarding · min',firstMile,setFirstMile,'Unknown')}{numberField('After arrival · min',lastMile,setLastMile,'Unknown')}</View>
          {numberField('Arrival days after departure',arrivalDay,setArrivalDay,'Auto: same or next day')}
        </>}
        {numberField('Destination UTC offset minus origin · min',zoneDifference,setZoneDifference,'0 · same zone')}
        <Txt kind="bodySm">For cross-zone travel, enter the ticket’s local arrival date offset and time-zone difference. Example: destination 1 hour ahead → 60.</Txt>
        {driving && <>
          <Txt kind="labelLg">Electric vehicle planning</Txt>
          {numberField('Rated range · km',evRange,setEvRange,'Optional')}
          <View style={ui.row}>{numberField('Reserve · %',evReserve,setEvReserve)}{numberField('Minutes per charge',chargeTime,setChargeTime)}</View>
          {electric && <><Txt kind="labelLg">{electric.stops} estimated charging stops · {formatDuration(electric.chargeMinutes)}</Txt><Txt kind="bodySm">Assumes full battery at departure and {Math.round(electric.usableKm)} km usable range. Check charger compatibility, actual range, weather and live availability in Maps.</Txt></>}
        </>}
        {(!parsedOptions.success || !physicalTimeValid) && <Txt style={ui.accent}>Check transfer minutes, arrival day and offset. Arrival must not precede departure in elapsed time.</Txt>}
      </View>}
      {valid && (!driving || electric) && <TravelTime s={s} leg={value} options={extra} />}
      {driving ? (
        <ActionButton secondary label="Open road directions" onPress={() => openLink(booking('road', s, value))} />
      ) : (
        <>
          <ActionButton secondary label="Save pending booking details" disabled={!valid || loading || saving}
            onPress={async () => {
              // Keep operator navigation on a separate, immediate tap so a
              // mobile browser cannot block a popup after asynchronous saving.
              if (await edit(trip.id, (k) => {
                const bookingKit = beginBooking(k, s, 'leg', value);
                return k.bookings?.['leg/' + s.id]?.state === 'booked' ? bookingKit : withTransfer(bookingKit);
              })) setProviderReady(serviceSearch(s, value, activeTransfer));
            }} />
          {providerReady && (
            <ActionButton secondary label="Open provider now" end="arrow_forward" onPress={() => { openLink(providerReady); close(); }} />
          )}
        </>
      )}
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
    {picking && (
      <CityPicker label={picking === 'boarding' ? 'Find boarding point' : 'Find arrival point'}
        initialQuery={((picking === 'boarding' ? boarding.name || (searchFrom + ' ' + pointKind) : alighting.name || (searchTo + ' ' + pointKind))).slice(0, 100)}
        pointSearch pointMode={train ? "train" : bus ? "bus" : "flight"} near={picking === "boarding" ? s.from.location : s.to.location} close={() => setPicking(undefined)} pick={(city) => {
          setPoint(picking, { name: city.name, location: city.location });
          setPicking(undefined);
        }} />
    )}
    </>
  );
}

const mealtimes = { Breakfast: '08:00', Lunch: '13:00', Dinner: '19:00' };
type Meal = keyof typeof mealtimes;
export function NearbyEditor({
  s,
  kind,
  close,
  initialMeal,
}: {
  s: Segment;
  kind: 'stay' | 'meal';
  close: () => void;
  initialMeal?: PitStop['type'];
}) {
  const { trip, items, kit } = usePlan();
  const unit = usePreferences((s) => s.unit);
  const edit = useTripStore((state) => state.editKit);
  const leg = kit?.legs[s.id] ?? blankLeg();
  const stay = kind === 'stay';
  const [type, choose] = useState<Meal>(initialMeal ?? (leg.meal?.type as Meal) ?? 'Lunch');
  const [time, setTime] = useState(pitStopsFor(kit,s.id).find(p=>p.type===type)?.time ?? mealtimes[type]);
  const existing = stay ? kit?.stays[s.to.id] : pitStopsFor(kit,s.id).find(p=>p.type===(initialMeal??leg.meal?.type));
  const [name, setName] = useState(existing?.name ?? '');
  const [lat, setLat] = useState(existing?.location?.lat.toString() ?? '');
  const [lng, setLng] = useState(existing?.location?.lng.toString() ?? '');
  const point = readPoint(lat, lng);
  const prior=stay?undefined:pitStopsFor(kit,s.id).find(p=>p.type===(initialMeal??leg.meal?.type));
  const [readiness,setReadiness]=useState<PitStop['readiness']>(prior?.readiness??[]);
  const [outdated,setOutdated]=useState(prior?.outdated??false);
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
      const term = name.trim();
      const pin = mapsPin(term) ?? (shortMapsLink(term) ? await resolveMapsPin(term) : null);
      if (pin) {
        setName(pin.name || (stay ? 'Selected stay' : 'Selected meal stop'));
        setLat(String(pin.lat));setLng(String(pin.lng));setResults([]);
        setMessage('Pin imported. Review the name and coordinates, then save.');
        return;
      }
      if (/^https?:/i.test(term)) { setMessage('Paste a full Google Maps pin or supported short link.'); return; }
      const { places } = await apiGet(term ? '/places/search' : '/places/top', PlacesResponse, {
        ...center,
        ...(term ? { q: term.slice(0,100) } : { city: s.to.name }),
        kind,
      });
      const real = places.filter(p=>p.source === 'osm');
      setResults(real);
      if (!real.length) setMessage('No matches nearby. Enter a name below.');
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
        : savePitStop(k,s.id,leg,{...selected,time,type,readiness,outdated});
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
                  const selected=pitStopsFor(kit,s.id).find(p=>p.type===m);
                  setTime(selected?.time??mealtimes[m]);setName(selected?.name??'');
                  setLat(selected?.location?.lat.toString()??'');setLng(selected?.location?.lng.toString()??'');
                  setReadiness(selected?.readiness??[]);setOutdated(selected?.outdated??false);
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
        label={name.trim() ? 'Find by name or map link' : stay ? 'Find nearby stays' : 'Find places to eat'}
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
          maxLength={2000}
          value={name}
          onChangeText={(v)=>{setName(v);setResults([]);}}
          placeholder={stay ? 'Hotel name or Maps link' : 'Restaurant name or Maps link'}
        />
        <Tap
          disabled={!name.trim() || name.trim().length > 100 || /^https?:/i.test(name.trim()) || !!shortMapsLink(name) || !valid || (!!(lat || lng) && !point)}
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
      {!stay && <View style={{gap:6}}>
        <Txt kind="labelLg">Pit-stop readiness</Txt>
        <Txt kind="bodySm">Amenities are unknown until you verify them. These are your own local checklist notes, not fabricated reviews or verified provider ratings.</Txt>
        <View style={ui.wrap}>{(['Clean restrooms','Parking','Family seating','Vegetarian/dietary','Quick service'] as const).map(tag=><Chip key={tag} label={tag} active={!!readiness?.includes(tag)} onPress={()=>setReadiness(old=>old?.includes(tag)?old.filter(t=>t!==tag):[...(old??[]),tag])} />)}</View>
        <Tap onPress={()=>setOutdated(!outdated)} accessibilityState={{checked:outdated}} accessibilityRole="checkbox"><Txt kind="labelMd" style={ui.accent}>{outdated?'Flagged: information may be outdated':'Flag outdated info'}</Txt></Tap>
      </View>}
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
