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

test('route lookup permits worldwide named amenities and small locations, not just city centers', async () => {
  const osm = { sourcename: 'openstreetmap' }
  const university = {
    name: 'Lovely Professional University',
    result_type: 'amenity',
    city: 'Phagwara',
    state: 'Punjab',
    country: 'India',
    address_line1: 'Lovely Professional University',
    address_line2: 'Phagwara, Punjab, India',
    lat: 31.25,
    lon: 75.70,
    datasource: osm,
  }
  const duplicateName = { ...university, address_line2: 'Another town, India', lat: 12.2, lon: 76.5 }
  const village = { name: 'Chaheru', result_type: 'suburb', lat: 11.2, lon: 77.5, datasource: osm }
  const school = {
    name: 'Government Senior Secondary School', result_type: 'amenity',
    address_line2: 'Phagwara, Punjab, India', lat: 31.21, lon: 75.76, datasource: osm,
  }
  const building = {
    address_line1: '10 Main Street', address_line2: 'Edinburgh, Scotland, UK',
    result_type: 'building', lat: 55.9, lon: -3.2, datasource: osm,
  }
  const mock = vi.fn(async () => Response.json({ results: [
    university, university, duplicateName, village, school, building,
    { ...university, lat: 91 },
    { ...university, lon: -181 },
    { city: 'Misleading city', result_type: 'amenity', lat: 0, lon: 0, datasource: osm },
    { ...university, datasource: { sourcename: 'unknown' } },
  ] }))
  vi.stubGlobal('fetch', mock)
  const response = await app.request('/cities?q=Lovely%20Professional%20University', {}, env)
  expect(response.status).toBe(200)
  expect(response.headers.get('Cache-Control')).toBe('no-store')
  const data = await response.json()
  expect(data.cities).toEqual([
    { name: 'Lovely Professional University', region: 'Phagwara, Punjab, India', location: { lat: 31.25, lng: 75.7 }, source: 'osm' },
    { name: 'Lovely Professional University', region: 'Another town, India', location: { lat: 12.2, lng: 76.5 }, source: 'osm' },
  ])
  const providerUrl = new URL(String(mock.mock.calls[0][0]))
  expect(providerUrl.searchParams.has('type')).toBe(false)
  expect(providerUrl.searchParams.get('text')).toBe('Lovely Professional University')
  expect(JSON.stringify(data)).not.toContain('test')
  expect((await app.request('/cities?q=https%3A%2F%2Fmaps.app.goo.gl%2Fabc', {}, env)).status).toBe(400)
  expect(mock).toHaveBeenCalledTimes(1)
  const abbreviation = await (await app.request('/cities?q=LPU%20Phagwara', {}, env)).json()
  expect(abbreviation.cities.map((city) => city.name)).toEqual([
    'Lovely Professional University', 'Lovely Professional University',
  ])
  const villageResult = await (await app.request('/cities?q=Chaheru', {}, env)).json()
  expect(villageResult.cities).toEqual([
    { name: 'Chaheru', region: '', location: { lat: 11.2, lng: 77.5 }, source: 'osm' },
  ])
  const schoolResult = await (await app.request('/cities?q=Government%20Senior%20Secondary%20School%20Phagwara', {}, env)).json()
  expect(schoolResult.cities).toEqual([
    { name: 'Government Senior Secondary School', region: 'Phagwara, Punjab, India', location: { lat: 31.21, lng: 75.76 }, source: 'osm' },
  ])
  const addressResult = await (await app.request('/cities?q=10%20Main%20Street%20Edinburgh', {}, env)).json()
  expect(addressResult.cities).toEqual([
    { name: '10 Main Street', region: 'Edinburgh, Scotland, UK', location: { lat: 55.9, lng: -3.2 }, source: 'osm' },
  ])
})

test('route lookup excludes unrelated states and non-school matches for a named school locality', async () => {
  const source = { sourcename: 'openstreetmap' }
  const school = { name: 'Government Senior Secondary School', address_line2: 'Chaheru, Punjab, India',
    result_type: 'amenity', category: 'education.school', lat: 31.25, lon: 75.7, datasource: source }
  const mock = vi.fn(async () => Response.json({ results: [
    { ...school, lat: 10, lon: 76, address_line2: 'Kochi, Kerala, India', rank: { match_type: 'full_match', confidence: 0.98 } },
    { ...school, name: 'SubCentre', category: 'healthcare.clinic', lat: 31.2 },
  ] }))
  vi.stubGlobal('fetch', mock)
  const path = '/cities?q=Government%20Senior%20Secondary%20School%20Chaheru'
  expect(await (await app.request(path, {}, env)).json()).toEqual({ cities: [] })
  mock.mockImplementation(async () => Response.json({ results: [school] }))
  expect(await (await app.request(path, {}, env)).json()).toMatchObject({
    cities: [{ name: 'Government Senior Secondary School', region: 'Chaheru, Punjab, India' }],
  })
  // An adjacent typo in a locality name need not prevent a genuine local match.
  expect((await (await app.request(path.replace('Chaheru', 'Chahreu'), {}, env)).json()).cities).toHaveLength(1)
})

test('route lookup accepts partial terms, accented names and confident alternate single names', async () => {
  const row = { name: 'München', result_type: 'city', city: 'München', country: 'Germany',
    lat: 48.1, lon: 11.6, datasource: { sourcename: 'openstreetmap' },
    rank: { match_type: 'full_match', confidence: 0.98 } }
  vi.stubGlobal('fetch', async () => Response.json({ results: [row] }))
  for (const term of ['Munchen', 'Munc', 'Munich', 'म्यूनिख नगर']) {
    expect((await (await app.request('/cities?q=' + encodeURIComponent(term), {}, env)).json()).cities).toHaveLength(1)
  }
})

test('route lookup caps unexpected provider result lists at eight records', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ results: Array.from({ length: 12 }, (_, i) => ({
    city: 'Village ' + i, result_type: 'city', country: 'India', lat: 20 + i, lon: 75,
    datasource: { sourcename: 'openstreetmap' },
  })) }))
  const response = await app.request('/cities?q=Village', {}, env)
  expect((await response.json()).cities).toHaveLength(8)
})

test('route lookup returns empty real matches and fails closed on provider outage', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ results: [] }))
  const empty = await app.request('/cities?q=Somewhere', {}, env)
  expect(await empty.json()).toEqual({ cities: [] })
  vi.stubGlobal('fetch', async () => new Response('', { status: 429 }))
  expect((await app.request('/cities?q=Somewhere', {}, env)).status).toBe(503)
  expect((await app.request('/cities?q=Somewhere', {}, { PLACES_PROVIDER: 'fixture' })).status).toBe(503)
})

test('places preserve verifiable weekly hours, split shifts and overnight closings', async () => {
  const properties = {
    name: 'Test museum', place_id: '1', lat: 26.9, lon: 75.8, categories: ['entertainment.museum'],
    datasource: { sourcename: 'openstreetmap', raw: { opening_hours: 'Mo-Fr 09:00-12:00,13:00-17:00; Sa 20:00-01:00; Su off' } },
  }
  vi.stubGlobal('fetch', async () => Response.json({ features: [{ properties }] }))
  const data = PlacesResponse.parse(await (await app.request(path, {}, env)).json())
  const hours = data.places[0].openingHours
  expect(hours).toHaveLength(11)
  expect(hours?.some((p) => p.day === 0)).toBe(false)
  expect(hours?.at(-1)).toEqual({ day: 6, open: '20:00', close: '01:00' })
})

test('uncertain, seasonal and overlapping rules stay unknown instead of inventing open times', async () => {
  const { weeklyHours } = await import('../src/hours')
  expect(weeklyHours('24/7')).toHaveLength(7)
  expect(weeklyHours('10:00-18:00')?.[0]).toEqual({ day: 0, open: '10:00', close: '18:00' })
  expect(weeklyHours('Fr-Mo 11:00-24:00')).toHaveLength(4)
  for (const rule of [null, 'PH off', 'Mo-Su 08:00-18:00; PH off', '24:59-12:00',
    'Mo-Su 08:00-16:00; Mo off', 'sunrise-sunset', 'We 09:00-09:00']) {
    expect(weeklyHours(rule)).toBeNull()
  }
})

test('an exact settlement can be returned when its district is missing from the provider label', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ results: [
    { name: 'Devala', result_type: 'city', address_line2: 'Devala, TN, India',
      lat: 11.473, lon: 76.38, datasource: { sourcename: 'openstreetmap' } },
    { name: 'Unrelated village', result_type: 'city', address_line2: 'Kerala, India',
      lat: 10.2, lon: 76.7, datasource: { sourcename: 'openstreetmap' } },
  ] }))
  const data=await (await app.request('/cities?q=Devala%20Nilgiris', {}, env)).json()
  expect(data.cities.map((p: {name:string}) => p.name)).toEqual(['Devala'])
})

test('named hotel search keeps accommodation kind in validated provider query', async () => {
  const { PlaceSearchQuery } = await import('../src/index');
  expect(PlaceSearchQuery.parse({q:'hotel',lat:'31.1',lng:'77.1',kind:'stay'}).kind).toBe('stay');
  expect(PlaceSearchQuery.safeParse({q:'test',lat:'31.1',lng:'77.1',kind:'unknown'}).success).toBe(false);
});
