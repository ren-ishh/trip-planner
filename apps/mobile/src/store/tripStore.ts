import { preparation, emptyKit, kitSchema, segmentsFor, type Kit } from '../services/journey';
import { Trip, OpeningPeriod, type Destination } from '@trip/shared';
import { ZodError } from 'zod';
import { randomUUID } from 'expo-crypto';
import { prepareTripRemoval } from '../services/tripRemoval';
import { create } from 'zustand';
import { getCurrentUserId } from '../services/identity';
import * as db from '../storage/sqlite';
import { BrowserStorageError } from '../storage/serializedDatabase';
import { dayCount, diffDays } from '../utils/dateHelpers';
import { PlanningConflict, optimizePlan, recalculatePlan, moveVisit, previewLate, parsePlace, type Plan, type Stop } from './plan';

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
  saveGenerated: (input: Omit<Trip, 'ownerId' | 'updatedAt'>, kit: Kit, selected: { destinationId: string; place: Stop }[], fromExplore?: string) => Promise<boolean>;
  editKit: (id: string, edit: (kit: Kit) => Kit) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
  select: (id: string, destinationId: string, place: Stop) => Promise<boolean>;
  setVisitLength: (
    id: string,
    itemId: string,
    minutes: number,
    hours?: Stop['openingHours'],
    pin?: { date: string; start: number } | null,
    note?: string,
  ) => Promise<boolean>;
  setStatus: (id: string, status: Trip['status']) => Promise<boolean>;
  toggle: (id: string, itemId: string) => Promise<boolean>;
  applyDelay: (id:string,day:number,minutes:number,expected:Plan)=>Promise<boolean>;
  reorderVisit: (id: string, itemId: string, day: number, position: number, expected: Plan) => Promise<boolean>;
  optimize: (id: string, expected?: Plan) => Promise<boolean>;
  previous?: { before: Plan; after: Plan };
  undo: (id: string) => Promise<boolean>;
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
          set({
            error:
              error instanceof PlanningConflict
                ? error.message
                : error instanceof BrowserStorageError
                  ? error.message
                  : error instanceof ZodError
                    ? 'Check the trip details and locations before saving.'
                    : 'Changes could not be saved. Your existing trips are unchanged. Try again or reopen Wayfinder.',
          });
          return false;
        },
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
    if (plan.kit?.notes && previous && plan.items.length < previous.items.length) {
      const kept = new Set(plan.items.map((i) => i.id));
      const notes = Object.fromEntries(
        Object.entries(plan.kit.notes).filter(([id]) => kept.has(id)),
      );
      plan = { ...plan, kit: { ...plan.kit, notes } };
    }
    await db.writePlan(plan, previous);
    set((state) => ({
      previous: state.previous?.after === previous ? undefined : state.previous,
      plans: [plan, ...state.plans.filter((p) => p.trip.id !== plan.trip.id)],
    }));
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
        set({
          status: 'error',
          error: error instanceof BrowserStorageError ? error.message : null,
        });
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
            : { ...i, visited: !i.visited, updatedAt: plan.trip.updatedAt },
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
        const changed =
          update.pins !== current.pins ||
          update.legs !== current.legs ||
          update.journeyOptions !== current.journeyOptions ||
          update.stays !== current.stays;
        const next = { ...plan, kit: kitSchema.parse(update) };
        return plan.summary && changed ? recalculatePlan(next) : next;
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
        const sameRoute = old && old.trip.startDate === trip.startDate && old.trip.endDate === trip.endDate &&
          JSON.stringify(segmentsFor(old.trip)) === JSON.stringify(segmentsFor(trip));
        const kit = sameRoute || !old?.kit ? old?.kit : { ...old.kit, quickPlan: undefined, orderEdited: undefined, visitDelays: undefined };
        const plan = { trip, items, summary: null, kit };
        if (old?.items.some((i) => old.kit?.pins?.[i.id] && !items.includes(i)))
          throw new PlanningConflict('Unpin visits in Timeline before removing their destination.');
        await persist(old?.summary && items.length ? recalculatePlan(plan) : plan, old);
        if (seed && get().draft === seed) set({ draft: undefined });
      }),
    saveGenerated: (input, kit, selected, fromExplore) =>
      run(async () => {
        if (get().plans.some(p => p.trip.id === input.id)) throw new Error('Trip already exists');
        const trip = Trip.parse({ ...input, ownerId: await getCurrentUserId(), updatedAt: new Date().toISOString() });
        if (diffDays(trip.startDate, trip.endDate) !== trip.destinations.reduce((sum, d) => sum + d.nights, 0)) throw new Error('Invalid dates');
        const draft = get().draft;
        const seed = draft && draft.destination.id === fromExplore ? draft : undefined;
        const choices = seed ? [{ destinationId: seed.destination.id, place: seed.place }, ...selected] : selected;
        const seen = new Set<string>();
        const items = choices.filter(({ destinationId, place }) => {
          const key = destinationId + '/' + place.id;
          if (seen.has(key) || !trip.destinations.some(d => d.id === destinationId)) return false;
          seen.add(key); return true;
        }).map(({ destinationId, place }, position) => ({
          id: randomUUID(), tripId: trip.id, destinationId, place: parsePlace(place),
          dayIndex: 0, position, visited: false, updatedAt: trip.updatedAt,
        }));
        await persist(optimizePlan({ trip, kit: kitSchema.parse(kit), items, summary: null }));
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
        await prepareTripRemoval(get().plans.find((p) => p.trip.id === id));
        await db.deleteTrip(id);
        set((s) => ({ plans: s.plans.filter((p) => p.trip.id !== id) }));
      }),
    select: (id, destinationId, place) =>
      change(id, (plan) => {
        if (!plan.trip.destinations.some((d) => d.id === destinationId))
          throw new Error('Unknown stop');
        const existing = plan.items.find(
          (i) => i.place.id === place.id && i.destinationId === destinationId,
        );
        if (existing && plan.kit?.pins?.[existing.id])
          throw new PlanningConflict(
            'Unpin ' + existing.place.name + ' in Timeline before removing it.',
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
                dayIndex: plan.summary ? dayCount(plan.trip.startDate, plan.trip.endDate) : 0,
                position: plan.items.length,
                visited: false,
                updatedAt: plan.trip.updatedAt,
              },
            ];
        // Keep an existing route intact until the proposed changes are accepted.
        if (!existing && plan.summary) return { ...plan, items };
        const next = { ...plan, items, summary: null };
        return plan.summary && existing && items.length ? recalculatePlan(next) : next;
      }),
    setStatus: (id, status) =>
      change(id, (plan) => {
        const trip = { ...plan.trip, status };
        if (status !== 'confirmed' || plan.trip.status !== 'draft') return { ...plan, trip };
        const kit = plan.kit ?? emptyKit();
        const tasks = preparation(trip, kit).map((title) => ({
          id: randomUUID(),
          title,
          done: false,
        }));
        return { ...plan, trip, kit: { ...kit, tasks: [...kit.tasks, ...tasks] } };
      }),
    setVisitLength: (id, itemId, minutes, hours, pin, note) =>
      change(id, (plan) => {
        if (!Number.isInteger(minutes) || minutes < 10 || minutes > 1440) throw Error();
        const items = plan.items.map((item) =>
          item.id === itemId
            ? {
                ...item,
                place: {
                  ...item.place,
                  durationMin: minutes,
                  openingHours:
                    hours === undefined
                      ? item.place.openingHours
                      : OpeningPeriod.array().min(1).nullable().parse(hours),
                },
                updatedAt: plan.trip.updatedAt,
              }
            : item,
        );
        const kit = plan.kit ?? emptyKit();
        const notes = { ...kit.notes };
        if (note !== undefined) {
          if (note.trim()) notes[itemId] = note.trim();
          else delete notes[itemId];
        }
        const pins = { ...kit.pins };
        if (pin === null) delete pins[itemId];
        else if (pin) pins[itemId] = pin;
        const next = {
          ...plan,
          items,
          kit:
            pin === undefined && note === undefined
              ? plan.kit
              : kitSchema.parse({ ...kit, pins, notes }),
        };
        const current = plan.items.find((i) => i.id === itemId);
        if (!current) throw new PlanningConflict('This visit has been removed.');
        if (
          note !== undefined &&
          pin === undefined &&
          hours === undefined &&
          current.place.durationMin === minutes
        )
          return next;
        return recalculatePlan(next);
      }),
    toggle: (id, itemId) =>
      change(id, (plan) => ({
        ...plan,
        items: plan.items.map((i) =>
          i.id === itemId ? { ...i, visited: !i.visited, updatedAt: plan.trip.updatedAt } : i,
        ),
      })),
    applyDelay: (id,day,minutes,expected) =>
      run(async()=>{
        const before=get().plans.find(p=>p.trip.id===id);
        if(!before||before!==expected)throw new PlanningConflict('Your trip changed. Preview the delay again.');
        const after=previewLate({...before,trip:{...before.trip,updatedAt:new Date().toISOString()}},day,minutes).plan;
        await persist(after,before);set({previous:{before,after}});
      }),
    reorderVisit: (id, itemId, day, position, expected) =>
      run(async () => {
        const before = get().plans.find(p => p.trip.id === id);
        if (!before || before !== expected) throw new PlanningConflict('Your trip changed. Review the move again.');
        const after = moveVisit({ ...before, trip: { ...before.trip, updatedAt: new Date().toISOString() } }, itemId, day, position);
        await persist(after, before);
        set({ previous: { before, after } });
      }),
    optimize: (id, expected) =>
      run(async () => {
        const before = get().plans.find((p) => p.trip.id === id);
        if (!before || (expected && before !== expected))
          throw new PlanningConflict('Your trip changed. Preview the route again.');
        const after = optimizePlan({
          ...before,
          trip: { ...before.trip, updatedAt: new Date().toISOString() },
        });
        await persist(after, before);
        set({ previous: { before, after } });
      }),
    undo: (id) =>
      run(async () => {
        const snapshot = get().previous;
        if (!snapshot || snapshot.after.trip.id !== id || !get().plans.includes(snapshot.after))
          throw new PlanningConflict(
            'The trip changed since optimization. Your current changes are safe.',
          );
        const { before, after } = snapshot;
        const updatedAt = new Date().toISOString();
        await persist(
          {
            ...before,
            trip: { ...before.trip, updatedAt },
            items: before.items.map((i) => ({ ...i, updatedAt })),
          },
          after,
        );
      }),
  };
});
