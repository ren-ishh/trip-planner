import { segmentsFor } from './journey';
import { dayCount } from '../utils/dateHelpers';
import type { Plan } from '../store/plan';

export function dayContext(plan: Plan, day: number) {
  const route = segmentsFor(plan.trip);
  const arrivals = route.filter(s => s.day === day);
  const active = route.filter(s => s.day <= day).at(-1);
  const returning = plan.kit?.quickPlan?.roundTrip && day === dayCount(plan.trip.startDate, plan.trip.endDate) - 1;
  const names = arrivals.length ? arrivals.map(s => s.to.name) : active ? [active.to.name] : [];
  if (returning) names.push(plan.trip.originName);
  return {
    label: returning ? (arrivals.length ? 'Arrival & return' : 'Return') : arrivals.length ? day === 0 ? 'Arrival' : 'Transfer' : 'Full day',
    city: [...new Set(names)].join(' → '),
  };
}
