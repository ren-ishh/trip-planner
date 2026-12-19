import { emptyKit, kitSchema, segmentsFor, type Kit } from '../services/journey';
import { Trip, OpeningPeriod, type Destination } from '@trip/shared';
import { randomUUID } from 'expo-crypto';
import { create } from 'zustand';
import { getCurrentUserId } from '../services/identity';
import * as db from '../storage/sqlite';
import { diffDays } from '../utils/dateHelpers';
import { optimizePlan, parsePlace, type Plan, type Stop } from './plan';

type Progress = { id: string; done: boolean }[];
type State = {
  applyProgress: (id: string, before: Progress, after: Progress) => Promise<boolean>;
  status: 'idle' | 'loading' | 'ready' | 'error';
  plans: Plan[];
  busy: boolean;
  error: string | null;
  hydrate: () => Promise<void>;
  draft?: { destination: Destination; place: Stop };
  startWith: (destination: Destination, place: Stop) => void;
  save: (trip: Omit<Trip, 'ownerId' | 'updatedAt'>, fromExplore?: string) => Promise<boolean>;
  editKit: (id: string, edit: (kit: Kit) => Kit) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
  select: (id: string, destinationId: string, place: Stop) => Promise<boolean>;
  setVisitLength: (
    id: string,
    itemId: string,
    minutes: number,
    hours?: Stop['openingHours']
  ) => Promise<boolean>;
  setStatus: (id: string, status: Trip['status']) => Promise<boolean>;
  toggle: (id: string, itemId: string) => Promise<boolean>;
  optimize: (id: string) => Promise<boolean>;
  restoreCopy: (source: Plan) => Promise<boolean>;
  clear: () => void;
};

export const useTripStore = create<State>((set, get) => {
  // Serialize quick taps and re-read the latest plan inside each operation.
  let queue = Promise.resolve();
  let pending = 0;
  function run(write: () => Promise<void>) {
    pending++;
    set({ busy: true, error: null });
    const result = queue
      .then(write)
      .then(
        () => true,
        (error: unknown) => {
          console.warn('Could not save trip', error);
          set({ error: 'Changes could not be saved on this device. Please try again.' });
          return false;
        }
      )
      .finally(() => {
        pending--;
        if (!pending) set({ busy: false });
      });
    queue = result.then(() => undefined);
    return result;
  }
  function change(id: string, edit: (plan: Plan) => Plan) {
    return run(async () => {
      const old = get().plans.find((p) => p.trip.id === id);
      if (!old) throw new Error('Trip no longer exists');
      const plan = edit({ ...old, trip: { ...old.trip, updatedAt: new Date().toISOString() } });
      await persist(plan, old);
    });
  }
  async function persist(plan: Plan, previous?: Plan) {
    await db.writePlan(plan, previous);
    set((state) => ({ plans: [plan, ...state.plans.filter((p) => p.trip.id !== plan.trip.id)] }));
  }
  return {
    plans: [],
    status: 'idle',
    busy: false,
    error: null,
    clear: () => set({ error: null }),
    hydrate: async () => {
      if (get().status === 'loading' || get().status === 'ready') return;
      set({ status: 'loading', error: null });
      try {
        const { plans, unreadable } = await db.readPlans(await getCurrentUserId());
        set({
          plans,
          status: 'ready',
          error: unreadable
            ? 'Some trip data couldn’t be read. The original records are still on this device.'
            : null,
        });
      } catch (error) {
        console.warn('Unable to open trip library', error);
        set({ status: 'error' });
      }
    },
    applyProgress: (id, before, after) =>
      change(id, (plan) => {
        const old = new Map(before.map((c) => [c.id, c.done]));
        const next = new Map(after.map((c) => [c.id, c.done]));
        const update = (key: string, done: boolean) =>
          old.get(key) === done ? (next.get(key) ?? done) : done;
        const items = plan.items.map((i) =>
          update(i.id, i.visited) === i.visited
            ? i
            : { ...i, visited: !i.visited, updatedAt: plan.trip.updatedAt }
        );
        const kit = plan.kit && {
          ...plan.kit,
          tasks: plan.kit.tasks.map((t) => ({ ...t, done: update(t.id, t.done) })),
        };
        return { ...plan, items, kit };
      }),
    editKit: (id, edit) =>
      change(id, (plan) => {
        const current = plan.kit ?? emptyKit();
        const update = edit(current);
        const changed = update.legs !== current.legs || update.stays !== current.stays;
        const next = { ...plan, kit: kitSchema.parse(update) };
        return plan.summary && changed ? optimizePlan(next) : next;
      }),
    startWith: (destination, place) => set({ draft: { destination, place } }),
    save: (input, fromExplore) =>
      run(async () => {
        const trip = Trip.parse({
          ...input,
          ownerId: await getCurrentUserId(),
          updatedAt: new Date().toISOString(),
        });
        const nights = diffDays(trip.startDate, trip.endDate);
        if (nights !== trip.destinations.reduce((sum, d) => sum + d.nights, 0))
          throw new Error('Invalid dates');
        const old = get().plans.find((p) => p.trip.id === trip.id);
        const items =
          old?.items.filter((i) => trip.destinations.some((d) => d.id === i.destinationId)) ?? [];
        const draft = get().draft;
        const seed = !old && draft && draft.destination.id === fromExplore ? draft : undefined;
        if (seed && trip.destinations.some((d) => d.id === seed.destination.id)) {
          items.push({
            id: randomUUID(),
            tripId: trip.id,
            destinationId: seed.destination.id,
            place: parsePlace(seed.place),
            dayIndex: 0,
            position: 0,
            visited: false,
            updatedAt: trip.updatedAt,
          });
        }
        const plan = { trip, items, summary: null, kit: old?.kit };
        await persist(old?.summary && items.length ? optimizePlan(plan) : plan, old);
        if (seed && get().draft === seed) set({ draft: undefined });
      }),
    restoreCopy: (source) =>
      run(async () => {
        const id = randomUUID();
        const ids = new Map(source.trip.destinations.map((d) => [d.id, randomUUID()]));
        const trip = Trip.parse({
          ...source.trip,
          id,
          title: source.trip.title + ' (restored)',
          ownerId: await getCurrentUserId(),
          updatedAt: new Date().toISOString(),
          destinations: source.trip.destinations.map((d) => ({ ...d, id: ids.get(d.id) })),
        });
        const items = source.items.map((item) => {
          const destinationId = ids.get(item.destinationId);
          if (!destinationId) throw new Error('Missing destination');
          return {
            ...item,
            id: randomUUID(),
            tripId: id,
            destinationId,
            updatedAt: trip.updatedAt,
          };
        });
        const kit = emptyKit();
        if (source.kit) {
          const previous = segmentsFor(source.trip);
          for (const [index, segment] of segmentsFor(trip).entries()) {
            const { id, to } = previous[index];
            if (source.kit.legs[id]) kit.legs[segment.id] = source.kit.legs[id];
            if (source.kit.stays[to.id]) kit.stays[segment.to.id] = source.kit.stays[to.id];
          }
          kit.tasks = source.kit.tasks.map((t) => ({ ...t, id: randomUUID() }));
        }
        await persist({ trip, items, summary: source.summary, kit: source.kit ? kit : undefined });
      }),
    remove: (id) =>
      run(async () => {
        await db.deleteTrip(id);
        set((s) => ({ plans: s.plans.filter((p) => p.trip.id !== id) }));
      }),
    select: (id, destinationId, place) =>
      change(id, (plan) => {
        if (!plan.trip.destinations.some((d) => d.id === destinationId))
          throw new Error('Unknown stop');
        const existing = plan.items.find(
          (i) => i.place.id === place.id && i.destinationId === destinationId
        );
        const items = existing
          ? plan.items.filter((i) => i.id !== existing.id)
          : [
              ...plan.items,
              {
                id: randomUUID(),
                tripId: id,
                destinationId,
                place: parsePlace(place),
                dayIndex: 0,
                position: plan.items.length,
                visited: false,
                updatedAt: plan.trip.updatedAt,
              },
            ];
        const next = { ...plan, items, summary: null };
        return plan.summary && existing && items.length ? optimizePlan(next) : next;
      }),
    setStatus: (id, status) => change(id, (plan) => ({ ...plan, trip: { ...plan.trip, status } })),
    setVisitLength: (id, itemId, minutes, hours) =>
      change(id, (plan) => {
        if (!Number.isInteger(minutes) || minutes < 10 || minutes > 1440) throw Error();
        const items = plan.items.map((item) =>
          item.id === itemId
            ? {
                ...item,
                place: {
                  ...item.place,
                  durationMin: minutes,
                  openingHours: hours === undefined
                    ? item.place.openingHours
                    : OpeningPeriod.array().min(1).nullable().parse(hours),
                },
                updatedAt: plan.trip.updatedAt,
              }
            : item
        );
        return optimizePlan({ ...plan, items });
      }),
    toggle: (id, itemId) =>
      change(id, (plan) => ({
        ...plan,
        items: plan.items.map((i) =>
          i.id === itemId ? { ...i, visited: !i.visited, updatedAt: plan.trip.updatedAt } : i
        ),
      })),
    optimize: (id) => change(id, optimizePlan),
  };
});
