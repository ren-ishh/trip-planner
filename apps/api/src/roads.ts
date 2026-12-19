import { ApiError, LatLng } from '@trip/shared'
import { Hono } from 'hono'
import { z } from 'zod'

const coordinate = z.string().trim().min(1).pipe(z.coerce.number<string>())
const query = z
  .object({ lat: coordinate, lng: coordinate, toLat: coordinate, toLng: coordinate })
  .transform(({ lat, lng, toLat, toLng }) => [
    { lat, lng },
    { lat: toLat, lng: toLng },
  ])
  .pipe(LatLng.array())
const result = z.object({
  km: z.number().positive(),
  minutes: z.number().int().positive(),
  points: LatLng.array().min(2).max(150),
  tolls: z.boolean().nullable(),
})
const route = z.object({
  properties: z.object({
    distance: z.number().positive(),
    time: z.number().positive(),
    toll: z.boolean().optional(),
    tolls: z.boolean().optional(),
  }),
  geometry: z.object({
    type: z.literal('MultiLineString'),
    coordinates: z.array(z.array(z.tuple([z.number(), z.number()]).rest(z.number()))),
  }),
})
const response = z.object({ features: route.array().min(1) })
const issue = (code: string, message: string) => ApiError.parse({ error: { code, message } })
export const roads = new Hono<{ Bindings: Env }>()
roads.get('/', async (c) => {
  const input = query.safeParse(c.req.query())
  if (!input.success) return c.json(issue('INVALID_QUERY', 'Check the route endpoints.'), 400)
  if (!c.env.GEOAPIFY_KEY) return c.json(issue('UNAVAILABLE', 'Road routing unavailable.'), 503)
  const waypoints = input.data.map((p) => p.lat.toFixed(3) + ',' + p.lng.toFixed(3)).join('|')
  const cache = typeof caches === 'undefined' ? undefined : caches.default
  const key = new URL('/_roads/v1', c.req.url)
  key.searchParams.set('points', waypoints)
  try {
    const cached = await cache?.match(key.href).catch(() => undefined)
    if (cached) return c.json(result.parse(await cached.json()))
    const params = new URLSearchParams({ waypoints, mode: 'drive', apiKey: c.env.GEOAPIFY_KEY })
    const res = await fetch('https://api.geoapify.com/v1/routing?' + params, {
      signal: AbortSignal.timeout(8500),
      redirect: 'manual',
    })
    if (!res.ok) throw Error()
    const { properties, geometry } = response.parse(await res.json()).features[0]
    const coords = geometry.coordinates.flat()
    const count = Math.min(150, coords.length)
    const points = Array.from({ length: count }, (_, i) => {
      const [lng, lat] = coords[Math.round((i * (coords.length - 1)) / Math.max(count - 1, 1))]
      return { lat, lng }
    })
    const data = result.parse({
      points,
      km: Math.max(0.1, Math.round(properties.distance / 100) / 10),
      minutes: Math.ceil(properties.time / 60),
      tolls: properties.toll ?? properties.tolls ?? null,
    })
    await cache
      ?.put(key.href, Response.json(data, { headers: { 'Cache-Control': 'public, max-age=86400' } }))
      .catch(() => undefined)
    return c.json(data)
  } catch {
    return c.json(issue('UNAVAILABLE', 'No drivable route available.'), 503)
  }
})
