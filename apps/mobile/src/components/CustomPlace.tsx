import { socialLink } from '@/services/smartTrip';
import { apiGet } from '@/services/api';
import { z } from 'zod';
import { mapsPin } from '@/services/mapsLink';
import { resolveMapsPin, shortMapsLink } from '@/services/resolveMapsLink';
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
  added,
}: {
  initial: string;
  city?: string;
  close: () => void;
  added?: () => void;
}) {
  const { trip } = usePlan();
  const { select, error, busy } = useTripStore();
  const social = socialLink(initial);
  const shortLink = shortMapsLink(initial);
  const link = /^https?:/i.test(initial.trim()) || !!shortLink;
  const pin = link ? mapsPin(initial) : null;
  const [resolved, setResolved] = useState(!!pin);
  const [resolving, setResolving] = useState(false);
  const [linkError, setLinkError] = useState('');
  const [name, setName] = useState(link ? (pin?.name ?? '') : initial);
  const [minutes, setMinutes] = useState('60');
  const [destination, setDestination] = useState(
    trip.destinations.find((d) => d.id === city) ?? trip.destinations[0],
  );
  const [lat, setLat] = useState(pin?.lat.toString() ?? '');
  const [lng, setLng] = useState(pin?.lng.toString() ?? '');
  const point = readPoint(lat, lng);
  const badPoint = !!(lat.trim() || lng.trim()) && !point;
  const duration = Number(minutes);
  const invalidTime = !Number.isInteger(duration) || duration < 10 || duration > 1440;
  async function expandLink() {
    if(resolving)return;
    setResolving(true);setLinkError('');
    try{const p=await resolveMapsPin(initial);setName(p.name);setLat(String(p.lat));setLng(String(p.lng));setResolved(true);}
    catch(e){setLinkError(e instanceof Error?e.message:'Could not expand link.');}
    finally{setResolving(false);}
  }
  async function extractTitle(){
    if(social?.kind!=='youtube'||resolving)return;
    setResolving(true);setLinkError('');
    try{const result=await apiGet('/smart/video-title',z.object({title:z.string().max(500)}),{id:social.id});setName(result.title.slice(0,100));}
    catch{setLinkError('Video title unavailable. Enter the place name manually.');}
    finally{setResolving(false);}
  }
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
    if (saved) {
      close();
      added?.();
    }
  }
  return (
    <Sheet title="Add custom place" close={close}>
      {social ? <Txt kind="bodySm">Social post inspiration only. Confirm the actual place name and exact coordinates; a video title does not identify a location.</Txt> : link && (
        <Txt kind="bodySm" style={resolved ? ui.sage : ui.accent}>
          {resolved
            ? 'Google Maps pin found. Check the name and destination before adding.'
            : 'No pin found yet. Expand your short link, or enter the exact coordinates.'}
        </Txt>
      )}
      {social?.kind==='youtube'&&<ActionButton secondary label="Use public video title" loading={resolving} onPress={()=>void extractTitle()}/>}
      {social?.kind==='instagram'&&<Txt kind="bodySm">Instagram metadata requires provider access. Enter the place name and coordinates from the post.</Txt>}
      {!!shortLink && !resolved && <ActionButton secondary label="Expand Google Maps link" loading={resolving} onPress={()=>void expandLink()} />}
      {!!linkError && <Txt kind="bodySm" style={ui.accent}>{linkError}</Txt>}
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
        disabled={!name.trim() || (link && !point) || invalidTime || badPoint}
        onPress={add}
      />
    </Sheet>
  );
}
