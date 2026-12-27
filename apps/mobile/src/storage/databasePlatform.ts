import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import type { LocalDatabase } from './serializedDatabase';

// Keep the native connection and its actual exclusive transactions unchanged.
export async function prepareDatabase(): Promise<void> {
  return;
}
export function adaptDatabase(db: SQLiteDatabase): LocalDatabase {
  return db;
}

export async function openLocalDatabase(name: string, migrate: (db: LocalDatabase) => Promise<void>) {
  await prepareDatabase();
  const db = adaptDatabase(await openDatabaseAsync(name));
  await db.execAsync('PRAGMA journal_mode = WAL;');
  await db.execAsync('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  await migrate(db);
  return db;
}
