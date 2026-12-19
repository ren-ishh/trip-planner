import { Pace } from '@trip/shared';
import { z } from 'zod';
import { create } from 'zustand';
import { getMeta, setMeta } from '../storage/sqlite';

const schema = z.object({ pace: Pace, unit: z.enum(['km', 'mi']) });
type Settings = z.infer<typeof schema>;
const key = 'wayfinder.preferences';
export const usePreferences = create<Settings>(() => ({ pace: 'balanced', unit: 'km' }));
let revision = 0;
let pending = Promise.resolve();

export async function loadPreferences() {
  const before = revision;
  const data = await getMeta(key);
  if (data && before === revision) usePreferences.setState(schema.parse(JSON.parse(data)));
}

export function savePreferences(change: Partial<Settings>) {
  const next = schema.parse({ ...usePreferences.getState(), ...change });
  revision++;
  usePreferences.setState(next);
  const write = pending.then(() => setMeta(key, JSON.stringify(next)));
  pending = write.catch(() => {});
  return write;
}

export function distanceLabel(km: number, unit: Settings['unit'], digits = 1) {
  return (unit === 'mi' ? km / 1.609344 : km).toFixed(digits) + ' ' + unit;
}
