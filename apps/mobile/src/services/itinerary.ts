import { fmtMin } from '@trip/optimizer';
import type { LatLng } from '@trip/shared';
import { dayStops, type Plan } from '../store/plan';
import { eachDay, formatDayHeader, shortRange } from '../utils/dateHelpers';

// Construct a link only. No navigation provider is contacted until a user opens it.
export function directionsLink(point: LatLng) {
  return 'https://www.google.com/maps/dir/?api=1&destination=' +
    encodeURIComponent(point.lat + ',' + point.lng);
}

export function itineraryText(plan: Plan) {
  const { trip, items, summary } = plan;
  const days = eachDay(trip.startDate, trip.endDate);
  const lines = [
    trip.title, shortRange(trip.startDate, trip.endDate),
    [trip.originName, ...trip.destinations.map((d) => d.name)].join(' → '),
  ];
  if (summary) {
    days.forEach((date, index) => {
      const stops = dayStops(plan, index);
      if (!stops.length) return;
      lines.push('', formatDayHeader(date, index));
      for (const { startMin, endMin, item, city } of stops) {
        lines.push(fmtMin(startMin) + '–' + fmtMin(endMin) + '  ' + item.place.name + ' · ' + city);
      }
    });
  }
  const other = items.filter((item) => !summary || item.dayIndex >= days.length);
  if (other.length) {
    lines.push('', summary ? 'Unscheduled' : 'Saved places');
    for (const item of other) {
      const city = trip.destinations.find((d) => d.id === item.destinationId);
      lines.push([item.place.name, city?.name].filter(Boolean).join(' · '));
    }
  }
  if (items.some(({ place }) => place.source === 'osm'))
    lines.push('', 'Geoapify · © OpenStreetMap contributors · https://www.openstreetmap.org/copyright');
  return lines.join('\n');
}
