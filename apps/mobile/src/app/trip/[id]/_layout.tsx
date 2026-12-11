import { Tabs, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

import { useTripStore } from '@/store/tripStore';

export default function TripLayout() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const selectTrip = useTripStore((state) => state.selectTrip);
  const activeTrip = useTripStore((s) => s.activeTrip);

  useEffect(() => {
    if (id && activeTrip?.id !== id) void selectTrip(id);
  }, [id, activeTrip?.id, selectTrip]);

  return (
    <Tabs screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="places" options={{ title: 'Places' }} />
      <Tabs.Screen name="timeline" options={{ title: 'Timeline' }} />
    </Tabs>
  );
}
