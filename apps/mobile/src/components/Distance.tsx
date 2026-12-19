import { distanceLabel, usePreferences } from '@/services/preferences';

export function Distance({ km, digits = 1 }: { km: number; digits?: number }) {
  const unit = usePreferences((s) => s.unit);
  return distanceLabel(km, unit, digits);
}
