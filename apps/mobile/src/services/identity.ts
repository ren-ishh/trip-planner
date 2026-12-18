import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

import { getMeta, setMeta } from '../storage/sqlite';

/**
 * Guest-first identity: a random UUID created on first launch and kept on the
 * device. The local library remains separate from the cloud session.
 *
 * The SQLite owner follows the local library. SecureStore is a recovery copy.
 */
const SECURE_STORE_KEY = 'trip-planner.owner-id';
const META_KEY = 'ownerId';

let cachedOwnerId: string | null = null;
let pendingOwnerId: Promise<string> | null = null;

async function readStoredOwnerId(): Promise<string | null> {
  try {
    if (await SecureStore.isAvailableAsync()) {
      const stored = await SecureStore.getItemAsync(SECURE_STORE_KEY);
      if (stored) return stored;
    }
  } catch (error) {
    console.warn('[identity] SecureStore unavailable, falling back to SQLite.', error);
  }
  return null;
}

async function writeStoredOwnerId(ownerId: string): Promise<void> {
  try {
    if (await SecureStore.isAvailableAsync()) {
      await SecureStore.setItemAsync(SECURE_STORE_KEY, ownerId);
    }
  } catch (error) {
    console.warn('[identity] SecureStore write failed, falling back to SQLite.', error);
  }
  await setMeta(META_KEY, ownerId);
}

export async function getCurrentUserId(): Promise<string> {
  if (cachedOwnerId) return cachedOwnerId;
  if (pendingOwnerId) return pendingOwnerId;

  pendingOwnerId = resolveOwnerId().then(
    (ownerId) => {
      pendingOwnerId = null;
      return ownerId;
    },
    (error: unknown) => {
      pendingOwnerId = null;
      throw error;
    }
  );
  return pendingOwnerId;
}

async function resolveOwnerId(): Promise<string> {
  // A restored database can outlive the secure key, or vice versa.
  // Prefer the identity attached to the library on this device.
  const local = await getMeta(META_KEY);
  const existing = local ?? (await readStoredOwnerId());
  if (existing) {
    if (!local) await setMeta(META_KEY, existing);
    cachedOwnerId = existing;
    return existing;
  }

  const ownerId = Crypto.randomUUID();
  await writeStoredOwnerId(ownerId);
  cachedOwnerId = ownerId;
  return ownerId;
}

/** Clears the in-memory cache. The stored id is left untouched. */
export function forgetCachedUserId(): void {
  cachedOwnerId = null;
  pendingOwnerId = null;
}
