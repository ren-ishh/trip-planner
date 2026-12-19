import { useLocalSearchParams } from 'expo-router';
import { TripSetupForm } from '@/components/TripSetupForm';
import { useTripStore } from '@/store/tripStore';
import { routes } from '@/services/guide';

export default function NewTrip() {
  const { edit, route, fromExplore } = useLocalSearchParams<{
    edit?: string;
    route?: string;
    fromExplore?: string;
  }>();
  const plan = useTripStore((s) => s.plans.find((p) => p.trip.id === edit));
  const draft = useTripStore((s) => s.draft);
  const seed = !edit && !route && draft?.destination.id === fromExplore ? draft : undefined;
  return <TripSetupForm seed={seed} plan={plan} template={routes.find((r) => r.id === route)} />;
}
