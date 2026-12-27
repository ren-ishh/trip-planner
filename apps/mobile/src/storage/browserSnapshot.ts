import { BrowserStorageError, type LocalDatabase, type LocalQuery } from './serializedDatabase';

type SnapshotConnection = LocalQuery & {
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
  serializeAsync(): Promise<Uint8Array>;
  closeAsync(): Promise<void>;
};

/** IndexedDB is authoritative only after a complete, committed SQLite snapshot.
 * The prior OPFS file remains untouched. Restore the last durable snapshot if
 * a write or IndexedDB transaction fails, before allowing any subsequent read.
 */
export function snapshotDatabase(
  initial: SnapshotConnection,
  committed: Uint8Array,
  restore: (bytes: Uint8Array) => Promise<SnapshotConnection>,
  persist: (bytes: Uint8Array) => Promise<void>,
): LocalDatabase {
  let connection = initial;
  let durable = committed;
  let broken = false;
  const check = () => {
    if (broken) throw new BrowserStorageError('Reopen Wayfinder to recover your last saved trips.');
  };
  async function write<T>(task: () => Promise<T>): Promise<T> {
    check();
    try {
      const result = await task();
      const next = await connection.serializeAsync();
      await persist(next);
      durable = next;
      return result;
    } catch (error) {
      try {
        await connection.closeAsync().catch(() => undefined);
        connection = await restore(durable);
      } catch {
        broken = true;
      }
      throw error;
    }
  }
  let tail: Promise<void> = Promise.resolve();
  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = tail.then(task);
    tail = result.then(() => undefined, () => undefined);
    return result;
  }
  return {
    execAsync: (sql) => enqueue(() => write(() => connection.execAsync(sql))),
    runAsync: (sql, ...params) => enqueue(() => write(() => connection.runAsync(sql, ...params))),
    getFirstAsync: <T>(sql: string, ...params: (string | number | null)[]) =>
      enqueue(() => { check(); return connection.getFirstAsync<T>(sql, ...params); }),
    getAllAsync: <T>(sql: string, ...params: (string | number | null)[]) =>
      enqueue(() => { check(); return connection.getAllAsync<T>(sql, ...params); }),
    withExclusiveTransactionAsync: (task) => enqueue(() => write(() =>
      connection.withTransactionAsync(() => task(connection)))),
  };
}
