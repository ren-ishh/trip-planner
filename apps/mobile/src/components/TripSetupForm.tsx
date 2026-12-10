import * as Shared from '@trip/shared';
import { useQuery } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useTheme } from '@/hooks/use-theme';
import { searchPlaces } from '@/services/places';
import { useTripStore, type NewTripInput } from '@/store/tripStore';
import { addDays, formatDate, todayStr } from '@/utils/dateHelpers';

import { ActionButton } from './ActionButton';
import { NumberStepper } from './NumberStepper';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';
import { UniversalSearchBar } from './UniversalSearchBar';

type SelectedDestination = {
  key: string;
  name: string;
  location: Shared.LatLng;
  nights: number;
};

const PACES: Array<{ value: Shared.Trip['pace']; label: string; hint: string }> = [
  { value: 'relaxed', label: 'Relaxed', hint: '2–3 places a day' },
  { value: 'balanced', label: 'Balanced', hint: '3–4 places a day' },
  { value: 'packed', label: 'Packed', hint: '5+ places a day' },
];

export type TripSetupFormProps = {
  onCreated?: () => void;
  onCancel?: () => void;
};

export function TripSetupForm({ onCreated, onCancel }: TripSetupFormProps) {
  const theme = useTheme();
  const createTrip = useTripStore((state) => state.createTrip);

  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState(todayStr());
  const [pace, setPace] = useState<Shared.Trip['pace']>('balanced');
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [seniors, setSeniors] = useState(0);
  const [destinations, setDestinations] = useState<SelectedDestination[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const debouncedQuery = useDebouncedValue(searchQuery, 350).trim();
  const searchEnabled = debouncedQuery.length >= 2;

  const search = useQuery({
    queryKey: ['places', 'search', debouncedQuery],
    queryFn: ({ signal }) => searchPlaces(debouncedQuery, undefined, signal),
    enabled: searchEnabled,
    staleTime: 120_000,
  });

  const [manualOpen, setManualOpen] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualLat, setManualLat] = useState('');
  const [manualLng, setManualLng] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const totalNights = destinations.reduce((sum, destination) => sum + destination.nights, 0);
  const tripDays = Math.max(1, totalNights);
  const endDate = addDays(startDate, tripDays - 1);

  const isSelected = (location: Shared.LatLng) =>
    destinations.some(
      (destination) =>
        destination.location.lat === location.lat && destination.location.lng === location.lng
    );

  const addDestination = (name: string, location: Shared.LatLng) => {
    setDestinations((current) => {
      if (current.some((destination) => destination.location.lat === location.lat && destination.location.lng === location.lng)) {
        return current;
      }
      return [
        ...current,
        { key: Crypto.randomUUID(), name, location, nights: 1 },
      ];
    });
    setSearchQuery('');
  };

  const addManualDestination = () => {
    const name = manualName.trim();
    const lat = Number(manualLat.replace(',', '.'));
    const lng = Number(manualLng.replace(',', '.'));

    if (!name) {
      setManualError('Give the destination a name.');
      return;
    }
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      setManualError('Latitude must be between -90 and 90.');
      return;
    }
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      setManualError('Longitude must be between -180 and 180.');
      return;
    }

    addDestination(name, { lat, lng });
    setManualName('');
    setManualLat('');
    setManualLng('');
    setManualError(null);
    setManualOpen(false);
  };

  const moveDestination = (index: number, direction: -1 | 1) => {
    setDestinations((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const updateNights = (key: string, nights: number) => {
    setDestinations((current) =>
      current.map((destination) => (destination.key === key ? { ...destination, nights } : destination))
    );
  };

  const removeDestination = (key: string) => {
    setDestinations((current) => current.filter((destination) => destination.key !== key));
  };

  const handleCreate = async () => {
    setFormError(null);
    setSubmitting(true);

    const input: NewTripInput = {
      title,
      startDate,
      pace,
      travelers: { adults, children, seniors },
      destinations: destinations.map((destination) => ({
        name: destination.name,
        location: destination.location,
        nights: destination.nights,
      })),
    };

    try {
      await createTrip(input);
      onCreated?.();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not create the trip.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <ThemedText type="small" themeColor="textSecondary">
        Plan offline. Everything is saved on this device.
      </ThemedText>

      <View style={styles.field}>
        <ThemedText type="small" themeColor="textSecondary">
          Trip name
        </ThemedText>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. Rajasthan in 5 days"
          placeholderTextColor={theme.textSecondary}
          accessibilityLabel="Trip name"
          style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
        />
      </View>

      <View style={styles.field}>
        <ThemedText type="small" themeColor="textSecondary">
          Start date
        </ThemedText>
        <View style={[styles.rowCard, { backgroundColor: theme.backgroundElement }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous day"
            hitSlop={8}
            onPress={() => setStartDate(addDays(startDate, -1))}>
            <ThemedText type="smallBold">‹</ThemedText>
          </Pressable>
          <ThemedText type="smallBold">{formatDate(startDate)}</ThemedText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next day"
            hitSlop={8}
            onPress={() => setStartDate(addDays(startDate, 1))}>
            <ThemedText type="smallBold">›</ThemedText>
          </Pressable>
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {tripDays} {tripDays === 1 ? 'day' : 'days'} · ends {formatDate(endDate)}
        </ThemedText>
      </View>

      <View style={styles.field}>
        <ThemedText type="small" themeColor="textSecondary">
          Pace
        </ThemedText>
        <View style={styles.paceRow}>
          {PACES.map((option) => {
            const selected = pace === option.value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => setPace(option.value)}
                style={[
                  styles.paceOption,
                  {
                    backgroundColor: selected ? theme.accent : theme.backgroundElement,
                  },
                ]}>
                <ThemedText
                  type="smallBold"
                  style={{ color: selected ? theme.onAccent : theme.text }}>
                  {option.label}
                </ThemedText>
                <ThemedText
                  type="small"
                  style={{ color: selected ? theme.onAccent : theme.textSecondary }}>
                  {option.hint}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.field}>
        <ThemedText type="small" themeColor="textSecondary">
          Travelers
        </ThemedText>
        <ThemedView type="backgroundElement" style={styles.card}>
          <NumberStepper label="Adults" value={adults} min={1} max={20} onChange={setAdults} />
          <NumberStepper label="Children" value={children} min={0} max={20} onChange={setChildren} />
          <NumberStepper label="Seniors" value={seniors} min={0} max={20} onChange={setSeniors} />
        </ThemedView>
      </View>

      <View style={styles.field}>
        <ThemedText type="small" themeColor="textSecondary">
          Destinations
        </ThemedText>

        {destinations.length === 0 ? (
          <ThemedText type="small" themeColor="textSecondary">
            Search for a city or landmark below. The first destination is also the trip&apos;s
            starting point.
          </ThemedText>
        ) : (
          <View style={styles.destinationList}>
            {destinations.map((destination, index) => (
              <ThemedView
                key={destination.key}
                type="backgroundElement"
                style={styles.destinationRow}>
                <View style={styles.destinationInfo}>
                  <ThemedText type="smallBold">
                    {index + 1}. {destination.name}
                  </ThemedText>
                  <NumberStepper
                    label="Nights"
                    value={destination.nights}
                    min={0}
                    max={30}
                    onChange={(nights) => updateNights(destination.key, nights)}
                  />
                </View>
                <View style={styles.destinationActions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Move ${destination.name} earlier`}
                    accessibilityState={{ disabled: index === 0 }}
                    disabled={index === 0}
                    hitSlop={8}
                    onPress={() => moveDestination(index, -1)}>
                    <ThemedText
                      type="smallBold"
                      themeColor={index === 0 ? 'textSecondary' : 'text'}>
                      ↑
                    </ThemedText>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Move ${destination.name} later`}
                    accessibilityState={{ disabled: index === destinations.length - 1 }}
                    disabled={index === destinations.length - 1}
                    hitSlop={8}
                    onPress={() => moveDestination(index, 1)}>
                    <ThemedText
                      type="smallBold"
                      themeColor={index === destinations.length - 1 ? 'textSecondary' : 'text'}>
                      ↓
                    </ThemedText>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${destination.name}`}
                    hitSlop={8}
                    onPress={() => removeDestination(destination.key)}>
                    <ThemedText type="smallBold" themeColor="danger">
                      ✕
                    </ThemedText>
                  </Pressable>
                </View>
              </ThemedView>
            ))}
          </View>
        )}

        <UniversalSearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search a city or landmark"
        />

        {searchEnabled ? (
          <View style={styles.searchResults}>
            {search.isFetching ? <ActivityIndicator /> : null}
            {search.error ? (
              <ThemedText type="small" themeColor="textSecondary">
                Search is unavailable right now. You can add coordinates manually.
              </ThemedText>
            ) : null}
            {search.data?.cached ? (
              <ThemedText type="small" themeColor="textSecondary">
                Showing offline results
              </ThemedText>
            ) : null}
            {search.data?.places.slice(0, 6).map((place) => {
              const selected = isSelected(place.location);
              return (
                <Pressable
                  key={place.id}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: selected }}
                  disabled={selected}
                  onPress={() => addDestination(place.name, place.location)}
                  style={[styles.resultRow, { borderColor: theme.backgroundSelected }]}>
                  <View style={styles.resultText}>
                    <ThemedText type="smallBold" numberOfLines={1}>
                      {place.name}
                    </ThemedText>
                    <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                      {place.category ?? 'Place'}
                      {place.rating !== null ? ` · ★ ${place.rating.toFixed(1)}` : ''}
                    </ThemedText>
                  </View>
                  <ThemedText type="smallBold" themeColor={selected ? 'textSecondary' : 'accent'}>
                    {selected ? 'Added' : 'Add'}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <ActionButton
          label={manualOpen ? 'Hide manual coordinates' : 'Add coordinates manually'}
          variant="secondary"
          compact
          onPress={() => setManualOpen((open) => !open)}
        />

        {manualOpen ? (
          <ThemedView type="backgroundElement" style={styles.card}>
            <TextInput
              value={manualName}
              onChangeText={setManualName}
              placeholder="Destination name"
              placeholderTextColor={theme.textSecondary}
              style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundSelected }]}
            />
            <View style={styles.manualRow}>
              <TextInput
                value={manualLat}
                onChangeText={setManualLat}
                placeholder="Latitude"
                keyboardType="numbers-and-punctuation"
                placeholderTextColor={theme.textSecondary}
                style={[
                  styles.input,
                  styles.manualInput,
                  { color: theme.text, backgroundColor: theme.backgroundSelected },
                ]}
              />
              <TextInput
                value={manualLng}
                onChangeText={setManualLng}
                placeholder="Longitude"
                keyboardType="numbers-and-punctuation"
                placeholderTextColor={theme.textSecondary}
                style={[
                  styles.input,
                  styles.manualInput,
                  { color: theme.text, backgroundColor: theme.backgroundSelected },
                ]}
              />
            </View>
            {manualError ? (
              <ThemedText type="small" themeColor="danger">
                {manualError}
              </ThemedText>
            ) : null}
            <ActionButton label="Add destination" compact onPress={addManualDestination} />
          </ThemedView>
        ) : null}
      </View>

      {formError ? (
        <ThemedText type="small" themeColor="danger">
          {formError}
        </ThemedText>
      ) : null}

      <ActionButton
        label={`Create trip · ${tripDays} ${tripDays === 1 ? 'day' : 'days'}`}
        onPress={handleCreate}
        disabled={destinations.length === 0 || title.trim().length === 0}
        loading={submitting}
      />

      {onCancel ? (
        <ActionButton label="Back to trips" variant="secondary" onPress={onCancel} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.three,
  },
  field: {
    gap: Spacing.two,
  },
  input: {
    minHeight: 48,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    fontSize: 16,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    minHeight: 48,
  },
  paceRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  paceOption: {
    flex: 1,
    borderRadius: Spacing.two,
    padding: Spacing.two,
    gap: Spacing.half,
  },
  card: {
    borderRadius: Spacing.two,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  destinationList: {
    gap: Spacing.two,
  },
  destinationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Spacing.two,
    padding: Spacing.three,
  },
  destinationInfo: {
    flex: 1,
    gap: Spacing.one,
  },
  destinationActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  searchResults: {
    gap: Spacing.two,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.two,
  },
  resultText: {
    flex: 1,
    gap: Spacing.half,
  },
  manualRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  manualInput: {
    flex: 1,
  },
});
