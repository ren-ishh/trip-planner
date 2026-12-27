import { resolveMapsPin, shortMapsLink } from '@/services/resolveMapsLink';
import { apiGet } from '@/services/api';
import { haversineKm } from '@trip/optimizer';
import { isTransportPoint } from '@/services/transportPoints';
import { z } from 'zod';
import { MapCredits } from './DiscoveryStatus';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { LatLng } from '@trip/shared';
import { matchCities, type City } from '@/services/guide';
import { mapsPin } from '@/services/mapsLink';
import { addDays, formatDateWithYear, parseDateStr, toDateStr } from '@/utils/dateHelpers';
import { colors as c } from '@/theme/tokens';
import { ActionButton } from './ActionButton';
import { UniversalSearchBar } from './UniversalSearchBar';
import { Field, Icon, IconButton, Sheet, Tap, Txt, ui } from './Wayfinder';

export function readPoint(lat: string, lng: string) {
  if (!lat.trim() || !lng.trim()) return null;
  const result = LatLng.safeParse({
    lat: Number(lat.replace(',', '.')),
    lng: Number(lng.replace(',', '.')),
  });
  return result.success ? result.data : null;
}
export function Coordinates({
  lat,
  lng,
  setLat,
  setLng,
}: {
  lat: string;
  lng: string;
  setLat: (v: string) => void;
  setLng: (v: string) => void;
}) {
  return (
    <View style={ui.row}>
      <Field
        style={ui.flex}
        accessibilityLabel="Latitude"
        placeholder="Latitude"
        keyboardType="numbers-and-punctuation"
        value={lat}
        onChangeText={setLat}
      />
      <Field
        style={ui.flex}
        accessibilityLabel="Longitude"
        placeholder="Longitude"
        keyboardType="numbers-and-punctuation"
        value={lng}
        onChangeText={setLng}
      />
    </View>
  );
}
const cityResults = z.object({
  cities: z
    .array(
      z.object({
        name: z.string().min(1).max(100),
        region: z.string(),
        location: LatLng,
        source: z.literal('osm'),
      })
    )
    .max(8),
});

export function CityPicker({
  label,
  close,
  pick,
  initialQuery = "",
  pointSearch = false,
  pointMode,
  near,
}: {
  label: string;
  close: () => void;
  pick: (city: City) => void;
  initialQuery?: string;
  pointSearch?: boolean;
  pointMode?: "train" | "bus" | "flight";
  near?: LatLng;
}) {
  const [query, setQuery] = useState(initialQuery.slice(0, 100));
  const [manual, setManual] = useState(false);
  const [manualName, setManualName] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [pinLabel, setPinLabel] = useState<string>();
  const [retry, setRetry] = useState(0);
  const point = readPoint(lat, lng);
  const key = query.trim();
  const isLink = /^(?:[a-z][a-z0-9+.-]*:\/\/|www\.|maps\.app\.goo\.gl|goo\.gl)/i.test(key);
  const [expanded,setExpanded] = useState<{ key: string; pin: NonNullable<ReturnType<typeof mapsPin>> }>();
  const [resolving,setResolving] = useState(false);
  const [linkError,setLinkError] = useState('');
  const pin = isLink ? mapsPin(key) ?? (expanded?.key === key ? expanded.pin : null) : null;
  const shortLink = shortMapsLink(key);
  async function expandLink(){
    if(resolving)return;
    setResolving(true);setLinkError('');
    try{const found=await resolveMapsPin(key);setExpanded({key,pin:found});}
    catch(e){setLinkError(e instanceof Error?e.message:'Could not expand link.');}
    finally{setResolving(false);}
  }
  const matches = isLink || pointSearch ? [] : matchCities(key);
  const lookupReady = !manual && !isLink && key.length >= 3 && key.length <= 100;
  const [found, setFound] = useState<{
    key: string;
    results: z.infer<typeof cityResults>['cities'];
    failed: boolean;
  }>();
  const current = found?.key === key ? found : undefined;
  const mapped = current?.results.filter((item) => !pointMode || isTransportPoint(item.name, pointMode)) ?? [];

  useEffect(() => {
    if (!lookupReady) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await apiGet('/cities', cityResults, { q: key }, { signal: controller.signal });
        if (!controller.signal.aborted) setFound({ key, results: data.cities, failed: false });
      } catch {
        if (!controller.signal.aborted) setFound({ key, results: [], failed: true });
      }
    }, 800);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, lookupReady, retry]);

  const name = pinLabel ?? pin?.name ?? '';
  return (
    <Sheet title={label} close={close} fullHeight>
      {manual ? (
        <>
          <Txt kind="labelLg">Use your own coordinates</Txt>
          <Txt kind="bodySm">
            Enter any place name and its exact latitude and longitude.
          </Txt>
          <Field
            accessibilityLabel="Location name"
            placeholder="e.g. University main gate"
            value={manualName}
            onChangeText={setManualName}
            maxLength={100}
          />
          <Coordinates {...{ lat, lng, setLat, setLng }} />
          <ActionButton
            label="Use this location"
            disabled={!point || !manualName.trim()}
            onPress={() => point && pick({ name: manualName.trim(), location: point })}
          />
          <Tap onPress={() => setManual(false)}>
            <Txt>Back to location search</Txt>
          </Tap>
        </>
      ) : (
        <>
          <UniversalSearchBar
            placeholder={pointSearch ? "Search station or terminal" : "Search any place, village, school…"}
            value={query}
            onChangeText={(value) => {
              setQuery(value);
              setPinLabel(undefined);
              setExpanded(undefined);setLinkError('');
              if (value.trim() !== key) setFound(undefined);
            }}
            autoFocus={Platform.OS !== 'web' && !initialQuery}
            maxLength={2000}
          />
          {pin ? (
            <>
              <Txt kind="labelLg">Google Maps pin</Txt>
              <Txt kind="bodySm">
                Check the coordinates before using this pin. No online lookup is needed.
              </Txt>
              <Txt kind="bodySm">{pin.lat}, {pin.lng}</Txt>
              <Field
                accessibilityLabel="Location name"
                placeholder="Name this location"
                value={name}
                onChangeText={setPinLabel}
                maxLength={100}
              />
              <ActionButton
                label="Use this map pin"
                disabled={!name.trim()}
                onPress={() => pick({ name: name.trim(), location: { lat: pin.lat, lng: pin.lng } })}
              />
            </>
          ) : isLink ? (
            <>
              <Txt kind="bodySm">Paste a full Google Maps pin or expand a supported short link. Camera centers alone do not identify a location.</Txt>
              {shortLink && <ActionButton secondary label="Expand Google Maps link" loading={resolving} onPress={()=>void expandLink()} />}
              {!!linkError && <Txt kind="bodySm" style={ui.accent}>{linkError}</Txt>}
            </>
          ) : lookupReady ? (
            current ? (
              mapped.length ? (
                <>
                  <Txt kind="labelLg">{pointSearch ? "Mapped stop candidates" : "Online locations"}</Txt>
                  {pointSearch && <Txt kind="bodySm">Check the exact boarding point on your ticket. Mapped places do not prove service availability.</Txt>}
                  <MapCredits />
                  {mapped.map((city) => (
                    <Tap
                      key={JSON.stringify([city.name, city.location])}
                      onPress={() => pick({ name: city.name, location: city.location, region: city.region })}
                      style={[ui.line, { gap: 3, paddingVertical: 10 }]}
                    >
                      <Txt kind="labelLg">{city.name}</Txt>
                      <Txt kind="bodySm">{city.region || `${city.location.lat}, ${city.location.lng}`}</Txt>
                      {near && <Txt kind="labelSm">{Math.round(haversineKm(near, city.location) * 10) / 10} km straight line from trip point</Txt>}
                    </Tap>
                  ))}
                </>
              ) : (
                <>
                  <Txt kind="bodySm">
                    {current.failed
                      ? 'Online location search is unavailable. Try again or use coordinates.'
                      : 'No online matches. Add a town or district to your search, or use coordinates.'}
                  </Txt>
                  {current.failed && (
                    <ActionButton
                      secondary
                      label="Try again"
                      onPress={() => { setFound(undefined); setRetry((value) => value + 1); }}
                    />
                  )}
                </>
              )
            ) : (
              <Txt kind="bodySm" accessibilityLiveRegion="polite">Searching worldwide…</Txt>
            )
          ) : (
            <Txt kind="bodySm">
              {key.length > 100
                ? 'Use a place name up to 100 characters, or paste a full map pin.'
                : pointSearch ? 'Search the exact station or terminal name and town, or paste a map pin.' : 'Search for villages, addresses, schools and other mapped places, or paste a map pin.'}
            </Txt>
          )}
          <Tap
            style={[ui.row, { justifyContent: 'flex-start' }]}
            onPress={() => {
              setManualName(pin ? name : isLink ? '' : key.slice(0, 100));
              setLat(pin ? String(pin.lat) : '');
              setLng(pin ? String(pin.lng) : '');
              setManual(true);
            }}
          >
            <Icon name="add" color={c.accentText} />
            <Txt kind="labelLg" style={ui.accent}>Add a location by coordinates</Txt>
          </Tap>
          {!!matches.length && <Txt kind="bodySm">{key ? 'Offline city matches' : 'Popular cities'}</Txt>}
          {matches.map((city) => (
            <Tap
              key={city.name}
              onPress={() => pick(city)}
              style={[ui.line, ui.row, { justifyContent: 'flex-start' }]}
            >
              <Icon name="location_on" color={c.onSurfaceMuted} size={19} />
              <Txt kind="bodyLg">{city.name}</Txt>
            </Tap>
          ))}
        </>
      )}
    </Sheet>
  );
}

export function Calendar({
  value,
  minimum,
  title,
  close,
  pick,
}: {
  value: string;
  minimum?: string;
  title: string;
  close: () => void;
  pick: (date: string) => void;
}) {
  const [month, setMonth] = useState(value.slice(0, 7) + '-01');
  const start = parseDateStr(month);
  const shift = (offset: number) =>
    toDateStr(new Date(start.getFullYear(), start.getMonth() + offset, 1));
  const days = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
  const offset = start.getDay();
  return (
    <Sheet title={title} close={close}>
      <View style={ui.between}>
        <IconButton
          name="chevron_left"
          label="Previous month"
          disabled={!!minimum && month <= minimum}
          onPress={() => setMonth(shift(-1))}
        />
        <Txt kind="titleMd">
          {start.toLocaleString('en-US', { month: 'long', year: 'numeric' })}
        </Txt>
        <IconButton name="chevron_right" label="Next month" onPress={() => setMonth(shift(1))} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((label) => (
          <Txt
            key={label}
            kind="labelSm"
            style={{ width: '14.285%', textAlign: 'center', marginBottom: 8 }}
          >
            {label}
          </Txt>
        ))}
        {Array.from({ length: offset + days }, (_, i) => {
          const date = addDays(month, i - offset);
          const selected = date === value;
          return i < offset ? (
            <View key={i} style={{ width: '14.285%' }} />
          ) : (
            <Tap
              key={i}
              style={{ width: '14.285%', minWidth: 0, alignItems: 'center' }}
              accessibilityLabel={formatDateWithYear(date)}
              disabled={!!minimum && date < minimum}
              accessibilityState={{ selected }}
              onPress={() => pick(date)}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  justifyContent: 'center',
                  alignItems: 'center',
                  backgroundColor: selected ? c.primary : c.canvas,
                }}
              >
                <Txt kind="labelLg" style={selected && { color: c.onPrimary }}>
                  {i - offset + 1}
                </Txt>
              </View>
            </Tap>
          );
        })}
      </View>
    </Sheet>
  );
}
