import {
  ApiError,
  Trip,
  Place,
  ItineraryItem,
  OptimizeResult,
  HHMM,
  TransportMode,
  LatLng,
} from '@trip/shared'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'

const stop = Place.extend({
  source: z.enum(['osm', 'google', 'guide', 'custom', 'fixture']),
  approximate: z.boolean().optional(),
})
// Never persist attachments, private paths, device metadata or link credentials.
const venue = z.object({
  name: z.string().min(1).max(250),
  location: LatLng.optional(),
  osm: z.boolean().optional(),
})
const leg = z.object({
  mode: TransportMode,
  departure: HHMM,
  arrival: HHMM.optional(),
  window: z.string().max(30).optional(),
  train: z.string().max(20).optional(),
  km: z.number().positive().optional(),
  efficiency: z.number().positive(),
  price: z.number().nonnegative(),
  toll: z.number().nonnegative().optional(),
  road: z
    .object({
      km: z.number().positive(),
      minutes: z.number().int().positive(),
      points: LatLng.array().min(2).max(150),
      tolls: z.boolean().nullable(),
    })
    .optional(),
  meal: venue.extend({ time: HHMM, type: z.string().max(30) }).optional(),
})
const journey = z
  .object({
    legs: z.record(z.string().max(250), leg),
    stays: z.record(z.string().uuid(), venue),
    tasks: z.object({ id: z.string().uuid(), title: z.string().min(1).max(120), done: z.boolean() }).array(),
  })
  .strict()
const plan = z
  .object({
    journey: journey.optional(),
    trip: Trip,
    items: ItineraryItem.extend({ place: stop }).array(),
    summary: OptimizeResult.pick({
      savedMin: true,
      optimizedTravelMin: true,
      unoptimizedTravelMin: true,
    }).nullable(),
  })
  .refine(({ trip, items }) => {
    const ids = new Set(trip.destinations.map((d) => d.id))
    return (
      ids.size === trip.destinations.length &&
      items.every((i) => i.tripId === trip.id && ids.has(i.destinationId))
    )
  })
const plans = plan.array().min(1).max(100)
const snapshot = z.object({ plans, updated_at: z.string() })
const issue = (code: string, message: string) => ApiError.parse({ error: { code, message } })
export const cloud = new Hono<{ Bindings: Env }>()
cloud.use('*', async (c, next) => {
  c.header('Cache-Control', 'no-store')
  if (!c.env.SUPABASE_KEY) return c.json(issue('UNAVAILABLE', 'Backup is unavailable.'), 503)
  await next()
})
cloud.use(
  '*',
  bodyLimit({ maxSize: 900000, onError: (c) => c.json(issue('LIMIT', 'Backup exceeds 900 KB.'), 413) })
)
cloud.onError((_e, c) => c.json(issue('UNAVAILABLE', 'Could not reach cloud backup.'), 503))

// Supabase returns credentials in the URL fragment. Remove it immediately.
cloud.get('/confirmed', (c) => {
  c.header('Referrer-Policy', 'no-referrer')
  c.header(
    'Content-Security-Policy',
    "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'"
  )
  return c.html(`<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Trip Planner</title>
    <body style="font:18px/1.5 system-ui;background:#faf8f5;color:#161514;margin:15vh auto;padding:24px;max-width:440px">
    <strong style="color:#a94425">Trip Planner</strong>
    <h1>Cloud backup</h1><p>Return to Trip Planner and sign in under My Trips → Cloud backup.</p>
    <script>
      const params = new URLSearchParams(location.hash.slice(1));
      history.replaceState(null, '', location.pathname);
      if (params.has('error')) document.querySelector('p').textContent = 'This link is invalid or expired. Request a new confirmation from Trip Planner.';
      if (params.has('access_token')) document.querySelector('h1').textContent = 'Email confirmed';
    </script></body></html>`)
})

cloud.post('/auth/:action', async (c) => {
  const action = c.req.param('action')
  const auth = z
    .object({ email: z.string().email().max(254), password: z.string().min(8).max(128) })
    .safeParse(await c.req.json().catch(() => null))
  if (!auth.success || !['signup', 'login'].includes(action))
    return c.json(issue('INVALID', 'Enter an email and a password of 8–128 characters.'), 400)
  const path = action === 'signup' ? 'signup' : 'token?grant_type=password'
  const res = await fetch(c.env.SUPABASE_URL + '/auth/v1/' + path, {
    method: 'POST',
    headers: { apikey: c.env.SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(auth.data),
    signal: AbortSignal.timeout(9000),
  })
  if (res.status === 429) return c.json(issue('RATE_LIMITED', 'Please wait before trying again.'), 429)
  if (!res.ok) return c.json(issue('AUTH', 'Check your credentials and email confirmation.'), 401)
  const body = z.object({ access_token: z.string().min(1).optional() }).parse(await res.json())
  if (!body.access_token && action === 'login') return c.json(issue('AUTH', 'Sign in again.'), 401)
  return c.json({ token: body.access_token ?? null })
})

cloud.on(['GET', 'PUT', 'DELETE'], '/backup', async (c) => {
  const token = c.req.header('Authorization')
  if (!token?.match(/^Bearer [\w.-]+$/)) return c.json(issue('AUTH', 'Sign in first.'), 401)
  const write = c.req.method === 'PUT'
  const parsed = write ? plans.safeParse(await c.req.json().catch(() => null)) : null
  if (parsed && !parsed.success)
    return c.json(issue('INVALID', 'Check your trips. Back up 1–100 trips at once.'), 400)
  // PostgREST runs as the caller. The owner defaults to auth.uid() in SQL.
  const url =
    c.env.SUPABASE_URL +
    '/rest/v1/trip_backups?select=plans,updated_at' +
    (write ? '&on_conflict=owner_id' : '&owner_id=not.is.null')
  const result = await fetch(url, {
    method: write ? 'POST' : c.req.method,
    headers: {
      apikey: c.env.SUPABASE_KEY,
      Authorization: token,
      'Content-Type': 'application/json',
      Prefer: write ? 'resolution=merge-duplicates,return=representation' : 'return=representation',
    },
    body: parsed ? JSON.stringify({ plans: parsed.data }) : undefined,
    signal: AbortSignal.timeout(9000),
  })
  if (result.status === 401 || result.status === 403) return c.json(issue('AUTH', 'Sign in again.'), 401)
  if (!result.ok)
    return c.json(issue('BACKUP_FAILED', 'Backup request failed. Check the size and try again.'), 502)
  if (c.req.method === 'DELETE') return c.json({ deleted: true })
  const [saved] = snapshot
    .array()
    .max(1)
    .parse(await result.json())
  return c.json(saved ?? null)
})
