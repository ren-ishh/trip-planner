import { ApiError, LatLng } from '@trip/shared'
import { Hono } from 'hono'
import { z } from 'zod'

const city = z.object({
  city: z.string().trim().min(1),
  state: z.string().optional(),
  country: z.string(),
  lon: z.number(),
  lat: z.number(),
  datasource: z.object({ sourcename: z.literal('openstreetmap') }),
})
const payload = z.object({ results: z.array(z.unknown()) })
const output = z.object({
  cities: z
    .array(
      z.object({
        name: z.string().min(1).max(100),
        region: z.string(),
        location: LatLng,
        source: z.literal('osm'),
      })
    )
    .max(8),
})
const query = z.string().trim().min(3).max(100)
const issue = (code: string, message: string) => ApiError.parse({ error: { code, message } })
export const cities = new Hono<{ Bindings: Env }>()
cities.get('/', async (c) => {
  const q = query.safeParse(c.req.query('q'))
  if (!q.success) return c.json(issue('INVALID_QUERY', 'Enter at least three characters.'), 400)
  if (c.env.PLACES_PROVIDER !== 'osm' || !c.env.GEOAPIFY_KEY)
    return c.json(issue('UNAVAILABLE', 'City search is unavailable.'), 503)
  const cache = typeof caches === 'undefined' ? undefined : caches.default
  const key = new URL('/_cities/v1', c.req.url)
  key.searchParams.set('q', q.data.toLowerCase())
  try {
    const hit = await cache?.match(key.href).catch(() => undefined)
    if (hit) return c.json(output.parse(await hit.json()))
    const params = new URLSearchParams({
      text: q.data,
      type: 'city',
      lang: 'en',
      format: 'json',
      limit: '8',
      apiKey: c.env.GEOAPIFY_KEY,
    })
    const response = await fetch('https://api.geoapify.com/v1/geocode/search?' + params, {
      redirect: 'manual',
      signal: AbortSignal.timeout(6000),
    })
    if (!response.ok) throw Error()
    const { results } = payload.parse(await response.json())
    const seen = new Set<string>()
    const data = output.parse({
      cities: results.flatMap((raw) => {
        const row = city.safeParse(raw)
        if (!row.success) return []
        const { city: name, state, country, lat, lon } = row.data
        const region = [state, country].filter(Boolean).join(', ')
        const id = JSON.stringify([name, region])
        if (seen.has(id)) return []
        seen.add(id)
        return [{ name, region, location: { lat, lng: lon }, source: 'osm' }]
      }),
    })
    await cache
      ?.put(key.href, Response.json(data, { headers: { 'Cache-Control': 'public, max-age=86400' } }))
      .catch(() => undefined)
    return c.json(data)
  } catch {
    return c.json(issue('UNAVAILABLE', 'City search is temporarily unavailable.'), 503)
  }
})
