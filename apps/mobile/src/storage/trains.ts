import { getDb } from './sqlite';
import { timetable, type Segment, type trains } from '../services/journey';
import { weekdayIndex } from '../utils/dateHelpers';

const version = '2026-12-19';
let ready: Promise<void> | undefined;
async function importSchedule() {
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (tx) => {
    await tx.execAsync(`
      CREATE TABLE IF NOT EXISTS train_schedule (
        number TEXT NOT NULL, origin TEXT NOT NULL, departure_station TEXT NOT NULL,
        departure TEXT NOT NULL, destination TEXT NOT NULL, arrival_station TEXT NOT NULL,
        arrival TEXT NOT NULL, excluded_weekday INTEGER, edition TEXT NOT NULL,
        PRIMARY KEY (origin,destination,departure,number)
      );
    `);
    const installed = await tx.getFirstAsync<{ edition: string }>(
      'SELECT edition FROM train_schedule LIMIT 1'
    );
    if (installed?.edition === version) return;
    await tx.execAsync('DELETE FROM train_schedule');
    for (const [number, from, station, time, to, end, arrival, excluded] of timetable) {
      await tx.runAsync(
        'INSERT INTO train_schedule VALUES (?,?,?,?,?,?,?,?,?)',
        number,
        from,
        station,
        time,
        to,
        end,
        arrival,
        excluded ?? null,
        version
      );
    }
  });
}

export async function savedTrains(s: Segment) {
  ready ??= importSchedule().catch((e) => {
    ready = undefined;
    throw e;
  });
  await ready;
  const db = await getDb();
  return db.getAllAsync<ReturnType<typeof trains>[number]>(
    `SELECT number,departure_station AS "from",departure,arrival_station AS "to",arrival
     FROM train_schedule WHERE origin=? AND destination=?
       AND (excluded_weekday IS NULL OR excluded_weekday<>?) ORDER BY departure,number`,
    s.from.name,
    s.to.name,
    weekdayIndex(s.date)
  );
}
