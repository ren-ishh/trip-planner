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
    { fuel: 20, cost: 1950 }
  );
  const points = [0, 1, 2, 10].map((lng) => ({ lng, lat: 0 }));
  expect(pointAlong(points, 0.5).lng).toBeCloseTo(5);
  expect(centrality(points[0], [])).toBeNull();
  expect(centrality(points[0], [points[0]]).score).toBe(100);
  expect(centrality(points[3], [points[0]]).score).toBeLessThan(5);
});
test('booking links encode input without changing the provider host', () => {
  const link = new URL(
    booking('flight', { ...leg, from: { ...leg.from, name: 'A & B' } }, blankLeg())
  );
  expect(link.host).toBe('www.google.com');
  expect(link.searchParams.get('q')).toContain('A & B to Delhi on 2026-12-19');
});
test('bus handoff carries the route slug and provider-formatted departure date', () => {
  const url = new URL(booking('bus', leg, blankLeg()));
  expect(url.pathname).toBe('/bus-tickets/jaipur-to-delhi');
  expect(url.searchParams.get('onward')).toBe('19-Dec-2026');
});
