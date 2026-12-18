import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Keyboard, Linking, ScrollView, StyleSheet, View } from 'react-native';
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

const filters = ['Heritage', 'Food', 'Nature', 'Selected'];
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
  const guides = trip.destinations.flatMap((destination) =>
    localGuide(destination.name).map((place) => ({ place, destination }))
  );
  const visible = new Map<string, Choice>();
  const names = new Set<string>();
  const term = input.toLowerCase().trim();
  const candidates =
    filter === 'Selected'
      ? [...selected.values()]
      : [...(query === input.trim() ? choices : []), ...guides, ...selected.values()];
  for (const choice of candidates) {
    const { place, destination } = choice;
    if (city && destination.id !== city) continue;
    const category = place.category ?? '';
    if (
      term &&
      ![place.name, category, destination.name].join(' ').toLowerCase().includes(term) &&
      !(term.length >= 2 && choices.includes(choice))
    )
      continue;
    if (filter === 'Heritage' && !/heritage|museum|landmark|historic|fort|palace|sights|castle/i.test(category))
      continue;
    if (filter === 'Food' && !/food|cafe|restaurant|bakery/i.test(category)) continue;
    if (filter === 'Nature' && !/nature|park|garden|hiking|beach/i.test(category)) continue;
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
  const offline = states.includes('offline');
  const cached = states.includes('cached');
  const loading = states.includes('loading');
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
          {filters.map((f) => (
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
        key={(city ?? '') + filter}
        data={results}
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
                  onPress={() => Linking.openURL('https://www.geoapify.com/')}>Powered by Geoapify</Txt>
                <Txt kind="labelSm" accessibilityRole="link" style={ui.accent}
                  onPress={() => Linking.openURL('https://www.openstreetmap.org/copyright')}> © OpenStreetMap contributors</Txt>
              </View>
            )}
            {offline || cached ? (
              <View style={styles.banner}>
                <Icon name="wifi_off" size={18} color={c.onSurfaceMuted} />
                <Txt kind="bodySm" style={ui.flex}>
                  {cached
                    ? 'Showing saved results and the offline guide.'
                    : 'Live search unavailable. Using the offline guide.'}
                </Txt>
                <IconButton name="refresh" label="Retry live search" plain onPress={refresh} />
              </View>
            ) : (
              <Txt kind="bodySm">
                {loading
                  ? 'Offline guide · Checking for more places…'
                  : 'Offline guide and search results'}
              </Txt>
            )}
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            icon="search"
            title={loading ? 'Checking for places…' : 'No matching places'}
            detail={
              'Try a different filter or add your own place.'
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
