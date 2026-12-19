import { afterEach, expect, test, vi } from 'vitest'
import app from '../src/index'
import { PlacesResponse } from '@trip/shared'

const path = '/places/top?city=Jaipur&lat=26.9&lng=75.8'
const env = { PLACES_PROVIDER: 'osm', GEOAPIFY_KEY: 'test' }
afterEach(() => vi.unstubAllGlobals())

test('fixtures are explicit and missing credentials fail closed', async () => {
  expect((await app.request(path, {}, {})).status).toBe(503)
  const r = await app.request(path, {}, { PLACES_PROVIDER: 'fixture' })
  expect(PlacesResponse.parse(await r.json()).places[0].source).toBe('fixture')
  expect((await app.request(path.replace('26.9', ''), {}, env)).status).toBe(400)
})

test('only named OSM records are exposed, secrets and fabricated ratings are absent', async () => {
  const properties = {
    name: 'Hawa Mahal',
    place_id: '1',
    lat: 26.9,
    lon: 75.8,
    categories: ['tourism.sights'],
    datasource: { sourcename: 'openstreetmap' },
  }
  const mock = vi.fn(async () =>
    Response.json({ features: [{ properties }, { properties }, { properties: {} }] })
  )
  vi.stubGlobal('fetch', mock)
  const r = await app.request('/places/search?q=Hawa%20Mahal&lat=26.9&lng=75.8', {}, env)
  const data = PlacesResponse.parse(await r.json())
  expect(data.places).toHaveLength(1)
  expect(data.places[0]).toMatchObject({ source: 'osm', name: 'Hawa Mahal', rating: null })
  expect(String(mock.mock.calls[0])).toContain('name=hawa+mahal')
  expect(JSON.stringify(data)).not.toContain('test')
})

test('failed providers never silently fall back to fixtures', async () => {
  vi.stubGlobal('fetch', async () => new Response('', { status: 429 }))
  expect((await app.request(path, {}, env)).status).toBe(503)
})

test('nearby categories are fixed server-side and isolated from attraction searches', async () => {
  const mock = vi.fn(async () => Response.json({ features: [] }))
  vi.stubGlobal('fetch', mock)
  for (const kind of ['meal', 'stay']) {
    const r = await app.request(path + '&kind=' + kind, {}, env)
    expect(r.status).toBe(200)
    expect(String(mock.mock.calls.at(-1))).toContain(
      kind === 'meal' ? 'catering.restaurant' : 'accommodation.hotel'
    )
  }
  expect((await app.request(path + '&kind=arbitrary', {}, env)).status).toBe(400)
})

test('road geometry is bounded, ordered and never includes a key or a made-up toll', async () => {
  const url = '/roads?lat=26&lng=75&toLat=27&toLng=76'
  const coordinates = Array.from({ length: 301 }, (_, i) => [75 + i / 300, 26 + i / 300])
  vi.stubGlobal('fetch', async () =>
    Response.json({
      features: [
        {
          properties: { distance: 155230, time: 7201 },
          geometry: { type: 'MultiLineString', coordinates: [coordinates] },
        },
      ],
    })
  )
  expect((await app.request(url.replace('lat=26', 'lat=95'), {}, env)).status).toBe(400)
  const body = await (await app.request(url, {}, env)).json()
  expect(body).toMatchObject({ km: 155.2, minutes: 121, tolls: null })
  expect(body.points).toHaveLength(150)
  expect(body.points.at(-1)).toEqual({ lat: 27, lng: 76 })
  expect(JSON.stringify(body)).not.toContain('test')
})

test('city lookup rejects short strings, deduplicates and returns only credited coordinates', async () => {
  const row = {
    city: 'Kochi',
    country: 'India',
    state: 'Kerala',
    lat: 9.93,
    lon: 76.26,
    datasource: { sourcename: 'openstreetmap' },
  }
  const mock = vi.fn(async () =>
    Response.json({ results: [row, row, { ...row, datasource: { sourcename: 'unknown' } }] })
  )
  vi.stubGlobal('fetch', mock)
  expect((await app.request('/cities?q=ab', {}, env)).status).toBe(400)
  const r = await app.request('/cities?q=Kochi', {}, env)
  expect(await r.json()).toEqual({
    cities: [{ name: 'Kochi', region: 'Kerala, India', location: { lat: 9.93, lng: 76.26 }, source: 'osm' }],
  })
  expect(mock).toHaveBeenCalledTimes(1)
})
