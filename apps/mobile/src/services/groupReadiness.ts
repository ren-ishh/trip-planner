import { travelSegments, timing, journeyOptions } from './journey';
import type { Plan } from '../store/plan';
import { dayCount } from '../utils/dateHelpers';

/** A read-only summary of planning gaps, not reservation verification. */
export function groupReadiness(plan: Plan) {
  const { trip, kit, items, summary } = plan;
  const route = travelSegments(trip,kit);
  const bookings = kit?.bookings ?? {};
  const days = dayCount(trip.startDate, trip.endDate);
  const scheduled = summary
    ? items.filter((item) => item.dayIndex >= 0 && item.dayIndex < days).length
    : 0;
  const transport = { missing: 0, arrivalUnknown: 0, confirmationMissing: 0 };
  const stays = { needed: 0, missing: 0, confirmationMissing: 0, datesUncertain: 0 };
  const currentBookings = new Set<string>();
  let stale = 0;
  let pending = 0;
  for (const segment of route) {
    const leg = kit?.legs[segment.id];
    const transit = leg && timing(segment, leg,journeyOptions(kit,segment,leg));
    const transportKey = 'leg/' + segment.id;
    const transportRecord = bookings[transportKey];
    currentBookings.add(transportKey);
    if (!leg) transport.missing++;
    else if (leg.mode !== 'own_vehicle') {
      if (!leg.arrival) transport.arrivalUnknown++;
      if (!transportRecord || transportRecord.state !== 'booked' ||
        transportRecord.date !== segment.date || transportRecord.mode !== leg.mode) {
        transport.confirmationMissing++;
      }
    }
    if (transportRecord && (!leg || leg.mode === 'own_vehicle' ||
      transportRecord.date !== segment.date || transportRecord.mode !== leg.mode)) stale++;
    else if (transportRecord?.state === 'pending') pending++;

    const stayKey = 'stay/' + segment.to.id;
    const stayRecord = bookings[stayKey];
    currentBookings.add(stayKey);
    if (segment.to.nights > 0 && (!leg || transit?.arrival == null)) {
      stays.datesUncertain++;
      // A stay selected before journey times are known must not be presented as confirmed.
      if (stayRecord?.state === 'pending') pending++;
      continue;
    }
    const needsStay = (transit?.nights ?? segment.to.nights) > 0;
    if (needsStay) {
      stays.needed++;
      if (!kit?.stays[segment.to.id]) stays.missing++;
      else if (!stayRecord || stayRecord.state !== 'booked' ||
        stayRecord.date !== (transit?.checkIn ?? segment.date)) stays.confirmationMissing++;
    }
    if (stayRecord && (!needsStay || !kit?.stays[segment.to.id] ||
      stayRecord.date !== (transit?.checkIn ?? segment.date))) stale++;
    else if (stayRecord?.state === 'pending') pending++;
  }
  stale += Object.keys(bookings).filter((key) => !currentBookings.has(key)).length;
  const tasks = (kit?.tasks ?? []).filter((task) => !task.deviceOnly);
  return {
    visits: { selected: items.length, scheduled, unscheduled: items.length - scheduled },
    transport: { total: route.length, ...transport },
    stays,
    bookings: { pending, stale },
    checklist: { total: tasks.length, done: tasks.filter((task) => task.done).length },
  };
}
