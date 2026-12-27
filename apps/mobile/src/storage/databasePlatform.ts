import type { SQLiteDatabase } from 'expo-sqlite';
import type { LocalDatabase } from './serializedDatabase';

// Keep the native connection and its actual exclusive transactions unchanged.
export async function prepareDatabase(): Promise<void> {
  return;
}
export function adaptDatabase(db: SQLiteDatabase): LocalDatabase {
  return db;
}
