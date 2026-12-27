import { backupDatabaseAsync, deserializeDatabaseAsync, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { snapshotDatabase } from './browserSnapshot';
import { openSnapshotStore } from './browserSnapshotStore';
import { BrowserStorageError, serializeDatabase, type LocalDatabase } from './serializedDatabase';

const LEASE = Symbol.for('wayfinder.localLibraryLease');
const globals = globalThis as typeof globalThis & { [LEASE]?: Promise<void> };

// Expo's browser VFS holds exclusive OPFS file handles. Furthermore, in-memory
// trip snapshots in separate tabs could overwrite one another even if writes
// were serialized. Keep one active local trip library per origin. The browser
// releases this lease when the active document is closed; it is not persisted.
export function prepareDatabase(): Promise<void> {
  if (!globals[LEASE]) {
    globals[LEASE] = acquire().catch((error: unknown) => {
      delete globals[LEASE];
      throw error;
    });
  }
  return globals[LEASE];
}

function acquire(): Promise<void> {
  const locks = globalThis.navigator?.locks;
  if (!locks) {
    return Promise.reject(new BrowserStorageError(
      'This browser cannot safely open the local trip library. Use an up-to-date browser over HTTPS.',
    ));
  }
  return new Promise<void>((resolve, reject) => {
    void locks.request('wayfinder-trip-library', { mode: 'exclusive', ifAvailable: true }, async (lock) => {
      if (!lock) {
        reject(new BrowserStorageError('Wayfinder is open in another tab. Close that tab, then try again.'));
        return;
      }
      resolve();
      // Keep the lock for this document's lifetime. Do not release it while the
      // SQLite worker and its persistent connection may still own files.
      await new Promise<void>(() => undefined);
    }).catch(reject);
  });
}

export function adaptDatabase(db: SQLiteDatabase): LocalDatabase {
  return serializeDatabase(db);
}

// Use atomic IndexedDB snapshots on Apple touch browsers to avoid relying
// on ongoing OPFS writes during mobile browser lifecycle changes. Keep the
// original SQLite library intact as the migration source.
// Once present, the snapshot is authoritative across browser sessions.
export async function openLocalDatabase(name: string, migrate: (db: LocalDatabase) => Promise<void>) {
  await prepareDatabase();
  const appleTouch = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const store = await openSnapshotStore();
  const saved = await store.load();
  if (saved) {
    const db = snapshotDatabase(await restoreBrowserDatabase(saved), saved, restoreBrowserDatabase, store.save);
    await migrate(db);
    return db;
  }
  const source = await openDatabaseAsync(name);
  const db = adaptDatabase(source);
  // The browser's access-handle VFS has no WAL shared-memory support.
  await db.execAsync('PRAGMA journal_mode = DELETE;');
  await db.execAsync('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  await migrate(db);
  if (!appleTouch) return db;
  // Read and validate the existing file, never clear or overwrite it.
  const bytes = await source.serializeAsync();
  const memory = await restoreBrowserDatabase(bytes);
  try {
    const integrity = await memory.getFirstAsync<{ quick_check: string }>('PRAGMA quick_check;');
    if (integrity?.quick_check !== 'ok') throw new Error('Trip library integrity check failed.');
    await store.save(bytes);
  } catch (error) {
    await memory.closeAsync().catch(() => undefined);
    throw error;
  }
  await source.closeAsync().catch(() => undefined);
  return snapshotDatabase(memory, bytes, restoreBrowserDatabase, store.save);
}

export async function restoreBrowserDatabase(bytes: Uint8Array) {
  // Deserialized WASM connections can crash when SQLite must grow the
  // deserialized buffer (reproduced with a larger real-place list and
  // eight selected visits). Use the deserialized connection only as a
  // read source, then let ordinary SQLite allocate all mutable pages.
  const readOnlySource = await deserializeDatabaseAsync(bytes, { useNewConnection: true });
  let connection: SQLiteDatabase | undefined;
  try {
    connection = await openDatabaseAsync(':memory:', { useNewConnection: true });
    await backupDatabaseAsync({ sourceDatabase: readOnlySource, destDatabase: connection });
    await connection.execAsync('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    return connection;
  } catch (error) {
    await connection?.closeAsync().catch(() => undefined);
    throw error;
  } finally {
    await readOnlySource.closeAsync().catch(() => undefined);
  }
}
