import { Place, type Place as PlaceData } from '@trip/shared';
import { getCachedPlaces as getLegacyPlaces } from './sqlite';

const storeName = 'queries';
const maxEntries = 250;
const retention = 30 * 24 * 60 * 60 * 1000;
type Entry = { key: string; cachedAt: number; places: PlaceData[] };
let connection: Promise<IDBDatabase> | undefined;

function database() {
  if (!connection) {
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('wayfinder-discovery-cache', 1);
      req.onupgradeneeded = () => {
        const store = req.result.createObjectStore(storeName, { keyPath: 'key' });
        store.createIndex('cachedAt', 'cachedAt');
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => { db.close(); connection = undefined; };
        resolve(db);
      };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('Discovery cache is busy'));
    }).catch((error: unknown) => { connection = undefined; throw error; });
  }
  return connection;
}

// Discovery responses can be much larger than a trip mutation. Keep them
// out of the browser's durable SQLite snapshots, so a cache write cannot
// block or crash the itinerary editor. An unavailable cache is non-fatal.
export async function cachePlaces(key: string, places: PlaceData[]) {
  if (!places.every((p) => p.source === 'osm')) return;
  const db = await database();
  const txn = db.transaction(storeName, 'readwrite');
  return new Promise<void>((resolve, reject) => {
    txn.oncomplete = () => resolve();
    txn.onabort = () => reject(txn.error ?? new Error('Discovery cache aborted'));
    txn.onerror = () => reject(txn.error);
    const store = txn.objectStore(storeName);
    store.put({ key, cachedAt: Date.now(), places } satisfies Entry);
    // Work inside the same transaction — no asynchronous gaps.
    const cursor = store.index('cachedAt').openCursor(null, 'prev');
    let count = 0;
    cursor.onsuccess = () => {
      const current = cursor.result;
      if (!current) return;
      if (++count > maxEntries || Number(current.key) < Date.now() - retention) current.delete();
      current.continue();
    };
  });
}

export async function getCachedPlaces(key: string, maxAgeMs: number): Promise<PlaceData[] | null> {
  try {
    const db = await database();
    const req = db.transaction(storeName, 'readonly').objectStore(storeName).get(key);
    const row = await new Promise<Entry | undefined>((resolve, reject) => {
      req.onsuccess = () => resolve(req.result as Entry | undefined);
      req.onerror = () => reject(req.error);
    });
    if (row && Number.isFinite(row.cachedAt) && Date.now() - row.cachedAt <= maxAgeMs) {
      const parsed = Place.array().safeParse(row.places);
      if (parsed.success && parsed.data.every((p) => p.source === 'osm')) return parsed.data;
    }
  } catch { /* optional cache — old cache or fresh network remains available */ }
  const old = await getLegacyPlaces(key, maxAgeMs).catch(() => null);
  return old?.every((p) => p.source === 'osm') ? old : null;
}
