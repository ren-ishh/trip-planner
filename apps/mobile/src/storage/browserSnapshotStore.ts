const STORE = 'snapshots';
const KEY = 'trip-planner.db';

export async function openSnapshotStore() {
  const request = indexedDB.open('wayfinder-sqlite-recovery', 1);
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Local storage is busy in another tab.'));
  });
  db.onversionchange = () => db.close();
  return {
    async load(): Promise<Uint8Array | undefined> {
      const read = db.transaction(STORE, 'readonly').objectStore(STORE).get(KEY);
      return new Promise((resolve, reject) => {
        read.onsuccess = () => {
          const bytes = read.result;
          if (bytes === undefined || (bytes instanceof Uint8Array && bytes.byteLength > 0)) resolve(bytes);
          else reject(new Error('Saved trip snapshot is unreadable.'));
        };
        read.onerror = () => reject(read.error);
      });
    },
    async save(bytes: Uint8Array): Promise<void> {
      if (!bytes.byteLength) throw new Error('Refusing to save an empty trip database.');
      const txn = db.transaction(STORE, 'readwrite');
      return new Promise((resolve, reject) => {
        txn.oncomplete = () => resolve();
        txn.onabort = () => reject(txn.error ?? new Error('Local storage write was cancelled.'));
        txn.onerror = () => reject(txn.error ?? new Error('Local storage write failed.'));
        txn.objectStore(STORE).put(bytes, KEY);
      });
    },
  };
}
