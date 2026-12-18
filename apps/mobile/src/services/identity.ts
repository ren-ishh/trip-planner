import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

import { getMeta, setMeta } from '@/storage/sqlite';

/**
 * Guest-first identity: a random UUID created on first launch and kept on the
 * device. No account, no network call. Milestone 3 will link this to a real
 * auth provider.
 *
 * SecureStore keeps the id private on native; the local SQLite row is the
 * fallback when the keychain/keystore is unavailable.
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
  return getMeta(META_KEY);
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
  const existing = await readStoredOwnerId();
  if (existing) {
    if ((await getMeta(META_KEY)) !== existing) await setMeta(META_KEY, existing);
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
