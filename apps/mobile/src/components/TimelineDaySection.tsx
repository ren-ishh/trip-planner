import { distanceLabel, usePreferences } from '@/services/preferences';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Alert } from '@/services/dialog';
import { directionsLink } from '@/services/itinerary';
import { openLink } from './TravelEditor';
import { checkOpening, fmtMin } from '@trip/optimizer';
import { dayStops, type Item } from '@/store/plan';
import { useTripStore } from '@/store/tripStore';
import { colors as c } from '@/theme/tokens';
import { formatDuration, weekdayIndex } from '@/utils/dateHelpers';
import { usePlan } from './TripContext';
import { Icon, Tap, Txt, ui } from './Wayfinder';
import { Photo } from './Photo';

export function RemoveStop({ item }: { item: Item }) {
  const select = useTripStore((s) => s.select);
  return (
    <Tap
      accessibilityLabel={'Remove ' + item.place.name}
      onPress={() =>
        Alert.alert(
          'Remove ' + item.place.name + '?',
          'The rest of the route will be recalculated.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Remove',
              style: 'destructive',
              onPress: () => void select(item.tripId, item.destinationId, item.place),
            },
          ],
        )
      }
    >
      <Txt kind="labelSm">Remove</Txt>
    </Tap>
  );
}
export function TimelineDaySection({
  stops,
  date,
  edit,
  move,
  before,
}: {
  before?: (index: number) => ReactNode;
  stops: ReturnType<typeof dayStops>;
  date: string;
  edit: (id: string) => void;
  move?: (id: string) => void;
}) {
  const { trip, kit } = usePlan();
  const editKit = useTripStore((s) => s.editKit);
  const unit = usePreferences((s) => s.unit);
  const toggle = useTripStore((s) => s.toggle);
  return (
    <View>
      {stops.map(({ item, startMin, endMin, km, travelMin, city, waitMin }, index) => {
        const { place, visited } = item;
        const pin = kit?.pins?.[item.id];
        const togglePin = () =>
          editKit(trip.id, (current) => {
            const pins = { ...current.pins };
            if (pin) delete pins[item.id];
            else pins[item.id] = { date, start: startMin };
            return { ...current, pins };
          });
        const fits =
          checkOpening(place.openingHours, weekdayIndex(date), startMin, place.durationMin) ===
          'ok';
        const newCity = index > 0 && stops[index - 1].city !== city;
        const estimate = place.source === 'custom' && place.approximate;
        return (
          <View key={item.id}>
            {before?.(index)}
            <View style={styles.row}>
              <View style={styles.rail}>
                {index > 0 && <View style={[styles.line, { height: 44 }]} />}
                <Txt kind="labelMd">{fmtMin(startMin)}</Txt>
                {index < stops.length - 1 && <View style={[styles.line, ui.flex]} />}
              </View>
              <View style={ui.flex}>
                {index > 0 && (
                  <View style={[ui.row, { minHeight: 52 }]}>
                    <Icon
                      name={newCity ? 'location_on' : 'directions_car'}
                      size={17}
                      color={c.onSurfaceMuted}
                    />
                    <Txt kind="bodySm" style={ui.flex}>
                      {newCity
                        ? city + ' · Transfer time excluded'
                        : Math.round(travelMin) +
                          ' min · ' +
                          distanceLabel(km, unit) +
                          (waitMin >= 1 ? ' · Wait ' + Math.round(waitMin) + ' min' : '')}
                    </Txt>
                  </View>
                )}
                <View style={[ui.card, { padding: 13, paddingBottom: 0 }]}>
                  <View style={ui.row}>
                    <Photo place={place} city={city} size={52} />
                    <View style={[ui.flex, { gap: 4 }]}>
                      <Txt kind="labelLg" style={visited && ui.muted}>
                        {place.name}
                      </Txt>
                      <Txt kind="labelSm">
                        {fmtMin(startMin)} – {fmtMin(endMin)}
                      </Txt>
                      <Txt kind="labelSm">{formatDuration(place.durationMin)}</Txt>
                    </View>
                  </View>
                  <Txt
                    kind="labelSm"
                    style={[
                      { marginTop: 10 },
                      place.openingHours?.length ? (fits ? ui.sage : ui.accent) : ui.muted,
                    ]}
                  >
                    {place.openingHours?.length
                      ? fits
                        ? 'Open · Fits window'
                        : 'Check hours'
                      : 'Hours unknown'}
                    {estimate
                      ? ' · City center estimate'
                      : place.source === 'fixture'
                        ? ' · Sample data'
                        : ''}
                  </Txt>
                  {!!kit?.notes?.[item.id] && (
                    <Txt kind="bodySm" style={{ marginTop: 8 }}>
                      {kit.notes[item.id]}
                    </Txt>
                  )}
                  <Tap
                    onPress={() => void togglePin()}
                    accessibilityLabel={
                      (pin ? 'Unpin ' : 'Pin ') + place.name + ' at ' + fmtMin(startMin)
                    }
                  >
                    <Txt kind="labelMd" style={pin ? ui.sage : ui.accent}>
                      {pin ? 'Pinned · Unpin' : 'Pin at ' + fmtMin(startMin)}
                    </Txt>
                  </Tap>
                  <View style={[ui.wrap, ui.line, { alignItems: 'center' }]}>
                    {!estimate && <Tap accessibilityLabel={'Directions to ' + place.name} onPress={() => openLink(directionsLink(place.location))}>
                      <Txt kind="labelMd" style={ui.accent}>Directions ↗</Txt>
                    </Tap>}
                    {!pin && !visited && move && <Tap accessibilityLabel={'Move ' + place.name} onPress={() => move(item.id)}>
                      <Txt kind="labelMd" style={ui.accent}>Move</Txt>
                    </Tap>}
                  </View>
                  <View style={[ui.between, ui.line]}>
                    <Tap
                      accessibilityRole="checkbox"
                      accessibilityLabel={'Visited ' + place.name}
                      accessibilityState={{ checked: visited }}
                      style={ui.row}
                      onPress={() => void toggle(trip.id, item.id)}
                    >
                      <View style={[styles.check, visited && styles.done]}>
                        {visited && <Icon name="check" color={c.surface} size={16} />}
                      </View>
                      <Txt kind="labelMd" style={visited && ui.sage}>
                        {visited ? 'Done' : 'Visited'}
                      </Txt>
                    </Tap>
                    <Tap
                      accessibilityLabel={'Edit length and hours for ' + place.name}
                      onPress={() => edit(item.id)}
                    >
                      <Txt kind="labelMd" style={ui.accent}>
                        Edit
                      </Txt>
                    </Tap>
                    <RemoveStop item={item} />
                  </View>
                </View>
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  rail: { width: 48, alignItems: 'center', paddingTop: 14, gap: 8 },
  line: { width: 1, backgroundColor: c.timelineLine, marginBottom: -1 },
  check: {
    width: 22,
    height: 22,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  done: { backgroundColor: c.success, borderColor: c.success },
});
