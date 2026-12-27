import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { useTripStore } from '../src/store/tripStore';
import { signIn, saveBackup, useCloud, disconnect } from '../src/services/cloud';
import { localGuide, routes } from '../src/services/guide';
import { directionsLink, itineraryText } from '../src/services/itinerary';
import { migrate, readPlans } from '../src/storage/sqlite';
import { dayStops } from '../src/store/plan';
import { getCurrentUserId } from '../src/services/identity';

vi.mock('expo-crypto', () => ({
  randomUUID: () => randomUUID(),
  getRandomBytesAsync: async (size) => crypto.getRandomValues(new Uint8Array(size)),
}));
vi.mock('expo-secure-store', () => {
  const keys = new Map();
  return {
    isAvailableAsync: async () => false,
    setItemAsync: async (key, value) => keys.set(key, value),
    getItemAsync: async (key) => keys.get(key) ?? null,
    deleteItemAsync: async (key) => keys.delete(key),
  };
});
function sqliteAdapter(db) {
  const adapter = {
    execAsync: async (sql) => db.exec(sql),
    getFirstAsync: async (sql, ...args) => db.prepare(sql).get(...args),
    getAllAsync: async (sql, ...args) => db.prepare(sql).all(...args),
    runAsync: async (sql, ...args) => db.prepare(sql).run(...args),
    async withExclusiveTransactionAsync(fn) {
      db.exec('BEGIN');
      try {
        await fn(adapter);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
  return adapter;
}

vi.mock('expo-sqlite', () => ({
  openDatabaseAsync: async () => sqliteAdapter(new DatabaseSync(':memory:')),
}));

test.each([0, 1, 2])('SQLite upgrades existing version %i without losing trips or metadata', async (version) => {
  const db = new DatabaseSync(':memory:');
  try {
    const adapter = sqliteAdapter(db);
    await migrate(adapter);
    db.exec(`
      INSERT INTO trips (
        id, owner_id, title, origin_name, origin_lat, origin_lng, start_date, end_date,
        pace, adults, children, seniors, status, updated_at, created_at, summary_json
      ) VALUES ('trip', 'owner', 'Saved trip', 'Jaipur', 26, 75, '2026-12-19', '2026-12-20',
        'balanced', 2, 0, 0, 'draft', 'later', 'original', '{}');
      DROP TABLE sync_outbox;
      PRAGMA user_version = ${version};
    `);
    if (version === 1) db.exec('ALTER TABLE app_meta DROP COLUMN dirty;');
    await migrate(adapter);
    await migrate(adapter);
    expect(db.prepare('PRAGMA user_version').get().user_version).toBe(3);
    expect(db.prepare("SELECT title, created_at, updated_at, summary_json FROM trips").get()).toEqual({
      title: 'Saved trip', created_at: 'original', updated_at: 'later', summary_json: '{}',
    });
    expect(db.prepare('PRAGMA table_info(app_meta)').all().map((column) => column.name)).toContain('dirty');
    expect(db.prepare('SELECT COUNT(*) AS count FROM sync_outbox').get().count).toBe(0);
  } finally {
    db.close();
  }
});

const state = useTripStore.getState;
const latest = () => state().plans[0];
beforeEach(async () => {
  const route = routes[0];
  const saved = await state().save({
    id: randomUUID(),
    title: route.title,
    originName: route.origin.name,
    origin: route.origin.location,
    startDate: '2026-12-20',
    endDate: '2026-12-24',
    status: 'draft',
    pace: 'balanced',
    travelers: { adults: 2, children: 0, seniors: 1 },
    destinations: route.stops.map((city, order) => ({
      ...city,
      order,
      id: randomUUID(),
      nights: route.split[order],
    })),
  });
  expect(saved).toBe(true);
});

afterEach(async () => {
  disconnect();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  for (const { trip } of state().plans) await state().remove(trip.id);
});

test('SQLite preserves visited state, edits, day order, overflow and independent restored copies', async () => {
  const { id, destinations } = latest().trip;
  const [a, b] = localGuide('Jaipur');
  await Promise.all([a, b].map((p) => state().select(id, destinations[0].id, p)));
  await state().select(id, destinations[1].id, localGuide('Udaipur')[0]);
  await state().optimize(id);
  const [first, second] = latest().items;
  await state().toggle(id, first.id);
  await state().setVisitLength(id, second.id, 1440);
  await state().setStatus(id, 'confirmed');
  const { plans, unreadable } = await readPlans(await getCurrentUserId());
  expect(unreadable).toBe(false);
  expect(plans[0].summary).toEqual(latest().summary);
  expect(plans[0].trip.status).toBe('confirmed');
  expect(plans[0].items[0].visited).toBe(true);
  expect(plans[0].items[1].dayIndex).toBe(5);
  expect(dayStops(plans[0], 0)[0].item.place.name).toBe(a.name);
  expect(itineraryText(plans[0])).toContain('Unscheduled');
  expect(itineraryText(plans[0])).not.toContain(id);
  expect(directionsLink(a.location)).toContain(
    encodeURIComponent(a.location.lat + ',' + a.location.lng)
  );
  await state().restoreCopy(plans[0]);
  expect(latest().items[0].id).not.toBe(first.id);
  expect(latest().items[0].destinationId).toBe(latest().trip.destinations[0].id);
  await state().remove(id);
  expect((await readPlans(await getCurrentUserId())).plans).toHaveLength(1);
});

async function connect() {
  vi.useFakeTimers();
  let remote = null;
  const writes = [];
  vi.stubGlobal('fetch', async (url, options) => {
    if (url.endsWith('/login')) return Response.json({ token: 'session' });
    if (options.method === 'PUT') {
      writes.push(JSON.parse(options.body));
      remote = { updated_at: new Date().toISOString(), plans: writes.at(-1) };
    }
    return Response.json(remote);
  });
  await signIn('login', 'example@example.com', 'not-a-real-password');
  await saveBackup(true);
  return {
    writes,
    conflict: () => {
      remote.updated_at = '2027-03-10T10:10:05.000Z';
    },
  };
}

test('multiple edits coalesce and a newer remote snapshot pauses the next write', async () => {
  const { writes, conflict } = await connect();
  const id = latest().trip.id;
  await state().setStatus(id, 'confirmed');
  await state().setStatus(id, 'active');
  await vi.advanceTimersByTimeAsync(2000);
  expect(writes).toHaveLength(2);
  expect(writes[1][0].trip.status).toBe('active');
  conflict();
  await state().setStatus(id, 'completed');
  await vi.advanceTimersByTimeAsync(2000);
  expect(writes).toHaveLength(2);
  expect(useCloud.getState().automatic).toBe(false);
  expect(useCloud.getState().message).toMatch(/changed/);
});

test('expired credentials stop backups without discarding local edits', async () => {
  await connect();
  vi.stubGlobal('fetch', async () =>
    Response.json({ error: { code: 'AUTH', message: 'Expired' } }, { status: 401 })
  );
  await state().setStatus(latest().trip.id, 'active');
  await vi.advanceTimersByTimeAsync(2000);
  expect(useCloud.getState().email).toBe('');
  expect(latest().trip.status).toBe('active');
});

test('deleting the last local trip preserves the recoverable cloud snapshot', async () => {
  const { writes } = await connect();
  await state().remove(latest().trip.id);
  await vi.advanceTimersByTimeAsync(2000);
  expect(writes).toHaveLength(1);
  expect(useCloud.getState().automatic).toBe(false);
});

test('network interruption queues the most recent saved version and retries', async () => {
  const { writes } = await connect();
  const normal = global.fetch;
  vi.stubGlobal('fetch', async () => {
    throw Error('offline');
  });
  await state().setStatus(latest().trip.id, 'active');
  await vi.advanceTimersByTimeAsync(2000);
  expect(useCloud.getState().pending).toBe(true);
  vi.stubGlobal('fetch', normal);
  await vi.advanceTimersByTimeAsync(60000);
  expect(useCloud.getState().pending).toBe(false);
  expect(writes.at(-1)[0].trip.status).toBe('active');
});

test('a custom city that shares an object property name has an empty local guide', () => {
  expect(localGuide('constructor')).toEqual([]);
});

test('private tickets and checklists survive optimization and never enter the backup body', async () => {
  const { id, destinations } = latest().trip;
  const ticket = {
    id: randomUUID(),
    parent: 'stay/' + destinations[0].id,
    label: 'Stay',
    name: 'PRIVATE-BOOKING-REF',
    ext: 'pdf',
    is_private: true,
  };
  const task = { id: randomUUID(), title: 'Pack medicines', done: false };
  expect(await state().editKit(id, (k) => ({ ...k, tickets: [ticket], tasks: [task] }))).toBe(true);
  await state().select(id, destinations[0].id, localGuide('Jaipur')[0]);
  await state().optimize(id);
  await state().save({ ...latest().trip, title: 'Changed' });
  const { plans } = await readPlans(await getCurrentUserId());
  expect(plans[0].kit.tickets).toEqual([ticket]);
  expect(plans[0].kit.tasks).toEqual([task]);
  const { writes } = await connect();
  expect(JSON.stringify(writes)).not.toContain('PRIVATE-BOOKING-REF');
  expect(writes[0][0]).not.toHaveProperty('kit');
});

test('Explore selection and trip persist together or are discarded when switching cities', async () => {
  const { trip } = latest();
  const city = { ...trip.destinations[0], id: randomUUID(), nights: 4 };
  const place = localGuide(city.name)[0];
  state().startWith(city, place);
  await state().save({ ...trip, id: randomUUID(), destinations: [city] }, city.id);
  expect(latest().items[0].place.name).toBe(place.name);
  expect(state().draft).toBeUndefined();
  state().startWith(city, place);
  await state().save(
    { ...trip, id: randomUUID(), destinations: [{ ...city, id: randomUUID() }] },
    city.id
  );
  expect(latest().items).toEqual([]);
});

test('late train arrival moves sightseeing and the shared itinerary never reveals tickets or tasks', async () => {
  const { segmentsFor, blankLeg } = await import('../src/services/journey');
  const { trip } = latest();
  const leg = segmentsFor(trip)[0];
  await state().select(trip.id, leg.to.id, localGuide('Jaipur')[0]);
  await state().optimize(trip.id);
  await state().editKit(trip.id, (k) => ({
    ...k,
    legs: { [leg.id]: { ...blankLeg(), mode: 'train', train: '12015', arrival: '21:30' } },
    tasks: [{ id: randomUUID(), title: 'Private note', done: false }],
    tickets: [
      {
        id: randomUUID(),
        name: 'Private.pdf',
        parent: 'trip',
        label: 'Private ticket',
        ext: 'pdf',
        is_private: true,
      },
    ],
  }));
  expect(dayStops(latest(), 0)).toHaveLength(0);
  expect(dayStops(latest(), 1)[0].item.place.name).toBe('Amber Fort');
  expect(itineraryText(latest())).toContain('12015');
  expect(itineraryText(latest())).not.toContain('Private');
});

test('group projection defaults to private tasks and merges offline toggles without sharing files', async () => {
  const { project, mergeProgress } = await import('../src/services/progress');
  const { trip } = latest();
  const city = trip.destinations[0];
  const task = { id: randomUUID(), title: 'Medicine', done: false };
  await state().select(trip.id, city.id, localGuide(city.name)[0]);
  await state().editKit(trip.id, (k) => ({
    ...k,
    tasks: [task],
    tickets: [
      {
        id: randomUUID(),
        name: 'private-ticket.pdf',
        parent: 'trip',
        label: 'Booking',
        is_private: true,
        ext: 'pdf',
      },
    ],
  }));
  const doc = project(latest(), false);
  expect(JSON.stringify(doc)).not.toMatch(/Medicine|private-ticket|ownerId|storage_path/);
  const local = project(latest(), true);
  const remote = structuredClone(local);
  const baseline = Object.fromEntries(local.checks.map((c) => [c.id, c.done]));
  local.checks[0].done = true;
  remote.checks[1].done = true;
  const merged = mergeProgress(local, remote, baseline);
  expect(merged.checks.map((c) => c.done)).toEqual([true, true]);
  await state().toggle(trip.id, latest().items[0].id);
  await state().applyProgress(trip.id, local.checks, merged.checks);
  expect(latest().kit.tasks[0].done).toBe(true);
  expect(latest().items[0].visited).toBe(true);
});

test('SQLite returns static timetable entries offline and applies the weekday filter', async () => {
  const { savedTrains } = await import('../src/storage/trains');
  const segment = { from: { name: 'Jaipur' }, to: { name: 'Delhi' }, date: '2026-12-19' };
  expect((await savedTrains(segment)).map((t) => t.number)).toEqual(['12985', '12016']);
  expect(
    await savedTrains({
      ...segment,
      from: { name: 'Bengaluru' },
      to: { name: 'Mysuru' },
      date: '2026-12-24',
    })
  ).toEqual([]);
});

test('account backups restore travel legs under fresh IDs and never restore tickets or group authority', async () => {
  const { segmentsFor, blankLeg } = await import('../src/services/journey');
  const { trip } = latest();
  const leg = segmentsFor(trip)[0];
  await state().editKit(trip.id, (k) => ({
    ...k,
    legs: { [leg.id]: blankLeg() },
    stays: { [leg.to.id]: { name: 'Stay' } },
    tasks: [{ id: randomUUID(), title: 'Pack', done: true }],
    tickets: [
      {
        id: randomUUID(),
        name: 'secret-ticket.pdf',
        ext: 'pdf',
        parent: 'trip',
        label: 'Trip',
        is_private: true,
      },
    ],
  }));
  const { writes } = await connect();
  expect(JSON.stringify(writes)).not.toContain('secret-ticket');
  const backup = useCloud.getState().backup.plans[0];
  expect(backup.kit.tickets).toEqual([]);
  await state().restoreCopy(backup);
  const restored = segmentsFor(latest().trip)[0];
  expect(restored.id).not.toEqual(leg.id);
  expect(latest().kit.legs[restored.id].mode).toEqual('own_vehicle');
  expect(latest().kit.stays[restored.to.id].name).toEqual('Stay');
  expect(latest().kit.tasks[0].done).toBe(true);
  expect(latest().kit.tickets).toEqual([]);
});

test('print layout escapes user input and keeps task text exclusive to the local pack', async () => {
  const { itineraryHtml } = await import('../src/services/itineraryHtml');
  const { trip } = latest();
  await state().select(trip.id, trip.destinations[0].id, localGuide('Jaipur')[0]);
  await state().optimize(trip.id);
  await state().editKit(trip.id, (k) => ({
    ...k,
    tasks: [{ id: randomUUID(), title: 'Private <script> & ID', done: true }],
  }));
  const plan = latest();
  const printable = { ...plan, trip: { ...trip, title: '<img src=x> & friends' } };
  const shared = itineraryHtml(printable, 'share');
  expect(shared).toContain('Amber Fort');
  expect(shared).toContain('&lt;img src=x&gt; &amp; friends');
  expect(shared).not.toMatch(/Private|<script|<img/);
  const pack = itineraryHtml(printable, 'private');
  expect(pack).toContain('Private &lt;script&gt; &amp; ID');
  expect(pack).not.toMatch(/<script|<img/);
});

test('personal opening hours move a stop to a valid day and survive a local restart', async () => {
  const { trip } = latest();
  await state().select(trip.id, trip.destinations[0].id, localGuide('Jaipur')[0]);
  const { id } = latest().items[0];
  const monday = [{ day: 1, open: '14:00', close: '17:00' }];
  expect(await state().setVisitLength(trip.id, id, 60, monday)).toBe(true);
  expect(dayStops(latest(), 0)).toHaveLength(0);
  expect(dayStops(latest(), 1)[0].startMin).toBeGreaterThanOrEqual(840);
  await state().setVisitLength(trip.id, id, 40);
  const { plans } = await readPlans(await getCurrentUserId());
  expect(plans[0].items[0].place.openingHours).toEqual(monday);
  await state().setVisitLength(trip.id, id, 40, null);
  expect(latest().items[0].place.openingHours).toBeNull();
});

test('group sync recovers offline edits, merges remote tasks and discards revoked credentials', async () => {
  const { syncGroup, hasGroup, invitation, useGroups } = await import('../src/services/group');
  const { trip } = latest();
  const { id } = trip;
  const task = { id: randomUUID(), title: 'Reserve tickets', done: false };
  await state().select(id, trip.destinations[0].id, localGuide('Jaipur')[0]);
  await state().editKit(id, (kit) => ({ ...kit, tasks: [task] }));
  let online = true;
  let remote;
  let owner;
  let creation;
  let revision = 1;
  const requests = [];
  vi.stubGlobal('fetch', async (url, options) => {
    if (!online) throw new Error('Offline');
    const action = new URL(url).pathname.split('/')[2];
    const payload = JSON.parse(options.body);
    requests.push(action);
    if (action === 'create') {
      creation = payload;
      remote = payload.document;
      owner = options.headers.Authorization.slice(7);
    }
    if (action === 'update') {
      remote = payload.document;
      revision++;
    }
    if (action === 'revoke') return Response.json({ revoked: true });
    return Response.json({
      revision, role: 'owner', document: remote, expires: '2027-01-02T16:30:00Z',
    });
  });
  await syncGroup(id, 'create', true);
  expect(await hasGroup(id)).toBe(true);
  expect(useGroups.getState()[id].expires).toBeDefined();
  const viewer = await invitation(id, 'viewer');
  const collaborator = await invitation(id, 'collaborator');
  expect(new URL(viewer).hash).toContain(creation.viewer);
  expect(new URL(collaborator).hash).toContain(creation.collaborator);
  expect(viewer).not.toContain(owner);
  expect(collaborator).not.toContain(owner);
  expect(viewer).not.toEqual(collaborator);
  online = false;
  await state().toggle(id, latest().items[0].id);
  await syncGroup(id);
  expect(useGroups.getState()[id].message).toContain('Local edits are safe');
  remote.checks.find((c) => c.id === task.id).done = true;
  revision++;
  online = true;
  await syncGroup(id);
  expect(latest().kit.tasks[0].done).toBe(true);
  expect(remote.checks.map((c) => c.done)).toEqual([true, true]);
  await syncGroup(id, 'revoke');
  await syncGroup(id);
  expect(await hasGroup(id)).toBe(false);
  await expect(invitation(id, 'viewer')).rejects.toThrow();
  expect(requests).toEqual(['create', 'read', 'update', 'revoke']);
});

test('trip preferences persist rapid edits and convert display distances only', async () => {
  const { savePreferences, loadPreferences, usePreferences, distanceLabel } =
    await import('../src/services/preferences');
  await Promise.all([savePreferences({ pace: 'relaxed' }), savePreferences({ unit: 'mi' })]);
  usePreferences.setState({ pace: 'balanced', unit: 'km' });
  await loadPreferences();
  expect(usePreferences.getState()).toEqual({ pace: 'relaxed', unit: 'mi' });
  expect(distanceLabel(1.609344, 'mi')).toBe('1.0 mi');
  expect(distanceLabel(1.609344, 'km')).toBe('1.6 km');
  await savePreferences({ pace: 'balanced', unit: 'km' });
});

test('pin survives re-planning and SQLite, incompatible edits leave the schedule intact', async () => {
  const { id, destinations, startDate } = latest().trip;
  const [a, b] = localGuide('Jaipur');
  await state().select(id, destinations[0].id, a);
  await state().optimize(id);
  const visit = dayStops(latest(), 0)[0];
  const pins = { [visit.id]: { date: startDate, start: visit.startMin } };
  expect(await state().editKit(id, (k) => ({ ...k, pins }))).toBe(true);
  await state().select(id, destinations[0].id, b);
  expect(dayStops(latest(), 0)).toHaveLength(1);
  await state().optimize(id);
  const saved = (await readPlans(await getCurrentUserId())).plans[0];
  expect(dayStops(saved, 0).find((step) => step.id === visit.id).startMin).toBe(visit.startMin);
  const before = latest();
  expect(await state().setVisitLength(id, visit.id, 1440)).toBe(false);
  expect(await state().select(id, destinations[0].id, a)).toBe(false);
  expect(latest()).toBe(before);
  expect(await state().editKit(id, (k) => ({ ...k, pins: {} }))).toBe(true);
  expect(await state().select(id, destinations[0].id, a)).toBe(true);
});

test('undo restores the reviewed selection and cannot overwrite a later visit', async () => {
  const { id, destinations } = latest().trip;
  await state().select(id, destinations[0].id, localGuide('Jaipur')[0]);
  const selection = latest();
  expect(await state().optimize(id, selection)).toBe(true);
  expect(await state().undo(id)).toBe(true);
  expect((await readPlans(await getCurrentUserId())).plans[0].summary).toBeNull();
  expect(await state().optimize(id, selection)).toBe(false);
  await state().optimize(id);
  await state().toggle(id, latest().items[0].id);
  expect(await state().undo(id)).toBe(false);
  expect(latest().items[0].visited).toBe(true);
});

test('pending bookings survive restart and a repeat search keeps a private reference out of every export', async () => {
  const { segmentsFor, blankLeg, beginBooking } = await import('../src/services/journey');
  const { project } = await import('../src/services/progress');
  const { itineraryHtml } = await import('../src/services/itineraryHtml');
  const { trip } = latest();
  const segment = segmentsFor(trip)[0];
  const leg = { ...blankLeg(), mode: 'flight', departure: '07:00', arrival: '10:00' };
  const parent = 'leg/' + segment.id;
  await state().select(trip.id, segment.to.id, localGuide('Jaipur')[0]);
  await state().optimize(trip.id);
  expect(await state().editKit(trip.id, (k) => beginBooking(k, segment, 'leg', leg))).toBe(true);
  const stored = (await readPlans(await getCurrentUserId())).plans[0];
  expect(stored.kit.bookings[parent].state).toBe('pending');
  expect(dayStops(stored, 0)[0].startMin).toBeGreaterThanOrEqual(645);
  const reference = 'NOT-FOR-SHARING';
  await state().editKit(trip.id, (k) => ({
    ...k,
    bookings: { [parent]: { ...k.bookings[parent], state: 'booked', reference } },
  }));
  await state().editKit(trip.id, (k) =>
    beginBooking(k, segment, 'leg', { ...leg, arrival: '08:00' })
  );
  const plan = latest();
  expect(plan.kit.bookings[parent]).toMatchObject({ state: 'booked', reference });
  expect(plan.kit.legs[segment.id].arrival).toBe('10:00');
  const { writes } = await connect();
  expect(
    JSON.stringify([
      writes,
      project(plan, true),
      itineraryText(plan),
      itineraryHtml(plan, 'share'),
      itineraryHtml(plan, 'private'),
    ])
  ).not.toContain(reference);
});

test('checklist upgrade moves legacy rows once, retaining done state and device-only privacy', async () => {
  const { getMeta, setMeta } = await import('../src/storage/sqlite');
  const { project } = await import('../src/services/progress');
  const { trip } = latest();
  const task = { id: randomUUID(), title: 'Get tickets', done: false };
  await state().editKit(trip.id, (k) => ({ ...k, tasks: [task] }));
  const key = 'checklist/' + trip.id;
  await setMeta(key, JSON.stringify([{ id: '1000', text: 'Private reminder', done: true }]));
  const read = async () => (await readPlans(await getCurrentUserId())).plans[0];
  const plan = await read();
  expect(plan.kit.tasks).toMatchObject([
    task,
    { title: 'Private reminder', done: true, deviceOnly: true },
  ]);
  expect((await read()).kit.tasks).toEqual(plan.kit.tasks);
  expect(await getMeta(key)).toBeNull();
  expect(project(plan, true).checks).toEqual([{ ...task, kind: 'task' }]);
  await setMeta(key, 'bad data');
  const again = await readPlans(await getCurrentUserId());
  expect(again.unreadable).toBe(true);
  expect(again.plans[0].kit.tasks).toEqual(plan.kit.tasks);
  expect(await getMeta(key)).toBe('bad data');
});

test('confirmation adds relevant tasks once, preserving existing completed tasks', async () => {
  const { segmentsFor, blankLeg } = await import('../src/services/journey');
  const { trip } = latest();
  const first = segmentsFor(trip)[0];
  const task = { id: randomUUID(), title: 'Save the offline pack', done: true };
  await state().editKit(trip.id, (k) => ({
    ...k,
    tasks: [task],
    legs: { [first.id]: { ...blankLeg(), mode: 'train', departure: '22:00', arrival: '06:00' } },
  }));
  await state().setStatus(trip.id, 'confirmed');
  const tasks = latest().kit.tasks;
  expect(tasks[0]).toEqual(task);
  expect(tasks.filter((t) => t.title === task.title)).toHaveLength(1);
  expect(tasks.map((t) => t.title).join(' ')).toMatch(/accessibility.*train.*luggage/);
  await state().setStatus(trip.id, 'confirmed');
  expect(latest().kit.tasks).toEqual(tasks);
});

test('private notes and coordinates are available offline without leaking into shared documents', async () => {
  const { itineraryHtml } = await import('../src/services/itineraryHtml');
  const { trip } = latest();
  const place = localGuide('Jaipur')[0];
  await state().select(trip.id, trip.destinations[0].id, place);
  await state().optimize(trip.id);
  const { id } = latest().items[0];
  const pin = { date: trip.startDate, start: 780 };
  await state().setVisitLength(trip.id, id, 60, null, pin, 'Private <gate>');
  const plan = (await readPlans(await getCurrentUserId())).plans[0];
  expect(dayStops(plan, 0)[0].startMin).toBe(780);
  const html = itineraryHtml(plan, 'private');
  expect(html).toContain('Private &lt;gate&gt;');
  expect(html).toContain(place.location.lat.toFixed(6));
  const { writes } = await connect();
  expect(JSON.stringify([writes, itineraryText(plan), itineraryHtml(plan, 'share')])).not.toContain(
    'Private'
  );
});

test('twenty selected visits can be reviewed, applied, reopened and confirmed without losing selections', async () => {
  const { trip } = latest();
  // Explicit synthetic places use provider-shaped data; no live API reads.
  const choices = trip.destinations.flatMap((destination, index) =>
    Array.from({ length: 10 }, (_, i) => ({
      destination,
      place: {
        id: 'test-visit-' + index + '-' + i,
        name: 'Synthetic visit ' + index + '-' + i,
        source: 'fixture',
        location: { lat: destination.location.lat + i * 0.0001, lng: destination.location.lng },
        durationMin: 30, rating: null, ratingCount: null, openingHours: null,
        photoRef: null, category: 'museum',
      },
    }))
  );
  for (const { destination, place } of choices)
    expect(await state().select(trip.id, destination.id, place)).toBe(true);
  const reviewed = latest();
  expect(reviewed.items).toHaveLength(20);
  expect(reviewed.summary).toBeNull();
  expect(await state().optimize(trip.id, reviewed)).toBe(true);
  const planned = latest();
  expect(planned.summary).not.toBeNull();
  expect(planned.items).toHaveLength(20);
  const scheduled = Array.from({ length: 5 }, (_, day) => dayStops(planned, day)).flat();
  expect(new Set(scheduled.map((visit) => visit.id)).size).toBe(20);
  expect(await state().setStatus(trip.id, 'confirmed')).toBe(true);
  const { plans, unreadable } = await readPlans(await getCurrentUserId());
  expect(unreadable).toBe(false);
  expect(plans[0].trip.status).toBe('confirmed');
  expect(plans[0].items.map((item) => item.id)).toEqual(planned.items.map((item) => item.id));
  expect(plans[0].summary).toEqual(planned.summary);
  expect(plans[0].kit.tasks.length).toBeGreaterThan(0);
});

test('local boarding and arrival map points survive restart without entering cloud backups', async () => {
  const { segmentsFor, blankLeg } = await import('../src/services/journey');
  const { trip } = latest();
  const segment = segmentsFor(trip)[0];
  const transfer = {
    mode: 'bus', boarding: { name: 'PRIVATE-MAPPED-BOARDING-POINT', location: segment.from.location },
    alighting: { name: 'PRIVATE-ARRIVAL-POINT' }, searchFrom: 'Delhi', searchTo: 'Jaipur',
  };
  expect(await state().editKit(trip.id, (kit) => ({
    ...kit, legs: { ...kit.legs, [segment.id]: { ...blankLeg(), mode: 'bus', departure: '22:00', arrival: '06:00' } },
    transferPoints: { [segment.id]: transfer },
  }))).toBe(true);
  const saved = (await readPlans(await getCurrentUserId())).plans[0];
  expect(saved.kit.transferPoints[segment.id]).toEqual(transfer);
  const { writes } = await connect();
  expect(JSON.stringify(writes)).not.toContain('PRIVATE-MAPPED-BOARDING-POINT');
  expect(JSON.stringify(writes)).not.toContain('PRIVATE-ARRIVAL-POINT');
});

test('generated itinerary saves atomically and reserves unconfirmed arrival and return days', async () => {
  const { trip: previous } = latest();
  const first = { ...previous.destinations[0], id: randomUUID(), nights: 4 };
  const trip = { ...previous, id: randomUUID(), destinations: [first] };
  const { segmentsFor, emptyKit } = await import('../src/services/journey');
  const segment = segmentsFor(trip)[0];
  const kit = emptyKit();
  kit.quickPlan = {
    suggestions: { [segment.id]: { mode: 'bus', boarding: { name: 'Candidate bus terminal' } } },
    returning: { mode: 'bus' }, roundTrip: true, preference: 'auto',
  };
  const place = localGuide(first.name)[0];
  expect(await state().saveGenerated(trip, kit, [{ destinationId: first.id, place }])).toBe(true);
  const restored = (await readPlans(await getCurrentUserId())).plans.find(p => p.trip.id === trip.id);
  expect(restored.kit.quickPlan).toEqual(kit.quickPlan);
  expect(dayStops(restored, 0)).toHaveLength(0);
  expect(dayStops(restored, 4)).toHaveLength(0);
  expect([1,2,3].flatMap(i => dayStops(restored, i)).map(s => s.item.place.name)).toContain(place.name);
  expect(await state().saveGenerated(trip, kit, [])).toBe(false);
  expect(state().plans.some(p => p.trip.id === previous.id)).toBe(true);
});

test('suggested reference train is labelled unverified and never fabricates live transport times', async () => {
  const { preferredMode, suggestLeg, nearestTerminal, chooseSights, returnSegment, localityHint } = await import('../src/services/quickPlan');
  const { segmentsFor } = await import('../src/services/journey');
  const { trip } = latest();
  const segment = segmentsFor(trip)[0];
  expect(preferredMode(segment, 'auto')).toBe('train');
  const reference = await suggestLeg(segment, 'auto');
  expect(reference.suggestion.reference).toBe('12015');
  expect(reference.leg.window).toContain('verify');
  const back = returnSegment(trip);
  expect(back.from.name).toBe(trip.destinations.at(-1).name);
  expect(back.to.name).toBe(trip.originName);
  expect(back.date).toBe(trip.endDate);
  vi.stubGlobal('fetch', async () => { throw new Error('offline'); });
  const missing = await suggestLeg(segment, 'bus');
  expect(missing.suggestion.mode).toBe('bus');
  expect(missing.leg).toBeUndefined();
  expect(missing.suggestion.departure).toBeUndefined();
  expect(localityHint('NH44, Phagwara - 144411, PB, India')).toBe('Phagwara');
  expect(localityHint('Unknown region')).toBeUndefined();
  const near = segment.from.location;
  expect(nearestTerminal([{name:'Police station', location:near}, {name:'Railway station',location:near}], near, 'train').name).toBe('Railway station');
  const guide = localGuide(segment.to.name);
  expect(chooseSights(segment.to, [{ ...guide[0], source: 'fixture' }, ...guide, guide[0]], 20)).toHaveLength(guide.length);
});

test('a same-day round trip leaves enough time to catch the reference return train', async () => {
  const { trip: previous } = latest();
  const first = { ...previous.destinations[0], id: randomUUID(), nights: 0 };
  const trip = { ...previous, id: randomUUID(), endDate: previous.startDate, destinations: [first] };
  const { emptyKit, segmentsFor } = await import('../src/services/journey');
  const segment = segmentsFor(trip)[0];
  const kit = emptyKit();
  kit.legs[segment.id] = { mode: 'train', departure: '06:10', arrival: '10:35', efficiency: 15, price: 100 };
  kit.quickPlan = { suggestions: { [segment.id]: { mode: 'train' } }, roundTrip: true, preference: 'auto', returning: { mode: 'train', departure: '17:35' } };
  expect(await state().saveGenerated(trip, kit, localGuide(first.name).map(place => ({ destinationId: first.id, place })))).toBe(true);
  const stops = dayStops(latest(), 0);
  expect(stops.length).toBeGreaterThan(0);
  expect(stops.every(s => s.startMin >= 710 && s.endMin <= 965)).toBe(true);
});

test('manual visit order is previewed, saved, retained during edits and undoable', async () => {
  const { trip } = latest();
  const d = trip.destinations[0];
  const places = localGuide(d.name).slice(0,2).map(place => ({...place, durationMin: 30, openingHours: null}));
  for(const place of places) await state().select(trip.id,d.id,place);
  await state().optimize(trip.id);
  const before=latest();
  const [a,b]=before.items;
  const day=a.dayIndex;
  const target=dayStops(before,day).filter(s=>s.item.destinationId===d.id && s.id!==b.id);
  expect(await state().reorderVisit(trip.id,b.id,day,0,before)).toBe(true);
  const arranged=latest();
  expect(arranged.kit.orderEdited).toBe(true);
  expect(dayStops(arranged,day).filter(s=>s.item.destinationId===d.id).map(s=>s.id)).toEqual([b.id,...target.map(s=>s.id)]);
  expect(await state().undo(trip.id)).toBe(true);
  expect(latest().items.map(i=>[i.id,i.dayIndex,i.position])).toEqual(before.items.map(i=>[i.id,i.dayIndex,i.position]));
  expect(await state().reorderVisit(trip.id,b.id,day,0,latest())).toBe(true);
  const current = latest();
  expect(await state().setVisitLength(trip.id,b.id,35)).toBe(true);
  expect(dayStops(latest(),day)[0].id).toBe(b.id);
  const restored=(await readPlans(await getCurrentUserId())).plans.find(p=>p.trip.id===trip.id);
  expect(restored.kit.orderEdited).toBe(true);
  expect(dayStops(restored,day)[0].id).toBe(b.id);
  expect(await state().reorderVisit(trip.id,b.id,day,0,current)).toBe(false); // stale preview
});

test('manual move refuses pinned visit or impossible location without altering the saved plan', async () => {
  const { trip }=latest();
  const dest=trip.destinations[0];
  await state().select(trip.id,dest.id,{...localGuide(dest.name)[0],durationMin:30,openingHours:null});
  await state().optimize(trip.id);
  const item=latest().items[0];
  const slot=dayStops(latest(),item.dayIndex)[0];
  const date=trip.startDate; // route first destination, optimizer uses first day for one visit
  const actualDate=(await import('../src/utils/dateHelpers')).addDays(date,item.dayIndex);
  await state().editKit(trip.id,k=>({...k,pins:{[item.id]:{date:actualDate,start:slot.startMin}}}));
  const before=latest();
  expect(await state().reorderVisit(trip.id,item.id,item.dayIndex,0,before)).toBe(false);
  expect(latest()).toBe(before);
  expect(state().error).toContain('Pinned');
});

test('saved return leg uses exact time and remains local; no sightings beyond same-day return',async()=>{
  const {trip: previous}=latest();
  const first={...previous.destinations[0],id:randomUUID(),nights:0};
  const trip={...previous,id:randomUUID(),endDate:previous.startDate,destinations:[first]};
  const {emptyKit,segmentsFor,travelSegments}=await import('../src/services/journey');
  const segment=segmentsFor(trip)[0];
  const kit=emptyKit();
  kit.legs[segment.id]={mode:'train',departure:'06:10',arrival:'10:35',efficiency:15,price:100};
  kit.quickPlan={suggestions:{[segment.id]:{mode:'train'}},returning:{mode:'train',departure:'17:35'},roundTrip:true,preference:'auto'};
  const route=travelSegments(trip,kit);
  expect(route[1].id).toBe('return');
  kit.legs.return={mode:'train',departure:'14:30',arrival:'19:00',efficiency:15,price:100};
  expect(await state().saveGenerated(trip,kit,localGuide(first.name).map(place=>({destinationId:first.id,place})))).toBe(true);
  expect(dayStops(latest(),0).every(s=>s.endMin<=780)).toBe(true);
  expect((await readPlans(await getCurrentUserId())).plans.find(p=>p.trip.id===trip.id).kit.legs.return.departure).toBe('14:30');
});

test('account merge restores differing cloud trip once and preserves the original local library',async()=>{
 const {backupContentKey,mergeAccountCopies}=await import('../src/services/cloud');
 const original=latest();
 const other={...original.trip,id:randomUUID(),title:'Remote trip'};
 let remote={updated_at:'2026-12-25T00:00:00Z',plans:[{trip:other,items:[],summary:null}]};
 vi.stubGlobal('fetch',async(url,options)=>url.endsWith('/login')?Response.json({token:'session'}):Response.json(remote));
 await signIn('login','user@example.invalid','password-123');
 expect(useCloud.getState().mergeReview).toBe(true);
 await mergeAccountCopies();
 expect(useCloud.getState().mergeReview).toBe(false);
 expect(state().plans).toHaveLength(2);
 expect(state().plans.some(p=>p.trip.id===original.trip.id)).toBe(true);
 await mergeAccountCopies();
 expect(state().plans).toHaveLength(2);
 expect(state().plans.map(backupContentKey)).toHaveLength(2);
});

test('running late previews reflow, leaves pins and completed visits intact, applies and undoes atomically',async()=>{
 const {trip}=latest();const d=trip.destinations[0];
 for(const p of localGuide(d.name).slice(0,3))await state().select(trip.id,d.id,{...p,durationMin:45,openingHours:null});
 await state().optimize(trip.id);
 const initial=latest();const day=initial.items[0].dayIndex;
 const old=dayStops(initial,day);
 const {previewLate}=await import('../src/store/plan');
 const preview=previewLate(initial,day,30);
 expect(latest()).toBe(initial);
 expect(dayStops(preview.plan,day)[0].startMin).toBeGreaterThanOrEqual(old[0].startMin+30);
 expect(await state().applyDelay(trip.id,day,30,initial)).toBe(true);
 expect(await state().undo(trip.id)).toBe(true);
 expect(dayStops(latest(),day).map(s=>s.startMin)).toEqual(old.map(s=>s.startMin));
});

test('running late cannot change a pinned next visit; later pins and completed stops keep their times',async()=>{
 const {trip}=latest();const d=trip.destinations[0];
 for(const p of localGuide(d.name).slice(0,3))await state().select(trip.id,d.id,{...p,durationMin:20,location:d.location,openingHours:null});
 await state().optimize(trip.id);
 let original=latest();
 const day=original.items[0].dayIndex;
 const before=dayStops(original,day);
 expect(before.length).toBeGreaterThan(1);
 const {previewLate}=await import('../src/store/plan');
 const {addDays}=await import('../src/utils/dateHelpers');
 const date=addDays(trip.startDate,day);
 const {emptyKit}=await import('../src/services/journey');
 const first=before[0];
 const pinned={...original,kit:{...(original.kit??emptyKit()),pins:{[first.id]:{date,start:first.startMin}}}};
 expect(()=>previewLate(pinned,day,30)).toThrow(/pinned/i);
 const last=before.at(-1);
 const pinnedLater={...original,kit:{...(original.kit??emptyKit()),pins:{[last.id]:{date,start:last.startMin}}}};
 const adjusted=previewLate(pinnedLater,day,30).plan;
 expect(dayStops(adjusted,day).find(s=>s.id===last.id)?.startMin).toBe(last.startMin);
 await state().toggle(trip.id,first.id);
 original=latest();
 const done=previewLate(original,day,30).plan;
 expect(dayStops(done,day).find(s=>s.id===first.id)?.startMin).toBe(first.startMin);
});
