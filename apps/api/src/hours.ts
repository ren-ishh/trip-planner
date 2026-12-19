import { HHMM, type Place } from '@trip/shared'

// Only translate weekly rules the optimizer can express exactly. Holiday,
// seasonal and conditional rules need a calendar, so leave the hours unknown.
// See https://wiki.openstreetmap.org/wiki/Key:opening_hours
const days = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
export function weeklyHours(value: unknown): Place['openingHours'] {
  if (typeof value !== 'string' || !value.trim() || value.length > 300) return null
  const schedule = new Map<number, { open: string; close: string }[]>()
  const source = value.trim() === '24/7' ? '00:00-24:00' : value
  for (const raw of source.split(';')) {
    const rule = raw.trim().replace(/\s*,\s*/g, ',').replace(/\s*-\s*/g, '-')
    const match = /^(?:([A-Za-z,-]+)\s+)?(off|closed|[0-9:,-]+)$/.exec(rule)
    if (!match) return null
    const range = match[1] ?? 'Su-Sa'
    const periods = []
    if (match[2] !== 'off' && match[2] !== 'closed') {
      for (const span of match[2].split(',')) {
        const parts = span.split('-')
        if (parts.length !== 2 || parts[0] === parts[1]) return null
        const open = parts[0]
        const close = parts[1] === '24:00' ? '00:00' : parts[1]
        if (!HHMM.safeParse(open).success || !HHMM.safeParse(close).success) return null
        periods.push({ open, close })
      }
    }
    for (const selector of range.split(',')) {
      const parts = selector.split('-')
      const first = days.indexOf(parts[0])
      const last = days.indexOf(parts[1] ?? parts[0])
      if (first < 0 || last < 0 || parts.length > 2) return null
      for (let day = first; ; day = (day + 1) % 7) {
        if (schedule.has(day)) return null
        schedule.set(day, periods)
        if (day === last) break
      }
    }
  }
  const result = [...schedule].flatMap(([day, periods]) => periods.map((p) => ({ day, ...p })))
  return result.length ? result : null
}
