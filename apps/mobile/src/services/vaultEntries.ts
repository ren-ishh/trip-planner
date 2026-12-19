import type { Plan } from '../store/plan';

export function vaultEntries(plans: readonly Pick<Plan, 'trip' | 'kit'>[], tripId?: string) {
  return plans.flatMap(({ trip, kit }) =>
    !tripId || trip.id === tripId
      ? (kit?.tickets ?? []).map((ticket) => ({ trip, ticket }))
      : []
  );
}
