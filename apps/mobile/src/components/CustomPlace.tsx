import { useState } from 'react';
import { randomUUID } from 'expo-crypto';
import { View } from 'react-native';
import { useTripStore } from '@/store/tripStore';
import { usePlan } from './TripContext';
import { ActionButton } from './ActionButton';
import { Coordinates, readPoint } from './Pickers';
import { Chip, Field, Sheet, Txt, ui } from './Wayfinder';

export function CustomPlace({
  initial,
  city,
  close,
}: {
  initial: string;
  city?: string;
  close: () => void;
}) {
  const { trip } = usePlan();
  const { select, error, busy } = useTripStore();
  const [name, setName] = useState(initial);
  const [minutes, setMinutes] = useState('60');
  const [destination, setDestination] = useState(
    trip.destinations.find((d) => d.id === city) ?? trip.destinations[0]
  );
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const point = readPoint(lat, lng);
  const badPoint = !!(lat.trim() || lng.trim()) && !point;
  const duration = Number(minutes);
  const invalidTime = !Number.isInteger(duration) || duration < 10 || duration > 1440;
  async function add() {
    const saved = await select(trip.id, destination.id, {
      id: 'custom:' + randomUUID(),
      name: name.trim(),
      durationMin: duration,
      location: point ?? destination.location,
      approximate: !point,
      category: 'Custom',
      photoRef: null,
      source: 'custom',
      rating: null,
      ratingCount: null,
      openingHours: null,
    });
    if (saved) close();
  }
  return (
    <Sheet title="Add custom place" close={close}>
      <Field
        value={name}
        onChangeText={setName}
        maxLength={100}
        accessibilityLabel="Place name"
        placeholder="Place name"
      />
      <View style={ui.wrap}>
        {trip.destinations.map((d) => (
          <Chip
            key={d.id}
            label={d.name}
            active={d.id === destination.id}
            onPress={() => setDestination(d)}
          />
        ))}
      </View>
      <Txt kind="labelLg">Visit length in minutes</Txt>
      <Field
        value={minutes}
        onChangeText={setMinutes}
        keyboardType="number-pad"
        maxLength={4}
        accessibilityLabel="Minutes"
      />
      {invalidTime && <Txt style={ui.accent}>Choose between 10 and 1,440 minutes.</Txt>}
      <Txt kind="labelLg">Coordinates · optional</Txt>
      <Coordinates {...{ lat, lng, setLat, setLng }} />
      <Txt kind="bodySm" style={badPoint && ui.accent}>
        {badPoint
          ? 'Enter a valid latitude and longitude, or clear both.'
          : 'Without coordinates, routes use the center of ' + destination.name + ' for this stop.'}
      </Txt>
      {error && <Txt style={ui.accent}>{error}</Txt>}
      <ActionButton
        label="Add to trip"
        icon="add"
        loading={busy}
        disabled={!name.trim() || invalidTime || badPoint}
        onPress={add}
      />
    </Sheet>
  );
}
