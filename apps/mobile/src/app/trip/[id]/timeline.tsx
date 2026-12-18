import { router } from 'expo-router';
import { useState } from 'react';
import { VisitEditor } from '@/components/VisitEditor';
import { ScrollView, View } from 'react-native';
import { ActionButton } from '@/components/ActionButton';
import { RemoveStop, TimelineDaySection } from '@/components/TimelineDaySection';
import { usePlan } from '@/components/TripContext';
import { Chip, EmptyState, Icon, Tap, Txt, ui } from '@/components/Wayfinder';
import { dayStops, paceWindows } from '@/store/plan';
import { useTripStore } from '@/store/tripStore';
import { colors as c } from '@/theme/tokens';
import { eachDay, pluralize, shortDate } from '@/utils/dateHelpers';

export default function Timeline() {
  const plan = usePlan();
  const { trip, items, summary } = plan;
  const { optimize, busy } = useTripStore();
  const days = eachDay(trip.startDate, trip.endDate);
  const [active, setActive] = useState(() =>
    Math.min(...items.map((i) => i.dayIndex), days.length)
  );
  const [editing, setEditing] = useState<string>();
  const edit = items.find((item) => item.id === editing);
  const [expanded, expand] = useState(false);
  const day = active >= days.length ? 0 : active;
  const stops = dayStops(plan, day);
  const overflow = items.filter((i) => i.dayIndex >= days.length);
  const places = () => router.navigate({ pathname: '/trip/[id]/places', params: { id: trip.id } });
  const window = paceWindows[trip.pace];
  const run = () => void optimize(trip.id);
  if (!summary)
    return (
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
    );
  return (
    <View style={ui.flex}>
      <ScrollView contentContainerStyle={[ui.content, { paddingTop: 8, gap: 14 }]}>
        <View style={[ui.row, { backgroundColor: c.successTint, borderRadius: 20, padding: 14 }]}>
          <Icon name="route" color={c.success} size={24} />
          <View style={[ui.flex, { gap: 3 }]}>
            <Txt kind="labelLg" style={ui.sage}>
              Route optimized
            </Txt>
            <Txt kind="bodySm" style={ui.sage}>
              Saved {summary.savedMin} min of travel
            </Txt>
          </View>
          <Tap onPress={run} disabled={busy}>
            <Txt kind="labelMd" style={ui.sage}>
              Re-optimize
            </Txt>
          </Tap>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          {days.map((date, index) => (
            <Chip
              key={date}
              active={index === day}
              label={'Day ' + (index + 1) + ' · ' + shortDate(date)}
              onPress={() => setActive(index)}
            />
          ))}
        </ScrollView>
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
                {pluralize(overflow.length, 'place')} couldn’t fit the schedule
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
                          ? 'No free slot within opening hours.'
                          : 'Not enough time for travel and the visit.'}
                    </Txt>
                  </View>
                  <Tap accessibilityLabel={'Edit visit length for ' + item.place.name} onPress={() => setEditing(item.id)}>
                    <Txt kind="labelMd" style={ui.accent}>Edit</Txt>
                  </Tap>
                  <RemoveStop item={item} />
                </View>
              ))}
          </View>
        )}
        {stops.length ? (
          <>
            <View style={ui.between}>
              <Txt kind="titleMd" style={ui.flex}>
                {[...new Set(stops.map((stop) => stop.city))].join(' → ')}
              </Txt>
              <Txt kind="bodySm">
                {pluralize(stops.length, 'stop')} ·{' '}
                {Math.round(stops.reduce((sum, s) => sum + s.travelMin, 0))} min travel
              </Txt>
            </View>
            <TimelineDaySection date={days[day]} stops={stops} edit={setEditing} />
            <Txt kind="bodySm">
              Travel estimates start at the city center. Intercity transfers aren’t included.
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
      {edit && <VisitEditor item={edit} close={() => setEditing(undefined)} />}
    </View>
  );
}
