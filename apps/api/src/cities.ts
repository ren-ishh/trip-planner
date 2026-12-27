import { ApiError, LatLng } from '@trip/shared'
import { Hono } from 'hono'
import { z } from 'zod'

// Geoapify's unrestricted geocoder returns named features, settlements and
// addresses as well as cities. Not every record has a city/country.
const part = z.string().trim().optional().catch(undefined)
const feature = z.object({
  name: part,
  address_line1: part,
  address_line2: part,
  formatted: part,
  result_type: part,
  suburb: part,
  district: part,
  street: part,
  city: part,
  county: part,
  state: part,
  country: part,
  lon: z.number().min(-180).max(180),
  lat: z.number().min(-90).max(90),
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
const query = z.string().trim().min(3).max(100).refine(
  (value) => !/^(?:[a-z][a-z0-9+.-]*:\/\/|www\.|maps\.app\.goo\.gl|goo\.gl)/i.test(value),
)
const issue = (code: string, message: string) => ApiError.parse({ error: { code, message } })

function mapResults(results: unknown[]) {
  const seen = new Set<string>()
  const cities: z.infer<typeof output>['cities'] = []
  for (const raw of results) {
    const parsed = feature.safeParse(raw)
    if (!parsed.success) continue
    const row = parsed.data
    // Prefer the actual feature's label. Never silently shift an amenity or
    // building to the associated city's name or approximate its coordinates.
    const locality =
      row.result_type === 'city' ? row.city
      : row.result_type === 'suburb' ? row.suburb
      : row.result_type === 'district' ? row.district
      : row.result_type === 'street' ? row.street
      : row.result_type === 'county' ? row.county
      : row.result_type === 'state' ? row.state
      : row.result_type === 'country' ? row.country
      : undefined
    const name = (row.name || row.address_line1 || locality ||
      (!row.result_type ? row.city : undefined) || row.formatted)?.slice(0, 100).trim()
    if (!name) continue
    const regionParts = [row.suburb, row.district, row.city, row.county, row.state, row.country]
      .filter((value): value is string => !!value && value.toLowerCase() !== name.toLowerCase())
    const region = (row.address_line2 ||
      [...new Set(regionParts)].join(', ') || row.formatted || '').slice(0, 300)
    const id = JSON.stringify([name.toLowerCase(), row.lat.toFixed(5), row.lon.toFixed(5)])
    if (seen.has(id)) continue
    seen.add(id)
    cities.push({ name, region, location: { lat: row.lat, lng: row.lon }, source: 'osm' })
    if (cities.length === 8) break
  }
  return output.parse({ cities })
}

export const cities = new Hono<{ Bindings: Env }>()
cities.get('/', async (c) => {
  // Free-form address searches may be sensitive; do not persist raw queries in
  // shared caches. Credentials remain in Worker bindings.
  c.header('Cache-Control', 'no-store')
  const q = query.safeParse(c.req.query('q'))
  if (!q.success) return c.json(issue('INVALID_QUERY', 'Enter a place name of 3–100 characters.'), 400)
  if (c.env.PLACES_PROVIDER !== 'osm' || !c.env.GEOAPIFY_KEY)
    return c.json(issue('UNAVAILABLE', 'Location search is unavailable.'), 503)
  try {
    const params = new URLSearchParams({
      text: q.data,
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
    const data = mapResults(results)
    c.header('X-Attribution', 'Geoapify | (c) OpenStreetMap contributors, ODbL')
    return c.json(data)
  } catch {
    return c.json(issue('UNAVAILABLE', 'Location search is temporarily unavailable.'), 503)
  }
})
