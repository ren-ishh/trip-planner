import { randomUUID } from 'expo-crypto';
import { z } from 'zod';
import { emptyKit, kitSchema, type Kit } from '../services/journey';
import * as Shared from '@trip/shared';
import { parsePlace, summarySchema, type Plan, type Item } from '../store/plan';
import * as SQLite from 'expo-sqlite';
import { adaptDatabase, prepareDatabase } from './databasePlatform';
import type { LocalDatabase } from './serializedDatabase';

/**
 * Local, offline-first storage. Every trip / itinerary mutation is written here
 * before optional cloud backup.
 *
 * Soft deletes keep related rows available for a later sync.
 */
const DATABASE_NAME = 'trip-planner.db';
const SCHEMA_VERSION = 3;

let dbPromise: Promise<LocalDatabase> | null = null;

export function getDb(): Promise<LocalDatabase> {
  if (!dbPromise) {
    dbPromise = openAndMigrate().catch((error: unknown) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

async function openAndMigrate(): Promise<LocalDatabase> {
  await prepareDatabase();
  const db = adaptDatabase(await SQLite.openDatabaseAsync(DATABASE_NAME));
  await db.execAsync('PRAGMA journal_mode = WAL;');
  await db.execAsync('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  await migrate(db);
  return db;
}

export async function migrate(db: LocalDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version;');
  if ((row?.user_version ?? 0) >= SCHEMA_VERSION) return;

  await db.withExclusiveTransactionAsync(async (txn) => {
    const lockedRow = await txn.getFirstAsync<{ user_version: number }>('PRAGMA user_version;');
    const version = lockedRow?.user_version ?? 0;
    if (version >= SCHEMA_VERSION) return;
    if (version === 0)
      await txn.execAsync(`
    CREATE TABLE IF NOT EXISTS trips (
      id TEXT PRIMARY KEY NOT NULL,
      owner_id TEXT NOT NULL,
      title TEXT NOT NULL,
      origin_name TEXT NOT NULL,
      origin_lat REAL NOT NULL,
      origin_lng REAL NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      pace TEXT NOT NULL,
      adults INTEGER NOT NULL,
      children INTEGER NOT NULL,
      seniors INTEGER NOT NULL,
      status TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_trips_owner ON trips(owner_id, updated_at);

    CREATE TABLE IF NOT EXISTS destinations (
      id TEXT PRIMARY KEY NOT NULL,
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      sort_order INTEGER NOT NULL,
      nights INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_destinations_trip ON destinations(trip_id, sort_order);

    CREATE TABLE IF NOT EXISTS itinerary_items (
      id TEXT PRIMARY KEY NOT NULL,
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      destination_id TEXT NOT NULL,
      day_index INTEGER NOT NULL,
      position INTEGER NOT NULL,
      place_json TEXT NOT NULL,
      visited INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_itinerary_trip ON itinerary_items(trip_id, day_index, position);

    CREATE TABLE IF NOT EXISTS place_cache (
      query_key TEXT PRIMARY KEY NOT NULL,
      places_json TEXT NOT NULL,
      cached_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
  `);

    // Version 2 databases already have the sync columns; some older previews
    // also added them before the version marker changed.
    const now = new Date().toISOString();
    for (const table of ['trips', 'destinations', 'itinerary_items', 'place_cache', 'app_meta']) {
      const columns = new Set(
        (await txn.getAllAsync<{ name: string }>(`PRAGMA table_info(${table});`)).map(
          ({ name }) => name,
        ),
      );
      const additions: [string, string][] = [
        ['updated_at', "TEXT NOT NULL DEFAULT ''"],
        ['created_at', "TEXT NOT NULL DEFAULT ''"],
        ['deleted_at', 'TEXT'],
        ['dirty', 'INTEGER NOT NULL DEFAULT 0'],
      ];
      if (table === 'trips') additions.push(['summary_json', 'TEXT']);
      for (const [name, definition] of additions) {
        if (!columns.has(name)) {
          await txn.execAsync(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition};`);
        }
      }
      await txn.runAsync(`UPDATE ${table} SET updated_at = ? WHERE updated_at = ''`, now);
      await txn.execAsync(`UPDATE ${table} SET created_at = updated_at WHERE created_at = '';`);
    }
    await txn.execAsync(`
      CREATE TABLE IF NOT EXISTS sync_outbox (
          id TEXT PRIMARY KEY NOT NULL,
          table_name TEXT NOT NULL,
          record_id TEXT NOT NULL,
          op TEXT NOT NULL,
          payload_json TEXT NOT NULL,
          attempts INTEGER NOT NULL DEFAULT 0,
          last_error TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_sync_outbox_table ON sync_outbox(table_name, record_id);
    `);
    await txn.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION};`);
  });
}

type TripRow = {
  id: string;
  owner_id: string;
  summary_json: string | null;
  title: string;
  origin_name: string;
  origin_lat: number;
  origin_lng: number;
  start_date: string;
  end_date: string;
  pace: string;
  adults: number;
  children: number;
  seniors: number;
  status: string;
  updated_at: string;
};

type DestinationRow = {
  id: string;
  trip_id: string;
  name: string;
  lat: number;
  lng: number;
  sort_order: number;
  nights: number;
};

type ItineraryRow = {
  id: string;
  trip_id: string;
  destination_id: string;
  day_index: number;
  position: number;
  place_json: string;
  visited: number;
  updated_at: string;
};

function mapDestination(row: DestinationRow): Shared.Destination {
  return {
    id: row.id,
    name: row.name,
    location: { lat: row.lat, lng: row.lng },
    order: row.sort_order,
    nights: row.nights,
  };
}

function mapTrip(row: TripRow, destinations: Shared.Destination[]): Shared.Trip {
  return {
    id: row.id,
    ownerId: row.owner_id,
    title: row.title,
    originName: row.origin_name,
    origin: { lat: row.origin_lat, lng: row.origin_lng },
    destinations,
    startDate: row.start_date,
    endDate: row.end_date,
    pace: row.pace as Shared.Trip['pace'],
    travelers: {
      adults: row.adults,
      children: row.children,
      seniors: row.seniors,
    },
    status: row.status as Shared.Trip['status'],
    updatedAt: row.updated_at,
  };
}

// The former Checklist tab kept an independent list. Move it once, in one
// transaction, and keep previously device-only tasks out of backup and group sync.
const legacyList = z.array(z.object({ text: z.string(), done: z.boolean() }));
async function mergeChecklist(db: LocalDatabase, id: string, kit?: Kit) {
  const key = 'checklist/' + id;
  if ((await getMeta(key)) === null) return kit;
  let result = kit;
  await db.withExclusiveTransactionAsync(async (tx) => {
    const old = await tx.getFirstAsync<{ value: string }>(
      'SELECT value FROM app_meta WHERE key=?',
      key,
    );
    const saved = await tx.getFirstAsync<{ value: string }>(
      'SELECT value FROM app_meta WHERE key=?',
      'kit/' + id,
    );
    const current = saved ? kitSchema.parse(JSON.parse(saved.value)) : emptyKit();
    result = current;
    if (!old) return;
    const tasks = legacyList
      .parse(JSON.parse(old.value))
      .map((t) => ({ id: randomUUID(), title: t.text, done: t.done, deviceOnly: true as const }));
    result = { ...current, tasks: [...current.tasks, ...tasks] };
    const now = new Date().toISOString();
    await tx.runAsync(
      `INSERT INTO app_meta (key,value,created_at,updated_at,dirty) VALUES (?,?,?,?,1)
       ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at,dirty=1`,
      'kit/' + id,
      JSON.stringify(result),
      now,
      now,
    );
    await tx.runAsync('DELETE FROM app_meta WHERE key=?', key);
  });
  return result;
}

export async function readPlans(ownerId: string) {
  const db = await getDb();
  const trips = await db.getAllAsync<TripRow>(
    'SELECT * FROM trips WHERE owner_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC',
    ownerId,
  );
  const plans: Plan[] = [];
  let unreadable = false;
  for (const row of trips) {
    const destinations = await db.getAllAsync<DestinationRow>(
      'SELECT * FROM destinations WHERE trip_id = ? AND deleted_at IS NULL ORDER BY sort_order',
      row.id,
    );
    // Selection order is the stable pre-optimization baseline, independent of day ordering.
    const rows = await db.getAllAsync<ItineraryRow>(
      'SELECT * FROM itinerary_items WHERE trip_id = ? AND deleted_at IS NULL ORDER BY rowid',
      row.id,
    );
    const parsed = Shared.Trip.safeParse(mapTrip(row, destinations.map(mapDestination)));
    if (!parsed.success) {
      unreadable = true;
      continue;
    }
    const items: Item[] = [];
    for (const i of rows) {
      try {
        if (!parsed.data.destinations.some((d) => d.id === i.destination_id)) throw Error();
        items.push({
          id: i.id,
          tripId: i.trip_id,
          destinationId: i.destination_id,
          dayIndex: i.day_index,
          position: i.position,
          visited: i.visited === 1,
          place: parsePlace(JSON.parse(i.place_json)),
          updatedAt: i.updated_at,
        });
      } catch {
        // Preserve the original row for recovery without blocking every other trip.
        unreadable = true;
      }
    }
    let summary = null;
    if (row.summary_json && items.length === rows.length) {
      try {
        summary = summarySchema.parse(JSON.parse(row.summary_json));
      } catch {
        unreadable = true;
      }
    }
    const raw = await getMeta('kit/' + row.id);
    try {
      let kit = raw ? kitSchema.parse(JSON.parse(raw)) : undefined;
      try {
        kit = await mergeChecklist(db, row.id, kit);
      } catch {
        unreadable = true;
      }
      plans.push({ trip: parsed.data, items, summary, kit });
    } catch {
      unreadable = true;
      plans.push({ trip: parsed.data, items, summary });
    }
  }
  return { plans, unreadable };
}

// Keep the schedule, its summary and deletions atomic. A failed write leaves
// both the previous SQLite snapshot and the UI untouched.
export async function writePlan(plan: Plan, previous?: Plan) {
  const db = await getDb();
  const { trip: t, items, summary } = plan;
  const now = t.updatedAt;
  await db.withExclusiveTransactionAsync(async (tx) => {
    await tx.runAsync(
      `INSERT INTO trips (id, owner_id, title, origin_name, origin_lat, origin_lng,
      start_date, end_date, pace, adults, children, seniors, status, summary_json, created_at, updated_at, dirty)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      ON CONFLICT(id) DO UPDATE SET title=excluded.title, origin_name=excluded.origin_name,
      origin_lat=excluded.origin_lat, origin_lng=excluded.origin_lng, start_date=excluded.start_date,
      end_date=excluded.end_date, pace=excluded.pace, adults=excluded.adults, children=excluded.children,
      seniors=excluded.seniors, status=excluded.status, summary_json=excluded.summary_json,
      updated_at=excluded.updated_at, deleted_at=NULL, dirty=1`,
      t.id,
      t.ownerId,
      t.title,
      t.originName,
      t.origin.lat,
      t.origin.lng,
      t.startDate,
      t.endDate,
      t.pace,
      t.travelers.adults,
      t.travelers.children,
      t.travelers.seniors,
      t.status,
      summary ? JSON.stringify(summary) : null,
      now,
      now,
    );

    if (plan.kit && plan.kit !== previous?.kit) {
      await tx.runAsync(
        `INSERT INTO app_meta (key,value,created_at,updated_at,dirty) VALUES (?,?,?,?,1)
        ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at,dirty=1`,
        'kit/' + t.id,
        JSON.stringify(plan.kit),
        now,
        now,
      );
    }
    for (const dest of previous?.trip.destinations ?? []) {
      if (!t.destinations.some((d) => d.id === dest.id)) {
        await tx.runAsync(
          'UPDATE destinations SET deleted_at=?, updated_at=?, dirty=1 WHERE id=?',
          now,
          now,
          dest.id,
        );
      }
    }
    if (t.destinations !== previous?.trip.destinations) {
      for (const d of t.destinations) {
        await tx.runAsync(
          `INSERT INTO destinations
          (id, trip_id, name, lat, lng, sort_order, nights, created_at, updated_at, dirty)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
          ON CONFLICT(id) DO UPDATE SET name=excluded.name, lat=excluded.lat, lng=excluded.lng,
          sort_order=excluded.sort_order, nights=excluded.nights, updated_at=excluded.updated_at, deleted_at=NULL, dirty=1`,
          d.id,
          t.id,
          d.name,
          d.location.lat,
          d.location.lng,
          d.order,
          d.nights,
          now,
          now,
        );
      }
    }
    const old = new Map(previous?.items.map((i) => [i.id, i]));
    for (const i of items) {
      const unchanged = i === old.get(i.id);
      old.delete(i.id);
      if (unchanged) continue;
      await tx.runAsync(
        `INSERT INTO itinerary_items
        (id, trip_id, destination_id, day_index, position, place_json, visited, created_at, updated_at, dirty)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
        ON CONFLICT(id) DO UPDATE SET destination_id=excluded.destination_id, day_index=excluded.day_index,
        position=excluded.position, place_json=excluded.place_json, visited=excluded.visited,
        updated_at=excluded.updated_at, deleted_at=NULL, dirty=1`,
        i.id,
        t.id,
        i.destinationId,
        i.dayIndex,
        i.position,
        JSON.stringify(i.place),
        Number(i.visited),
        now,
        now,
      );
    }
    for (const id of old.keys()) {
      await tx.runAsync(
        'UPDATE itinerary_items SET deleted_at=?, updated_at=?, dirty=1 WHERE id=?',
        now,
        now,
        id,
      );
    }
  });
}

export async function deleteTrip(tripId: string) {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.withExclusiveTransactionAsync(async (tx) => {
    await tx.runAsync(
      'DELETE FROM app_meta WHERE key IN (?,?)',
      'kit/' + tripId,
      'checklist/' + tripId,
    );
    for (const table of ['itinerary_items', 'destinations', 'trips']) {
      const key = table === 'trips' ? 'id' : 'trip_id';
      await tx.runAsync(
        `UPDATE ${table} SET deleted_at=?, updated_at=?, dirty=1
        WHERE ${key}=? AND deleted_at IS NULL`,
        now,
        now,
        tripId,
      );
    }
  });
}

export async function getMeta(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM app_meta WHERE key = ?;',
    key,
  );
  return row?.value ?? null;
}

export async function setMeta(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO app_meta (key, value, created_at, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at=excluded.updated_at;`,
    key,
    value,
    new Date().toISOString(),
    new Date().toISOString(),
  );
}

const PLACE_CACHE_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export async function cachePlaces(queryKey: string, places: Shared.Place[]): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO place_cache (query_key, places_json, cached_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(query_key) DO UPDATE SET
       places_json = excluded.places_json,
       cached_at = excluded.cached_at, updated_at=excluded.updated_at;`,
    queryKey,
    JSON.stringify(places),
    new Date().toISOString(),
    new Date().toISOString(),
    new Date().toISOString(),
  );

  // Bound storage even for fast, high-volume searches.
  const cutoff = new Date(Date.now() - PLACE_CACHE_RETENTION_MS).toISOString();
  await db.runAsync(
    `DELETE FROM place_cache WHERE cached_at < ? OR query_key IN
      (SELECT query_key FROM place_cache ORDER BY cached_at DESC LIMIT -1 OFFSET 250)`,
    cutoff,
  );
}

export async function getCachedPlaces(
  queryKey: string,
  maxAgeMs: number,
): Promise<Shared.Place[] | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ places_json: string; cached_at: string }>(
    'SELECT places_json, cached_at FROM place_cache WHERE query_key = ?;',
    queryKey,
  );
  if (!row) return null;

  const cachedAt = Date.parse(row.cached_at);
  if (Number.isNaN(cachedAt) || Date.now() - cachedAt > maxAgeMs) return null;

  try {
    const parsed = Shared.Place.array().safeParse(JSON.parse(row.places_json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function enqueueSync(
  tableName: string,
  recordId: string,
  op: 'insert' | 'update' | 'delete',
  payload: unknown,
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO sync_outbox (id, table_name, record_id, op, payload_json, attempts, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       op=excluded.op, payload_json=excluded.payload_json, attempts=excluded.attempts, updated_at=excluded.updated_at`,
    recordId,
    tableName,
    recordId,
    op,
    JSON.stringify(payload),
    now,
    now,
  );
}

export async function getPendingSync(): Promise<
  {
    id: string;
    table_name: string;
    record_id: string;
    op: string;
    payload_json: string;
    attempts: number;
    last_error: string | null;
  }[]
> {
  const db = await getDb();
  return db.getAllAsync('SELECT * FROM sync_outbox ORDER BY created_at ASC');
}

export async function markSyncAttempt(
  id: string,
  attempts: number,
  lastError: string | null,
  success: boolean,
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  if (success) {
    await db.runAsync('DELETE FROM sync_outbox WHERE id = ?', id);
  } else {
    await db.runAsync(
      'UPDATE sync_outbox SET attempts = ?, last_error = ?, updated_at = ? WHERE id = ?',
      attempts,
      lastError ?? null,
      now,
      id,
    );
  }
}
