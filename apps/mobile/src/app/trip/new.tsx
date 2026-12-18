import { useLocalSearchParams } from 'expo-router';
import { TripSetupForm } from '@/components/TripSetupForm';
import { useTripStore } from '@/store/tripStore';
import { routes } from '@/services/guide';

export default function NewTrip() {
  const { edit, route } = useLocalSearchParams<{ edit?: string; route?: string }>();
  const plan = useTripStore((s) => s.plans.find((p) => p.trip.id === edit));
  return <TripSetupForm plan={plan} template={routes.find((r) => r.id === route)} />;
}
