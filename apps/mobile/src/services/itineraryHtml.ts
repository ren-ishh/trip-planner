import { colors as c } from '../theme/tokens';
import type { Plan } from '../store/plan';
import { publicItinerary } from './itinerary';

const escape = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

// The print view is self-contained. Never fetch images, fonts or scripts with
// a traveler's details, even while rendering an offline snapshot.
export function itineraryHtml(plan: Plan, purpose: 'share' | 'private') {
  const { title, dates, route, sections, credit } = publicItinerary(plan);
  const tasks = purpose === 'private' ? (plan.kit?.tasks ?? []) : [];
  const blocks = sections.map(({ heading, rows }) => {
    const entries = rows.map(
      ({ time, title, detail }) =>
        `<div><time>${escape(time)}</time><article><b>${escape(title)}</b>
      <small>${escape(detail)}</small></article></div>`,
    );
    return `<section><h2>${escape(heading)}</h2>${entries.join('')}</section>`;
  });
  if (purpose === 'private' && plan.items.length) {
    const locations = plan.items.map(({ id, place, visited }) => {
      const approximate = place.source === 'custom' && place.approximate;
      const point = approximate
        ? 'City center estimate'
        : place.location.lat.toFixed(6) + ', ' + place.location.lng.toFixed(6);
      const note = plan.kit?.notes?.[id];
      return `<div><time>${visited ? 'Visited' : 'To visit'}</time><article><b>${escape(place.name)}</b><small>${point}</small>${note ? escape(note) : ''}</article></div>`;
    });
    blocks.push(`<section><h2>Coordinates and private notes</h2>${locations.join('')}</section>`);
  }
  if (tasks.length) {
    const items = tasks.map(
      ({ done, title }) =>
        `<div><time>${done ? 'Done' : 'To do'}</time><article>${escape(title)}</article></div>`,
    );
    blocks.push(`<section><h2>Checklist</h2>${items.join('')}</section>`);
  }
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
    <style>
      @page { margin: 15mm }
      body { margin: 0; padding: 4%; font: 16px/1.4 sans-serif; color: ${c.onCanvas}; overflow-wrap: anywhere }
      header { color: ${c.accentText}; font-size: 14px; font-weight: bold; letter-spacing: 2px }
      h1 { font: bold 34px/1.15 sans-serif; margin: 18px 0 6px }
      strong, time { color: ${c.success}; font-weight: bold }
      p { font-size: 18px; margin: 6px 0 0 }
      h2 { font-size: 18px; margin: 24px 0 0; padding: 8px 0;
        border-bottom: 2px solid ${c.accent}; break-after: avoid }
      div { display: flex; padding: 12px 0; border-bottom: 1px solid ${c.borderSubtle}; break-inside: avoid }
      time { flex: 0 0 24%; font-size: 15px; font-variant-numeric: tabular-nums }
      article { flex: 1; min-width: 0 }
      footer, small { color: ${c.onSurfaceMuted}; display: block; font-size: 14px }
      footer { margin-top: 30px; font-size: 12px }
    </style></head><body>
    <header>WAYFINDER &nbsp; / &nbsp; ${purpose === 'private' ? 'OFFLINE COPY' : 'ITINERARY'}</header>
    <h1>${escape(title)}</h1><strong>${escape(dates)}</strong><p>${escape(route)}</p>
    ${blocks.join('')}<footer>${escape(credit)}</footer></body></html>`;
}
