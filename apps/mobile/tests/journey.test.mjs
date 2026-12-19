import { test, expect } from 'vitest';
import { blankLeg, booking, centrality, drive, pointAlong, trains } from '../src/services/journey';
import { findCity } from '../src/services/guide';

const leg = { from: findCity('Jaipur'), to: findCity('Delhi'), date: '2026-12-19' };
test('train schedule is chronological, respects weekdays and never invents routes', () => {
  expect(trains(leg).map((t) => t.departure)).toEqual(['05:45', '17:35']);
  const south = { ...leg, from: findCity('Bengaluru'), to: findCity('Mysuru') };
  expect(trains(south)).toHaveLength(1);
  expect(trains({ ...south, date: '2026-12-24' })).toEqual([]);
  expect(trains({ ...leg, to: findCity('Munnar') })).toEqual([]);
});
test('fuel arithmetic, explicit tolls, geographic ranking and road interpolation', () => {
  expect(drive(leg, { ...blankLeg(), km: 300, efficiency: 15, price: 95, toll: 50 })).toMatchObject(
    { fuel: 20, cost: 1950 },
  );
  const points = [0, 1, 2, 10].map((lng) => ({ lng, lat: 0 }));
  expect(pointAlong(points, 0.5).lng).toBeCloseTo(5);
  expect(centrality(points[0], [])).toBeNull();
  expect(centrality(points[0], [points[0]]).score).toBe(100);
  expect(centrality(points[3], [points[0]]).score).toBeLessThan(5);
});
test('booking links encode input without changing the provider host', () => {
  const link = new URL(
    booking('flight', { ...leg, from: { ...leg.from, name: 'A & B' } }, blankLeg()),
  );
  expect(link.host).toBe('www.google.com');
  expect(link.searchParams.get('q')).toContain('A & B to Delhi on 2026-12-19');
});
test('bus handoff carries the route slug and provider-formatted departure date', () => {
  const url = new URL(booking('bus', leg, blankLeg()));
  expect(url.pathname).toBe('/bus-tickets/jaipur-to-delhi');
  expect(url.searchParams.get('onward')).toBe('19-Dec-2026');
});

test('overnight transfer accounts for both buffers and drops the night in transit', async () => {
  const { timing } = await import('../src/services/journey');
  const s = { ...leg, to: { ...leg.to, nights: 2 }, end: '2026-12-21' };
  const night = { ...blankLeg(), mode: 'train', departure: '22:00', arrival: '06:00' };
  expect(timing(s, night)).toMatchObject({
    total: 525,
    ready: 1815,
    nights: 1,
    checkIn: '2026-12-20',
  });
  expect(timing({ ...s, to: { ...s.to, nights: 1 } }, night).nights).toBe(0);
  expect(new URL(booking('stay', s, night)).searchParams.get('checkin')).toBe('2026-12-20');
  expect(timing(s, { ...night, mode: 'flight', arrival: undefined }).total).toBeNull();
  expect(timing(s, { ...night, mode: 'flight', arrival: '23:40' })).toMatchObject({
    total: 265,
    ready: 1465,
  });
});
