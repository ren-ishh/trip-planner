import { travelEvents } from './journey';
import { fmtMin } from '@trip/optimizer';
import type { LatLng } from '@trip/shared';
import { dayStops, type Plan } from '../store/plan';
import { eachDay, formatDayHeader, shortRange } from '../utils/dateHelpers';

// Construct a link only. No navigation provider is contacted until a user opens it.
export function directionsLink(point: LatLng) {
  return (
    'https://www.google.com/maps/dir/?api=1&destination=' +
    encodeURIComponent(point.lat + ',' + point.lng)
  );
}

type ItineraryRow = { time: string; title: string; detail: string };
type Section = { heading: string; rows: ItineraryRow[] };

// Only these fields are suitable for publishing. Files, credentials, booking
// references and personal checklists must never enter a shared projection.
export function publicItinerary(plan: Plan) {
  const { trip, items, summary } = plan;
  const days = eachDay(trip.startDate, trip.endDate);
  const sections: Section[] = [];
  const scheduled = new Set<string>();
  if (summary || plan.kit) {
    days.forEach((date, index) => {
      const stops = dayStops(plan, index);
      for (const stop of stops) scheduled.add(stop.id);
      const rows: ItineraryRow[] = stops.map(({ startMin, endMin, item, city }) => ({
        time: fmtMin(startMin) + '–' + fmtMin(endMin),
        title: item.place.name,
        detail: city,
      }));
      for (const { time, title, detail } of travelEvents(plan, index, true)) {
        rows.push({ time, title, detail });
      }
      if (!rows.length) return;
      const start = (row: ItineraryRow) => row.time.slice(0, 5) || '24:00';
      rows.sort((a, b) => start(a).localeCompare(start(b)));
      sections.push({ heading: formatDayHeader(date, index), rows });
    });
  }
  const other = items.filter((item) => !scheduled.has(item.id));
  if (other.length) {
    sections.push({
      heading: summary ? 'Unscheduled' : 'Saved places',
      rows: other.map((item) => ({
        time: '',
        title: item.place.name,
        detail: trip.destinations.find((d) => d.id === item.destinationId)?.name ?? '',
      })),
    });
  }
  return {
    title: trip.title,
    dates: shortRange(trip.startDate, trip.endDate),
    route: [trip.originName, ...trip.destinations.map((d) => d.name)].join(' → '),
    sections,
    credit:
      plan.kit || items.some(({ place }) => place.source === 'osm')
        ? 'Geoapify · © OpenStreetMap contributors · https://www.openstreetmap.org/copyright'
        : '',
  };
}

export function itineraryText(plan: Plan) {
  const { title, dates, route, sections, credit } = publicItinerary(plan);
  const lines = [title, dates, route];
  for (const section of sections) {
    lines.push('', section.heading);
    for (const row of section.rows) {
      const label = [row.title, row.detail].filter(Boolean).join(' · ');
      lines.push(row.time ? row.time + '  ' + label : label);
    }
  }
  if (credit) lines.push('', credit);
  return lines.join('\n');
}
