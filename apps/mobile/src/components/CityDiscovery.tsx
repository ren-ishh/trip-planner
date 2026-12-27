import { Distance } from '@/components/Distance';
import { cover } from './Photo';
import { haversineKm } from '@trip/optimizer';
import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Image, Keyboard, Linking, View } from 'react-native';
import { Alert } from '@/services/dialog';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { findCity, localGuide, type City } from '@/services/guide';
import { directionsLink } from '@/services/itinerary';
import { useDiscovery, type Choice } from '@/services/places';
import { useTripStore } from '@/store/tripStore';
import { colors } from '@/theme/tokens';
import { formatDuration } from '@/utils/dateHelpers';
import { ActionButton } from './ActionButton';
import { DiscoveryStatus } from './DiscoveryStatus';
import { CityPicker } from './Pickers';
import { PlaceCard } from './PlaceCard';
import { PlacePreview } from './PlacePreview';
import { UniversalSearchBar } from './UniversalSearchBar';
import { EmptyState, Icon, Sheet, Tap, Txt, ui } from './Wayfinder';

function destination(city: City) {
  return { name: city.name, location: city.location, id: randomUUID(), order: 0, nights: 0 };
}

export function CityDiscovery({ initialCity }: { initialCity?: string }) {
  const { plans, select, busy, startWith } = useTripStore();
  const [city, setCity] = useState(() =>
    destination(
      plans.flatMap((p) => p.trip.destinations).find((d) => d.name === initialCity) ?? findCity(initialCity ?? '') ?? plans[0]?.trip.destinations[0] ?? findCity('Jaipur')!
    )
  );
  const [picking, setPicking] = useState(false);
  const [input, setInput] = useState('');
  const [detail, setDetail] = useState<Choice>();
  const [paging, setPaging] = useState({ key: "", page: 0 });
  const query = useDebouncedValue(input.trim(), 400);
  const waiting = query !== input.trim();
  const pageKey = JSON.stringify([city.id, query]);
  const page = paging.key === pageKey ? paging.page : 0;
  const setPage = (next: number) => setPaging({ key: pageKey, page: next });
  const destinations = useMemo(() => [city], [city]);
  const discovery = useDiscovery(destinations, query, city.id);
  const loading = waiting || discovery.states.includes('loading');
  const live = waiting ? [] : discovery.choices;
  const nearby = live.filter(
    ({ place }) => query.length !== 1 || place.name.toLowerCase().includes(query.toLowerCase())
  );
  const guide = localGuide(city.name)
    .filter(
      (p) =>
        p.name.toLowerCase().includes(input.trim().toLowerCase()) &&
        !nearby.some(({ place }) => place.name.toLowerCase() === p.name.toLowerCase())
    )
    .map((place) => ({ destination: city, place }));
  const results = [...nearby, ...guide];
  const pageCount = Math.max(1, Math.ceil(results.length / 6));
  const pageIndex = Math.min(page, pageCount - 1);
  const pageResults = results.slice(pageIndex * 6, (pageIndex + 1) * 6);
  const close = () => setDetail(undefined);
  return (
    <>
      <View style={[ui.content, { paddingVertical: 4, gap: 8 }]}>
        <Tap
          style={[ui.card, ui.between, { gap: 10, paddingRight: 12 }]}
          onPress={() => {
            Keyboard.dismiss();
            setPicking(true);
          }}
        >
          <Image source={cover(city.name)} style={{ width: 74, height: 66 }} />
          <Txt kind="headlineMd" numberOfLines={1} style={ui.flex}>
            {city.name}
          </Txt>
          <Txt kind="labelMd" style={ui.accent}>
            Change city
          </Txt>
          <Icon name="expand_more" size={18} color={colors.accentText} />
        </Tap>
        <UniversalSearchBar
          value={input}
          onChangeText={setInput}
          placeholder={'Search near ' + city.name}
        />
      </View>
      <FlatList
        key={city.id + query + '/' + pageIndex}
        data={pageResults}
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        windowSize={5}
        keyExtractor={({ place }) => place.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[ui.content, { gap: 12 }]}
        refreshing={discovery.states.includes('refreshing')}
        onRefresh={discovery.refresh}
        ListHeaderComponent={
          <DiscoveryStatus
            discovery={discovery}
            waiting={waiting}
            osm={results.some(({ place }) => place.source === 'osm')}
          />
        }
        ListEmptyComponent={
          <EmptyState
            icon="search"
            title={loading ? 'Finding places…' : 'No matches near ' + city.name}
            detail={
              loading
                ? 'Looking around the city center.'
                : 'Try a landmark name or change the city above.'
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
        renderItem={({ item }) => (
          <PlaceCard
            choice={item}
            preview
            toggle={() => {
              Keyboard.dismiss();
              setDetail(item);
            }}
          />
        )}
      />
      {picking && (
        <CityPicker
          label="Explore a city"
          close={() => setPicking(false)}
          pick={(next) => {
            setCity(destination(next));
            setInput('');
            setPicking(false);
          }}
        />
      )}
      {detail && (
        <Sheet title={detail.place.name} close={close} fullHeight>
          <PlacePreview key={detail.place.id} choice={detail} />
          <Txt kind="bodyMd">
            {city.name} · <Distance km={haversineKm(city.location, detail.place.location)} /> from
            center
          </Txt>
          <Txt kind="bodySm">Allow {formatDuration(detail.place.durationMin)} for your visit.</Txt>
          <ActionButton
            icon="near_me"
            label="Get directions"
            secondary
            onPress={() => {
              void Linking.openURL(directionsLink(detail.place.location)).catch(() =>
                Alert.alert('Couldn’t open directions')
              );
            }}
          />
          {plans.map(({ trip, items }) => {
            const stop = trip.destinations.find(
              (d) =>
                d.name.toLowerCase() === city.name.toLowerCase() &&
                haversineKm(d.location, city.location) < 20
            );
            if (!stop) return null;
            const saved = items.some(
              (item) =>
                item.destinationId === stop.id &&
                (item.place.id === detail.place.id ||
                  (item.place.name.toLowerCase() === detail.place.name.toLowerCase() &&
                    haversineKm(item.place.location, detail.place.location) < 1))
            );
            return (
              <ActionButton
                key={trip.id}
                disabled={busy}
                secondary
                icon={saved ? 'check' : 'add'}
                label={(saved ? 'View in ' : 'Add to ') + trip.title}
                onPress={async () => {
                  if (!saved && !(await select(trip.id, stop.id, detail.place))) {
                    Alert.alert('Couldn’t save this place. Try again.');
                    return;
                  }
                  close();
                  router.push({ pathname: '/trip/[id]/places', params: { id: trip.id } });
                }}
              />
            );
          })}
          <ActionButton
            icon="add"
            label="Start a trip here"
            onPress={() => {
              startWith(city, detail.place);
              close();
              router.push({ pathname: '/trip/new', params: { fromExplore: city.id } });
            }}
          />
        </Sheet>
      )}
    </>
  );
}
