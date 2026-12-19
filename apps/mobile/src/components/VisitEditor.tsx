import { fmtMin, toMin } from '@trip/optimizer';
import { addDays, dayCount, shortDate } from '@/utils/dateHelpers';
import { usePlan } from './TripContext';
import { HHMM } from '@trip/shared';
import { useState } from 'react';
import { View } from 'react-native';
import type { Item } from '@/store/plan';
import { useTripStore } from '@/store/tripStore';
import { ActionButton } from './ActionButton';
import { Chip, Field, Sheet, Txt, ui } from './Wayfinder';

const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function VisitEditor({ item, close }: { item: Item; close: () => void }) {
  const saved = item.place.openingHours;
  const { trip, kit } = usePlan();
  const pin = kit?.pins?.[item.id];
  const [note, setNote] = useState(kit?.notes?.[item.id] ?? '');
  const date =
    item.dayIndex < dayCount(trip.startDate, trip.endDate)
      ? addDays(trip.startDate, item.dayIndex)
      : undefined;
  const [entry, setEntry] = useState(pin ? fmtMin(pin.start) : '');
  const entryValid = !entry || HHMM.safeParse(entry).success;
  const [text, setText] = useState(String(item.place.durationMin));
  const [mode, setMode] = useState<'keep' | 'replace' | 'clear'>('keep');
  const [open, setOpen] = useState(saved?.[0]?.open ?? '');
  const [end, setEnd] = useState(saved?.[0]?.close ?? '');
  const [days, setDays] = useState(() =>
    weekdays.map((_, i) => !saved?.length || saved.some((p) => p.day === i)),
  );
  const { setVisitLength, busy, error } = useTripStore();
  const minutes = Number(text);
  const valid = Number.isInteger(minutes) && minutes >= 10 && minutes <= 1440;
  const hoursValid =
    days.some(Boolean) && HHMM.safeParse(open).success && HHMM.safeParse(end).success;
  const ranges = new Map<string, string[]>();
  for (const period of saved ?? []) {
    const time = period.open === period.close ? '24 hours' : period.open + '–' + period.close;
    ranges.set(time, [...(ranges.get(time) ?? []), weekdays[period.day]]);
  }
  async function save() {
    const hours =
      mode === 'keep'
        ? undefined
        : mode === 'clear'
          ? null
          : days.flatMap((active, day) => (active ? [{ day, open, close: end }] : []));
    const change =
      !date || (!entry && !pin) || (pin && entry === fmtMin(pin.start))
        ? undefined
        : entry
          ? { date, start: toMin(entry) }
          : null;
    if (await setVisitLength(item.tripId, item.id, minutes, hours, change, note)) close();
  }
  return (
    <Sheet title={item.place.name} close={close}>
      <Txt kind="labelLg">Visit length in minutes</Txt>
      <Field
        value={text}
        onChangeText={setText}
        keyboardType="number-pad"
        maxLength={4}
        accessibilityLabel="Visit length"
        selectTextOnFocus
      />
      {!valid && <Txt style={ui.accent}>Choose between 10 and 1,440 minutes.</Txt>}
      {date && (
        <>
          <Txt kind="labelLg">Timed entry · {shortDate(date)}</Txt>
          <Field
            accessibilityLabel="Pinned start time"
            value={entry}
            onChangeText={setEntry}
            maxLength={5}
            placeholder="Flexible"
          />
          <Txt kind="bodySm" style={!entryValid && ui.accent}>
            Enter a time like 14:30 to pin this visit. Clear it to allow changes.
          </Txt>
        </>
      )}
      <Txt kind="labelLg">Private note</Txt>
      <Field
        accessibilityLabel="Private visit note"
        multiline
        maxLength={600}
        placeholder="Meeting point, entrance or reminder"
        value={note}
        onChangeText={setNote}
      />
      <Txt kind="bodySm">Saved on this device and in your offline PDF.</Txt>
      <Txt kind="labelLg">Opening hours</Txt>
      {mode === 'keep' &&
        (ranges.size ? (
          [...ranges].map(([time, names]) => (
            <Txt key={time} kind="bodySm">
              {names.length === 7 ? 'Daily' : names.join(', ')} · {time}
            </Txt>
          ))
        ) : (
          <Txt kind="bodySm">Hours unknown. Check with the venue before visiting.</Txt>
        ))}
      <View style={ui.wrap}>
        <Chip active={mode === 'keep'} label="Keep" onPress={() => setMode('keep')} />
        <Chip active={mode === 'replace'} label="Set hours" onPress={() => setMode('replace')} />
        {!!saved?.length && (
          <Chip active={mode === 'clear'} label="Clear" onPress={() => setMode('clear')} />
        )}
      </View>
      {mode === 'replace' && (
        <>
          <Txt kind="bodySm">
            Choose open days and one time range. This replaces saved hours for this visit.
          </Txt>
          <View style={ui.wrap}>
            {weekdays.map((name, i) => (
              <Chip
                key={name}
                label={name}
                active={days[i]}
                onPress={() => setDays(days.map((on, day) => (day === i ? !on : on)))}
              />
            ))}
          </View>
          <View style={ui.row}>
            <View style={ui.flex}>
              <Txt kind="labelSm">Opens</Txt>
              <Field
                accessibilityLabel="Opens"
                placeholder="09:00"
                value={open}
                maxLength={5}
                onChangeText={setOpen}
              />
            </View>
            <View style={ui.flex}>
              <Txt kind="labelSm">Closes</Txt>
              <Field
                accessibilityLabel="Closes"
                placeholder="17:00"
                value={end}
                maxLength={5}
                onChangeText={setEnd}
              />
            </View>
          </View>
          <Txt kind="bodySm" style={!hoursValid && ui.accent}>
            {!hoursValid
              ? 'Select at least one day and use 24-hour times such as 09:00.'
              : open === end
                ? 'Open 24 hours on selected days.'
                : end < open
                  ? 'Closes the following day.'
                  : 'Times are local to this place.'}
          </Txt>
        </>
      )}
      <Txt kind="bodySm">The schedule will update. Stops may move to another day.</Txt>
      {error && <Txt style={ui.accent}>{error}</Txt>}
      <ActionButton
        label="Update itinerary"
        disabled={!entryValid || !valid || (mode === 'replace' && !hoursValid)}
        loading={busy}
        onPress={save}
      />
    </Sheet>
  );
}
