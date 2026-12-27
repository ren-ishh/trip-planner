import { expect, test } from 'vitest';
import { compareBudgets, evaluateBudget, parseRupees, parseTravelers } from '../src/services/groupBudget';

const input = { travelers: '6', shared: '6000', perPerson: '500', cap: '1600' };

test('parse exact decimal rupees without treating empty fields as free', () => {
  expect(parseRupees(' 0.01 ')).toBe(1);
  expect(parseRupees('.5')).toBe(50);
  expect(parseRupees('1.10')).toBe(110);
  expect(parseRupees('0')).toBe(0);
  expect(parseRupees('1000000')).toBe(100000000);
  for (const value of ['', ' ', '-1', '+1', '1.001', '1e2', 'NaN', 'Infinity', '1,000', '1000000.01']) {
    expect(parseRupees(value), value).toBeNull();
  }
});

test('validate the paying group count', () => {
  expect(parseTravelers('1')).toBe(1);
  expect(parseTravelers('1000')).toBe(1000);
  for (const value of ['', '0', '-2', '2.5', '2e1', '1001', 'Infinity']) {
    expect(parseTravelers(value), value).toBeNull();
  }
});

test('blank cost estimates remain incomplete; explicit zeroes and optional cap work', () => {
  expect(evaluateBudget({ ...input, shared: '' })).toEqual({ status: 'incomplete', field: 'shared' });
  expect(evaluateBudget({ ...input, perPerson: 'oops' })).toEqual({ status: 'invalid', field: 'perPerson' });
  expect(evaluateBudget({ ...input, cap: '-1' })).toEqual({ status: 'invalid', field: 'cap' });
  expect(evaluateBudget({ ...input, shared: '0', perPerson: '0', cap: '' })).toMatchObject({
    status: 'ready', totalPaise: 0, affordable: null, minimumTravelers: null, capPaise: null,
  });
});

test('exact shares conserve every paisa and use the highest share when checking a cap', () => {
  const result = evaluateBudget({ travelers: '3', shared: '0.01', perPerson: '0', cap: '0' });
  expect(result).toMatchObject({
    status: 'ready', totalPaise: 1, affordable: false,
    split: { lowerPaise: 0, lowerCount: 2, upperPaise: 1, upperCount: 1 },
  });
  const result2 = evaluateBudget({ travelers: '3', shared: '100', perPerson: '0', cap: '33.34' });
  expect(result2).toMatchObject({
    status: 'ready', totalPaise: 10000, affordable: true,
    split: { lowerPaise: 3333, lowerCount: 2, upperPaise: 3334, upperCount: 1 },
  });
  expect(evaluateBudget({ travelers: '3', shared: '100', perPerson: '0', cap: '33.33' })).toMatchObject({
    status: 'ready', affordable: false,
  });
});

test('one friend dropping out can break the cap; per-person costs are not fixed group costs', () => {
  expect(evaluateBudget(input)).toMatchObject({
    status: 'ready', totalPaise: 900000, affordable: true, minimumTravelers: 6,
    split: { lowerPaise: 150000, lowerCount: 6, upperPaise: 150000, upperCount: 0 },
    dropout: { travelers: 5, totalPaise: 850000, affordable: false, split: { upperPaise: 170000 } },
  });
  expect(evaluateBudget({ ...input, travelers: '1' })).toMatchObject({ status: 'ready', dropout: null });
});

test('minimum group size handles zero cost, impossible caps and exact boundaries', () => {
  expect(evaluateBudget({ ...input, cap: '500' })).toMatchObject({ minimumTravelers: null, affordable: false });
  expect(evaluateBudget({ ...input, cap: '499.99' })).toMatchObject({ minimumTravelers: null, affordable: false });
  expect(evaluateBudget({ ...input, shared: '0', cap: '500' })).toMatchObject({ minimumTravelers: 1, affordable: true });
  expect(evaluateBudget({ ...input, cap: '1500' })).toMatchObject({ minimumTravelers: 6, affordable: true });
  expect(evaluateBudget({ ...input, cap: '1499.99' })).toMatchObject({ minimumTravelers: 7, affordable: false });
  expect(evaluateBudget({ ...input, shared: '0.01', perPerson: '0', cap: '0' })).toMatchObject({ minimumTravelers: null, affordable: false });
});

test('comparison recognizes ties and cannot select an incomplete or unequal-headcount quote', () => {
  const a = evaluateBudget(input);
  const b = evaluateBudget({ ...input, shared: '0', perPerson: '1500' });
  expect(compareBudgets(a, b)).toBe('tie');
  expect(compareBudgets(a, evaluateBudget({ ...input, shared: '5999.99' }))).toBe('b');
  expect(compareBudgets(a, evaluateBudget({ ...input, shared: '' }))).toBe('unavailable');
  expect(compareBudgets(a, evaluateBudget({ ...input, travelers: '5' }))).toBe('unavailable');
});

test('ranking flips at a different group size and largest supported inputs stay exact', () => {
  const compareAt = (travelers) => compareBudgets(evaluateBudget({ ...input, travelers }),
    evaluateBudget({ ...input, travelers, shared: '0', perPerson: '1400' }));
  expect(compareAt('6')).toBe('b');
  expect(compareAt('7')).toBe('a');
  expect(evaluateBudget({ travelers: '1000', shared: '1000000', perPerson: '1000000', cap: '' })).toMatchObject({
    status: 'ready', totalPaise: 100100000000,
  });
});
