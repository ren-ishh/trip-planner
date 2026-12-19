import { Place, PlacesResponse } from '@trip/shared'
import { z } from 'zod'
import type { PlacesProvider } from './index'

import { weeklyHours } from './hours'

const feature = z.object({
  name: z.string().trim().min(1),
  place_id: z.string().min(1),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  categories: z.array(z.string()),
  opening_hours: z.unknown().optional(),
  datasource: z.object({
    sourcename: z.literal('openstreetmap'),
    raw: z.object({ opening_hours: z.unknown().optional() }).nullish().catch(undefined),
  }),
})
const response = z.object({ features: z.array(z.object({ properties: z.unknown() })) })
type Point = { lat: number; lng: number; kind?: 'stay' | 'meal' | 'nature' }
const categories = 'tourism.sights,entertainment.museum,tourism.attraction'
const pending = new Map<string, Promise<Place[]>>()

export class OsmProvider implements PlacesProvider {
  cached = false
  constructor(
    private key: string,
    private origin: string
  ) {}

  top(point: Point) {
    return this.lookup(point, '')
  }
  search(point: Point & { q: string }) {
    return this.lookup(point, point.q.trim().toLowerCase())
  }

  private async lookup({ lat, lng, kind }: Point, term: string) {
    // Round to a neighbourhood. Never put credentials in the cache key.
    const center = [lng.toFixed(3), lat.toFixed(3)].join(',')
    const url = new URL('/_places/v3', this.origin)
    url.search = new URLSearchParams({ center, term, kind: kind ?? 'sights' }).toString()
    const cache = typeof caches === 'undefined' ? undefined : caches.default
    const hit = await cache?.match(url.href).catch(() => undefined)
    if (hit) {
      const result = PlacesResponse.safeParse(await hit.json().catch(() => null))
      if (result.success) {
        this.cached = true
        return result.data.places
      }
    }
    const current = pending.get(url.href)
    if (current) return current
    const request = this.fetchPlaces(center, term, kind)
    pending.set(url.href, request)
    try {
      const places = await request
      const payload = PlacesResponse.parse({ places, cached: true })
      await cache
        ?.put(
          url.href,
          Response.json(payload, {
            headers: { 'Cache-Control': 'public, max-age=' + (places.length ? 86400 : 300) },
          })
        )
        .catch(() => undefined)
      return places
    } finally {
      pending.delete(url.href)
    }
  }

  private async fetchPlaces(center: string, term: string, kind?: Point['kind']) {
    const params = new URLSearchParams({
      categories:
        kind === 'stay'
          ? 'accommodation.hotel,accommodation.guest_house,accommodation.hostel'
          : kind === 'nature'
            ? 'leisure.park,natural'
            : kind === 'meal'
              ? 'catering.restaurant,catering.cafe,catering.fast_food'
              : term
                ? categories + ',catering,commercial,religion,leisure.park'
                : categories,
      filter: 'circle:' + center + (kind === 'meal' ? ',3500' : ',20000'),
      bias: 'proximity:' + center,
      lang: 'en',
      limit: term ? '20' : '40',
      apiKey: this.key,
    })
    if (term) params.set('name', term)
    const res = await fetch('https://api.geoapify.com/v2/places?' + params, {
      signal: AbortSignal.timeout(5500),
      redirect: 'manual',
    })
    if (!res.ok) throw new Error('provider-' + res.status)
    const { features } = response.parse(await res.json())
    const unique = new Map<string, Place>()
    for (const item of features) {
      const parsed = feature.safeParse(item.properties)
      if (!parsed.success) continue
      const p = parsed.data
      const category = p.categories
        .filter((c) =>
          /^(tourism|entertainment|catering|commercial|accommodation|religion|leisure|natural)/.test(c)
        )
        .sort((a, b) => b.length - a.length)[0]
      const name = p.name.toLowerCase()
      if (unique.has(name)) continue
      const id = 'osm:' + p.place_id
      unique.set(
        name,
        Place.parse({
          id,
          name: p.name,
          location: { lat: p.lat, lng: p.lon },
          source: 'osm',
          category: category?.replaceAll('.', '_') ?? null,
          durationMin: category?.includes('museum') ? 90 : 45,
          rating: null,
          ratingCount: null,
          openingHours: weeklyHours(p.opening_hours ?? p.datasource.raw?.opening_hours),
          photoRef: null,
        })
      )
    }
    if (features.length && !unique.size) throw new Error('No usable place data')
    const priority = (p: Place) =>
      (term && p.name.toLowerCase() === term ? 10 : 0) +
      (/palace|castle|museum|fort|historic|tower/.test(p.category ?? '') ? 2 : 0)
    return [...unique.values()].sort((a, b) => priority(b) - priority(a)).slice(0, 20)
  }
}
