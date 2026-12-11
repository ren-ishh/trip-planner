import { router } from 'expo-router';
import { SafeAreaView, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { TripSetupForm } from '@/components/TripSetupForm';
import { Spacing } from '@/constants/theme';
import { useTripStore } from '@/store/tripStore';

export default function NewTripScreen() {
  const status = useTripStore((state) => state.status);
  const trips = useTripStore((state) => state.trips);

  const navigateToTrip = () => {
    const trip = useTripStore.getState().activeTrip;
    if (trip) {
      router.push({ pathname: '/trip/[id]/places', params: { id: trip.id } });
    }
  };

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.safeArea}>
        <ThemedView style={styles.container}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.headerSub}>
            Guest mode · works offline
          </ThemedText>
          <ThemedText type="subtitle" style={styles.headerTitle}>
            New Trip
          </ThemedText>
          {status === 'error' && trips.length === 0 ? (
            <ThemedView type="backgroundElement" style={styles.notice}>
              <ThemedText type="smallBold">Could not open local storage</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {useTripStore.getState().error ?? 'Unknown error.'}
              </ThemedText>
            </ThemedView>
          ) : null}
          <TripSetupForm
            onCreated={navigateToTrip}
            onCancel={trips.length > 0 ? () => router.back() : undefined}
          />
        </ThemedView>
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
  container: {
    flex: 1,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.five,
  },
  headerSub: {
    marginBottom: Spacing.one,
  },
  headerTitle: {
    marginBottom: Spacing.four,
  },
  notice: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
    marginBottom: Spacing.three,
    alignItems: 'flex-start',
  },
});