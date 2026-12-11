import type * as Shared from '@trip/shared';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/ActionButton';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { TimelineDaySection } from '@/components/TimelineDaySection';
import { Spacing } from '@/constants/theme';
import { useTripStore } from '@/store/tripStore';
import {
  eachDay,
  formatDateRange,
  formatDuration,
  pluralize,
} from '@/utils/dateHelpers';
import { travelMinutes } from '@/utils/haversine';

export default function TimelineScreen() {
  const insets = useSafeAreaInsets();
  const activeTrip = useTripStore((state) => state.activeTrip);
  const itinerary = useTripStore((state) => state.itinerary);
  const optimizing = useTripStore((state) => state.optimizing);
  const lastOptimize = useTripStore((state) => state.lastOptimize);
  const error = useTripStore((state) => state.error);
  const optimizeItinerary = useTripStore((state) => state.optimizeItinerary);
  const toggleVisited = useTripStore((state) => state.toggleVisited);
  const removeItem = useTripStore((state) => state.removeItem);
  const dismissError = useTripStore((state) => state.dismissError);

  const days = activeTrip ? eachDay(activeTrip.startDate, activeTrip.endDate) : [];
  const dayTotal = days.length;

  const byDay = new Map<number, Shared.ItineraryItem[]>();
  for (let index = 0; index < dayTotal; index += 1) byDay.set(index, []);

  const unscheduled: Shared.ItineraryItem[] = [];
  for (const item of itinerary) {
    const bucket = byDay.get(item.dayIndex);
    if (bucket) bucket.push(item);
    else unscheduled.push(item);
  }
  for (const items of byDay.values()) items.sort((a, b) => a.position - b.position);
  unscheduled.sort((a, b) => a.position - b.position);

  let travelTotal = 0;
  let visitTotal = 0;
  if (activeTrip) {
    for (let index = 0; index < dayTotal; index += 1) {
      let previous = activeTrip.origin;
      for (const item of byDay.get(index) ?? []) {
        travelTotal += travelMinutes(previous, item.place.location);
        visitTotal += item.place.durationMin;
        previous = item.place.location;
      }
    }
  }

  if (!activeTrip) {
    return (
      <ThemedView style={styles.emptyScreen}>
        <ThemedText type="subtitle">No trip yet</ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
          Create a trip first, then build its timeline.
        </ThemedText>
        <ActionButton label="Back to planning" onPress={() => router.back()} />
      </ThemedView>
    );
  }

  const isEmpty = itinerary.length === 0;

  return (
    <ThemedView style={styles.screen}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + Spacing.five },
        ]}
        showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <ThemedText type="subtitle">{activeTrip.title}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {formatDateRange(activeTrip.startDate, activeTrip.endDate)} ·{' '}
            {pluralize(dayTotal, 'day')}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {pluralize(itinerary.length, 'place')} · {formatDuration(visitTotal)} visiting ·{' '}
            {formatDuration(travelTotal)} travel
          </ThemedText>
        </View>

        {error ? (
          <ThemedView type="backgroundElement" style={styles.notice}>
            <ThemedText type="small" themeColor="danger">
              {error}
            </ThemedText>
            <ActionButton label="Dismiss" variant="secondary" compact onPress={dismissError} />
          </ThemedView>
        ) : null}

        {isEmpty ? (
          <ThemedView type="backgroundElement" style={styles.notice}>
            <ThemedText type="smallBold">No places yet</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Add places from the search screen, then optimize to spread them across your days.
            </ThemedText>
            <ActionButton
              label="Find places"
              compact
              onPress={() => router.push({ pathname: '/trip/[id]/places', params: { id: activeTrip.id } })}
            />
          </ThemedView>
        ) : (
          <ThemedView type="backgroundElement" style={styles.optimizeCard}>
            <ThemedText type="smallBold">Optimize the route</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Packs places into {pluralize(dayTotal, 'day')} using visit length, opening hours and
              travel time. Places that don&apos;t fit are kept as unscheduled.
            </ThemedText>
            <ActionButton
              label={optimizing ? 'Optimizing…' : 'Optimize route'}
              onPress={() => void optimizeItinerary()}
              loading={optimizing}
            />
          </ThemedView>
        )}

        {lastOptimize ? (
          <ThemedView type="backgroundElement" style={styles.notice}>
            <ThemedText type="smallBold">
              {lastOptimize.savedMin > 0
                ? `Saved ${formatDuration(lastOptimize.savedMin)} of travel`
                : 'Route updated'}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Travel {formatDuration(lastOptimize.optimizedTravelMin)} (was{' '}
              {formatDuration(lastOptimize.unoptimizedTravelMin)})
            </ThemedText>
          </ThemedView>
        ) : null}

        {days.map((date, dayIndex) => (
          <TimelineDaySection
            key={date}
            dayIndex={dayIndex}
            date={date}
            items={byDay.get(dayIndex) ?? []}
            anchor={activeTrip.origin}
            onToggleVisited={(itemId) => void toggleVisited(itemId)}
            onRemove={(itemId) => void removeItem(itemId)}
          />
        ))}

        {unscheduled.length > 0 ? (
          <View style={styles.unscheduled}>
            <TimelineDaySection
              dayIndex={dayTotal}
              date={activeTrip.endDate}
              title="Unscheduled"
              items={unscheduled}
              anchor={activeTrip.origin}
              onToggleVisited={(itemId) => void toggleVisited(itemId)}
              onRemove={(itemId) => void removeItem(itemId)}
            />
          </View>
        ) : null}
      </ScrollView>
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
  content: {
    padding: Spacing.three,
    gap: Spacing.four,
  },
  header: {
    gap: Spacing.one,
  },
  notice: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
    alignItems: 'flex-start',
  },
  optimizeCard: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  unscheduled: {
    paddingTop: Spacing.two,
  },
});
