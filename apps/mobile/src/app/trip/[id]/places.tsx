import { haversineKm } from '@trip/optimizer';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, FlatList, Keyboard, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useTripStore } from '@/store/tripStore';
import { useDiscovery, type Choice } from '@/services/places';
import { localGuide } from '@/services/guide';
import { CustomPlace } from '@/components/CustomPlace';
import { PlaceCard } from '@/components/PlaceCard';
import { usePlan } from '@/components/TripContext';
import { UniversalSearchBar } from '@/components/UniversalSearchBar';
import { Chip, EmptyState, Icon, IconButton, Tap, Txt, ui } from '@/components/Wayfinder';
import { colors as c } from '@/theme/tokens';
import { pluralize } from '@/utils/dateHelpers';

function openCredit(url: string) {
  void Linking.openURL(url).catch(() => Alert.alert('Could not open link', url));
}

const filters = ['Heritage', 'Food', 'Nature', 'Selected'];
const normalized = (value: string) => value.toLowerCase().trim().replace(/\s+/g, ' ');
function keyFor({ place, destination }: Choice) {
  return destination.id + ':' + place.id;
}

export default function Places() {
  const { trip, items } = usePlan();
  const { select, optimize, busy } = useTripStore();
  const [input, setInput] = useState('');
  const [destinationId, setCity] = useState<string>();
  const [filter, setFilter] = useState('');
  const [custom, setCustom] = useState(false);
  const city = trip.destinations.some((d) => d.id === destinationId) ? destinationId : undefined;
  const query = useDebouncedValue(input.trim(), 330);
  const { choices, states, refresh } = useDiscovery(trip.destinations, query, city);
  const selected = new Map<string, Choice>();
  for (const item of items) {
    const destination = trip.destinations.find((d) => d.id === item.destinationId);
    if (!destination) continue;
    const choice = { destination, place: item.place };
    selected.set(keyFor(choice), choice);
  }
  const guides = trip.destinations.filter((d) => !city || d.id === city).flatMap((destination) =>
    localGuide(destination.name).map((place) => ({ place, destination }))
  );
  const visible = new Map<string, Choice>();
  const names = new Set<string>();
  const term = input.toLowerCase().trim();
  const waiting = query !== input.trim();
  const live = waiting ? [] : choices;
  const matches = new Set(live.map(keyFor));
  // Keep the feature photos and planning notes for landmarks in the guide.
  const featured = guides.map((guide) => {
    const match = live.find((item) => item.destination.id === guide.destination.id &&
      normalized(item.place.name) === normalized(guide.place.name) &&
      haversineKm(item.place.location, guide.place.location) < 1);
    if (!match) return guide;
    return { ...match, place: { ...match.place, durationMin: guide.place.durationMin,
      openingHours: match.place.openingHours ?? guide.place.openingHours,
      category: guide.place.category } };
  });
  const candidates =
    filter === 'Selected'
      ? [...selected.values()]
      : term ? [...live, ...guides, ...selected.values()]
      : [...featured.slice(0, 3), ...live, ...featured.slice(3), ...selected.values()];
  for (const choice of candidates) {
    const { place, destination } = choice;
    if (city && destination.id !== city) continue;
    const category = place.category ?? '';
    if (
      term &&
      ![place.name, category, destination.name].join(' ').toLowerCase().includes(term) &&
      !(filter !== 'Selected' && term.length >= 2 && matches.has(keyFor(choice)))
    )
      continue;
    if (filter === 'Top Rated' && (place.rating ?? 0) < 4) continue;
    if (filter === 'Heritage' && !/heritage|museum|landmark|historic|fort|palace|sights|castle/i.test(category))
      continue;
    if (filter === 'Food' && !/food|cafe|restaurant|bakery|catering/i.test(category + ' ' + place.name)) continue;
    if (filter === 'Nature' && !/nature|park|garden|hiking|beach|lake|waterfall/i.test(category + ' ' + place.name)) continue;
    const name =
      place.source === 'custom' ? keyFor(choice) : destination.id + ':' + place.name.toLowerCase();
    if (names.has(name)) continue;
    names.add(name);
    const saved =
      place.source !== 'custom' &&
      items.find(
        (i) =>
          i.destinationId === destination.id &&
          i.place.source !== 'custom' &&
          i.place.name.toLowerCase() === place.name.toLowerCase()
      );
    const actual = saved ? { destination, place: saved.place } : choice;
    visible.set(keyFor(actual), actual);
  }
  const results = [...visible.values()];
  const hasRatings = [...live, ...selected.values()].some(({ place }) => place.rating !== null);
  const chips = hasRatings || filter === 'Top Rated' ? ['Top Rated', ...filters] : filters;
  if (filter === 'Top Rated') results.sort((a, b) => (b.place.rating ?? 0) - (a.place.rating ?? 0));
  const offline = states.includes('offline');
  const cached = states.includes('cached');
  const loading = waiting || states.includes('loading') || states.includes('refreshing');
  const go = async () => {
    Keyboard.dismiss();
    if (await optimize(trip.id))
      router.navigate({ pathname: '/trip/[id]/timeline', params: { id: trip.id } });
  };
  return (
    <View style={ui.page}>
      <View style={styles.tools}>
        <UniversalSearchBar value={input} onChangeText={setInput} />
        <ScrollView
          horizontal
          keyboardShouldPersistTaps="handled"
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          <Chip
            label="All"
            active={!city && !filter}
            onPress={() => {
              setCity(undefined);
              setFilter('');
            }}
          />
          {trip.destinations.map((d) => (
            <Chip
              key={d.id}
              label={d.name}
              active={city === d.id}
              onPress={() => setCity(d.id === city ? undefined : d.id)}
            />
          ))}
          {chips.map((f) => (
            <Chip
              key={f}
              label={f}
              active={filter === f}
              onPress={() => setFilter(filter === f ? '' : f)}
            />
          ))}
        </ScrollView>
      </View>
      <FlatList
        key={(city ?? '') + filter + query}
        data={results}
        onRefresh={refresh}
        refreshing={filter !== 'Selected' && states.includes('refreshing')}
        keyExtractor={keyFor}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={{ gap: 8 }}>
            <View style={ui.between}>
              <Txt kind="titleMd" style={ui.flex}>
                {filter === 'Selected' ? 'Selected places' : 'Places to visit'}
              </Txt>
              <Tap
                style={ui.row}
                onPress={() => setCustom(true)}
                accessibilityLabel="Add custom place"
              >
                <Icon name="add" size={17} color={c.accentText} />
                <Txt kind="labelMd" style={ui.accent}>
                  Add custom place
                </Txt>
              </Tap>
            </View>
            {results.some(({ place }) => place.source === 'osm') && (
              <View style={ui.wrap}>
                <Txt kind="labelSm" accessibilityRole="link" style={ui.accent}
                  onPress={() => openCredit('https://www.geoapify.com/')}>Powered by Geoapify</Txt>
                <Txt kind="labelSm" accessibilityRole="link" style={ui.accent}
                  onPress={() => openCredit('https://www.openstreetmap.org/copyright')}> © OpenStreetMap contributors</Txt>
              </View>
            )}
            {filter === 'Selected' ? null : offline || cached ? (
              <View style={styles.banner}>
                <Icon name="wifi_off" size={18} color={c.onSurfaceMuted} />
                <Txt kind="bodySm" style={ui.flex}>
                  {cached
                    ? 'Showing saved results where live search is unavailable.'
                    : 'Some live results are unavailable. You can still add places.'}
                </Txt>
                <IconButton name="refresh" label="Retry live search" plain onPress={refresh} />
              </View>
            ) : (
              <Txt kind="bodySm" accessibilityLiveRegion="polite">
                {loading ? 'Finding places…' : live.length
                  ? pluralize(results.length, 'place') + ' · Live results and local guide'
                  : results.length ? 'From your guide and saved places' : 'No live matches'}
              </Txt>
            )}
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            icon="search"
            title={loading && filter !== 'Selected' ? 'Checking for places…' : 'No matching places'}
            detail={
              loading && filter !== 'Selected' ? 'Searching near your destinations.'
                : filter === 'Selected' ? 'Tap + on a place to add it to this trip.'
                : 'Try another name or add a custom place.'
            }
          />
        }
        renderItem={({ item }) => (
          <PlaceCard
            choice={item}
            added={selected.has(keyFor(item))}
            toggle={() => void select(trip.id, item.destination.id, item.place)}
          />
        )}
      />
      {!!items.length && (
        <View style={styles.dock}>
          <Tap
            style={ui.flex}
            onPress={() => {
              setInput('');
              setCity(undefined);
              setFilter(filter === 'Selected' ? '' : 'Selected');
            }}
          >
            <Txt kind="labelMd" style={{ color: c.surface }}>
              {pluralize(items.length, 'place')} selected
            </Txt>
          </Tap>
          <Tap disabled={busy} style={styles.optimize} onPress={go}>
            <Icon name="auto_awesome" size={17} color={c.accentText} />
            <Txt kind="labelMd">Auto-Optimize</Txt>
          </Tap>
        </View>
      )}
      {custom && (
        <CustomPlace
          initial={input}
          city={city}
          close={() => {
            setCustom(false);
            setInput('');
            setFilter('');
            setCity(undefined);
          }}
        />
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  tools: { paddingHorizontal: 20, paddingTop: 6, gap: 8 },
  list: { paddingHorizontal: 20, paddingBottom: 24, gap: 12 },
  banner: {
    ...ui.row,
    backgroundColor: c.sand,
    borderRadius: 14,
    paddingLeft: 12,
    paddingVertical: 4,
  },
  dock: {
    ...ui.between,
    borderRadius: 34,
    marginHorizontal: 16,
    marginVertical: 10,
    padding: 8,
    paddingLeft: 18,
    backgroundColor: c.primary,
  },
  optimize: {
    ...ui.row,
    backgroundColor: c.surface,
    paddingHorizontal: 14,
    borderRadius: 26,
    gap: 5,
  },
});
