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
