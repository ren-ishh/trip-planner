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
  const properties = { name: 'Hawa Mahal', place_id: '1', lat: 26.9, lon: 75.8,
    categories: ['tourism.sights'], datasource: { sourcename: 'openstreetmap' } }
  const mock = vi.fn(async () => Response.json({ features: [{ properties }, { properties }, { properties: {} }] }))
  vi.stubGlobal('fetch', mock)
  const r = await app.request('/places/search?q=Hawa%20Mahal&lat=26.9&lng=75.8', {}, env)
  const data = PlacesResponse.parse(await r.json())
  expect(data.places).toHaveLength(1)
  expect(data.places[0]).toMatchObject({source:'osm', name:'Hawa Mahal',rating:null})
  expect(String(mock.mock.calls[0])).toContain('name=hawa+mahal')
  expect(JSON.stringify(data)).not.toContain('test')
})

test('failed providers never silently fall back to fixtures', async () => {
  vi.stubGlobal('fetch', async () => new Response('', { status: 429 }))
  expect((await app.request(path, {}, env)).status).toBe(503)
})
