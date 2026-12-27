import { haversineKm } from '@trip/optimizer';
import type { Destination, LatLng, Trip } from '@trip/shared';
import { PlacesResponse } from '@trip/shared';
import { z } from 'zod';
import { apiGet, getApiBaseUrl } from './api';
import { localGuide } from './guide';
import { blankLeg, drive, emptyKit, roadSchema, segmentsFor, trains, type Leg, type Segment, type TransferPoints } from './journey';
import { getCachedPlaces, cachePlaces } from '../storage/placeCache';
import { dayCount } from '../utils/dateHelpers';
import type { Stop } from '../store/plan';

export type TravelPreference = 'auto' | Leg['mode'];
export type TripInput = Omit<Trip, 'ownerId' | 'updatedAt'>;
export type SuggestedLeg = { mode: Leg['mode']; boarding?: TransferPoints['boarding']; alighting?: TransferPoints['alighting']; searchFrom?: string; searchTo?: string; reference?: string; departure?: string; arrival?: string; roadMinutes?: number; roadKm?: number };

export function returnSegment(trip: TripInput): Segment {
  const from = trip.destinations[trip.destinations.length - 1];
  return { from, to: { id: 'home', name: trip.originName, location: trip.origin, nights: 0, order: 0 }, date: trip.endDate, end: trip.endDate, id: 'return', day: dayCount(trip.startDate, trip.endDate) - 1 };
}

// Maps supply geographic points, not proof of a particular service.
const pointsSchema = z.object({ cities: z.array(z.object({
  name: z.string().min(1).max(100), region: z.string(),
  location: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
  source: z.literal('osm'),
})).max(8) });
type Point = { name: string; location: LatLng };
export function nearestTerminal(points: Point[], near: LatLng, mode: 'train' | 'bus' | 'flight') {
  const token = mode === 'train' ? /railway|railroad|rail station|train station|junction|\bstation\b/i : mode === 'bus' ? /bus|isbt|terminal|depot/i : /airport|aerodrome/i;
  return points.filter(p => token.test(p.name) && !/police|petrol|fuel|metro|subway|food court|post office|hotel|restaurant|school|parking|shop|hospital/i.test(p.name))
    .map(p => ({ p, km: haversineKm(p.location, near) }))
    .filter(p => p.km <= (mode === 'flight' ? 80 : 35))
    .filter(p => mode !== 'bus' || !/sightseeing|city tour|local bus/i.test(p.p.name))
    .sort((a,b) => {
      const hub = (p: typeof a) => mode === 'bus' && /isbt|interstate|inter.state|central bus|new bus stand/i.test(p.p.name) ? 8 : 0;
      return a.km - hub(a) - b.km + hub(b);
    })[0]?.p;
}
export function preferredMode(s: Segment, preference: TravelPreference) {
  if (preference !== 'auto') return preference;
  if (trains(s).length) return 'train';
  const km = haversineKm(s.from.location, s.to.location);
  return km > 850 ? 'flight' : km > 350 ? 'train' : 'bus';
}
// Address metadata is a search hint only; the chosen exact origin remains
// the first-mile point. Never invent a city from coordinates.
export function localityHint(region?: string) {
  const segment = region?.split(',').map(s => s.trim()).find(s => /^[\p{L}][\p{L}\p{M} .'-]{1,70}\s+-\s+\d{5,6}$/u.test(s));
  return segment?.replace(/\s+-\s+\d{5,6}$/, '').trim();
}
async function mappedTerminal(point: Point, mode: 'train' | 'bus' | 'flight', locality?: string) {
  const suffix = mode === 'train' ? ' railway station' : mode === 'bus' ? ' bus stand' : ' airport';
  const response = await apiGet('/cities', pointsSchema, { q: ((locality ?? point.name).slice(0, 75) + suffix) }, { timeoutMs: 4500 }).catch(() => null);
  return nearestTerminal(response?.cities ?? [], point.location, mode);
}

export async function suggestLeg(s: Segment, preference: TravelPreference, fromLocality?: string, toLocality?: string): Promise<{ suggestion: SuggestedLeg; leg?: Leg }> {
  const mode = preferredMode(s, preference);
  if (mode === 'own_vehicle') {
    const road = await apiGet('/roads', roadSchema, { ...s.from.location, toLat: s.to.location.lat, toLng: s.to.location.lng }, { timeoutMs: 6000 }).catch(() => null);
    // Do not treat straight-line distances as a confirmed traversable road.
    if (!road) return { suggestion: { mode } };
    const leg: Leg = { ...blankLeg(), road };
    const d = drive(s, leg);
    return { suggestion: { mode, roadKm: d.km, roadMinutes: d.minutes }, leg };
  }
  const ref = mode === 'train' ? trains(s)[0] : undefined;
  if (ref) return {
    suggestion: { mode, reference: ref.number, boarding: { name: s.from.name + ' (' + ref.from + ')' }, alighting: { name: s.to.name + ' (' + ref.to + ')' }, departure: ref.departure, arrival: ref.arrival },
    leg: { ...blankLeg(), mode, train: ref.number, departure: ref.departure, arrival: ref.arrival, window: 'Reference timetable · verify date' },
  };
  const [boarding, alighting] = await Promise.all([mappedTerminal(s.from, mode, fromLocality), mappedTerminal(s.to, mode, toLocality)]);
  return { suggestion: { mode, boarding, alighting, searchFrom: fromLocality ?? s.from.name, searchTo: toLocality ?? s.to.name } };
}

export function chooseSights(d: Destination, places: Stop[], max: number): Stop[] {
  const used = new Set<string>();
  const selected: Stop[] = [];
  return places.filter(p => {
    const name = p.name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    if (name.length < 3 || p.source === 'fixture' || used.has(name) || p.name.toLowerCase() === d.name.toLowerCase() ||
        haversineKm(d.location, p.location) > 35 ||
        /hotel|hostel|guest house|airport|railway station|bus stand|parking|petrol pump|roundabout|rooftop view|staircase|pedestrian gate|statue/i.test(p.name)) return false;
    // Some mapped records duplicate one attraction in different languages.
    if (selected.some(existing => haversineKm(existing.location, p.location) < 0.06 &&
        (existing.category === p.category || existing.source === 'guide'))) return false;
    selected.push(p);
    used.add(name);
    return true;
  }).slice(0, max);
}

async function sights(d: Destination, max: number): Promise<Stop[]> {
  const key = JSON.stringify([getApiBaseUrl(), d.name, d.location.lat, d.location.lng, '']);
  const cached = await getCachedPlaces(key, 7 * 86400000).catch(() => null);
  const result = await apiGet('/places/top', PlacesResponse, { ...d.location, city: d.name }, { timeoutMs: 6000 }).catch(() => null);
  if (result?.places.length && result.places.every(p => p.source === 'osm')) void cachePlaces(key, result.places).catch(() => {});
  const rank = (place: Stop) => /museum|fort|palace|castle|beach|park|garden|waterfall|viewpoint|zoo|place_of_worship|archaeological/i.test(place.category ?? '') ? 2
    : /memorial|artwork|monument/i.test(place.category ?? '') ? -1 : 0;
  const mapped = (result?.places ?? cached ?? []).slice().sort((a,b) => rank(b) - rank(a));
  return chooseSights(d, [...localGuide(d.name), ...mapped], max);
}

export async function generateQuickPlan(input: TripInput, preference: TravelPreference, roundTrip: boolean, originRegion?: string, destinationRegions: Record<string, string | undefined> = {}) {
  const kit = emptyKit();
  const route = segmentsFor(input);
  const suggestions: Record<string, SuggestedLeg> = {};
  const selected: { destinationId: string; place: Stop }[] = [];
  // Limit provider requests to one destination at a time. Each independently
  // falls back to offline guide data and explicit transport search links.
  for (const s of route) {
    const [transport, places] = await Promise.all([
      suggestLeg(s, preference, localityHint(s.from.id === 'home' ? originRegion : destinationRegions[s.from.id]), localityHint(destinationRegions[s.to.id])),
      sights(s.to, Math.min(20, Math.max(3, (s.to.nights + 1 - (roundTrip && s === route.at(-1) ? 1 : 0)) * 2))),
    ]);
    suggestions[s.id] = transport.suggestion;
    if (transport.leg) kit.legs[s.id] = transport.leg;
    selected.push(...places.map(place => ({ destinationId: s.to.id, place })));
  }
  const returning = roundTrip ? (await suggestLeg(returnSegment(input), preference, localityHint(destinationRegions[input.destinations.at(-1)!.id]), localityHint(originRegion))).suggestion : undefined;
  kit.quickPlan = { suggestions, returning, roundTrip, preference };
  return { kit, selected };
}
