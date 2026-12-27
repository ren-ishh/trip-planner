import { ledgerSchema } from './expenses';
import { DateStr, HHMM, LatLng, TransportMode, type Trip } from '@trip/shared';
import { haversineKm, ROAD_FACTOR } from '@trip/optimizer';
import { z } from 'zod';
import templates from './deep_link_templates.json';
import { addDays, dayCount, weekdayIndex, shortDate } from '../utils/dateHelpers';
import type { Plan } from '../store/plan';

const chosen = z.object({
  name: z.string().min(1),
  location: LatLng.optional(),
  osm: z.boolean().optional(),
});
export const roadSchema = z.object({
  km: z.number().positive(),
  minutes: z.number().int().positive(),
  points: z.array(LatLng).min(2).max(150),
  tolls: z.boolean().nullable(),
});
export const legSchema = z.object({
  mode: TransportMode,
  departure: HHMM,
  arrival: HHMM.optional(),
  window: z.string().optional(),
  train: z.string().optional(),
  km: z.number().positive().optional(),
  efficiency: z.number().positive(),
  price: z.number().nonnegative(),
  toll: z.number().nonnegative().optional(),
  road: roadSchema.optional(),
  meal: chosen.extend({ time: HHMM, type: z.string() }).optional(),
});
export const ticketSchema = z.object({
  id: z.string().uuid(),
  parent: z.string(),
  label: z.string(),
  name: z.string(),
  ext: z.enum(['jpg', 'png', 'pdf']),
  is_private: z.literal(true),
});
const transferPoint = z.object({ name: z.string().trim().min(1).max(100), location: LatLng.optional() });
export const transferSchema = z.object({
  mode: TransportMode,
  boarding: transferPoint,
  alighting: transferPoint,
  searchFrom: z.string().trim().min(1).max(100).optional(),
  searchTo: z.string().trim().min(1).max(100).optional(),
});
export type TransferPoints = z.infer<typeof transferSchema>;
const suggestedLegSchema = z.object({
  mode: TransportMode, boarding: transferPoint.optional(), alighting: transferPoint.optional(),
  searchFrom: z.string().max(100).optional(), searchTo: z.string().max(100).optional(),
  reference: z.string().optional(), departure: HHMM.optional(), arrival: HHMM.optional(),
  roadMinutes: z.number().positive().optional(), roadKm: z.number().positive().optional(),
});
export const journeyOptionsSchema = z.object({
  mode: TransportMode,
  firstMileMin: z.number().int().min(0).max(720).optional(),
  lastMileMin: z.number().int().min(0).max(720).optional(),
  arrivalDayOffset: z.number().int().min(0).max(7).optional(),
  timezoneDifferenceMin: z.number().int().min(-1440).max(1440).optional(),
  ev: z.object({ rangeKm: z.number().positive().max(2000), reservePercent: z.number().min(0).max(50), chargeMin: z.number().int().min(5).max(360) }).optional(),
});
export type JourneyOptions = z.infer<typeof journeyOptionsSchema>;
export const pitStopSchema = chosen.extend({
  time:HHMM,type:z.enum(['Breakfast','Lunch','Dinner']),
  readiness:z.array(z.enum(['Clean restrooms','Parking','Family seating','Vegetarian/dietary','Quick service'])).max(5).optional(),
  outdated:z.boolean().optional(),
});
export type PitStop=z.infer<typeof pitStopSchema>;
export const kitSchema = z.object({
  expenseLedger:ledgerSchema.optional(),
  visitDelays:z.record(z.string(),z.object({date:DateStr,notBefore:z.number().min(0).max(1440)})).optional(),
  pitStops:z.record(z.string(),pitStopSchema.array().max(3)).optional(),
  journeyOptions: z.record(z.string(), journeyOptionsSchema).optional(),
  // Local-only manual arrangement marker; no shared API/schema change.
  orderEdited: z.literal(true).optional(),
  quickPlan: z.object({
    suggestions: z.record(z.string(), suggestedLegSchema),
    returning: suggestedLegSchema.optional(), roundTrip: z.boolean(),
    preference: TransportMode.or(z.literal('auto')),
  }).optional(),
  legs: z.record(z.string(), legSchema),
  // Boarding/drop-off details are local-only and not included in cloud/group exports.
  transferPoints: z.record(z.string(), transferSchema).optional(),
  stays: z.record(z.string(), chosen),
  tasks: z.array(
    z.object({
      id: z.string().uuid(),
      title: z.string(),
      done: z.boolean(),
      deviceOnly: z.literal(true).optional(),
    }),
  ),
  notes: z.record(z.string(), z.string().max(600)).optional(),
  tickets: z.array(ticketSchema),
  pins: z
    .record(z.string(), z.object({ date: DateStr, start: z.number().min(0).lt(1440) }))
    .optional(),
  // Local only. Never nest a reference under a backed-up leg or stay.
  bookings: z
    .record(
      z.string(),
      z.object({
        state: z.enum(['pending', 'booked']),
        label: z.string(),
        date: DateStr,
        mode: TransportMode.optional(),
        reference: z.string().max(100).optional(),
      }),
    )
    .optional(),
  packedAt: z.string().optional(),
});
export type Leg = z.infer<typeof legSchema>;
export type Kit = z.infer<typeof kitSchema>;
export type Ticket = z.infer<typeof ticketSchema>;
export function pitStopsFor(kit:Kit|undefined, segmentId:string):PitStop[]{
  const local=kit?.pitStops?.[segmentId]??[];
  const legacy=pitStopSchema.safeParse(kit?.legs[segmentId]?.meal);
  return [...(legacy.success&&!local.some(p=>p.type===legacy.data.type)?[legacy.data]:[]),...local].sort((a,b)=>a.time.localeCompare(b.time));
}
export function savePitStop(kit:Kit,segmentId:string,leg:Leg,stop:PitStop):Kit{
  const stops=pitStopsFor(kit,segmentId).filter(p=>p.type!==stop.type);
  const primary=leg.meal&&!stops.some(p=>p.type===leg.meal?.type)?stop:leg.meal??stop;
  return {...kit,legs:{...kit.legs,[segmentId]:{...leg,meal:{name:primary.name,location:primary.location,osm:primary.osm,time:primary.time,type:primary.type}}},pitStops:{...kit.pitStops,[segmentId]:[...stops,stop].sort((a,b)=>a.time.localeCompare(b.time))}};
}
export function removePitStop(kit:Kit,segmentId:string,kind:PitStop['type']):Kit{
  const leg=kit.legs[segmentId];
  const stops=pitStopsFor(kit,segmentId).filter(p=>p.type!==kind);
  return {...kit,legs:{...kit.legs,[segmentId]:{...leg,meal:leg.meal?.type===kind?undefined:leg.meal}},pitStops:{...kit.pitStops,[segmentId]:stops}};
}
export const emptyKit = (): Kit => ({ legs: {}, stays: {}, tasks: [], tickets: [] });
export const blankLeg = (): Leg => ({
  mode: 'own_vehicle',
  departure: '07:00',
  efficiency: 15,
  price: 100,
});
export const modes = {
  own_vehicle: 'Drive',
  train: 'Train',
  flight: 'Flight',
  bus: 'Bus',
} as const;
export const minute = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3));
export function clock(value: number) {
  const total = ((Math.round(value) % 1440) + 1440) % 1440;
  return (
    String(Math.floor(total / 60)).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0')
  );
}

export function segmentsFor(trip: Pick<Trip, "originName" | "origin" | "destinations" | "startDate">) {
  let day = 0;
  return trip.destinations.map((to, i) => {
    const from = trip.destinations[i - 1] ?? {
      name: trip.originName,
      location: trip.origin,
      id: 'home',
    };
    const date = addDays(trip.startDate, day);
    const id = [
      from.id,
      from.location.lat,
      from.location.lng,
      to.id,
      to.location.lat,
      to.location.lng,
    ].join('/');
    const segment = { from, to, date, end: addDays(date, to.nights), id, day };
    day += to.nights;
    return segment;
  });
}
export type Segment = ReturnType<typeof segmentsFor>[number];
export function returnLegSegment(trip:Pick<Trip,'origin'|'originName'|'destinations'|'startDate'|'endDate'>):Segment {
  const from=trip.destinations[trip.destinations.length-1];
  return {from,to:{id:'home',name:trip.originName,location:trip.origin,nights:0,order:trip.destinations.length},date:trip.endDate,end:trip.endDate,id:'return',day:dayCount(trip.startDate,trip.endDate)-1};
}
export function travelSegments(trip:Trip,kit?:Kit){
  return kit?.quickPlan?.roundTrip?[...segmentsFor(trip),returnLegSegment(trip)]:segmentsFor(trip);
}
export function drive(segment: Segment, leg: Leg) {
  const km =
    leg.km ??
    leg.road?.km ??
    Math.round(haversineKm(segment.from.location, segment.to.location) * ROAD_FACTOR);
  const fuel = km / leg.efficiency;
  const minutes = leg.road && !leg.km ? leg.road.minutes : Math.round((km / 55) * 60);
  return { km, fuel, minutes, cost: Math.round(fuel * leg.price + (leg.toll ?? 0)) };
}

const allowances = {
  own_vehicle: [0, 0],
  train: [30, 15],
  flight: [120, 45],
  bus: [20, 10],
} as const;

// Planning estimates in local minutes from the departure date. A missing
// arrival must never generate a fictional service duration.
export function journeyOptions(kit: Kit | undefined, s: Segment, leg: Leg) {
  const options=kit?.journeyOptions?.[s.id];
  return options?.mode===leg.mode?options:undefined;
}

export function evEstimate(km:number, ev: NonNullable<JourneyOptions['ev']>) {
  const usableKm=ev.rangeKm*(1-ev.reservePercent/100);
  const stops=Math.max(0,Math.ceil(km/usableKm)-1);
  return {usableKm,stops,chargeMinutes:stops*ev.chargeMin};
}

export function timing(s: Segment, leg: Leg, options?: JourneyOptions) {
  const [before, after] = allowances[leg.mode];
  const depart = minute(leg.departure);
  const opts=options?.mode===leg.mode?options:undefined;
  const first = opts?.firstMileMin ?? 0, last = opts?.lastMileMin ?? 0;
  const offset=opts?.timezoneDifferenceMin ?? 0;
  const charging=leg.mode==='own_vehicle'&&opts?.ev?evEstimate(drive(s,leg).km,opts.ev).chargeMinutes:0;
  const candidate =
    leg.mode === 'own_vehicle'
      ? depart + drive(s, leg).minutes + charging + offset
      : leg.arrival
        ? minute(leg.arrival) + 1440*(opts?.arrivalDayOffset ?? (minute(leg.arrival) < depart ? 1 : 0))
        : null;
  // Departure and arrival are local clocks. Elapsed travel subtracts the
  // destination's UTC-offset difference; invalid negative durations stay unknown.
  const arrival = candidate !== null && candidate-depart-offset >= 0 ? candidate : null;
  const ready = arrival === null ? null : arrival + after + last;
  const nightsInTransit = Math.max(0,Math.floor((arrival ?? depart) / 1440));
  return {
    before, after, firstMileMin:opts?.firstMileMin, lastMileMin:opts?.lastMileMin,
    arrival, ready, leave: depart-before-first,
    total: ready === null ? null : ready-depart-offset+before+first,
    nightsInTransit, nights: Math.max(0,s.to.nights-nightsInTransit),
    checkIn:addDays(s.date,nightsInTransit),
  };
}

export function beginBooking(k: Kit, s: Segment, kind: 'stay' | 'leg', leg: Leg): Kit {
  const stay = kind === 'stay';
  const parent = stay ? 'stay/' + s.to.id : 'leg/' + s.id;
  const label = stay
    ? 'Stay · ' + s.to.name
    : modes[leg.mode] + ' · ' + s.from.name + ' → ' + s.to.name;
  const date = stay ? timing(s, leg, journeyOptions(k,s,leg)).checkIn : s.date;
  const record = k.bookings?.[parent];
  // A second price check must never downgrade a confirmed booking.
  return {
    ...k,
    legs: stay || record?.state === 'booked' ? k.legs : { ...k.legs, [s.id]: leg },
    bookings: {
      ...k.bookings,
      [parent]:
        record?.state === 'booked'
          ? record
          : {
              label,
              date,
              mode: stay ? undefined : leg.mode,
              state: 'pending',
            },
    },
  };
}

export function centrality(hotel: LatLng, places: LatLng[]) {
  if (!places.length) return null;
  const km = places.reduce((sum, point) => sum + haversineKm(hotel, point), 0) / places.length;
  return { km, score: Math.round(100 / (1 + km / 5)) };
}

// Interpolate by cumulative distance, not vertex index. Densely sampled turns
// must not move a lunch stop toward the beginning of a long road.
export function pointAlong(points: LatLng[], fraction: number) {
  const lengths = points.slice(1).map((p, i) => haversineKm(points[i], p));
  let remaining = lengths.reduce((a, b) => a + b, 0) * Math.min(1, Math.max(0, fraction));
  for (const [i, length] of lengths.entries()) {
    if (length && remaining <= length) {
      const f = remaining / length;
      const a = points[i],
        b = points[i + 1];
      return { lat: a.lat + f * (b.lat - a.lat), lng: a.lng + f * (b.lng - a.lng) };
    }
    remaining -= length;
  }
  return points[points.length - 1];
}

export type JourneyPoint = { name: string; location?: LatLng };
export function mapRoute(from: JourneyPoint, to: JourneyPoint, mode?: 'driving' | 'transit') {
  const point = (p: JourneyPoint) => p.location ? p.location.lat + ',' + p.location.lng : p.name;
  return 'https://www.google.com/maps/dir/?' + new URLSearchParams({
    api: '1', origin: point(from), destination: point(to), ...(mode ? { travelmode: mode } : {}),
  }).toString();
}

export function transferRoute(s: Segment, leg: Leg, points?: TransferPoints) {
  if (leg.mode === 'own_vehicle') return [];
  if (!points || points.mode !== leg.mode) return [];
  // Manually entered terminal names remain unverified; include the trip
  // locality for directions when no exact map coordinates were selected.
  const withArea = (p: JourneyPoint, area: string): JourneyPoint => p.location ? p : { name: p.name + ', ' + area };
  const board = withArea(points.boarding, points.searchFrom ?? s.from.name);
  const exit = withArea(points.alighting, points.searchTo ?? s.to.name);
  return [
    { label: 'Get to boarding point', from: s.from.name, to: points.boarding.name, url: mapRoute(s.from, board) },
    { label: 'Take ' + modes[leg.mode].toLowerCase(), from: points.boarding.name, to: points.alighting.name,
      time: leg.departure + (leg.arrival ? ' → ' + leg.arrival + (minute(leg.arrival) < minute(leg.departure) ? ' (+1 day)' : '') : ' · arrival unknown') },
    { label: 'Continue to destination', from: points.alighting.name, to: s.to.name, url: mapRoute(exit, s.to) },
  ];
}

export function serviceSearch(s: Segment, leg: Leg, points?: Pick<TransferPoints, 'searchFrom' | 'searchTo'>) {
  if (leg.mode !== 'bus' || !points?.searchFrom || !points.searchTo) return booking(leg.mode === 'own_vehicle' ? 'road' : leg.mode, s, leg);
  return booking('bus', { ...s, from: { ...s.from, name: points.searchFrom }, to: { ...s.to, name: points.searchTo } }, leg);
}

export function booking(kind: keyof typeof templates, s: Segment, leg: Leg, name = '', options?: JourneyOptions) {
  const slug = (v: string) => v.trim().toLowerCase().replace(/\s+/g, '-');
  const point = (p: LatLng) => p.lat + ',' + p.lng;
  const fields: Record<string, string> = {
    from: slug(s.from.name),
    to: slug(s.to.name),
    origin: point(s.from.location),
    destination: point(s.to.location),
    date:
      kind === 'bus'
        ? [s.date.slice(8), shortDate(s.date).slice(0, 3), s.date.slice(0, 4)].join('-')
        : kind === 'stay'
          ? timing(s, leg, options).checkIn
          : s.date,
    end: s.end,
    query:
      kind === 'flight'
        ? [
            'Flights from',
            s.from.name,
            'to',
            s.to.name,
            'on',
            s.date,
            leg.window ?? leg.departure,
          ].join(' ')
        : [name, s.to.name].filter(Boolean).join(' '),
  };
  return templates[kind].replace(/\{(\w+)\}/g, (_, k) => encodeURIComponent(fields[k]));
}

// Static station times from https://erail.in/train-enquiry/{number}, checked
// 2026-12-19. Always verify days, times and tickets with the operator.
export const timetable: [string, string, string, string, string, string, string, number?][] = [
  ['12015', 'Delhi', 'NDLS', '06:10', 'Jaipur', 'JP', '10:35'],
  ['12015', 'Delhi', 'NDLS', '06:10', 'Ajmer', 'AII', '12:50'],
  ['12015', 'Jaipur', 'JP', '10:45', 'Ajmer', 'AII', '12:50'],
  ['12016', 'Ajmer', 'AII', '15:50', 'Jaipur', 'JP', '17:25'],
  ['12016', 'Ajmer', 'AII', '15:50', 'Delhi', 'NDLS', '22:30'],
  ['12016', 'Jaipur', 'JP', '17:35', 'Delhi', 'NDLS', '22:30'],
  ['12985', 'Jaipur', 'JP', '05:45', 'Delhi', 'DEE', '10:25'],
  ['12991', 'Udaipur', 'UDZ', '06:00', 'Jaipur', 'JP', '13:40'],
  ['12991', 'Udaipur', 'UDZ', '06:00', 'Ajmer', 'AII', '11:15'],
  ['12991', 'Ajmer', 'AII', '11:20', 'Jaipur', 'JP', '13:40'],
  ['12992', 'Jaipur', 'JP', '14:10', 'Udaipur', 'UDZ', '21:48'],
  ['12992', 'Jaipur', 'JP', '14:10', 'Ajmer', 'AII', '16:05'],
  ['12992', 'Ajmer', 'AII', '16:10', 'Udaipur', 'UDZ', '21:48'],
  ['12007', 'Chennai', 'MAS', '06:00', 'Bengaluru', 'SBC', '10:30', 4],
  ['12007', 'Chennai', 'MAS', '06:00', 'Mysuru', 'MYS', '13:00', 4],
  ['12007', 'Bengaluru', 'SBC', '10:35', 'Mysuru', 'MYS', '13:00', 4],
  ['12008', 'Mysuru', 'MYS', '14:15', 'Bengaluru', 'SBC', '16:05', 4],
  ['12008', 'Mysuru', 'MYS', '14:15', 'Chennai', 'MAS', '21:25', 4],
  ['12008', 'Bengaluru', 'SBC', '16:10', 'Chennai', 'MAS', '21:25', 4],
];
export function trains(s: Segment) {
  return timetable
    .filter(
      ([, from, , , to, , , excluded]) =>
        from === s.from.name && to === s.to.name && excluded !== weekdayIndex(s.date),
    )
    .map(([number, , from, departure, , to, arrival]) => ({ number, from, departure, to, arrival }))
    .sort((a, b) => a.departure.localeCompare(b.departure));
}

export function travelEvents(plan: Plan, day: number, publicOnly = false) {
  const events: { time: string; title: string; detail: string; point?: LatLng; parent: string }[] =
    [];
  for (const s of travelSegments(plan.trip,plan.kit)) {
    const leg = plan.kit?.legs[s.id];
    const stay = plan.kit?.stays[s.to.id];
    const transit = leg && timing(s, leg, journeyOptions(plan.kit,s,leg));
    if (leg && s.day === day) {
      const arrival = transit?.arrival == null ? undefined : clock(transit.arrival);
      const next = transit?.nightsInTransit ? ' (+' + transit.nightsInTransit + ' day)' : '';
      events.push({
        time: leg.departure,
        title: s.from.name + ' → ' + s.to.name,
        detail: [modes[leg.mode], publicOnly ? leg.train && /^\d{5}$/.test(leg.train) ? leg.train : undefined : leg.train, publicOnly ? undefined : leg.window, arrival && 'Arrive ' + arrival + next]
          .filter(Boolean)
          .join(' · '),
        point: s.to.location,
        parent: 'leg/' + s.id,
      });
      for(const meal of pitStopsFor(plan.kit,s.id)) if(leg.mode==='own_vehicle') events.push({
          time:meal.time,title:meal.name,detail:meal.type,point:meal.location,
          parent:'meal/'+s.id+'/'+meal.type,
        });
    }
    if (stay && (transit?.nights ?? s.to.nights) && day === s.day + (transit?.nightsInTransit ?? 0))
      events.push({
        time: '',
        title: stay.name,
        detail: 'Stay · ' + s.to.name + ' · Check out ' + s.end,
        point: stay.location,
        parent: 'stay/' + s.to.id,
      });
  }
  return events.sort((a, b) => (a.time || '24:00').localeCompare(b.time || '24:00'));
}

export function preparation(trip: Trip, kit: Kit) {
  const tasks = new Set([
    'Pack IDs and travel documents',
    'Pack chargers and medicines',
    'Save the offline pack',
  ]);
  if (trip.travelers.children) tasks.add('Pack children’s travel documents and essentials');
  if (trip.travelers.seniors) tasks.add('Check accessibility and plan rest breaks');
  for (const s of travelSegments(trip,kit)) {
    const leg = kit.legs[s.id];
    const transit = leg && timing(s, leg, journeyOptions(kit,s,leg));
    if (leg?.mode === 'own_vehicle')
      tasks.add('Check tyres, fuel or charging and vehicle documents');
    if (leg?.mode === 'train') tasks.add('Verify train times and boarding station');
    if (leg?.mode === 'flight') tasks.add('Check in for flights and verify baggage limits');
    if (leg?.mode === 'bus') tasks.add('Confirm bus boarding points and times');
    if (transit?.nightsInTransit) tasks.add('Arrange luggage storage after overnight travel');
    if (transit?.nights ?? s.to.nights) tasks.add('Check hotel dates and check-in times');
  }
  if (Object.values(kit.bookings ?? {}).some((b) => b.state === 'pending'))
    tasks.add('Review pending bookings and attach tickets');
  const existing = new Set(kit.tasks.map((t) => t.title.trim().toLowerCase()));
  return [...tasks].filter((t) => !existing.has(t.toLowerCase()));
}
