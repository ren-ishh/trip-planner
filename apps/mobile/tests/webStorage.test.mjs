import { DatabaseSync } from 'node:sqlite';
import { expect, test, vi } from 'vitest';
import { BrowserStorageError, serializeDatabase } from '../src/storage/serializedDatabase';
import { prepareDatabase } from '../src/storage/databasePlatform.web';
vi.mock('expo-sqlite', () => ({ backupDatabaseAsync: vi.fn(), deserializeDatabaseAsync: vi.fn(), openDatabaseAsync: vi.fn() }));

function adapter(source) {
  return {
    execAsync: async (sql) => source.exec(sql),
    runAsync: async (sql, ...params) => source.prepare(sql).run(...params),
    getFirstAsync: async (sql, ...params) => source.prepare(sql).get(...params) ?? null,
    getAllAsync: async (sql, ...params) => source.prepare(sql).all(...params),
    async withTransactionAsync(task) {
      source.exec('BEGIN');
      try {
        await task();
        source.exec('COMMIT');
      } catch (error) {
        source.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

test('web transaction queue keeps ordinary reads and writes outside another transaction', async () => {
  const source = new DatabaseSync(':memory:');
  try {
    source.exec('CREATE TABLE entries (name TEXT NOT NULL)');
    const db = serializeDatabase(adapter(source));
    let release;
    let entered;
    const gate = new Promise((resolve) => { release = resolve; });
    const inside = new Promise((resolve) => { entered = resolve; });
    const transaction = db.withExclusiveTransactionAsync(async (tx) => {
      await tx.runAsync('INSERT INTO entries VALUES (?)', 'inside-1');
      entered();
      await gate;
      await tx.runAsync('INSERT INTO entries VALUES (?)', 'inside-2');
    });
    await inside;
    const outside = db.runAsync('INSERT INTO entries VALUES (?)', 'outside');
    const read = db.getAllAsync('SELECT name FROM entries ORDER BY rowid');
    await Promise.resolve();
    expect(source.prepare('SELECT name FROM entries').all()).toEqual([{ name: 'inside-1' }]);
    release();
    await Promise.all([transaction, outside]);
    expect(await read).toEqual([{ name: 'inside-1' }, { name: 'inside-2' }, { name: 'outside' }]);
  } finally {
    source.close();
  }
});

test('web rollback does not discard queued independent writes or poison later transactions', async () => {
  const source = new DatabaseSync(':memory:');
  try {
    source.exec('CREATE TABLE entries (name TEXT NOT NULL)');
    const db = serializeDatabase(adapter(source));
    const failing = db.withExclusiveTransactionAsync(async (tx) => {
      await tx.runAsync('INSERT INTO entries VALUES (?)', 'discard');
      throw new Error('expected failure');
    });
    const outside = db.runAsync('INSERT INTO entries VALUES (?)', 'keep');
    await expect(failing).rejects.toThrow('expected failure');
    await outside;
    await db.withExclusiveTransactionAsync(async (tx) => {
      await tx.runAsync('INSERT INTO entries VALUES (?)', 'next');
    });
    expect(await db.getAllAsync('SELECT name FROM entries ORDER BY rowid')).toEqual([
      { name: 'keep' }, { name: 'next' },
    ]);
  } finally {
    source.close();
  }
});

test('browser library fails closed without locks, retries a busy tab, and acquires only once', async () => {
  const lease = Symbol.for('wayfinder.localLibraryLease');
  delete globalThis[lease];
  try {
    vi.stubGlobal('navigator', {});
    await expect(prepareDatabase()).rejects.toBeInstanceOf(BrowserStorageError);
    const request = vi.fn(async (_name, _opts, callback) => callback(null));
    vi.stubGlobal('navigator', { locks: { request } });
    await expect(prepareDatabase()).rejects.toThrow('another tab');
    request.mockImplementation(async (_name, _opts, callback) => callback({ name: 'wayfinder-trip-library' }));
    await Promise.all([prepareDatabase(), prepareDatabase(), prepareDatabase()]);
    expect(request).toHaveBeenCalledTimes(2);
    expect(request).toHaveBeenLastCalledWith(
      'wayfinder-trip-library',
      { mode: 'exclusive', ifAvailable: true },
      expect.any(Function),
    );
  } finally {
    delete globalThis[lease];
    vi.unstubAllGlobals();
  }
});

test('browser snapshot transactions commit atomically and recover from a rejected durable write', async () => {
  const { snapshotDatabase } = await import('../src/storage/browserSnapshot');
  const encode = (value) => new TextEncoder().encode(JSON.stringify(value));
  const decode = (bytes) => JSON.parse(new TextDecoder().decode(bytes));
  const initial = encode(['existing trip']);
  let saved = initial;
  let fail = true;
  let closed = 0;
  const restore = async (bytes) => {
    let rows = decode(bytes);
    return {
      execAsync: async () => {},
      runAsync: async (_sql, name) => { rows.push(name); },
      getFirstAsync: async () => rows[0],
      getAllAsync: async () => [...rows],
      withTransactionAsync: async (task) => task(),
      serializeAsync: async () => encode(rows),
      closeAsync: async () => { closed++; },
    };
  };
  const database = snapshotDatabase(await restore(initial), initial, restore, async (bytes) => {
    if (fail) throw new Error('quota');
    saved = bytes;
  });
  await expect(database.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync('insert', 'new trip');
    await txn.runAsync('insert', 'new destination');
  })).rejects.toThrow('quota');
  expect(closed).toBe(1);
  expect(await database.getAllAsync('select')).toEqual(['existing trip']);
  expect(decode(saved)).toEqual(['existing trip']);
  fail = false;
  const commit = database.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync('insert', 'new trip');
    await txn.runAsync('insert', 'new destination');
  });
  const read = database.getAllAsync('select');
  await commit;
  expect(await read).toEqual(['existing trip', 'new trip', 'new destination']);
  expect(decode(saved)).toEqual(['existing trip', 'new trip', 'new destination']);
});

test('browser restore copies the serialized file to a normal mutable SQLite connection', async () => {
  const sqlite = await import('expo-sqlite');
  const { restoreBrowserDatabase } = await import('../src/storage/databasePlatform.web');
  const source = { closeAsync: vi.fn(async () => {}) };
  const destination = { closeAsync: vi.fn(async () => {}), execAsync: vi.fn(async () => {}) };
  sqlite.deserializeDatabaseAsync.mockResolvedValue(source);
  sqlite.openDatabaseAsync.mockResolvedValue(destination);
  sqlite.backupDatabaseAsync.mockResolvedValue(undefined);
  const bytes = new Uint8Array([1, 2, 3]);
  expect(await restoreBrowserDatabase(bytes)).toBe(destination);
  expect(sqlite.deserializeDatabaseAsync).toHaveBeenCalledWith(bytes, { useNewConnection: true });
  expect(sqlite.openDatabaseAsync).toHaveBeenCalledWith(':memory:', { useNewConnection: true });
  expect(sqlite.backupDatabaseAsync).toHaveBeenCalledWith({ sourceDatabase: source, destDatabase: destination });
  expect(source.closeAsync).toHaveBeenCalledOnce();
  expect(destination.closeAsync).not.toHaveBeenCalled();
  sqlite.backupDatabaseAsync.mockRejectedValueOnce(new Error('backup failed'));
  await expect(restoreBrowserDatabase(bytes)).rejects.toThrow('backup failed');
  expect(source.closeAsync).toHaveBeenCalledTimes(2);
  expect(destination.closeAsync).toHaveBeenCalledOnce();
});
