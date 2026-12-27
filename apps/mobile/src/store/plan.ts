import { emptyKit, journeyOptions, minute, timing, segmentsFor, returnLegSegment, type Kit } from '../services/journey';
import {
  optimize,
  travelMinutes,
  pathTravelMinutes,
  earliestStart,
  windowsForDay,
  type ScheduleStep,
  haversineKm,
  ROAD_FACTOR,
} from '@trip/optimizer';
import { ItineraryItem, Place, OptimizeResult, type Trip, type LatLng } from '@trip/shared';
import { addDays, dayCount, weekdayIndex } from '../utils/dateHelpers';

// Local-only provenance never crosses the Places API boundary.
const LocalPlace = Place.omit({ source: true });
export type Stop =
  | Place
  | (ReturnType<typeof LocalPlace.parse> & {
      source: 'guide' | 'custom';
      approximate?: boolean;
    });
export type Item = Omit<ItineraryItem, 'place'> & { place: Stop };
export type Summary = Pick<
  OptimizeResult,
  'savedMin' | 'optimizedTravelMin' | 'unoptimizedTravelMin'
>;
export const summarySchema = OptimizeResult.pick({
  savedMin: true,
  optimizedTravelMin: true,
  unoptimizedTravelMin: true,
});
export type Plan = { kit?: Kit; trip: Trip; items: Item[]; summary: Summary | null };

export function parsePlace(value: unknown): Stop {
  if (
    value &&
    typeof value === 'object' &&
    'source' in value &&
    (value.source === 'guide' || value.source === 'custom')
  ) {
    return {
      ...LocalPlace.parse(value),
      source: value.source,
      approximate: 'approximate' in value && value.approximate === true,
    };
  }
  return Place.parse(value);
}

export function roadKm(from: LatLng, to: LatLng) {
  return haversineKm(from, to) * ROAD_FACTOR;
}

export const paceWindows = {
  relaxed: {
    dayStartMin: 600,
    dayEndMin: 990,
    caption: '2–3 stops a day, with leisurely mornings',
  },
  balanced: { dayStartMin: 540, dayEndMin: 1080, caption: '3–5 stops a day, with room to linger' },
  packed: {
    dayStartMin: 480,
    dayEndMin: 1200,
    caption: '5 or more stops, from morning to evening',
  },
};

// A day trip between longer stays shares a date. Give each stop on that
// date its own slice of the available hours, in route order.
export function segments(trip: Trip) {
  const windows = paceWindows[trip.pace];
  const total = dayCount(trip.startDate, trip.endDate);
  let start = 0;
  const spans = trip.destinations.map((destination, i) => {
    const first = Math.min(start, total - 1);
    start += destination.nights;
    const end =
      i === trip.destinations.length - 1 ? total : Math.min(total, Math.max(first + 1, start));
    return { destination, first, end };
  });
  return spans.flatMap(({ destination, first, end }) => {
    const peers = spans.filter((s) => s.first === first);
    const rank = peers.findIndex((s) => s.destination.id === destination.id);
    const slice = (windows.dayEndMin - windows.dayStartMin) / peers.length;
    const group = (offset: number, days: number, dayStartMin: number, dayEndMin: number) => ({
      destination,
      offset,
      days,
      dayStartMin,
      dayEndMin,
      anchor: destination.location,
      avgSpeedKmh: 30,
      firstDayOfWeek: weekdayIndex(addDays(trip.startDate, offset)),
    });
    if (peers.length === 1)
      return [group(first, end - first, windows.dayStartMin, windows.dayEndMin)];
    const shared = group(
      first,
      1,
      Math.round(windows.dayStartMin + rank * slice),
      Math.round(windows.dayStartMin + (rank + 1) * slice),
    );
    return end > first + 1
      ? [shared, group(first + 1, end - first - 1, windows.dayStartMin, windows.dayEndMin)]
      : [shared];
  });
}

// Split only the days constrained by travel. Full days retain the optimizer's
// multi-day clustering and use the chosen hotel as the starting point.
function availableSegments(plan: Plan) {
  const route = segmentsFor(plan.trip);
  return segments(plan.trip).flatMap((segment) => {
    const stop = route.find((s) => s.to.id === segment.destination.id)!;
    const leg = plan.kit?.legs[stop.id];
    const anchor = plan.kit?.stays[stop.to.id]?.location ?? segment.anchor;
    const next = route[route.indexOf(stop) + 1];
    const outbound = next && plan.kit?.legs[next.id];
    const inbound = leg && timing(stop, leg,journeyOptions(plan.kit,stop,leg));
    const ready =
      stop.day * 1440 + (inbound?.ready ?? (inbound ? inbound.leave + inbound.before : 0)) +
      (plan.kit?.quickPlan && inbound?.ready != null ? 60 : 0);
    const leave = outbound ? next.day * 1440 + timing(next, outbound,journeyOptions(plan.kit,next,outbound)).leave : Infinity;
    const result: (typeof segment)[] = [];
    for (let i = 0; i < segment.days; i++) {
      const offset = segment.offset + i;
      const quick = plan.kit?.quickPlan;
      if (quick && ((quick.roundTrip && dayCount(plan.trip.startDate, plan.trip.endDate) > 1 &&
          offset === dayCount(plan.trip.startDate, plan.trip.endDate) - 1) ||
          (quick.suggestions[stop.id] && inbound?.ready == null && offset === stop.day))) continue;
      const dayStartMin = Math.max(segment.dayStartMin, ready - offset * 1440);
      // On a same-day round trip, don't schedule sightseeing beyond the
      // suggested return departure (or at all if the return time is unknown).
      const returned=plan.kit?.legs.return;
      const back=returnLegSegment(plan.trip);
      const returnLimit = quick?.roundTrip && dayCount(plan.trip.startDate, plan.trip.endDate) === 1
        ? returned ? timing(back,returned,journeyOptions(plan.kit,back,returned)).leave - 60 :
          quick.returning?.departure ? minute(quick.returning.departure) - 90 : 0
        : Infinity;
      const dayEndMin = Math.min(segment.dayEndMin, leave - offset * 1440, returnLimit);
      if (dayStartMin >= dayEndMin) continue;
      const last = result.at(-1);
      if (
        last &&
        last.offset + last.days === offset &&
        last.dayStartMin === dayStartMin &&
        last.dayEndMin === dayEndMin
      )
        last.days++;
      else
        result.push({
          ...segment,
          anchor,
          offset,
          days: 1,
          dayStartMin,
          dayEndMin,
          firstDayOfWeek: (segment.firstDayOfWeek + i) % 7,
        });
    }
    return result;
  });
}

export class PlanningConflict extends Error {}

type Window = ReturnType<typeof availableSegments>[number];

// Both preview and timeline must use identical travel, opening and timed entry rules.
// Keep fractional travel minutes so pinning the displayed visit never rounds it too early.
function walk(plan: Plan, s: Window, day: number, order: Item[]) {
  const weekday = (s.firstDayOfWeek + day - s.offset) % 7;
  const steps: ScheduleStep[] = [];
  let point = s.anchor;
  let time = s.dayStartMin;
  for (const { id, place } of order) {
    const travelMin = travelMinutes(point, place.location, s.avgSpeedKmh);
    const arrival = time + travelMin;
    const pin = plan.kit?.pins?.[id];
    if (pin && pin.date !== addDays(plan.trip.startDate, day)) break;
    const delay = plan.kit?.visitDelays?.[id];
    const notBefore = delay?.date === addDays(plan.trip.startDate,day) ? delay.notBefore : 0;
    const startMin = earliestStart(
      windowsForDay(place.openingHours, weekday),
      Math.max(arrival, pin?.start ?? 0, notBefore),
      place.durationMin,
    );
    if (startMin === null || (pin && startMin !== pin.start)) break;
    const endMin = startMin + place.durationMin;
    if (endMin > s.dayEndMin) break;
    steps.push({ id, startMin, endMin, travelMin, waitMin: startMin - arrival });
    point = place.location;
    time = endMin + (plan.kit?.quickPlan ? 15 : 0);
  }
  return steps;
}

function routeDays(plan: Plan, segment: Window, candidates: Item[]) {
  const pins = plan.kit?.pins ?? {};
  const byId = new Map(candidates.map((item) => [item.id, item]));
  const places = candidates.map((i) => ({ ...i.place, id: i.id, durationMin: i.place.durationMin + (plan.kit?.quickPlan ? 15 : 0) }));
  const result = OptimizeResult.parse(optimize({ ...segment, places }));
  if (!candidates.some((i) => pins[i.id])) {
    return result.days.map((d) => d.placeIds.map((id) => byId.get(id)!));
  }
  // Reserve timed entries first. Try the optimizer's preferred day, then retry
  // displaced visits elsewhere. Never let a flexible visit displace a pin.
  const days = result.days.map(({ dayIndex }) => {
    const date = addDays(plan.trip.startDate, segment.offset + dayIndex);
    const locked = candidates
      .filter((i) => pins[i.id]?.date === date)
      .sort((a, b) => pins[a.id].start - pins[b.id].start);
    const steps = walk(plan, segment, segment.offset + dayIndex, locked);
    const missed = locked[steps.length];
    if (missed)
      throw new PlanningConflict(
        'Cannot fit ' +
          missed.place.name +
          ' on ' +
          date +
          '. Check travel and opening hours or unpin it first.',
      );
    return locked;
  });
  function insert(item: Item, index: number) {
    const order = days[index];
    let best: Item[] | undefined;
    let cost = Infinity;
    for (let i = 0; i <= order.length; i++) {
      const next = [...order.slice(0, i), item, ...order.slice(i)];
      const steps = walk(plan, segment, segment.offset + index, next);
      if (steps.length !== next.length) continue;
      const minutes = steps.reduce((sum, step) => sum + step.travelMin, 0);
      if (minutes < cost) {
        best = next;
        cost = minutes;
      }
    }
    if (best) days[index] = best;
    return !!best;
  }
  const retry = [...result.unscheduled];
  for (const { dayIndex, placeIds } of result.days) {
    for (const id of placeIds) if (!pins[id] && !insert(byId.get(id)!, dayIndex)) retry.push(id);
  }
  for (const id of retry) if (!pins[id]) days.some((_, i) => insert(byId.get(id)!, i));
  return days;
}

export function optimizePlan(plan: Plan): Plan {
  // Explicit optimizer review recalculates from the original pacing rules.
  // Manual delay adjustments survive ordinary edits; a reviewed new route
  // resets them (Undo can restore the previous adjustment).
  if(plan.kit?.visitDelays)plan={...plan,kit:{...plan.kit,visitDelays:undefined}};
  const { trip, items } = plan;
  const scheduled = new Map<string, { dayIndex: number; position: number }>();
  let baseline = 0;
  let travel = 0;
  const positions = new Map<number, number>();
  for (const segment of availableSegments(plan)) {
    const candidates = items.filter(
      (i) => i.destinationId === segment.destination.id && !scheduled.has(i.id),
    );
    if (!candidates.length) continue;
    const days = routeDays(plan, segment, candidates);
    const minutes = (order: Item[]) =>
      pathTravelMinutes(
        segment.anchor,
        order.map((i) => i.place.location),
        segment.avgSpeedKmh,
      );
    for (const [index, order] of days.entries()) {
      const dayIndex = index + segment.offset;
      travel += minutes(order);
      for (const { id } of order) {
        const position = positions.get(dayIndex) ?? 0;
        scheduled.set(id, { dayIndex, position });
        positions.set(dayIndex, position + 1);
      }
    }
    // Compare the same visits in selection order, excluding unscheduled stops.
    const matched = candidates.filter((i) => scheduled.has(i.id));
    const size = Math.max(1, Math.ceil(matched.length / days.length));
    for (let i = 0; i < matched.length; i += size) baseline += minutes(matched.slice(i, i + size));
  }
  for (const id of Object.keys(plan.kit?.pins ?? {})) {
    if (!scheduled.has(id))
      throw new PlanningConflict(
        'This change removes a pinned visit or its day. Unpin it in Timeline first.',
      );
  }
  const overflow = dayCount(trip.startDate, trip.endDate);
  return {
    ...plan,
    trip,
    kit: plan.kit?.orderEdited ? { ...plan.kit, orderEdited: undefined } : plan.kit,
    summary: {
      savedMin: Math.round(Math.max(0, baseline - travel)),
      optimizedTravelMin: travel,
      unoptimizedTravelMin: baseline,
    },
    items: items.map((item, position) => ({
      ...item,
      ...(scheduled.get(item.id) ?? { dayIndex: overflow, position }),
      updatedAt: trip.updatedAt,
    })),
  };
}

export function dayStops(plan: Plan, day: number) {
  if (!plan.summary) return [];
  return availableSegments(plan)
    .filter((s) => day >= s.offset && day < s.offset + s.days)
    .flatMap((s) => {
      const ordered = plan.items
        .filter((i) => i.dayIndex === day && i.destinationId === s.destination.id)
        .sort((a, b) => a.position - b.position);
      const steps = walk(plan, s, day, ordered);
      return steps.map((step, index) => ({
        ...step,
        item: ordered[index],
        city: s.destination.name,
        km: roadKm(ordered[index - 1]?.place.location ?? s.anchor, ordered[index].place.location),
      }));
    });
}

// Validate exact manual assignments with the same timing logic as Timeline.
// A failed move leaves the saved plan intact; no silent displacement.
function validateArrangement(plan: Plan): Plan {
  const count = dayCount(plan.trip.startDate, plan.trip.endDate);
  const assigned = plan.items.filter(i => i.dayIndex < count);
  const checked = new Set<string>();
  let travel = 0;
  let baseline = 0;
  for (const window of availableSegments(plan)) {
    for (let day = window.offset; day < window.offset + window.days; day++) {
      const picked = assigned.filter(i => i.dayIndex === day && i.destinationId === window.destination.id);
      const ordered = picked.slice().sort((a,b) => a.position - b.position);
      const steps = walk(plan, window, day, ordered);
      if (steps.length !== ordered.length) {
        throw new PlanningConflict('Cannot fit ' + ordered[steps.length].place.name + ' on this day. Check travel, opening hours and pinned times.');
      }
      ordered.forEach(i => checked.add(i.id));
      const minutes = (order: Item[]) => pathTravelMinutes(window.anchor, order.map(i => i.place.location), window.avgSpeedKmh);
      travel += minutes(ordered);
      baseline += minutes(picked);
    }
  }
  const omitted = assigned.find(i => !checked.has(i.id));
  if (omitted) throw new PlanningConflict(omitted.place.name + ' cannot fit on its selected day. Preview or move it to another day.');
  if (Object.keys(plan.kit?.pins ?? {}).some(id => !checked.has(id))) throw new PlanningConflict('A pinned visit would be displaced. Unpin it or keep the existing route.');
  return { ...plan, summary: { optimizedTravelMin: travel, unoptimizedTravelMin: baseline, savedMin: Math.round(Math.max(0, baseline - travel)) } };
}

export function recalculatePlan(plan: Plan): Plan {
  return plan.kit?.orderEdited ? validateArrangement(plan) : optimizePlan(plan);
}

export function moveVisit(plan: Plan, itemId: string, day: number, position: number): Plan {
  if (!plan.summary) throw new PlanningConflict('Generate an itinerary first.');
  const total = dayCount(plan.trip.startDate, plan.trip.endDate);
  const item = plan.items.find(i => i.id === itemId);
  if (!item || !Number.isInteger(day) || day < 0 || day >= total || !Number.isInteger(position)) throw new PlanningConflict('Choose a scheduled day and visit.');
  if (plan.kit?.pins?.[itemId] || item.visited) throw new PlanningConflict('Pinned or completed visits cannot be moved.');
  // Do not move visits between destination stays or travel-only days.
  const allowed = availableSegments(plan).find(s => s.destination.id === item.destinationId && day >= s.offset && day < s.offset + s.days);
  if (!allowed) throw new PlanningConflict('Choose a day spent at ' + plan.trip.destinations.find(d => d.id === item.destinationId)?.name + '.');
  const target = plan.items.filter(i => i.dayIndex === day && i.destinationId === item.destinationId && i.id !== itemId).sort((a,b) => a.position-b.position);
  target.splice(Math.max(0, Math.min(position,target.length)), 0, { ...item, dayIndex: day });
  const remapped = new Map(target.map((i,p) => [i.id, { ...i, position: p, updatedAt: plan.trip.updatedAt }]));
  // Re-number all destination groups on each affected day in existing route order.
  const affected = new Set([item.dayIndex, day]);
  let items = plan.items.map(i => remapped.get(i.id) ?? i);
  for (const d of affected) {
    let index = 0;
    const positions = new Map<string, number>();
    for (const destination of plan.trip.destinations) {
      const ordered = items.filter(i => i.dayIndex === d && i.destinationId === destination.id).sort((a,b) => a.position-b.position);
      for (const i of ordered) positions.set(i.id,index++);
    }
    items = items.map(i => positions.has(i.id) ? { ...i, position: positions.get(i.id)!, updatedAt: plan.trip.updatedAt } : i);
  }
  return validateArrangement({ ...plan, items, kit: { ...(plan.kit ?? emptyKit()), orderEdited: true } });
}

export function previewLate(plan:Plan,day:number,minutes:number){
  const total=dayCount(plan.trip.startDate,plan.trip.endDate);
  if(!Number.isInteger(minutes)||minutes<5||minutes>360||day<0||day>=total)throw new PlanningConflict('Choose a delay between 5 and 360 minutes.');
  const current=dayStops(plan,day);
  const next=current.find(s=>!s.item.visited);
  if(!next)throw new PlanningConflict('No remaining scheduled visit on this day.');
  if(plan.kit?.pins?.[next.id])throw new PlanningConflict('The next visit is pinned. Unpin or keep that timed entry; it will not be moved automatically.');
  const date=addDays(plan.trip.startDate,day);
  const threshold=Math.min(1440,next.startMin+minutes);
  let candidate:Plan={...plan,kit:{...(plan.kit??emptyKit()),orderEdited:true,visitDelays:{...plan.kit?.visitDelays,...Object.fromEntries(current.filter(s=>!s.item.visited&&!plan.kit?.pins?.[s.id]&&s.startMin>=next.startMin).map(s=>[s.id,{date,notBefore:threshold}]))}}};
  const displaced:Item[]=[];
  for(let retries=0;retries<=current.length;retries++){
    try{
      const validated=validateArrangement(candidate);
      const revised=dayStops(validated,day);
      if(current.some(s=>s.item.visited&&revised.find(r=>r.id===s.id)?.startMin!==s.startMin))throw new PlanningConflict('This delay would change a completed visit. Edit the next visit manually instead.');
      return {plan:validated,displaced};
    }catch(error){
      if(!(error instanceof PlanningConflict))throw error;
      let removal:Item|undefined;
      for(const window of availableSegments(candidate).filter(s=>day>=s.offset&&day<s.offset+s.days)){
        const order=candidate.items.filter(i=>i.dayIndex===day&&i.destinationId===window.destination.id).sort((a,b)=>a.position-b.position);
        const fitted=walk(candidate,window,day,order);
        const failed=order[fitted.length];
        if(!failed)continue;
        const free=(i:Item)=>!i.visited&&!candidate.kit?.pins?.[i.id];
        removal=free(failed)?failed:order.slice(0,fitted.length).reverse().find(free);
        break;
      }
      if(!removal)throw error;
      displaced.push(removal);
      const id=removal.id;
      const delays={...candidate.kit?.visitDelays};delete delays[id];
      candidate={...candidate,kit:{...candidate.kit!,visitDelays:delays},items:candidate.items.map(i=>i.id===id?{...i,dayIndex:total,updatedAt:plan.trip.updatedAt}:i)};
    }
  }
  throw new PlanningConflict('Could not fit the remaining visits without disturbing pins.');
}
