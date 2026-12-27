// The app only uses primitive positional bindings and these four query methods.
// The native SQLiteDatabase implements this interface directly.
type BindValue = string | number | null;
export interface LocalQuery {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, ...params: BindValue[]): Promise<unknown>;
  getFirstAsync<T>(source: string, ...params: BindValue[]): Promise<T | null>;
  getAllAsync<T>(source: string, ...params: BindValue[]): Promise<T[]>;
}
export interface LocalDatabase extends LocalQuery {
  withExclusiveTransactionAsync(task: (txn: LocalQuery) => Promise<void>): Promise<void>;
}

export class BrowserStorageError extends Error {}

/**
 * Expo's web SQLite supports withTransactionAsync but shares one connection,
 * so an ordinary concurrent query could accidentally join that transaction.
 * Queue all entry points, and give callbacks the underlying connection rather
 * than the queue (which would deadlock). A rejected job cannot poison the queue.
 */
export function serializeDatabase(
  db: LocalQuery & { withTransactionAsync(task: () => Promise<void>): Promise<void> },
): LocalDatabase {
  let tail: Promise<void> = Promise.resolve();
  function enqueue<T>(work: () => Promise<T>): Promise<T> {
    const job = tail.then(work);
    tail = job.then(() => undefined, () => undefined);
    return job;
  }
  return {
    execAsync: (source) => enqueue(() => db.execAsync(source)),
    runAsync: (source, ...params) => enqueue(() => db.runAsync(source, ...params)),
    getFirstAsync: <T>(source: string, ...params: BindValue[]) =>
      enqueue(() => db.getFirstAsync<T>(source, ...params)),
    getAllAsync: <T>(source: string, ...params: BindValue[]) =>
      enqueue(() => db.getAllAsync<T>(source, ...params)),
    withExclusiveTransactionAsync: (task) => enqueue(() => db.withTransactionAsync(() => task(db))),
  };
}
