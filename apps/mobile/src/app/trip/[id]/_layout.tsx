import { Tabs, Stack } from 'expo-router';
import { useEffect } from 'react';

import { useTripStore } from '@/store/tripStore';

export default function TripLayout() {
  const activeTrip = useTripStore((state) => state.activeTrip);
  const selectTrip = useTripStore((state) => state.selectTrip);

  // Auto-select this trip when navigating into it
  const tripId = useTripStore.getState().activeTrip?.id;

  useEffect(() => {
    const routeId = useTripStore.getState().activeTrip?.id;
  }, []);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
      }}>
      <Tabs.Screen
        name="places"
        options={{
          title: 'Places',
        }}
      />
      <Tabs.Screen
        name="timeline"
        options={{
          title: 'Timeline',
        }}
      />
    </Tabs>
  );
}