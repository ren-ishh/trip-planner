import { afterEach, expect, test, vi } from 'vitest'
import app from '../src/index'

const env = { GOOGLE_PLACES_API_KEY: 'server-only-test-value', PLACES_PROVIDER: 'osm' }
const headers = (n: number) => ({ 'cf-connecting-ip': '192.0.2.' + n })
const photoRef = 'places/sample-id/photos/photo-ref'
const mapsUri = 'https://www.google.com/maps/place/test'
const photoUri = 'https://lh3.googleusercontent.com/test'
const photo = { name: photoRef, googleMapsUri: mapsUri, authorAttributions: [{ displayName: 'Photo author', uri: 'https://maps.google.com/maps/contrib/1' }] }
const place = {
  id: 'sample-id',
  displayName: { text: 'Test museum' },
  primaryTypeDisplayName: { text: 'Museum' },
  formattedAddress: 'Example address',
  googleMapsUri: mapsUri,
  attributions: [{ provider: 'Example provider' }],
  photos: [photo],
}

afterEach(() => vi.unstubAllGlobals())

test('not configured and invalid requests do not contact Google', async () => {
  const mock = vi.fn()
  vi.stubGlobal('fetch', mock)
  const disabled = await app.request('/google-places/search?q=Kochi', {}, {})
  expect(disabled.status).toBe(503)
  expect(disabled.headers.get('cache-control')).toContain('no-store')
  expect((await app.request('/google-places/search?q=x', {}, env)).status).toBe(400)
  expect((await app.request('/google-places/photo?ref=https%3A%2F%2Fexample.com', {}, env)).status).toBe(400)
  expect(mock).not.toHaveBeenCalled()
})

test('sends a thin field mask and page token; removes duplicates and preserves credits', async () => {
  const mock = vi.fn(async (_url: string, _options?: RequestInit) =>
    Response.json({ places: [place, place, { ...place, id: 'bad', googleMapsUri: 'https://example.invalid' }], nextPageToken: 'after-one' })
  )
  vi.stubGlobal('fetch', mock)
  const res = await app.request(
    '/google-places/search?q=museums%20in%20Kochi&pageToken=page%2B1%3D',
    { headers: headers(21) }, env,
  )
  expect(res.status).toBe(200)
  expect(res.headers.get('cache-control')).toContain('no-store')
  const content = await res.json()
  expect(content).toMatchObject({
    places: [{
      id: place.id, name: 'Test museum', googleMapsUri: mapsUri,
      photo: { ref: photoRef, mapsUri, authors: photo.authorAttributions },
      attributions: place.attributions,
    }],
    nextPageToken: 'after-one',
  })
  expect(content.places).toHaveLength(1)
  expect(JSON.stringify(content)).not.toContain(env.GOOGLE_PLACES_API_KEY)
  const [url, request] = mock.mock.calls[0]
  expect(url).toBe('https://places.googleapis.com/v1/places:searchText')
  expect(JSON.parse(String(request?.body))).toEqual({ textQuery: 'museums in Kochi', pageSize: 20, pageToken: 'page+1=' })
  const reqHeaders = new Headers(request?.headers)
  expect(reqHeaders.get('x-goog-api-key')).toBe(env.GOOGLE_PLACES_API_KEY)
  expect(reqHeaders.get('x-goog-fieldmask')).not.toContain('reviews')
})

test('unsafe and failed photos are omitted without replacing the real place', async () => {
  const mock = vi.fn(async () => Response.json({
    places: [{ ...place, photos: [{ ...photo, googleMapsUri: 'javascript:invalid' }] }],
  }))
  vi.stubGlobal('fetch', mock)
  const r = await app.request('/google-places/search?q=Kochi', { headers: headers(22) }, env)
  expect(await r.json()).toMatchObject({ places: [{ id: place.id, photo: null }], nextPageToken: null })
})

test('serves a resized image without passing the key to the image host or storing bytes', async () => {
  const mock = vi.fn()
    .mockResolvedValueOnce(Response.json({ photoUri }))
    .mockResolvedValueOnce(new Response('test image bytes', { headers: { 'Content-Type': 'image/jpeg' } }))
  vi.stubGlobal('fetch', mock)
  const res = await app.request('/google-places/photo?ref=' + encodeURIComponent(photoRef), { headers: headers(23) }, env)
  expect(res.status).toBe(200)
  expect(res.headers.get('cache-control')).toBe('private, no-store')
  expect(await res.text()).toBe('test image bytes')
  expect(mock.mock.calls[0][0]).toContain('maxWidthPx=640')
  expect(mock.mock.calls[0][0]).not.toContain(env.GOOGLE_PLACES_API_KEY)
  expect(mock.mock.calls[1][0]).toBe(photoUri)
  expect(new Headers(mock.mock.calls[1][1].headers).get('x-goog-api-key')).toBeNull()
})

test('rejects a media endpoint response that points outside Google', async () => {
  const mock = vi.fn(async () => Response.json({ photoUri: 'https://googleusercontent.com.example.invalid/file' }))
  vi.stubGlobal('fetch', mock)
  const res = await app.request('/google-places/photo?ref=' + encodeURIComponent(photoRef), { headers: headers(24) }, env)
  expect(res.status).toBe(404)
  expect(mock).toHaveBeenCalledTimes(1)
})

test('stops repeated requests before they reach the provider', async () => {
  const mock = vi.fn(async () => Response.json({ places: [] }))
  vi.stubGlobal('fetch', mock)
  for (let i = 0; i < 12; i++) {
    expect((await app.request('/google-places/search?q=Kochi', { headers: headers(25) }, env)).status).toBe(200)
  }
  const limited = await app.request('/google-places/search?q=Kochi', { headers: headers(25) }, env)
  expect(limited.status).toBe(429)
  expect(mock).toHaveBeenCalledTimes(12)
})
