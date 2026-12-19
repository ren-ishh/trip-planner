import { apiGet } from '@/services/api';
import { z } from 'zod';
import { MapCredits } from './DiscoveryStatus';
import { useState } from 'react';
import { View } from 'react-native';
import { LatLng } from '@trip/shared';
import { matchCities, type City } from '@/services/guide';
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
}: {
  label: string;
  close: () => void;
  pick: (city: City) => void;
}) {
  const [query, setQuery] = useState('');
  const [manual, setManual] = useState(false);
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const point = readPoint(lat, lng);
  const key = query.trim().toLowerCase();
  const matches = matchCities(key);
  const [loading, setLoading] = useState(false);
  const [found, setFound] = useState<{
    key: string;
    results: z.infer<typeof cityResults>['cities'];
    failed: boolean;
  }>();
  const current = found?.key === key ? found : undefined;
  async function lookup() {
    setLoading(true);
    try {
      const data = await apiGet('/cities', cityResults, { q: query.trim() });
      setFound({ key, results: data.cities, failed: false });
    } catch {
      setFound({ key, results: [], failed: true });
    } finally {
      setLoading(false);
    }
  }
  return (
    <Sheet title={label} close={close}>
      <UniversalSearchBar
        placeholder="Search by city or state"
        value={query}
        onChangeText={setQuery}
        autoFocus
      />
      {!manual && key.length >= 3 && (
        <>
          <ActionButton
            secondary
            icon="search"
            label="Search worldwide"
            loading={loading}
            onPress={lookup}
          />
          {current &&
            (current.results.length ? (
              <>
                <MapCredits />
                {current.results.map((city) => (
                  <Tap
                    key={city.name + city.region}
                    onPress={() => pick({ name: city.name, location: city.location })}
                    style={[ui.line, { gap: 3, paddingVertical: 10 }]}
                  >
                    <Txt kind="labelLg">{city.name}</Txt>
                    <Txt kind="bodySm">{city.region}</Txt>
                  </Tap>
                ))}
              </>
            ) : (
              <Txt kind="bodySm">
                {current.failed
                  ? 'City search unavailable. Use a saved city or coordinates.'
                  : 'No online matches. Try the nearest town.'}
              </Txt>
            ))}
        </>
      )}
      {manual ? (
        <>
          <Txt kind="labelLg">Use your own coordinates</Txt>
          <Txt kind="bodySm">
            Enter a city name above and its center below. Latitude runs from −90 to 90 and longitude
            from −180 to 180.
          </Txt>
          <Coordinates {...{ lat, lng, setLat, setLng }} />
          <ActionButton
            label="Use this location"
            disabled={!point || !key}
            onPress={() => point && pick({ name: query.trim(), location: point })}
          />
          {manual && (
            <Tap onPress={() => setManual(false)}>
              <Txt>Back to cities</Txt>
            </Tap>
          )}
        </>
      ) : (
        <>
          <Tap style={[ui.row, { justifyContent: 'flex-start' }]} onPress={() => setManual(true)}>
            <Icon name="add" color={c.accentText} />
            <Txt kind="labelLg" style={ui.accent}>
              Add a city by coordinates
            </Txt>
          </Tap>
          {!!matches.length && <Txt kind="bodySm">{key ? 'Saved cities' : 'Popular cities'}</Txt>}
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
