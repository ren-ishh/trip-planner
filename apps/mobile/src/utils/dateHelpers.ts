const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Local-time date formatter. Avoids UTC offsets shifting the day. */
export function toDateStr(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Parses a `YYYY-MM-DD` string into a local-midnight Date. */
export function parseDateStr(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year || 1970, (month || 1) - 1, day || 1);
}

export function todayStr(): string {
  return toDateStr(new Date());
}

export function addDays(value: string, days: number): string {
  const date = parseDateStr(value);
  date.setDate(date.getDate() + days);
  return toDateStr(date);
}

/** Whole days between two `YYYY-MM-DD` strings (positive when `to` is later). */
export function diffDays(from: string, to: string): number {
  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  const start = parseDateStr(from).getTime();
  const end = parseDateStr(to).getTime();
  return Math.round((end - start) / MS_PER_DAY);
}

/** Inclusive list of days between two dates. */
export function eachDay(start: string, end: string): string[] {
  const count = Math.max(0, diffDays(start, end)) + 1;
  return Array.from({ length: count }, (_, index) => addDays(start, index));
}

export function dayCount(start: string, end: string): number {
  return Math.max(1, diffDays(start, end) + 1);
}

/** Day index (0 = Sunday) for the optimizer's opening-hours logic. */
export function weekdayIndex(value: string): number {
  return parseDateStr(value).getDay();
}

export function formatDate(value: string): string {
  const date = parseDateStr(value);
  return `${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

export function formatDateWithYear(value: string): string {
  const date = parseDateStr(value);
  return `${formatDate(value)} ${date.getFullYear()}`;
}

export function formatDayHeader(value: string, dayIndex: number): string {
  return `Day ${dayIndex + 1} · ${formatDate(value)}`;
}

export function formatDateRange(start: string, end: string): string {
  if (start === end) return formatDateWithYear(start);
  return `${formatDate(start)} – ${formatDateWithYear(end)}`;
}

/** 95 -> "1 h 35 min" */
export function formatDuration(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return `${rest} min`;
  if (rest === 0) return `${hours} h`;
  return `${hours} h ${rest} min`;
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return count === 1 ? `${count} ${singular}` : `${count} ${plural}`;
}

export function shortDate(value: string) {
  const d = parseDateStr(value);
  return MONTHS[d.getMonth()] + ' ' + d.getDate();
}

export function shortRange(start: string, end: string) {
  const a = parseDateStr(start);
  const b = parseDateStr(end);
  if (start === end) return shortDate(start) + ', ' + a.getFullYear();
  if (a.getFullYear() !== b.getFullYear())
    return (
      shortDate(start) + ', ' + a.getFullYear() + ' – ' + shortDate(end) + ', ' + b.getFullYear()
    );
  return (
    shortDate(start) +
    ' – ' +
    (a.getMonth() === b.getMonth() ? b.getDate() : shortDate(end)) +
    ', ' +
    b.getFullYear()
  );
}
