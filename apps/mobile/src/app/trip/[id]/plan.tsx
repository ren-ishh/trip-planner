import { EmergencyEssentials, TripRecap } from '@/components/SmartTrip';
import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { useState } from 'react';
import { LiveTripSummary } from '@/components/LiveTripSummary';
import { MapCredits } from '@/components/DiscoveryStatus';
import { ActionButton } from '@/components/ActionButton';
import { usePlan } from '@/components/TripContext';
import { Icon, StatusPill, Tap, Txt, ui } from '@/components/Wayfinder';
import { openLink, TransportEditor } from '@/components/TravelEditor';
import { blankLeg, booking, mapRoute, modes, segmentsFor, timing, journeyOptions, clock, type Segment } from '@/services/journey';
import { returnSegment, type SuggestedLeg } from '@/services/quickPlan';
import { dayStops } from '@/store/plan';
import { eachDay, formatDuration, formatDate, shortRange } from '@/utils/dateHelpers';
import { colors as c } from '@/theme/tokens';

const mapSearch = (query: string) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query);

function JourneyCard({ segment: s, suggestion, back = false }: { segment: Segment; suggestion?: SuggestedLeg; back?: boolean }) {
  const plan = usePlan();
  const [editing, setEditing] = useState(false);
  const saved = plan.kit?.legs[s.id];
  const suggestionMatches = suggestion && (!saved || suggestion.mode === saved.mode);
  const mode = saved?.mode ?? suggestion?.mode;
  const label = mode ? modes[mode] : 'Travel';
  const leg = saved ?? { ...blankLeg(), mode: mode ?? 'train' };
  const points = plan.kit?.transferPoints?.[s.id];
  const validPoints = points && points.mode === mode ? points : undefined;
  const boarding = validPoints?.boarding ?? (suggestionMatches ? suggestion.boarding : undefined);
  const alighting = validPoints?.alighting ?? (suggestionMatches ? suggestion.alighting : undefined);
  const reference = saved ? saved.train : suggestionMatches ? suggestion.reference : undefined;
  const transit = saved && timing(s, saved,journeyOptions(plan.kit,s,saved));
  const depart = saved?.departure ?? (suggestionMatches ? suggestion.departure : undefined);
  const arrive = saved ? transit?.arrival != null ? clock(transit.arrival) : undefined : suggestionMatches ? suggestion.arrival : undefined;
  const publicMode = mode && mode !== 'own_vehicle';
  const provider = mode === 'train' ? 'Check trains on IRCTC' : mode === 'bus' ? 'Check buses on redBus' : mode === 'flight' ? 'Check flights' : 'Open road directions';
  const fromCity = validPoints?.searchFrom ?? (suggestionMatches ? suggestion.searchFrom : undefined) ?? s.from.name;
  const toCity = validPoints?.searchTo ?? (suggestionMatches ? suggestion.searchTo : undefined) ?? s.to.name;
  const searchSegment = mode === 'bus' || mode === 'flight'
    ? { ...s, from: { ...s.from, name: fromCity }, to: { ...s.to, name: toCity } }
    : s;
  return (
    <View style={[ui.card, { padding: 16, gap: 12 }]}>
      <View style={ui.between}><Txt kind="labelSm">{back ? 'RETURN JOURNEY' : 'GETTING THERE'} · {formatDate(s.date)}</Txt><StatusPill label={reference ? 'Reference' : 'Suggested'} tone="amber" /></View>
      <Txt kind="titleMd">{s.from.name} → {s.to.name}</Txt>
      <Txt kind="labelLg">{mode ? 'Take ' + label.toLowerCase() : 'Choose how to travel'}{reference ? ' ' + reference : ''}</Txt>
      {publicMode ? <>
        <View style={{ gap: 8 }}>
          <Txt kind="bodySm">1. Start at {s.from.name}</Txt>
          <Txt kind="bodyMd">2. {boarding ? 'Go to ' + boarding.name : 'Find a boarding point near your start'}</Txt>
          <Tap onPress={() => openLink(boarding ? mapRoute(s.from, boarding) : mapSearch((mode === 'train' ? 'Railway station' : mode === 'bus' ? 'Bus station' : 'Airport') + ' near ' + s.from.name))}><Txt kind="labelMd" style={ui.accent}>Directions to boarding point ↗</Txt></Tap>
          <Txt kind="bodyMd">3. {reference ? 'Take train ' + reference : 'Check ' + label.toLowerCase() + ' services'}{depart && arrive ? ' · ' + depart + ' → ' + arrive + (transit?.nightsInTransit ? ' (next day)' : '') : ''}</Txt>
          <Txt kind="bodyMd">4. {alighting ? 'Get off at ' + alighting.name : 'Choose an arrival point near ' + s.to.name}</Txt>
          <Tap onPress={() => openLink(alighting ? mapRoute(alighting, s.to) : mapSearch((mode === 'train' ? 'Railway station' : mode === 'bus' ? 'Bus station' : 'Airport') + ' near ' + s.to.name))}><Txt kind="labelMd" style={ui.accent}>Directions for arrival ↗</Txt></Tap>
          <Txt kind="bodySm">5. Reach {s.to.name}. Confirm the actual service and times before leaving.</Txt>
        </View>
        {reference && <Txt kind="bodySm">Reference timetable only (19 Dec 2026). Verify operation, time and seats for your date.</Txt>}
        {!reference && <Txt kind="bodySm">{fromCity !== s.from.name || toCity !== s.to.name ? 'Search services from ' + fromCity + ' to ' + toCity + '. ' : ''}Mapped terminals are candidates, not confirmed connections. No live timetable or seat data is available in Wayfinder.</Txt>}
      </> : mode === 'own_vehicle' ? <Txt kind="bodyMd">{!saved && suggestion?.roadMinutes ? 'Mapped driving estimate: ' + formatDuration(suggestion.roadMinutes) + ' · ' + Math.round(suggestion.roadKm ?? 0) + ' km. Allow breaks and traffic.' : saved?.road ? 'Mapped estimate: ' + formatDuration(saved.road.minutes) : 'Check the driving route and road conditions.'}</Txt> : <Txt kind="bodySm">Search available transport for your dates.</Txt>}
      {mode && <ActionButton label={provider} onPress={() => openLink(booking(mode === 'own_vehicle' ? 'road' : mode, searchSegment, leg))} end="arrow_forward" />}
      <ActionButton secondary label="View route and other transport" onPress={() => openLink(mapRoute(s.from, s.to, mode === 'own_vehicle' ? 'driving' : 'transit'))} />
      {<Tap onPress={() => setEditing(true)}><Txt kind="labelMd" style={ui.accent}>{saved ? 'Edit travel details' : 'Confirm transport or choose another mode'}</Txt></Tap>}
      {editing && <TransportEditor s={s} initialMode={mode} close={() => setEditing(false)} />}
    </View>
  );
}

export default function QuickTripPlan() {
  const plan = usePlan();
  const { trip, kit } = plan;
  const route = segmentsFor(trip);
  const dates = eachDay(trip.startDate, trip.endDate);
  const quick = kit?.quickPlan;
  const navigate = (screen: 'places' | 'timeline' | 'travel' | 'stays' | 'map') => router.navigate({ pathname: '/trip/[id]/' + screen as '/trip/[id]/places', params: { id: trip.id } });
  const visible = new Set(dates.flatMap((_, index) => dayStops(plan, index).map(s => s.id)));
  const extra = plan.items.filter(i => !visible.has(i.id));
  return (
    <ScrollView contentContainerStyle={[ui.content, { gap: 16, paddingBottom: 28 }]}>
      <View style={{ gap: 5 }}>
        <Txt kind="labelSm" style={ui.accent}>YOUR TRIP PLAN</Txt>
        <Txt kind="headlineLg">{trip.destinations.map(d => d.name).join(' → ')}</Txt>
        <Txt kind="bodyMd">{shortRange(trip.startDate, trip.endDate)} · {dates.length} {dates.length === 1 ? 'day' : 'days'} · {trip.travelers.adults + trip.travelers.children + trip.travelers.seniors} {trip.travelers.adults + trip.travelers.children + trip.travelers.seniors === 1 ? 'traveler' : 'travelers'}</Txt>
        <Txt kind="bodySm">Follow the days in order. Transport and times are suggestions. Confirm tickets, opening hours and weather before leaving. Allow time for meals and breaks.</Txt>
      </View>
      {!quick && !plan.summary && <View style={[ui.card, { padding: 14, gap: 8 }]}><Txt kind="labelLg">Finish your saved trip</Txt><Txt kind="bodySm">Choose places or add your transport details.</Txt><ActionButton label="Choose places" onPress={() => navigate('places')} /></View>}
      <LiveTripSummary plan={plan} />
      <TripRecap plan={plan} />
      <Txt kind="titleMd">Day by day</Txt>
      {dates.map((date, index) => {
        const stops = dayStops(plan, index);
        const legs = route.filter(s => s.day === index);
        const returning = quick?.roundTrip && index === dates.length - 1;
        return <View key={date} style={{ gap: 10 }}>
          <Txt kind="labelLg">Day {index + 1} · {formatDate(date)}</Txt>
          {legs.map(s => <JourneyCard key={s.id} segment={s} suggestion={quick?.suggestions[s.id]} />)}
          {!!stops.length && <View style={[ui.card, { padding: 14, gap: 10 }]}>
            <Txt kind="titleMd">Places to visit</Txt>
            {stops.map((stop, i) => <Tap key={stop.id} style={[ui.row, i > 0 && ui.line, { paddingVertical: 7 }]} onPress={() => openLink(mapSearch(stop.item.place.name + ' ' + stop.city))}>
              <Txt kind="labelMd" style={ui.accent}>{clock(stop.startMin)}</Txt>
              <View style={[ui.flex, { gap: 3 }]}><Txt kind="labelLg">{stop.item.place.name}</Txt><Txt kind="bodySm">{formatDuration(stop.item.place.durationMin)} visit · {formatDuration(stop.travelMin)} local travel estimate</Txt></View>
              <Icon name="near_me" size={18} />
            </Tap>)}
          </View>}
          {!stops.length && (!returning || dates.length === 1) && <Txt kind="bodySm">{legs.length ? 'Keep time free for transit, getting settled and any delays.' : 'Free time to rest, explore locally or add your own places.'}</Txt>}
          {returning && <JourneyCard segment={returnSegment(trip)} suggestion={quick?.returning} back />}
        </View>;
      })}
      {!!extra.length && <View style={[ui.card, { padding: 14, gap: 8 }]}>
        <Txt kind="titleMd">Optional places</Txt>
        <Txt kind="bodySm">These didn’t fit the available hours. Add them after confirming travel times, or swap out a visit.</Txt>
        {extra.slice(0, 8).map(item => <Tap key={item.id} onPress={() => openLink(mapSearch(item.place.name))}><Txt kind="labelMd" style={ui.accent}>{item.place.name} ↗</Txt></Tap>)}
        <ActionButton secondary label="Customize places" onPress={() => navigate('places')} />
      </View>}
      {(plan.items.some(i => i.place.source === 'osm' || i.place.source === 'guide') || Object.values(quick?.suggestions ?? {}).some(s => s.boarding?.location || s.alighting?.location) || quick?.returning?.boarding?.location || quick?.returning?.alighting?.location) && <MapCredits />}
      <View style={[ui.card, { padding: 14, gap: 10, backgroundColor: c.sand }]}>
        <Txt kind="titleMd">Before you leave</Txt>
        <Txt kind="bodySm">Confirm tickets, accommodation and local travel. Your plan is saved on this device.</Txt>
        <ActionButton secondary label="Find accommodation" onPress={() => navigate('stays')} />
        <ActionButton secondary label="Edit itinerary" onPress={() => navigate('timeline')} />
        <ActionButton secondary label="Explore more places" onPress={() => navigate('places')} />
        <ActionButton secondary label="View map" onPress={() => navigate('map')} />
        <ActionButton secondary label="Bookings, checklist and group" onPress={() => navigate('travel')} />
      </View>
      <EmergencyEssentials plan={plan} />
    </ScrollView>
  );
}
