import { expect, test } from 'vitest';
import { vaultEntries } from '../src/services/vaultEntries';

const plans = [
  { trip: { id: 'first' }, kit: { tickets: [{ id: 'pdf', is_private: true }] } },
  { trip: { id: 'past', status: 'completed' }, kit: { tickets: [{ id: 'photo', is_private: true }] } },
  { trip: { id: 'empty' } },
];

test('All trips includes tickets from each trip, including completed trips', () => {
  expect(vaultEntries(plans).map(({ trip, ticket }) => [trip.id, ticket.id]))
    .toEqual([['first', 'pdf'], ['past', 'photo']]);
  expect(vaultEntries(plans).every(({ ticket }) => ticket.is_private)).toBe(true);
});

test('selecting a trip shows only its tickets', () => {
  expect(vaultEntries(plans, 'past').map(({ ticket }) => ticket.id)).toEqual(['photo']);
  expect(vaultEntries(plans, 'empty')).toEqual([]);
});
