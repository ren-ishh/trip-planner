import { useEffect, useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import type { Choice } from '@/services/places';
import { formatDuration } from '@/utils/dateHelpers';
import { searchGooglePlaces, googlePhotoUrl, type GooglePlace } from '@/services/googlePlaces';
import { matchGooglePhoto } from '@/services/placePhotoMatch';
import { ApiRequestError } from '@/services/api';
import { Alert } from '@/services/dialog';
import { ActionButton } from './ActionButton';
import { CorsPhoto } from './CorsPhoto';
import { Photo } from './Photo';
import { Tap, Txt, ui } from './Wayfinder';

function external(url: string) {
  void Linking.openURL(url).catch(() => Alert.alert('Could not open the place', 'Try opening Google Maps in your browser.'));
}
export function PlacePreview({ choice }: { choice: Choice }) {
  const { place, destination } = choice;
  const [google, setGoogle] = useState<GooglePlace>();
  const [state, setState] = useState<'idle' | 'loading' | 'unavailable' | 'failed' | 'ready'>('idle');
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const mapsUrl = 'https://www.google.com/maps/search/?api=1&query=' +
    encodeURIComponent(place.name + ', ' + destination.name);
  async function load() {
    controller.current?.abort();
    const task = new AbortController();
    controller.current = task;
    setState('loading');
    setGoogle(undefined);
    try {
      const response = await searchGooglePlaces((place.name + ' ' + destination.name).slice(0, 160), undefined, task.signal);
      if (task.signal.aborted) return;
      const matched = matchGooglePhoto(response.places, place.name, destination.name);
      if (!matched?.photo) { setState('unavailable'); return; }
      setGoogle(matched);
      setState('ready');
    } catch (error) {
      if (task.signal.aborted) return;
      setState(error instanceof ApiRequestError && error.code === 'GOOGLE_PLACES_DISABLED' ? 'unavailable' : 'failed');
    }
  }
  return (
    <View style={{ gap: 12 }}>
      <View style={[ui.row, { gap: 12 }]}>
        <Photo place={place} city={destination.name} size={104} />
        <View style={[ui.flex, { gap: 4 }]}>
          <Txt kind="labelLg">{destination.name}</Txt>
          <Txt kind="bodySm">{formatDuration(place.durationMin)} estimated visit</Txt>
          <Txt kind="bodySm">{place.rating === null ? 'Rating unavailable' : place.rating.toFixed(1) + ' stars'}</Txt>
        </View>
      </View>
      <ActionButton secondary label="View place & photos in Google Maps" onPress={() => external(google?.googleMapsUri ?? mapsUrl)} />
      {state === 'idle' || state === 'failed' ? (
        <ActionButton secondary label={state === 'failed' ? 'Retry in-app Google photo' : 'Load in-app Google photo'} onPress={load} />
      ) : state === 'loading' ? (
        <Txt kind="bodySm" accessibilityLiveRegion="polite">Looking for an exact Google Maps photo…</Txt>
      ) : state === 'unavailable' ? (
        <Txt kind="bodySm">No verified in-app Google photo is available. Open Google Maps to view the original photos. You can still add this place.</Txt>
      ) : google?.photo ? (
        <View style={{ gap: 6 }}>
          <CorsPhoto uri={googlePhotoUrl(google.photo.ref)} label={'Google Maps photo of ' + place.name}
            width="100%" height={210} fit="contain" onError={() => setState('failed')} />
          <Tap accessibilityRole="link" onPress={() => external(google.photo!.mapsUri)}>
            <Txt kind="labelSm" style={ui.accent}>Google Maps · View original photo</Txt>
          </Tap>
          {google.photo.authors.map((author, index) => (
            <Txt key={author.displayName + index} kind="labelSm" style={ui.accent}
              onPress={author.uri ? () => external(author.uri!) : undefined}>Photo: {author.displayName}</Txt>
          ))}
          {google.attributions.map((source, index) => (
            <Txt key={source.provider + index} kind="labelSm" onPress={source.providerUri ? () => external(source.providerUri!) : undefined}>{source.provider}</Txt>
          ))}
        </View>
      ) : null}
    </View>
  );
}
