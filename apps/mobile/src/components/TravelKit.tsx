import { BookingDetails, BookingTray, TravelTime } from './BookingDetails';
import { Distance } from '@/components/Distance';
import { router, useLocalSearchParams } from 'expo-router';
import { cover } from './Photo';
import { GroupPanel } from './GroupPanel';
import { OfflinePack } from './OfflinePack';
import { useState } from 'react';
import { Image, ScrollView, View } from 'react-native';
import { Alert } from '@/services/dialog';
import { randomUUID } from 'expo-crypto';
import { useTripStore } from '@/store/tripStore';
import {
  beginBooking,
  timing,
  blankLeg,
  booking,
  drive,
  modes,
  segmentsFor,
  type Segment,
} from '@/services/journey';
import { directionsLink } from '@/services/itinerary';
import { colors } from '@/theme/tokens';
import { formatDate, formatDuration, pluralize } from '@/utils/dateHelpers';
import { ActionButton } from './ActionButton';
import { MapCredits } from './DiscoveryStatus';
import { Tickets } from './Tickets';
import { NearbyEditor, openLink, TransportEditor } from './TravelEditor';
import { usePlan } from './TripContext';
import { Chip, Field, Icon, IconButton, Tap, Txt, ui } from './Wayfinder';

const card = [ui.card, { paddingHorizontal: 16, paddingTop: 14, gap: 8 }];
type Editor = 'leg' | 'meal' | 'stay';
type Scope = 'transport' | 'stays';
function Journey({ s, show, scope }: { scope?: Scope; s: Segment; show: (kind: Editor) => void }) {
  const { trip, kit } = usePlan();
  const edit = useTripStore((state) => state.editKit);
  const leg = kit?.legs[s.id];
  const stay = kit?.stays[s.to.id];
  const car = leg?.mode === 'own_vehicle' && drive(s, leg);
  const info = leg && timing(s, leg);
  const nights = info?.nights ?? s.to.nights;
  const title = s.from.name + ' → ' + s.to.name;
  function remove(kind: Editor) {
    Alert.alert('Remove this entry?', 'Attached files remain available in the private vault.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () =>
          void edit(trip.id, (k) => {
            const legs = { ...k.legs },
              stays = { ...k.stays };
            if (kind === 'stay') delete stays[s.to.id];
            if (kind === 'leg') delete legs[s.id];
            if (kind === 'meal') legs[s.id] = { ...legs[s.id], meal: undefined };
            return { ...k, legs, stays };
          }),
      },
    ]);
  }
  function entry(kind: Editor, name: string, saved: boolean) {
    return (
      <View style={ui.between}>
        <Tap style={[ui.row, ui.flex]} onPress={() => show(kind)}>
          <Icon
            name={kind === 'stay' ? 'location_on' : kind === 'meal' ? 'restaurant' : 'route'}
            color={colors.accent}
          />
          <Txt kind="titleMd" style={ui.flex}>
            {name}
          </Txt>
          <Icon name={saved ? 'edit' : 'add'} size={18} />
        </Tap>
        {saved && (
          <IconButton name="delete" label={'Remove ' + name} plain onPress={() => remove(kind)} />
        )}
      </View>
    );
  }
  return (
    <View style={{ gap: 12 }}>
      <View style={[ui.card, { height: 130 }]}>
        <Image source={cover(s.to.name)} style={{ width: '100%', height: '100%' }} />
        <View
          style={{
            position: 'absolute',
            left: 14,
            bottom: 12,
            borderRadius: 14,
            backgroundColor: colors.surfaceTranslucent,
            paddingHorizontal: 13,
            paddingVertical: 9,
          }}
        >
          <Txt kind="labelSm">
            Day {s.day + 1} · {formatDate(s.date)}
          </Txt>
          <Txt kind="titleMd">{s.to.name}</Txt>
        </View>
      </View>
      {scope !== 'stays' && (
        <View style={card}>
          {entry('leg', title, !!leg)}
          {leg ? (
            <>
              <Txt kind="labelLg">
                {modes[leg.mode]} {leg.train ?? ''} · {leg.departure}
                {leg.arrival && ' → ' + leg.arrival}
              </Txt>
              {car && (
                <Txt kind="bodySm">
                  <Distance km={car.km} /> · {formatDuration(car.minutes)} · ₹
                  {car.cost.toLocaleString('en-IN')}{' '}
                  {leg.toll == null ? 'before tolls' : 'incl. tolls'}
                </Txt>
              )}
              {!car && <TravelTime s={s} leg={leg} />}
              {car && leg.road && <MapCredits />}
              <ActionButton
                secondary
                label={car ? 'Open driving directions' : 'Check booking options'}
                end="arrow_forward"
                onPress={async () => {
                  if (leg.mode === 'own_vehicle') openLink(booking('road', s, leg));
                  else if (await edit(trip.id, (k) => beginBooking(k, s, 'leg', leg)))
                    openLink(booking(leg.mode, s, leg));
                }}
              />
            </>
          ) : (
            <Txt kind="bodySm">Choose drive, train, flight or bus.</Txt>
          )}
          <Tickets parent={'leg/' + s.id} label={title} />
        </View>
      )}
      {scope !== 'stays' && car && (
        <View style={card}>
          {entry('meal', leg.meal?.name ?? 'Add a meal stop', !!leg.meal)}
          {leg.meal && (
            <>
              <Txt kind="bodySm">
                {leg.meal.type} · {leg.meal.time}
              </Txt>
              {leg.meal.osm && <MapCredits />}
              <ActionButton
                secondary
                label="Directions to meal"
                icon="near_me"
                onPress={() => {
                  const meal = leg.meal!;
                  openLink(
                    meal.location
                      ? directionsLink(meal.location)
                      : booking('food', s, leg, meal.name),
                  );
                }}
              />
            </>
          )}
          <Tickets parent={'meal/' + s.id} label={'Meal · ' + title} />
        </View>
      )}
      {scope !== 'transport' && !nights && (
        <Txt kind="bodySm">
          {info?.nightsInTransit
            ? 'Overnight transit · no hotel night needed.'
            : 'Day visit · no hotel night planned.'}
        </Txt>
      )}
      {scope !== 'transport' && !!nights && (
        <View style={card}>
          {entry('stay', stay?.name ?? 'Stay in ' + s.to.name, !!stay)}
          <Txt kind="bodySm">
            {pluralize(nights, 'night')} · {formatDate(info?.checkIn ?? s.date)} –{' '}
            {formatDate(s.end)}
          </Txt>
          {stay?.osm && <MapCredits />}
          {stay?.location && (
            <Tap style={ui.row} onPress={() => openLink(directionsLink(stay.location!))}>
              <Icon name="near_me" size={18} />
              <Txt kind="labelMd">Directions</Txt>
            </Tap>
          )}
          <ActionButton
            secondary
            label={stay ? 'Check availability' : 'Search Booking.com'}
            end="arrow_forward"
            onPress={async () => {
              const value = leg ?? blankLeg();
              if (await edit(trip.id, (k) => beginBooking(k, s, 'stay', value)))
                openLink(booking('stay', s, value, stay?.name));
            }}
          />
          <Tickets parent={'stay/' + s.to.id} label={'Stay · ' + s.to.name} />
        </View>
      )}
    </View>
  );
}

export function Checklist() {
  const { trip, kit, items } = usePlan();
  const { editKit, setStatus } = useTripStore();
  const [text, setText] = useState('');
  const tasks = kit?.tasks ?? [];
  const done = tasks.filter((t) => t.done).length;
  async function add(titles: string[]) {
    const next = titles.map((title) => ({ id: randomUUID(), title, done: false }));
    if (await editKit(trip.id, (k) => ({ ...k, tasks: [...k.tasks, ...next] }))) setText('');
  }
  return (
    <>
      <View style={ui.between}>
        <Txt kind="headlineMd">Trip checklist</Txt>
        <Txt kind="labelLg" style={ui.sage}>
          {done} of {tasks.length}
        </Txt>
      </View>
      <View style={{ height: 6, borderRadius: 6, backgroundColor: colors.stoneTrack }}>
        <View
          style={{
            height: 6,
            borderRadius: 6,
            backgroundColor: colors.success,
            width: (tasks.length ? (100 * done) / tasks.length : 0) + '%',
          }}
        />
      </View>
      <View style={ui.row}>
        <Field
          value={text}
          maxLength={120}
          accessibilityLabel="New task"
          placeholder="Add a task"
          onChangeText={setText}
          style={ui.flex}
          onSubmitEditing={() => text.trim() && add([text.trim()])}
        />
        <IconButton
          name="add"
          label="Add task"
          disabled={!text.trim()}
          onPress={() => add([text.trim()])}
        />
      </View>
      {!tasks.length && (
        <ActionButton
          label="Add packing essentials"
          secondary
          onPress={() =>
            add([
              'Pack IDs and travel documents',
              'Check tickets and hotel dates',
              'Pack chargers and medicines',
              'Save the offline pack',
            ])
          }
        />
      )}
      {!!tasks.length && (
        <View style={[ui.card, { paddingHorizontal: 14 }]}>
          {tasks.map((t) => (
            <View key={t.id} style={[ui.row, ui.line]}>
              <Tap
                accessibilityRole="checkbox"
                accessibilityState={{ checked: t.done }}
                style={[ui.row, ui.flex, { paddingVertical: 12 }]}
                onPress={() =>
                  editKit(trip.id, (k) => ({
                    ...k,
                    tasks: k.tasks.map((a) => (a.id === t.id ? { ...a, done: !a.done } : a)),
                  }))
                }
              >
                <View
                  style={{
                    width: 23,
                    height: 23,
                    borderWidth: 1,
                    borderColor: t.done ? colors.success : colors.timelineLine,
                    backgroundColor: t.done ? colors.success : colors.surface,
                    borderRadius: 7,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {t.done && <Icon name="check" size={17} color={colors.surface} />}
                </View>
                <Txt
                  style={[
                    ui.flex,
                    t.done && { textDecorationLine: 'line-through', color: colors.onSurfaceMuted },
                  ]}
                >
                  {t.title}
                  {t.deviceOnly ? ' · On device' : ''}
                </Txt>
              </Tap>
              <IconButton
                name="close"
                plain
                label={'Remove ' + t.title}
                onPress={() =>
                  editKit(trip.id, (k) => ({ ...k, tasks: k.tasks.filter((a) => a.id !== t.id) }))
                }
              />
            </View>
          ))}
        </View>
      )}
      <Txt kind="bodySm">
        {items.filter((i) => i.visited).length} of {items.length} places visited · {trip.status}
      </Txt>
      {trip.status === 'draft' && (
        <Txt kind="bodySm">
          Confirm to add preparation tasks based on your travelers, transport and stays. Your
          current tasks will stay here.
        </Txt>
      )}
      {trip.status !== 'completed' && (
        <ActionButton
          icon="check"
          label={
            trip.status === 'draft'
              ? 'Confirm trip'
              : trip.status === 'confirmed'
                ? 'Start trip'
                : 'Finish trip'
          }
          onPress={() =>
            setStatus(
              trip.id,
              trip.status === 'draft'
                ? 'confirmed'
                : trip.status === 'confirmed'
                  ? 'active'
                  : 'completed',
            )
          }
        />
      )}
    </>
  );
}

export function TravelKit({ scope }: { scope?: Scope } = {}) {
  const { trip } = usePlan();
  const { section } = useLocalSearchParams<{ section?: string }>();
  // Route parameters are the source of truth so a deep link from Timeline
  // or Group readiness works even after this tab has already been mounted.
  const active = !scope && section && ['Bookings', 'Checklist', 'Vault', 'Group'].includes(section)
    ? section : 'Bookings';
  const setActive = (next: string) => router.setParams({ section: next });
  const [editor, setEditor] = useState<{ s: Segment; kind: Editor }>();
  const [parent, details] = useState<string>();
  const close = () => setEditor(undefined);
  return (
    <View style={ui.flex}>
      {!scope && (
        <View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 20, gap: 6 }}
          >
            {['Bookings', 'Checklist', 'Vault', 'Group'].map((t) => (
              <Chip key={t} active={active === t} label={t} onPress={() => setActive(t)} />
            ))}
          </ScrollView>
        </View>
      )}
      <ScrollView
        key={active}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[ui.content, { paddingTop: 10 }]}
      >
        {active === 'Bookings' && (
          <>
            <Txt kind="headlineMd">
              {scope === 'transport'
                ? 'Transport'
                : scope === 'stays'
                  ? 'Stays'
                  : 'Journeys & stays'}
            </Txt>
            <BookingTray scope={scope} show={details} />
            {segmentsFor(trip).map((s) => (
              <Journey scope={scope} key={s.id} s={s} show={(kind) => setEditor({ s, kind })} />
            ))}
            <Txt kind="bodySm">
              Booking sites open separately. Confirmations and payments happen there.
            </Txt>
            {!scope && <ActionButton secondary label="Continue to preparation checklist" end="arrow_forward" onPress={() => setActive('Checklist')} />}
          </>
        )}
        {active === 'Checklist' && <Checklist />}
        {active === 'Group' && (
          <GroupPanel openBookings={() => setActive('Bookings')} openChecklist={() => setActive('Checklist')} />
        )}
        {active === 'Vault' && (
          <>
            <Txt kind="headlineMd">Private ticket vault</Txt>
            <Txt kind="bodySm">
              PDF, JPG or PNG · Up to 15 MB each. Copies stay on this device and never appear in
              shared links or trip backups.
            </Txt>
            <View style={card}>
              <Tickets />
            </View>
            <OfflinePack />
          </>
        )}
      </ScrollView>
      {parent && <BookingDetails parent={parent} close={() => details(undefined)} />}
      {editor &&
        (editor.kind === 'leg' ? (
          <TransportEditor s={editor.s} close={close} />
        ) : (
          <NearbyEditor s={editor.s} kind={editor.kind} close={close} />
        ))}
    </View>
  );
}
