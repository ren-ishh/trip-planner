import { randomUUID } from 'node:crypto';
import { expect, test, vi } from 'vitest';
import { findCity, localGuide, matchCities } from '../src/services/guide';

vi.mock('expo-crypto', () => ({ randomUUID }));

test('state searches return selectable cities and aliases work', () => {
  expect(matchCities('Kerala').map((c) => c.name)).toEqual(
    expect.arrayContaining(['Kochi', 'Munnar', 'Alleppey'])
  );
  expect(matchCities('Bangalore')[0]).toEqual(findCity('Bengaluru'));
  expect(matchCities('no such city')).toEqual([]);
});

test('guide results remain explicitly local', () => {
  expect(localGuide('Jaipur').every((p) => p.source === 'guide')).toBe(true);
});

test('route points with the same name in different places remain distinct', async () => {
  const { sameRoutePoint } = await import('../src/services/guide');
  const place = { name: 'Central School', location: { lat: 31.25, lng: 75.7 } };
  expect(sameRoutePoint(place, { name: ' central school ', location: { lat: 31.25, lng: 75.7 } })).toBe(true);
  expect(sameRoutePoint(place, { ...place, location: { lat: 31.25, lng: 75.8 } })).toBe(false);
  expect(sameRoutePoint(place, { ...place, name: 'Main gate' })).toBe(false);
});
