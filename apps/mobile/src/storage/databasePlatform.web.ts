import type { SQLiteDatabase } from 'expo-sqlite';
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
