import { smart } from "./smart"
import { accountGroups } from './account-groups'
import { mapsLinks } from './maps-link'
import { mapTiles } from './map-tiles'
import { cities } from './cities'
import { googlePlaces } from './google-places'
import { groups } from './groups'
import { roads } from './roads'
import { cloud } from './backups'
import { ApiError, Place, PlacesResponse } from '@trip/shared'
import { OsmProvider } from './osm'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { z } from 'zod'

type PlaceData = z.infer<typeof Place>
type ProviderQuery = { lat: number; lng: number; kind?: 'stay' | 'meal' | 'nature' }

export interface PlacesProvider {
  cached?: boolean
  search(query: ProviderQuery & { q: string }): Promise<PlaceData[]>
  top(query: ProviderQuery & { city: string }): Promise<PlaceData[]>
}

type Bindings = Env

const jaipurFixtures: PlaceData[] = [
  {
    id: 'fixture-jaipur-hawa-mahal',
    name: 'Hawa Mahal',
    location: { lat: 26.9239, lng: 75.8267 },
    rating: 4.5,
    ratingCount: 1200,
    durationMin: 60,
    openingHours: null,
    photoRef: null,
    category: 'historical_landmark',
    source: 'fixture',
  },
  {
    id: 'fixture-jaipur-city-palace',
    name: 'City Palace',
    location: { lat: 26.9258, lng: 75.8237 },
    rating: 4.6,
    ratingCount: 900,
    durationMin: 120,
    openingHours: null,
    photoRef: null,
    category: 'museum',
    source: 'fixture',
  },
]

export class FixtureProvider implements PlacesProvider {
  async search({ q }: ProviderQuery & { q: string }): Promise<PlaceData[]> {
    const query = q.toLocaleLowerCase()
    return jaipurFixtures.filter((place) =>
      `${place.name} ${place.category ?? ''}`.toLocaleLowerCase().includes(query)
    )
  }

  async top(): Promise<PlaceData[]> {
    return jaipurFixtures
  }
}

export const PlaceSearchQuery = z.object({
  kind: z.enum(['stay','meal','nature']).optional(),
  q: z.string().trim().min(1).max(100),
  lat: z.string().trim().min(1).pipe(z.coerce.number<string>().min(-90).max(90)),
  lng: z.string().trim().min(1).pipe(z.coerce.number<string>().min(-180).max(180)),
})

export const PlaceTopQuery = z.object({
  kind: z.enum(['stay', 'meal', 'nature']).optional(),
  city: z.string().trim().min(1).max(100),
  lat: z.string().trim().min(1).pipe(z.coerce.number<string>().min(-90).max(90)),
  lng: z.string().trim().min(1).pipe(z.coerce.number<string>().min(-180).max(180)),
})

export const errorBody = (code: string, message: string) => ApiError.parse({ error: { code, message } })

const app = new Hono()
const placesApp = new Hono<{ Bindings: Bindings }>()
const requestCounts = new Map<string, { count: number; resetAt: number }>()
const RATE_LIMIT = 60
const RATE_WINDOW_MS = 60_000

app.use('*', cors({ origin: '*', allowMethods: ['GET', 'PUT', 'DELETE', 'POST', 'OPTIONS'] }))
app.use('*', async (c, next) => {
  const forwardedFor = c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for')
  const tileRequest = c.req.path.startsWith('/map/')
  const client = (forwardedFor?.split(',')[0]?.trim() || 'unknown') + (tileRequest ? ':map' : '')
  const now = Date.now()
  let window = requestCounts.get(client)

  if (!window || now >= window.resetAt) {
    window = { count: 0, resetAt: now + RATE_WINDOW_MS }
    requestCounts.set(client, window)
  }

  window.count += 1
  if (window.count > (tileRequest ? 180 : RATE_LIMIT)) {
    return c.json(errorBody('RATE_LIMITED', 'Too many requests'), 429)
  }
  await next()
})

app.onError((_error, c) => c.json(errorBody('INTERNAL_ERROR', 'Internal server error'), 500))
app.notFound((c) => c.json(errorBody('NOT_FOUND', 'Route not found'), 404))

app.get('/health', (c) => c.json({ ok: true as const }))

placesApp.use('*', async (c, next) => {
  c.header('X-Attribution', 'Geoapify | (c) OpenStreetMap contributors, ODbL')
  await next()
})

for (const path of ['/places/search', '/places/top']) {
  placesApp.get(path, async (c) => {
    const query = (path.endsWith('search') ? PlaceSearchQuery : PlaceTopQuery).safeParse(c.req.query())
    if (!query.success) return c.json(errorBody('INVALID_QUERY', 'Invalid place query'), 400)
    const { PLACES_PROVIDER, GEOAPIFY_KEY }: { PLACES_PROVIDER: string; GEOAPIFY_KEY?: string } = c.env
    if ('kind' in query.data && query.data.kind && PLACES_PROVIDER !== 'osm')
      return c.json(errorBody('PLACES_UNAVAILABLE', 'Nearby search unavailable'), 503)
    const provider: PlacesProvider | null =
      PLACES_PROVIDER === 'fixture'
        ? new FixtureProvider()
        : PLACES_PROVIDER === 'osm' && GEOAPIFY_KEY
          ? new OsmProvider(GEOAPIFY_KEY, c.req.url)
          : null
    if (!provider) return c.json(errorBody('PLACES_UNAVAILABLE', 'Places provider is not configured'), 503)
    try {
      const places = 'q' in query.data ? await provider.search(query.data) : await provider.top(query.data)
      return c.json(PlacesResponse.parse({ places, cached: provider.cached ?? false }))
    } catch (e) {
      const reason =
        e instanceof Error && /^provider-\d{3}$/.test(e.message)
          ? e.message
          : e instanceof z.ZodError
            ? 'schema'
            : e instanceof TypeError
              ? 'request'
              : 'unavailable'
      c.header('X-Places-Status', reason)
      return c.json(errorBody('PLACES_UNAVAILABLE', 'Places are temporarily unavailable'), 503)
    }
  })
}

app.route('/google-places', googlePlaces)
app.route('/group', groups)
app.route('/account-group', accountGroups)
app.route('/cities', cities)
app.route('/roads', roads)
app.route('/map', mapTiles)
app.route('/maps-link', mapsLinks)
app.route('/cloud', cloud)
app.route('/smart', smart)
app.route('/', placesApp)

export default app
