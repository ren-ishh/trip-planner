import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/ActionButton';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { TripSetupForm } from '@/components/TripSetupForm';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTripStore } from '@/store/tripStore';
import { dayCount, formatDateRange, pluralize } from '@/utils/dateHelpers';

const PACE_LABEL: Record<string, string> = {
  relaxed: 'Relaxed',
  balanced: 'Balanced',
  packed: 'Packed',
};

export default function PlanScreen() {
  const status = useTripStore((state) => state.status);
  const error = useTripStore((state) => state.error);
  const trips = useTripStore((state) => state.trips);
  const activeTrip = useTripStore((state) => state.activeTrip);
  const itinerary = useTripStore((state) => state.itinerary);
  const selectTrip = useTripStore((state) => state.selectTrip);
  const deleteTrip = useTripStore((state) => state.deleteTrip);
  const hydrate = useTripStore((state) => state.hydrate);
  const dismissError = useTripStore((state) => state.dismissError);

  const [creating, setCreating] = useState(false);
  const showSetup = creating || !activeTrip;

  const days = activeTrip ? dayCount(activeTrip.startDate, activeTrip.endDate) : 0;
  const visited = itinerary.filter((item) => item.visited).length;

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.container}>
            {status === 'loading' || status === 'idle' ? (
              <View style={styles.centered}>
                <ActivityIndicator />
                <ThemedText type="small" themeColor="textSecondary">
                  Loading your trips…
                </ThemedText>
              </View>
            ) : null}

            {status === 'error' && !activeTrip ? (
              <ThemedView type="backgroundElement" style={styles.notice}>
                <ThemedText type="smallBold">Could not open local storage</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {error ?? 'Unknown error.'}
                </ThemedText>
                <ActionButton label="Try again" compact onPress={() => void hydrate()} />
              </ThemedView>
            ) : null}

            {showSetup && status !== 'loading' && status !== 'idle' ? (
              <>
                <View style={styles.header}>
                  <ThemedText type="small" themeColor="textSecondary">
                    Guest mode · works offline
                  </ThemedText>
                  <ThemedText type="subtitle">Plan a trip</ThemedText>
                </View>
                <TripSetupForm
                  onCreated={() => setCreating(false)}
                  onCancel={
                    creating && trips.length > 0 ? () => setCreating(false) : undefined
                  }
                />
              </>
            ) : null}

            {activeTrip && !showSetup ? (
              <>
                <View style={styles.header}>
                  <ThemedText type="small" themeColor="textSecondary">
                    Current trip
                  </ThemedText>
                  <ThemedText type="subtitle">{activeTrip.title}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {formatDateRange(activeTrip.startDate, activeTrip.endDate)} ·{' '}
                    {pluralize(days, 'day')}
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

                <ThemedView type="backgroundElement" style={styles.stats}>
                  <View style={styles.stat}>
                    <ThemedText type="subtitle">{days}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {days === 1 ? 'day' : 'days'}
                    </ThemedText>
                  </View>
                  <View style={styles.stat}>
                    <ThemedText type="subtitle">{itinerary.length}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {itinerary.length === 1 ? 'place' : 'places'}
                    </ThemedText>
                  </View>
                  <View style={styles.stat}>
                    <ThemedText type="subtitle">{visited}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      visited
                    </ThemedText>
                  </View>
                </ThemedView>

                <View style={styles.section}>
                  <ThemedText type="smallBold">Trip details</ThemedText>
                  <ThemedView type="backgroundElement" style={styles.card}>
                    <View style={styles.detailRow}>
                      <ThemedText type="small" themeColor="textSecondary">
                        Starting point
                      </ThemedText>
                      <ThemedText type="smallBold">{activeTrip.originName}</ThemedText>
                    </View>
                    <View style={styles.detailRow}>
                      <ThemedText type="small" themeColor="textSecondary">
                        Pace
                      </ThemedText>
                      <ThemedText type="smallBold">
                        {PACE_LABEL[activeTrip.pace] ?? activeTrip.pace}
                      </ThemedText>
                    </View>
                    <View style={styles.detailRow}>
                      <ThemedText type="small" themeColor="textSecondary">
                        Travelers
                      </ThemedText>
                      <ThemedText type="smallBold">
                        {pluralize(
                          activeTrip.travelers.adults +
                            activeTrip.travelers.children +
                            activeTrip.travelers.seniors,
                          'person',
                          'people'
                        )}
                      </ThemedText>
                    </View>
                  </ThemedView>
                </View>

                <View style={styles.section}>
                  <ThemedText type="smallBold">Destinations</ThemedText>
                  <ThemedView type="backgroundElement" style={styles.card}>
                    {activeTrip.destinations.map((destination, index) => (
                      <View key={destination.id} style={styles.destinationRow}>
                        <ThemedText type="smallBold" style={styles.destinationIndex}>
                          {index + 1}
                        </ThemedText>
                        <ThemedText type="small" style={styles.destinationName} numberOfLines={1}>
                          {destination.name}
                        </ThemedText>
                        <ThemedText type="small" themeColor="textSecondary">
                          {destination.nights === 0
                            ? 'day trip'
                            : pluralize(destination.nights, 'night')}
                        </ThemedText>
                      </View>
                    ))}
                  </ThemedView>
                </View>

                <View style={styles.actions}>
                  <ActionButton
                    label="Find places"
                    onPress={() => router.push('/places')}
                  />
                  <ActionButton
                    label={`Timeline · ${pluralize(itinerary.length, 'place')}`}
                    variant="secondary"
                    onPress={() => router.push('/timeline')}
                  />
                </View>

                {trips.length > 1 ? (
                  <View style={styles.section}>
                    <ThemedText type="smallBold">Your trips</ThemedText>
                    <View style={styles.tripList}>
                      {trips.map((trip) => {
                        const selected = trip.id === activeTrip.id;
                        return (
                          <ThemedView
                            key={trip.id}
                            type={selected ? 'backgroundSelected' : 'backgroundElement'}
                            style={styles.tripRow}>
                            <View style={styles.tripText}>
                              <ThemedText type="smallBold" numberOfLines={1}>
                                {trip.title}
                              </ThemedText>
                              <ThemedText type="small" themeColor="textSecondary">
                                {formatDateRange(trip.startDate, trip.endDate)}
                              </ThemedText>
                            </View>
                            {!selected ? (
                              <ActionButton
                                label="Open"
                                variant="secondary"
                                compact
                                onPress={() => void selectTrip(trip.id)}
                              />
                            ) : null}
                          </ThemedView>
                        );
                      })}
                    </View>
                  </View>
                ) : null}

                <ActionButton
                  label="Start a new trip"
                  variant="secondary"
                  onPress={() => setCreating(true)}
                />

                <ActionButton
                  label="Delete this trip"
                  variant="secondary"
                  onPress={() =>
                    Alert.alert(
                      'Delete trip?',
                      `“${activeTrip.title}” and its places will be removed from this device.`,
                      [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Delete',
                          style: 'destructive',
                          onPress: () => {
                            setCreating(false);
                            void deleteTrip(activeTrip.id);
                          },
                        },
                      ]
                    )
                  }
                />
              </>
            ) : null}
          </View>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.five,
    alignItems: 'center',
  },
  container: {
    width: '100%',
    maxWidth: MaxContentWidth,
    gap: Spacing.four,
  },
  centered: {
    paddingVertical: Spacing.six,
    alignItems: 'center',
    gap: Spacing.two,
  },
  header: {
    gap: Spacing.one,
  },
  notice: {
    borderRadius: Spacing.two,
    padding: Spacing.three,
    gap: Spacing.two,
    alignItems: 'flex-start',
  },
  stats: {
    flexDirection: 'row',
    borderRadius: Spacing.three,
    padding: Spacing.three,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.half,
  },
  section: {
    gap: Spacing.two,
  },
  card: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  destinationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  destinationIndex: {
    minWidth: 20,
  },
  destinationName: {
    flex: 1,
  },
  actions: {
    gap: Spacing.two,
  },
  tripList: {
    gap: Spacing.two,
  },
  tripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Spacing.two,
    padding: Spacing.three,
  },
  tripText: {
    flex: 1,
    gap: Spacing.half,
  },
});
