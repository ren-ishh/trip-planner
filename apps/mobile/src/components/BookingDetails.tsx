import { useState } from 'react';
import { View } from 'react-native';
import { Alert } from '@/services/dialog';
import { HHMM } from '@trip/shared';
import { blankLeg, clock, minute, travelSegments, timing, journeyOptions, type JourneyOptions, type Leg, type Segment } from '@/services/journey';
import { useTripStore } from '@/store/tripStore';
import { formatDuration, shortDate } from '@/utils/dateHelpers';
import { ActionButton } from './ActionButton';
import { Tickets } from './Tickets';
import { usePlan } from './TripContext';
import { Field, Icon, Sheet, Tap, Txt, ui } from './Wayfinder';

export function TravelTime({ s, leg, options }: { s: Segment; leg: Leg; options?: JourneyOptions }) {
  const info = timing(s, leg,options);
  const door = info.firstMileMin != null && info.lastMileMin != null;
  return (
    <View style={{ gap: 4 }}>
      {!!info.before && <Txt kind="labelMd" style={ui.sage}>
        {door ? 'Leave your start by' : 'Be at boarding point by'} {clock(door ? info.leave : minute(leg.departure)-info.before)}{(door?info.leave:minute(leg.departure)-info.before)<0?' (previous day)':''}
      </Txt>}
      {info.total === null || info.ready === null ? (
        <Txt kind="bodySm">Arrival unknown. Add the time on your ticket to reserve travel time.</Txt>
      ) : (
        <>
          <Txt kind="labelMd" style={ui.sage}>{door ? "Door-to-door estimate" : "Estimated journey + buffers"} · {formatDuration(info.total)}</Txt>
          {!!info.before && (
            <Txt kind="bodySm">
              Includes {info.before} min before departure and {info.after} min after arrival. Ready by{' '}
              {clock(info.ready)}{info.ready >= 1440 ? ' (+' + Math.floor(info.ready / 1440) + ' day)' : ''}.
              {door ? 'Includes '+info.firstMileMin+' min to boarding and '+info.lastMileMin+' min after arrival.' : 'Unknown first/last-mile time is not included.'}
            </Txt>
          )}
        </>
      )}
      {!!info.nightsInTransit && (
        <Txt kind="bodySm" style={ui.accent}>
          Overnight travel · {info.nights} hotel nights left. Check luggage storage before check-in.
        </Txt>
      )}
    </View>
  );
}

export function BookingTray({
  show,
  scope,
}: {
  show: (parent: string) => void;
  scope?: 'transport' | 'stays';
}) {
  const { kit } = usePlan();
  const rows = Object.entries(kit?.bookings ?? {}).filter(
    ([key]) => !scope || key.startsWith(scope === 'stays' ? 'stay/' : 'leg/'),
  );
  if (!rows.length) return null;
  const pending = rows.filter(([, r]) => r.state === 'pending').length;
  return (
    <View style={[ui.card, { paddingHorizontal: 16, paddingTop: 14, gap: 6 }]}>
      <Txt kind="titleMd">{pending ? 'Pending bookings · ' + pending : 'Booking details'}</Txt>
      <Txt kind="bodySm">Record confirmations here after booking on another site.</Txt>
      {rows
        .sort(([, a], [, b]) => b.state.localeCompare(a.state))
        .map(([key, r]) => (
          <Tap
            style={[ui.line, ui.row, { paddingVertical: 12 }]}
            key={key}
            onPress={() => show(key)}
          >
            <View style={[ui.flex, { gap: 4 }]}>
              <Txt kind="labelLg">{r.label}</Txt>
              <Txt kind="bodySm" style={r.state === 'pending' ? ui.accent : ui.sage}>
                {shortDate(r.date)} · {r.state === 'pending' ? 'Add confirmation' : 'Booked'}
              </Txt>
            </View>
            <Icon name="chevron_right" />
          </Tap>
        ))}
    </View>
  );
}

export function BookingDetails({ parent, close }: { parent: string; close: () => void }) {
  const { trip, kit } = usePlan();
  const { editKit, busy, error } = useTripStore();
  const record = kit?.bookings?.[parent];
  const transport = parent.startsWith('leg/');
  const s = travelSegments(trip,kit).find(
    (s) => parent === (transport ? 'leg/' + s.id : 'stay/' + s.to.id),
  );
  const leg = s && kit?.legs[s.id];
  const [reference, setReference] = useState(record?.reference ?? '');
  const [arrival, setArrival] = useState(leg?.arrival ?? '');
  const [departure, setDeparture] = useState(leg?.departure ?? '');
  if (!record) return null;
  const stale =
    !s ||
    (transport
      ? !leg || leg.mode !== record.mode || record.date !== s.date
      : record.date !== timing(s, leg ?? blankLeg(),journeyOptions(kit,s,leg??blankLeg())).checkIn);
  const valid =
    !stale &&
    (!transport || (HHMM.safeParse(arrival).success && HHMM.safeParse(departure).success &&
       !!(s && leg && timing(s,{ ...leg, arrival, departure },journeyOptions(kit,s,leg)).arrival!==null)));
  async function save() {
    if (!valid || !s || !record) return;
    if (
      await editKit(trip.id, (k) => ({
        ...k,
        bookings: {
          ...k.bookings,
          [parent]: { ...record, state: 'booked', reference: reference.trim() },
        },
        legs: transport ? { ...k.legs, [s.id]: { ...k.legs[s.id], departure, arrival } } : k.legs,
      }))
    )
      close();
  }
  function forget() {
    Alert.alert(
      'Remove booking record?',
      'This removes the local reference. Tickets stay in the vault. It does not cancel a reservation.',
      [
        { text: 'Keep', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            if (
              await editKit(trip.id, (k) => {
                const bookings = { ...k.bookings };
                delete bookings[parent];
                return { ...k, bookings };
              })
            )
              close();
          },
        },
      ],
    );
  }
  return (
    <Sheet title={record.label} close={close}>
      <Txt kind="bodySm">
        {shortDate(record.date)} · Only record a booking you made with the provider. References and
        tickets stay on this device.
      </Txt>
      {stale ? (
        <Txt style={ui.accent}>
          The route or date has changed. Remove this record to start a new booking.
        </Txt>
      ) : (
        transport && (
          <>
            <Txt kind="labelLg">Ticket times · 24-hour clock</Txt>
            <View style={ui.row}>
              <View style={ui.flex}>
                <Txt kind="labelSm">Departure</Txt>
                <Field
                  accessibilityLabel="Ticket departure"
                  value={departure}
                  maxLength={5}
                  onChangeText={setDeparture}
                  placeholder="20:00"
                />
              </View>
              <View style={ui.flex}>
                <Txt kind="labelSm">Arrival</Txt>
                <Field
                  accessibilityLabel="Ticket arrival"
                  value={arrival}
                  maxLength={5}
                  onChangeText={setArrival}
                  placeholder="06:30"
                />
              </View>
            </View>
            {valid && leg && s && <TravelTime s={s} leg={{ ...leg, departure, arrival }} options={journeyOptions(kit,s,leg)} />}
            <Txt kind="bodySm">
              An earlier arrival means the next day. Saving adjusts sightseeing around this journey.
            </Txt>
          </>
        )
      )}
      <Txt kind="labelLg">Private booking reference</Txt>
      <Field
        accessibilityLabel="Private booking reference"
        autoCorrect={false}
        placeholder="Optional"
        maxLength={100}
        value={reference}
        editable={!stale}
        onChangeText={setReference}
      />
      <Tickets parent={parent} label={record.label} applyScan={stale?undefined:fields=>{if(fields.reference)setReference(fields.reference);if(transport&&fields.departure)setDeparture(fields.departure);if(transport&&fields.arrival)setArrival(fields.arrival);}} />
      {error && <Txt style={ui.accent}>{error}</Txt>}
      <ActionButton
        label={record.state === 'pending' ? 'Mark as booked' : 'Save details'}
        loading={busy}
        disabled={!valid}
        onPress={save}
      />
      <Tap onPress={forget}>
        <Txt style={ui.accent}>Remove booking record</Txt>
      </Tap>
    </Sheet>
  );
}
