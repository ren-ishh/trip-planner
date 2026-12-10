import { ApiError, Place, PlacesResponse } from '@trip/shared'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { z } from 'zod'

type PlaceData = z.infer<typeof Place>
type ProviderQuery = { lat: number; lng: number }

export interface PlacesProvider {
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
      `${place.name} ${place.category ?? ''}`.toLocaleLowerCase().includes(query),
    )
  }

  async top(): Promise<PlaceData[]> {
    return jaipurFixtures
  }
}

export const PlaceSearchQuery = z.object({
  q: z.string().trim().min(1),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
})

export const PlaceTopQuery = z.object({
  city: z.string().trim().min(1),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
})

export const errorBody = (code: string, message: string) =>
  ApiError.parse({ error: { code, message } })

const app = new Hono()
const placesApp = new Hono<{ Bindings: Bindings }>()
const requestCounts = new Map<string, { count: number; resetAt: number }>()
const RATE_LIMIT = 60
const RATE_WINDOW_MS = 60_000

app.use('*', cors({ origin: '*', allowMethods: ['GET', 'OPTIONS'] }))
app.use('*', async (c, next) => {
  const forwardedFor = c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for')
  const client = forwardedFor?.split(',')[0]?.trim() || 'unknown'
  const now = Date.now()
  let window = requestCounts.get(client)

  if (!window || now >= window.resetAt) {
    window = { count: 0, resetAt: now + RATE_WINDOW_MS }
    requestCounts.set(client, window)
  }

  window.count += 1
  if (window.count > RATE_LIMIT) {
    return c.json(errorBody('RATE_LIMITED', 'Too many requests'), 429)
  }
  await next()
})

app.onError((_error, c) => c.json(errorBody('INTERNAL_ERROR', 'Internal server error'), 500))
app.notFound((c) => c.json(errorBody('NOT_FOUND', 'Route not found'), 404))

app.get('/health', (c) => c.json({ ok: true as const }))

const getProvider = (name: string | undefined): PlacesProvider | null =>
  name === 'fixture' ? new FixtureProvider() : null

placesApp.get('/places/search', async (c) => {
  const parsed = PlaceSearchQuery.safeParse(c.req.query())
  if (!parsed.success) {
    return c.json(errorBody('INVALID_QUERY', 'Expected q, lat, and lng query parameters'), 400)
  }

  const provider = getProvider(c.env.PLACES_PROVIDER)
  if (!provider) return c.json(errorBody('PLACES_UNAVAILABLE', 'Places provider is not configured'), 503)

  const response = PlacesResponse.parse({ places: await provider.search(parsed.data), cached: false })
  return c.json(response)
})

placesApp.get('/places/top', async (c) => {
  const parsed = PlaceTopQuery.safeParse(c.req.query())
  if (!parsed.success) {
    return c.json(errorBody('INVALID_QUERY', 'Expected city, lat, and lng query parameters'), 400)
  }

  const provider = getProvider(c.env.PLACES_PROVIDER)
  if (!provider) return c.json(errorBody('PLACES_UNAVAILABLE', 'Places provider is not configured'), 503)

  const response = PlacesResponse.parse({ places: await provider.top(parsed.data), cached: false })
  return c.json(response)
})

app.route('/', placesApp)

export default app
