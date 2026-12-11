import type * as Shared from '@trip/shared';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/ActionButton';
import { PlaceCard } from '@/components/PlaceCard';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { UniversalSearchBar } from '@/components/UniversalSearchBar';
import { Spacing } from '@/constants/theme';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useTheme } from '@/hooks/use-theme';
import { searchPlaces, topPlaces } from '@/services/places';
import { useTripStore } from '@/store/tripStore';
import { pluralize } from '@/utils/dateHelpers';

export default function PlacesScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const activeTrip = useTripStore((state) => state.activeTrip);
  const itinerary = useTripStore((state) => state.itinerary);
  const addPlace = useTripStore((state) => state.addPlace);
  const storeError = useTripStore((state) => state.error);
  const dismissError = useTripStore((state) => state.dismissError);

  const [query, setQuery] = useState('');
  const [destinationId, setDestinationId] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);

  const debouncedQuery = useDebouncedValue(query, 350).trim();
  const searchEnabled = debouncedQuery.length >= 2;
  const destination =
    activeTrip?.destinations.find((candidate) => candidate.id === destinationId) ??
    activeTrip?.destinations[0] ??
    null;

  const search = useQuery({
    queryKey: ['places', 'search', debouncedQuery, destination?.id],
    queryFn: ({ signal }) => searchPlaces(debouncedQuery, destination?.location, signal),
    enabled: searchEnabled,
    staleTime: 120_000,
  });

  const browse = useQuery({
    queryKey: ['places', 'top', destination?.id],
    queryFn: ({ signal }) =>
      destination
        ? topPlaces(destination.name, destination.location, signal)
        : Promise.reject(new Error('No destination selected.')),
    enabled: !searchEnabled && destination !== null,
    staleTime: 120_000,
  });

  const activeQuery = searchEnabled ? search : browse;
  const places = activeQuery.data?.places ?? [];
  const addedIds = new Set(itinerary.map((item) => item.place.id));
  const errorMessage = activeQuery.error instanceof Error ? activeQuery.error.message : null;

  const handleAdd = async (place: Shared.Place) => {
    setAddingId(place.id);
    await addPlace(place, destination?.id);
    setAddingId(null);
  };

  if (!activeTrip) {
    return (
      <ThemedView style={styles.emptyScreen}>
        <ThemedText type="subtitle">No trip yet</ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
          Create a trip first, then come back to add places.
        </ThemedText>
        <ActionButton label="Back to planning" onPress={() => router.back()} />
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.screen}>
      <View style={styles.header}>
        <ThemedText type="small" themeColor="textSecondary">
          {activeTrip.title}
        </ThemedText>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}>
          {activeTrip.destinations.map((candidate) => {
            const selected = candidate.id === destination?.id;
            return (
              <Pressable
                key={candidate.id}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setDestinationId(candidate.id)}
                style={[
                  styles.chip,
                  { backgroundColor: selected ? theme.accent : theme.backgroundElement },
                ]}>
                <ThemedText
                  type="small"
                  style={{ color: selected ? theme.onAccent : theme.text }}>
                  {candidate.name}
                </ThemedText>
              </Pressable>
            );
          })}
        </ScrollView>

        <UniversalSearchBar
          value={query}
          onChangeText={setQuery}
          placeholder="Search a place, cafe, museum…"
        />

        <ThemedText type="small" themeColor="textSecondary">
          {searchEnabled
            ? activeQuery.isFetching
              ? `Searching for “${debouncedQuery}”…`
              : `Results for “${debouncedQuery}”`
            : destination
              ? `Popular near ${destination.name}`
              : 'Pick a destination'}
          {activeQuery.data?.cached ? ' · offline results' : ''}
        </ThemedText>

        {storeError ? (
          <View style={styles.inlineError}>
            <ThemedText type="small" themeColor="danger" style={styles.flex}>
              {storeError}
            </ThemedText>
            <Pressable accessibilityRole="button" onPress={dismissError} hitSlop={8}>
              <ThemedText type="smallBold" themeColor="textSecondary">
                ✕
              </ThemedText>
            </Pressable>
          </View>
        ) : null}
      </View>

      <FlatList
        data={places}
        keyExtractor={(place) => place.id}
        renderItem={({ item }) => (
          <PlaceCard
            place={item}
            added={addedIds.has(item.id)}
            onAdd={(place) => void handleAdd(place)}
          />
        )}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + 120 }]}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          activeQuery.isFetching ? (
            <View style={styles.centered}>
              <ActivityIndicator />
            </View>
          ) : errorMessage ? (
            <ThemedView type="backgroundElement" style={styles.notice}>
              <ThemedText type="smallBold">Places are unavailable</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {errorMessage}
              </ThemedText>
              <ActionButton label="Retry" compact onPress={() => void activeQuery.refetch()} />
            </ThemedView>
          ) : (
            <ThemedView type="backgroundElement" style={styles.notice}>
              <ThemedText type="smallBold">
                {searchEnabled ? 'No matches' : 'Nothing to show yet'}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {searchEnabled
                  ? 'Try a shorter or different search.'
                  : 'Popular places appear here once the API is reachable. Searches are cached for offline use.'}
              </ThemedText>
            </ThemedView>
          )
        }
      />

      <View
        style={[
          styles.footer,
          {
            paddingBottom: insets.bottom + Spacing.two,
            backgroundColor: theme.background,
            borderTopColor: theme.backgroundSelected,
          },
        ]}>
        <ThemedText type="small" style={styles.flex} themeColor="textSecondary">
          {pluralize(itinerary.length, 'place')} in trip{addingId ? ' · adding…' : ''}
        </ThemedText>
        <ActionButton label="Open timeline" compact onPress={() => router.push({ pathname: '/trip/[id]/timeline', params: { id: activeTrip.id } })} />
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  emptyScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    padding: Spacing.four,
  },
  centerText: {
    textAlign: 'center',
  },
  header: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.two,
  },
  chips: {
    gap: Spacing.two,
  },
  chip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
    borderRadius: Spacing.four,
  },
  inlineError: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  flex: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    gap: Spacing.two,
  },
  separator: {
    height: Spacing.two,
  },
  centered: {
    paddingVertical: Spacing.five,
    alignItems: 'center',
  },
  notice: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
