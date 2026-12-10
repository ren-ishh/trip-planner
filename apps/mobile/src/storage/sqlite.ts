import * as Shared from '@trip/shared';
import * as SQLite from 'expo-sqlite';

/**
 * Local, offline-first storage. Every trip / itinerary mutation is written here
 * first; the network is only used to discover places.
 *
 * Foreign keys are enabled, so deleting a trip also removes its destinations
 * and itinerary items.
 */
const DATABASE_NAME = 'trip-planner.db';
const SCHEMA_VERSION = 1;

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = openAndMigrate().catch((error: unknown) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

async function openAndMigrate(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(DATABASE_NAME);
  await db.execAsync('PRAGMA journal_mode = WAL;');
  await db.execAsync('PRAGMA foreign_keys = ON;');
  await migrate(db);
  return db;
}

async function migrate(db: SQLite.SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version;');
  if ((row?.user_version ?? 0) >= SCHEMA_VERSION) return;

  await db.execAsync(`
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

  await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION};`);
}

type TripRow = {
  id: string;
  owner_id: string;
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

export async function listTrips(ownerId: string): Promise<Shared.Trip[]> {
  const db = await getDb();
  const tripRows = await db.getAllAsync<TripRow>(
    'SELECT * FROM trips WHERE owner_id = ? ORDER BY updated_at DESC;',
    ownerId
  );

  const trips: Shared.Trip[] = [];
  for (const tripRow of tripRows) {
    const destinationRows = await db.getAllAsync<DestinationRow>(
      'SELECT * FROM destinations WHERE trip_id = ? ORDER BY sort_order;',
      tripRow.id
    );
    trips.push(mapTrip(tripRow, destinationRows.map(mapDestination)));
  }
  return trips;
}

export async function getTrip(tripId: string): Promise<Shared.Trip | null> {
  const db = await getDb();
  const tripRow = await db.getFirstAsync<TripRow>('SELECT * FROM trips WHERE id = ?;', tripId);
  if (!tripRow) return null;

  const destinationRows = await db.getAllAsync<DestinationRow>(
    'SELECT * FROM destinations WHERE trip_id = ? ORDER BY sort_order;',
    tripId
  );
  return mapTrip(tripRow, destinationRows.map(mapDestination));
}

export async function saveTrip(trip: Shared.Trip): Promise<void> {
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync(
      `INSERT INTO trips (
        id, owner_id, title, origin_name, origin_lat, origin_lng,
        start_date, end_date, pace, adults, children, seniors, status, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        owner_id = excluded.owner_id,
        title = excluded.title,
        origin_name = excluded.origin_name,
        origin_lat = excluded.origin_lat,
        origin_lng = excluded.origin_lng,
        start_date = excluded.start_date,
        end_date = excluded.end_date,
        pace = excluded.pace,
        adults = excluded.adults,
        children = excluded.children,
        seniors = excluded.seniors,
        status = excluded.status,
        updated_at = excluded.updated_at;`,
      trip.id,
      trip.ownerId,
      trip.title,
      trip.originName,
      trip.origin.lat,
      trip.origin.lng,
      trip.startDate,
      trip.endDate,
      trip.pace,
      trip.travelers.adults,
      trip.travelers.children,
      trip.travelers.seniors,
      trip.status,
      trip.updatedAt
    );

    await txn.runAsync('DELETE FROM destinations WHERE trip_id = ?;', trip.id);
    for (const destination of trip.destinations) {
      await txn.runAsync(
        `INSERT INTO destinations (id, trip_id, name, lat, lng, sort_order, nights)
         VALUES (?, ?, ?, ?, ?, ?, ?);`,
        destination.id,
        trip.id,
        destination.name,
        destination.location.lat,
        destination.location.lng,
        destination.order,
        destination.nights
      );
    }
  });
}

export async function deleteTrip(tripId: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM trips WHERE id = ?;', tripId);
}

export async function listItinerary(tripId: string): Promise<Shared.ItineraryItem[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<ItineraryRow>(
    'SELECT * FROM itinerary_items WHERE trip_id = ? ORDER BY day_index, position;',
    tripId
  );
  return rows.flatMap(mapItineraryRow);
}

function mapItineraryRow(row: ItineraryRow): Shared.ItineraryItem[] {
  let place: Shared.Place;
  try {
    const parsed = Shared.Place.safeParse(JSON.parse(row.place_json));
    if (!parsed.success) {
      console.warn(`[sqlite] Dropping itinerary item ${row.id}: invalid place payload.`);
      return [];
    }
    place = parsed.data;
  } catch (error) {
    console.warn(`[sqlite] Dropping itinerary item ${row.id}: could not parse place.`, error);
    return [];
  }

  return [
    {
      id: row.id,
      tripId: row.trip_id,
      destinationId: row.destination_id,
      dayIndex: row.day_index,
      position: row.position,
      place,
      visited: row.visited === 1,
      updatedAt: row.updated_at,
    },
  ];
}

export async function upsertItineraryItem(item: Shared.ItineraryItem): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO itinerary_items (
      id, trip_id, destination_id, day_index, position, place_json, visited, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      destination_id = excluded.destination_id,
      day_index = excluded.day_index,
      position = excluded.position,
      place_json = excluded.place_json,
      visited = excluded.visited,
      updated_at = excluded.updated_at;`,
    item.id,
    item.tripId,
    item.destinationId,
    item.dayIndex,
    item.position,
    JSON.stringify(item.place),
    item.visited ? 1 : 0,
    item.updatedAt
  );
}

export async function replaceItinerary(
  tripId: string,
  items: Shared.ItineraryItem[]
): Promise<void> {
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync('DELETE FROM itinerary_items WHERE trip_id = ?;', tripId);
    for (const item of items) {
      await txn.runAsync(
        `INSERT INTO itinerary_items (
          id, trip_id, destination_id, day_index, position, place_json, visited, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
        item.id,
        item.tripId,
        item.destinationId,
        item.dayIndex,
        item.position,
        JSON.stringify(item.place),
        item.visited ? 1 : 0,
        item.updatedAt
      );
    }
  });
}

export async function setItineraryItemVisited(itemId: string, visited: boolean): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE itinerary_items SET visited = ?, updated_at = ? WHERE id = ?;',
    visited ? 1 : 0,
    new Date().toISOString(),
    itemId
  );
}

export async function deleteItineraryItem(itemId: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM itinerary_items WHERE id = ?;', itemId);
}

export async function getMeta(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM app_meta WHERE key = ?;',
    key
  );
  return row?.value ?? null;
}

export async function setMeta(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO app_meta (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value;`,
    key,
    value
  );
}

const PLACE_CACHE_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export async function cachePlaces(
  queryKey: string,
  places: Shared.Place[]
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO place_cache (query_key, places_json, cached_at) VALUES (?, ?, ?)
     ON CONFLICT(query_key) DO UPDATE SET
       places_json = excluded.places_json,
       cached_at = excluded.cached_at;`,
    queryKey,
    JSON.stringify(places),
    new Date().toISOString()
  );

  // Keep the cache bounded; stale rows are never read again anyway.
  const cutoff = new Date(Date.now() - PLACE_CACHE_RETENTION_MS).toISOString();
  await db.runAsync('DELETE FROM place_cache WHERE cached_at < ?;', cutoff);
}

export async function getCachedPlaces(
  queryKey: string,
  maxAgeMs: number
): Promise<Shared.Place[] | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ places_json: string; cached_at: string }>(
    'SELECT places_json, cached_at FROM place_cache WHERE query_key = ?;',
    queryKey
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
