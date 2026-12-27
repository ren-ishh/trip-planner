import { WeatherCheck } from '@/components/SmartTrip';
import { RunningLate } from '@/components/RunningLate';
import { MoveVisit } from '@/components/MoveVisit';
import { dayContext } from '@/services/dayContext';
import { RouteSketch } from '@/components/RouteSketch';
import { RouteReview } from '@/components/RouteReview';
import { travelEvents, minute } from '@/services/journey';
import { directionsLink } from '@/services/itinerary';
import { openLink } from '@/components/TravelEditor';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { VisitEditor } from '@/components/VisitEditor';
import { Platform, ScrollView, useWindowDimensions, View } from 'react-native';
import { ActionButton } from '@/components/ActionButton';
import { RemoveStop, TimelineDaySection } from '@/components/TimelineDaySection';
import { usePlan } from '@/components/TripContext';
import { Chip, EmptyState, Icon, Tap, Txt, ui } from '@/components/Wayfinder';
import { dayStops, paceWindows } from '@/store/plan';
import { useTripStore } from '@/store/tripStore';
import { colors as c } from '@/theme/tokens';
import { eachDay, pluralize, shortDate, todayStr } from '@/utils/dateHelpers';

function Progress({ label, done, total }: { label: string; done: number; total: number }) {
  return (
    <View
      style={[ui.flex, { gap: 6 }]}
      accessible
      accessibilityLabel={label + ' · ' + done + ' of ' + total + ' visited'}
    >
      <Txt kind="labelSm">
        {label} · {done} of {total}
      </Txt>
      <View style={{ height: 5, borderRadius: 5, backgroundColor: c.stoneTrack }}>
        <View
          style={{
            height: 5,
            borderRadius: 5,
            backgroundColor: c.success,
            width: total ? (100 * done) / total + '%' : '0%',
          }}
        />
      </View>
    </View>
  );
}

export default function Timeline() {
  const plan = usePlan();
  const { width } = useWindowDimensions();
  const wide = Platform.OS === 'web' && width >= 1100;
  const { trip, items, summary } = plan;
  const { previous, undo, busy } = useTripStore();
  const [review, setReview] = useState(false);
  const [late,setLate]=useState(false);
  const params=useLocalSearchParams<{day?:string}>();
  const days = eachDay(trip.startDate, trip.endDate);
  const [initialDay] = useState(() => {
    const today = days.indexOf(todayStr());
    if (trip.status === 'active' && today >= 0) return today;
    return travelEvents(plan, 0).length
      ? 0
      : Math.min(...items.map((i) => i.dayIndex), days.length);
  });
  const requestedDay=Number(params.day);
  const active=params.day!==undefined&&Number.isInteger(requestedDay)&&requestedDay>=0&&requestedDay<days.length?requestedDay:initialDay;
  const setActive=(day:number)=>router.setParams({day:String(day)});
  const [editing, setEditing] = useState<string>();
  const [moving, setMoving] = useState<string>();
  const moved = items.find(i => i.id === moving);
  const edit = items.find((item) => item.id === editing);
  const [expanded, expand] = useState(false);
  const day = active >= days.length ? 0 : active;
  const stops = dayStops(plan, day);
  const events = travelEvents(plan, day);
  const showEvents = (index: number) =>
    events
      .filter((e) => {
        const next = e.time ? stops.findIndex((stop) => stop.startMin >= minute(e.time)) : -1;
        return index === (next < 0 ? stops.length : next);
      })
      .map((e) => (
        <Tap
          key={e.parent}
          style={[ui.row, ui.card, { padding: 14, marginVertical: 6, backgroundColor: c.sand }]}
          onPress={() =>
            e.point
              ? openLink(directionsLink(e.point))
              : router.navigate({ pathname: '/trip/[id]/travel', params: { id: trip.id } })
          }
        >
          <Txt kind="labelMd" style={ui.accent}>
            {e.time || 'Stay'}
          </Txt>
          <View style={[ui.flex, { gap: 4 }]}>
            <Txt kind="labelLg">{e.title}</Txt>
            <Txt kind="bodySm">{e.detail}</Txt>
          </View>
          <Icon name={e.point ? 'near_me' : 'chevron_right'} size={18} />
        </Tap>
      ));
  // Previously saved trips may have been planned before transfer buffers.
  // Keep every displaced visit visible until a new route is accepted.
  const overflow = useMemo(() => {
    if (!plan.summary) return [];
    const assigned = new Set(plan.items.map((item) => item.dayIndex));
    const visible = new Set(
      [...assigned].flatMap((index) => dayStops(plan, index).map((s) => s.id)),
    );
    return plan.items.filter((item) => !visible.has(item.id));
  }, [plan]);
  const places = () => router.navigate({ pathname: '/trip/[id]/places', params: { id: trip.id } });
  const window = paceWindows[trip.pace];
  const run = () => setReview(true);
  const preview = review && <RouteReview plan={plan} close={() => setReview(false)} />;
  if (
    !summary &&
    !Object.keys(plan.kit?.legs ?? {}).length &&
    !Object.keys(plan.kit?.stays ?? {}).length
  )
    return (
      <View style={ui.flex}>
        <ScrollView contentContainerStyle={ui.content}>
          <EmptyState
            icon="route"
            title={items.length ? 'Ready to plan your days?' : 'Your days are open'}
            detail={
              items.length
                ? 'Arrange your selected places around travel time and opening hours.'
                : 'Choose a few places to build your timeline.'
            }
          >
            <ActionButton
              label={items.length ? 'Auto-Optimize' : 'Choose places'}
              onPress={items.length ? run : places}
              loading={busy}
            />
          </EmptyState>
        </ScrollView>
        {preview}
      </View>
    );
  return (
    <View style={[ui.flex,wide && {flexDirection:'row'}]}>
      <ScrollView style={ui.flex} contentContainerStyle={[ui.content, { paddingTop: 8, gap: 14 }]}>
        {summary ? (
          <View style={[ui.row, { backgroundColor: c.successTint, borderRadius: 20, padding: 14 }]}>
            <Icon name="route" color={c.success} size={24} />
            <View style={[ui.flex, { gap: 3 }]}>
              <Txt kind="labelLg" style={ui.sage}>
                Travel waste meter
              </Txt>
              <Txt kind="bodySm" style={ui.sage}>
                {Math.round(summary.unoptimizedTravelMin)} →{' '}
                {Math.round(summary.optimizedTravelMin)} min · {summary.savedMin} min saved
              </Txt>
            </View>
            <Tap onPress={run} disabled={busy}>
              <Txt kind="labelMd" style={ui.sage}>
                Re-optimize
              </Txt>
            </Tap>
          </View>
        ) : (
          <ActionButton
            label={items.length ? 'Optimize sightseeing' : 'Choose places'}
            onPress={items.length ? run : places}
          />
        )}
        {summary && (
          <View style={{ gap: 6 }}>
            <ActionButton secondary label="Continue to travel" end="arrow_forward"
              onPress={() => router.navigate({ pathname: '/trip/[id]/travel', params: { id: trip.id, section: 'Bookings' } })} />
            <Txt kind="bodySm">Plan transport, stays and your preparation checklist next.</Txt>
          </View>
        )}
        {previous?.after === plan && (
          <View style={ui.between}>
            <Txt kind="bodySm">{plan.kit?.orderEdited ? 'Manual order saved' : 'Route applied'}</Txt>
            <Tap disabled={busy} onPress={() => void undo(trip.id)}>
              <Txt kind="labelMd" style={ui.accent}>
                Undo
              </Txt>
            </Tap>
          </View>
        )}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          {days.map((date, index) => (
            <Chip
              key={date}
              active={index === day}
              label={'Day ' + (index + 1) + ' · ' + shortDate(date) + ' · ' + dayContext(plan,index).label}
              onPress={() => setActive(index)}
            />
          ))}
        </ScrollView>
        {summary && !!items.length && (
          <View style={ui.row}>
            <Progress
              label={'Day ' + (day + 1)}
              done={stops.filter((s) => s.item.visited).length}
              total={stops.length}
            />
            <Progress
              label="Trip"
              done={items.filter((i) => i.visited).length}
              total={items.length}
            />
          </View>
        )}
        {summary && stops.some(s=>!s.item.visited) && <ActionButton secondary label="Running late?" icon="schedule" onPress={()=>setLate(true)} />}
        <WeatherCheck plan={plan} day={day} />
        {!!overflow.length && (
          <View
            style={{
              backgroundColor: c.alertTint,
              borderColor: c.alertBorder,
              borderWidth: 1,
              paddingHorizontal: 14,
              borderRadius: 16,
            }}
          >
            <Tap
              style={[ui.between, { paddingVertical: 12 }]}
              accessibilityState={{ expanded }}
              onPress={() => expand(!expanded)}
            >
              <Txt kind="labelMd" style={[ui.flex, ui.accent]}>
                {pluralize(overflow.length, 'place')} outside the schedule
              </Txt>
              <Icon name={expanded ? 'expand_less' : 'expand_more'} color={c.accentText} />
            </Tap>
            {expanded &&
              overflow.map((item) => (
                <View key={item.id} style={[ui.between, ui.line, { paddingVertical: 12 }]}>
                  <View style={ui.flex}>
                    <Txt kind="labelLg">{item.place.name}</Txt>
                    <Txt kind="bodySm">
                      {item.place.durationMin > window.dayEndMin - window.dayStartMin
                        ? 'Visit is longer than a full day at this pace.'
                        : item.place.openingHours?.length
                          ? 'Re-optimize or check opening hours.'
                          : 'Re-optimize to try fitting this visit.'}
                    </Txt>
                  </View>
                  <Tap
                    accessibilityLabel={'Edit length and hours for ' + item.place.name}
                    onPress={() => setEditing(item.id)}
                  >
                    <Txt kind="labelMd" style={ui.accent}>
                      Edit
                    </Txt>
                  </Tap>
                  <RemoveStop item={item} />
                </View>
              ))}
          </View>
        )}
        {stops.length || events.length ? (
          <>
            <View style={ui.between}>
              <Txt kind="titleMd" style={ui.flex}>
                {dayContext(plan,day).city || 'Travel day'} · {dayContext(plan,day).label}
              </Txt>
              <Txt kind="bodySm">
                {pluralize(stops.length, 'stop')} ·{' '}
                {Math.round(stops.reduce((sum, s) => sum + s.travelMin, 0))} min travel
              </Txt>
            </View>
            <TimelineDaySection
              before={showEvents}
              date={days[day]}
              stops={stops}
              edit={setEditing}
              move={setMoving}
            />
            {showEvents(stops.length)}
            <Txt kind="bodySm">
              Sightseeing travel starts at your selected stay or city center. Travel times are
              estimates.
            </Txt>
          </>
        ) : (
          <EmptyState
            icon="calendar_today"
            title="A free day"
            detail="Choose more places to fill out your route."
          >
            <ActionButton label="Back to Places" onPress={places} secondary />
          </EmptyState>
        )}
      </ScrollView>
      {wide && <ScrollView style={{width:'43%',borderLeftWidth:1,borderColor:c.borderSubtle}} contentContainerStyle={{padding:20,gap:12}}>
        <Txt kind="titleMd">Day {day+1} · Route map</Txt>
        <RouteSketch selectedDay={day} onDay={value=>setActive(value<0?0:value)} directions={point=>openLink(directionsLink(point))} />
      </ScrollView>}
      {preview}
      {late&&<RunningLate day={day} close={()=>setLate(false)}/>}
      {moved && <MoveVisit item={moved} close={() => setMoving(undefined)} />}
      {edit && <VisitEditor item={edit} close={() => setEditing(undefined)} />}
    </View>
  );
}
