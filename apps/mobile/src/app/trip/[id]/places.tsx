import { shortMapsLink } from '@/services/resolveMapsLink';
import { RouteReview } from '@/components/RouteReview';
import { haversineKm } from '@trip/optimizer';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { FlatList, Keyboard, ScrollView, StyleSheet, View } from 'react-native';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useTripStore } from '@/store/tripStore';
import { useDiscovery, type Choice } from '@/services/places';
import { localGuide, matchCities } from '@/services/guide';
import { CustomPlace } from '@/components/CustomPlace';
import { PlaceCard } from '@/components/PlaceCard';
import { PlacePreview } from '@/components/PlacePreview';
import { ActionButton } from '@/components/ActionButton';
import { usePlan } from '@/components/TripContext';
import { UniversalSearchBar } from '@/components/UniversalSearchBar';
import { Chip, EmptyState, Icon, Sheet, Tap, Txt, ui } from '@/components/Wayfinder';
import { colors as c } from '@/theme/tokens';
import { pluralize } from '@/utils/dateHelpers';

import { DiscoveryStatus, MapCredits } from '@/components/DiscoveryStatus';

const filters = ['Heritage', 'Food', 'Nature', 'Selected'];
const normalized = (value: string) => value.toLowerCase().trim().replace(/\s+/g, ' ');
function keyFor({ place, destination }: Choice) {
  return destination.id + ':' + place.id;
}

export default function Places() {
  const plan = usePlan();
  const { trip, items } = plan;
  const [review, setReview] = useState(false);
  const { select, busy } = useTripStore();
  const [input, setInput] = useState('');
  const [destinationId, setCity] = useState<string>();
  const [filter, setFilter] = useState('');
  const [custom, setCustom] = useState(false);
  const [detail, setDetail] = useState<Choice>();
  const [paging, setPaging] = useState({ key: "", page: 0 });
  const selecting = useRef(false);
  const city = trip.destinations.some((d) => d.id === destinationId) ? destinationId : undefined;
  const link = /^https?:/i.test(input.trim()) || !!shortMapsLink(input);
  const query = useDebouncedValue(link ? '' : input.trim().slice(0, 100), 330);
  const pageKey = JSON.stringify([city, filter, query]);
  const page = paging.key === pageKey ? paging.page : 0;
  const setPage = (next: number) => setPaging({ key: pageKey, page: next });
  const discovery = useDiscovery(
    trip.destinations,
    query,
    city,
    filter === 'Food' ? 'meal' : filter === 'Nature' ? 'nature' : undefined,
  );
  const { choices, states, refresh } = discovery;
  const selected = new Map<string, Choice>();
  for (const item of items) {
    const destination = trip.destinations.find((d) => d.id === item.destinationId);
    if (!destination) continue;
    const choice = { destination, place: item.place };
    selected.set(keyFor(choice), choice);
  }
  const guides = trip.destinations
    .filter((d) => !city || d.id === city)
    .flatMap((destination) =>
      localGuide(destination.name).map((place) => ({ place, destination })),
    );
  const visible = new Map<string, Choice>();
  const names = new Set<string>();
  const term = input.toLowerCase().trim();
  const otherCities =
    term.length >= 3
      ? matchCities(term).filter(
          (candidate) => !trip.destinations.some((d) => d.name === candidate.name),
        )
      : [];
  const waiting = !link && query !== input.trim().slice(0, 100);
  const live = waiting ? [] : choices;
  const matches = new Set(live.map(keyFor));
  // Keep the feature photos and planning notes for landmarks in the guide.
  const featured = guides.map((guide) => {
    const match = live.find(
      (item) =>
        item.destination.id === guide.destination.id &&
        normalized(item.place.name) === normalized(guide.place.name) &&
        haversineKm(item.place.location, guide.place.location) < 1,
    );
    if (!match) return guide;
    return {
      ...match,
      place: {
        ...match.place,
        durationMin: guide.place.durationMin,
        openingHours: match.place.openingHours ?? guide.place.openingHours,
        category: guide.place.category,
      },
    };
  });
  const enriched = new Map(featured.map((choice) => [keyFor(choice), choice]));
  const candidates =
    filter === 'Selected'
      ? [...selected.values()]
      : [
          ...live.map((choice) => enriched.get(keyFor(choice)) ?? choice),
          ...featured,
          ...selected.values(),
        ];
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
    if (
      filter === 'Heritage' &&
      !/heritage|museum|landmark|historic|fort|palace|sights|castle/i.test(category)
    )
      continue;
    if (
      filter === 'Food' &&
      !/food|cafe|restaurant|bakery|catering/i.test(category + ' ' + place.name)
    )
      continue;
    if (
      filter === 'Nature' &&
      !/natural|nature|park|garden|hiking|beach|lake|waterfall/i.test(category + ' ' + place.name)
    )
      continue;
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
          i.place.name.toLowerCase() === place.name.toLowerCase(),
      );
    const actual = saved ? { destination, place: saved.place } : choice;
    visible.set(keyFor(actual), actual);
  }
  const results = [...visible.values()];
  const hasRatings = [...live, ...selected.values()].some(({ place }) => place.rating !== null);
  const chips = hasRatings || filter === 'Top Rated' ? ['Top Rated', ...filters] : filters;
  if (filter === 'Top Rated') results.sort((a, b) => (b.place.rating ?? 0) - (a.place.rating ?? 0));
  const osm = results.some(({ place }) => place.source === 'osm');
  const pageSize = 6;
  const pageCount = Math.max(1, Math.ceil(results.length / pageSize));
  const pageIndex = Math.min(page, pageCount - 1);
  const pageResults = results.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize);
  const loading = waiting || states.includes('loading') || states.includes('refreshing');
  const go = () => {
    Keyboard.dismiss();
    setReview(true);
  };
  async function togglePlace(choice: Choice, fromDetail = false) {
    if (selecting.current || busy) return;
    selecting.current = true;
    Keyboard.dismiss();
    const wasAdded = selected.has(keyFor(choice));
    try {
      if (await select(trip.id, choice.destination.id, choice.place)) {
        if (fromDetail) setDetail(undefined);
        if (plan.summary && !wasAdded) go();
      }
    } finally { selecting.current = false; }
  }
  return (
    <View style={ui.page}>
      <View style={styles.tools}>
        <UniversalSearchBar
          placeholder={
            'Search near ' +
            (trip.destinations.find((d) => d.id === city)?.name ??
              (trip.destinations.length === 1 ? trip.destinations[0].name : 'your stops'))
          }
          value={input}
          maxLength={4096}
          onChangeText={(value) => {
            const pasted = /^https?:/i.test(value.trim());
            setInput(pasted ? value : value.slice(0, 100));
            if (pasted && value.length > 12) {
              Keyboard.dismiss();
              setCustom(true);
            }
          }}
        />
        <Tap
          accessibilityRole="button"
          onPress={() => {
            const destination =
              trip.destinations.find((d) => d.id === city) ?? trip.destinations[0];
            router.push({
              pathname: '/(tabs)/explore',
              params: { section: 'places', city: destination?.name },
            });
          }}
        >
          <Txt kind="labelMd" style={ui.accent}>
            Explore more nearby places
          </Txt>
        </Tap>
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
        key={(city ?? '') + filter + query + '/' + pageIndex}
        data={pageResults}
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        windowSize={5}
        onRefresh={refresh}
        refreshing={filter !== 'Selected' && states.includes('refreshing')}
        keyExtractor={keyFor}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        style={{ flex: 1, minHeight: 0 }}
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
            <Txt kind="bodySm">Add places you want to visit, then plan your route below. You can also paste a Google Maps pin link in search.</Txt>
            {filter !== 'Selected' && !!otherCities.length && (
              <View style={{ gap: 4 }}>
                <Txt kind="labelMd">Looking beyond this trip?</Txt>
                <ScrollView
                  horizontal
                  keyboardShouldPersistTaps="handled"
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8 }}
                >
                  {otherCities.map((candidate) => (
                    <Chip
                      key={candidate.name}
                      active={false}
                      label={'Explore ' + candidate.name}
                      onPress={() =>
                        router.push({
                          pathname: '/explore',
                          params: { city: candidate.name, section: 'places' },
                        })
                      }
                    />
                  ))}
                </ScrollView>
              </View>
            )}
            {filter === 'Selected' ? (
              osm && <MapCredits />
            ) : (
              <DiscoveryStatus discovery={discovery} waiting={waiting} osm={osm} />
            )}
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            icon="search"
            title={loading && filter !== 'Selected' ? 'Checking for places…' : 'No matching places'}
            detail={
              loading && filter !== 'Selected'
                ? 'Searching near your destinations.'
                : filter === 'Selected'
                  ? 'Tap + on a place to add it to this trip.'
                  : 'Try another name or add a custom place.'
            }
          />
        }
        ListFooterComponent={pageCount > 1 ? (
          <View style={[ui.between, { paddingTop: 8 }]}>
            <ActionButton secondary label="Previous" disabled={pageIndex === 0} onPress={() => setPage(pageIndex - 1)} />
            <Txt kind="labelSm">{pageIndex + 1} of {pageCount}</Txt>
            <ActionButton secondary label="More places" disabled={pageIndex + 1 >= pageCount} onPress={() => setPage(pageIndex + 1)} />
          </View>
        ) : undefined}
        extraData={items}
        renderItem={({ item }) => (
          <PlaceCard
            choice={item}
            added={selected.has(keyFor(item))}
            busy={busy}
            onPreview={() => { Keyboard.dismiss(); setDetail(item); }}
            toggle={() => void togglePlace(item)}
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
          <Tap disabled={busy} accessibilityLabel="Plan itinerary, review route" style={styles.optimize} onPress={go}>
            <Icon name="auto_awesome" size={17} color={c.accentText} />
            <Txt kind="labelMd">Plan itinerary</Txt>
            <Icon name="arrow_forward" size={16} />
          </Tap>
        </View>
      )}
      {detail && (
        <Sheet title={detail.place.name} close={() => setDetail(undefined)} fullHeight>
          <PlacePreview key={keyFor(detail)} choice={detail} />
          <ActionButton
            icon={selected.has(keyFor(detail)) ? 'check' : 'add'}
            label={selected.has(keyFor(detail)) ? 'Remove from trip' : 'Add to trip'}
            loading={busy}
            onPress={() => void togglePlace(detail, true)}
          />
        </Sheet>
      )}
      {review && (
        <RouteReview
          plan={plan}
          close={() => setReview(false)}
          applied={() =>
            router.navigate({ pathname: '/trip/[id]/timeline', params: { id: trip.id } })
          }
        />
      )}
      {custom && (
        <CustomPlace
          initial={input}
          added={plan.summary ? go : undefined}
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
  dock: {
    ...ui.between,
    flexShrink: 0,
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
