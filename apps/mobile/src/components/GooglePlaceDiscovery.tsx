import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { memo, useCallback, useRef, useState } from 'react';
import { FlatList, Linking, StyleSheet, Text, View, type ListRenderItem } from 'react-native';

import { ActionButton } from '@/components/ActionButton';
import { Chip, Field, Tap, Txt, ui } from '@/components/Wayfinder';
import { ApiRequestError } from '@/services/api';
import { googlePhotoUrl, searchGooglePlaces, type GooglePlace } from '@/services/googlePlaces';
import { colors as c } from '@/theme/tokens';

const filters = [
  { label: 'Any place', prefix: '' },
  { label: 'Things to do', prefix: 'Tourist attractions in ' },
  { label: 'Food', prefix: 'Restaurants in ' },
  { label: 'Stays', prefix: 'Hotels in ' },
  { label: 'Nature', prefix: 'Parks and natural attractions in ' },
] as const;
const maxPages = 3;

function SourceLink({ label, url }: { label: string; url?: string | null }) {
  if (!url) return <Txt kind="labelSm">{label}</Txt>;
  return (
    <Tap accessibilityRole="link" onPress={() => { void Linking.openURL(url).catch(() => {}); }}>
      <Txt kind="labelSm" style={ui.accent}>{label}</Txt>
    </Tap>
  );
}

const ResultCard = memo(function ResultCard({ place }: { place: GooglePlace }) {
  const [photoState, setPhotoState] = useState<'idle' | 'loading' | 'ready' | 'failed'>('idle');
  const { photo } = place;
  return (
    <View style={[ui.card, styles.resultCard]}>
      <Txt kind="titleMd" accessibilityRole="header">{place.name}</Txt>
      {place.category && <Txt kind="labelSm" style={styles.category}>{place.category}</Txt>}
      {place.address && <Txt kind="bodySm">{place.address}</Txt>}
      <SourceLink label="Open place in Google Maps" url={place.googleMapsUri} />
      {place.attributions.map((item, index) => (
        <SourceLink key={item.provider + index} label={item.provider} url={item.providerUri} />
      ))}
      {photo && (photoState === 'idle' ? (
        <ActionButton secondary label="Load Google photo" onPress={() => setPhotoState('loading')} />
      ) : photoState === 'failed' ? (
        <Txt kind="bodySm">Photo unavailable. Run a fresh search to try again.</Txt>
      ) : (
        <View style={{ gap: 7 }}>
          {photoState === 'loading' && <Txt kind="labelSm">Loading photo…</Txt>}
          <Image
            source={googlePhotoUrl(photo.ref)}
            cachePolicy="none"
            contentFit="contain"
            accessible
            accessibilityLabel={'Google Maps photo of ' + place.name}
            style={styles.photo}
            onLoad={() => setPhotoState('ready')}
            onError={() => setPhotoState('failed')}
          />
          <SourceLink label="View original photo on Google Maps" url={photo.mapsUri} />
          {photo.authors.map((author, index) => (
            <SourceLink key={author.displayName + index} label={'Photo: ' + author.displayName} url={author.uri} />
          ))}
        </View>
      ))}
    </View>
  );
});

const renderResult: ListRenderItem<GooglePlace> = ({ item }) => <ResultCard place={item} />;

export function GooglePlaceDiscovery({ initialCity }: { initialCity?: string }) {
  const [term, setTerm] = useState(initialCity ?? '');
  const [filter, setFilter] = useState(0);
  const [results, setResults] = useState<GooglePlace[]>([]);
  const [paging, setPaging] = useState<{ query: string; next: string | null; count: number }>();
  const [busy, setBusy] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string>();
  const [generation, setGeneration] = useState(0);
  const current = useRef<AbortController | null>(null);

  useFocusEffect(useCallback(() => () => {
    current.current?.abort();
    current.current = null;
    setBusy(false);
    setPaging(undefined);
    setResults([]);
    setSearched(false);
    setError(undefined);
  }, []));

  async function request(query: string, more = false) {
    if (query.trim().length < 3 || (more && (!paging?.next || paging.count >= maxPages || current.current))) return;
    current.current?.abort();
    const task = new AbortController();
    current.current = task;
    setBusy(true);
    setError(undefined);
    if (!more) {
      setResults([]);
      setPaging(undefined);
      setSearched(false);
      setGeneration((n) => n + 1);
    }
    try {
      const page = await searchGooglePlaces(query, more ? paging?.next ?? undefined : undefined, task.signal);
      if (task.signal.aborted) return;
      setResults((old) => [...new Map((more ? [...old, ...page.places] : page.places).map((p) => [p.id, p])).values()]);
      setPaging({ query, next: page.nextPageToken, count: more ? (paging?.count ?? 0) + 1 : 1 });
      setSearched(true);
    } catch (failure) {
      if (!task.signal.aborted) {
        setError(failure instanceof ApiRequestError ? failure.message : 'Could not load Google Maps results.');
        if (failure instanceof ApiRequestError && failure.code === 'PAGE_EXPIRED') setPaging(undefined);
      }
    } finally {
      if (current.current === task) {
        current.current = null;
        setBusy(false);
      }
    }
  }

  const search = () => {
    const clean = term.trim();
    if (clean.length >= 3) void request(filters[filter].prefix + clean);
  };
  const header = (
    <View style={styles.searchHeader}>
      <View style={{ gap: 8, marginBottom: 12 }}>
        <Field
          accessibilityLabel="Search Google Maps places"
          value={term}
          onChangeText={setTerm}
          maxLength={120}
          placeholder={filter ? 'Enter a city or area' : 'Try cafés in Kochi or Hawa Mahal'}
          returnKeyType="search"
          onSubmitEditing={search}
        />
        <View style={[ui.wrap, { gap: 6 }]}>
          {filters.map(({ label }, index) => (
            <Chip key={label} label={label} active={filter === index} onPress={() => setFilter(index)} />
          ))}
        </View>
        <ActionButton label="Search online" onPress={search} disabled={term.trim().length < 3 || busy} />
        <Txt kind="bodySm">Live results aren’t saved offline. Use the Places tab to save stops to a trip.</Txt>
      </View>
      <View style={styles.resultsHeader}>
        <Text accessibilityLabel="Google Maps" style={styles.attribution}>Google Maps</Text>
        {!!paging && <Txt kind="labelSm" style={ui.flex}>Results for {paging.query}</Txt>}
      </View>
    </View>
  );

  return (
    <FlatList
      style={ui.flex}
      contentContainerStyle={[ui.content, { paddingTop: 4 }]}
      data={results}
      keyExtractor={(place) => generation + '/' + place.id}
      renderItem={renderResult}
      initialNumToRender={4}
      maxToRenderPerBatch={5}
      windowSize={5}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      ListHeaderComponent={header}
      ListEmptyComponent={
        <Txt kind="bodySm" accessibilityLiveRegion="polite">{busy ? 'Searching…' : searched ? 'No places found. Try a different area or query.' : error ? '' : 'Try a landmark, an address, or a category and city.'}</Txt>
      }
      ListFooterComponent={
        <View style={{ marginBottom: 16, gap: 8 }}>
          {!!error && <Txt kind="bodySm" accessibilityLiveRegion="polite">{error}</Txt>}
          {paging?.next && paging.count < maxPages && (
            <ActionButton secondary disabled={busy} label={busy ? 'Loading…' : 'Load more places'} onPress={() => void request(paging.query, true)} />
          )}
          {paging?.next && paging.count >= maxPages && (
            <Txt kind="bodySm">Narrow your search to explore more places.</Txt>
          )}
          <View style={[ui.wrap, { gap: 8 }]}>
            <SourceLink label="Google Maps Terms" url="https://www.google.com/help/terms_maps/" />
            <SourceLink label="Google Privacy Policy" url="https://policies.google.com/privacy" />
          </View>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  searchHeader: { gap: 4 },
  resultsHeader: { ...ui.row, alignItems: 'center' },
  resultCard: { padding: 14, gap: 8 },
  category: { color: c.success, alignSelf: 'flex-start', backgroundColor: c.successTint, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  attribution: { color: '#5E5E5E', backgroundColor: '#FFFFFF', fontFamily: 'Roboto', fontSize: 12, fontWeight: '400', alignSelf: 'flex-start', paddingHorizontal: 4, paddingVertical: 3 },
  photo: { width: '100%', height: 185, borderRadius: 8, backgroundColor: c.sand },
});
