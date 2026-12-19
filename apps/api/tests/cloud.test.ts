import { afterEach, expect, test, vi } from 'vitest'
import app from '../src/index'
const env = { SUPABASE_URL: 'https://example.invalid', SUPABASE_KEY: 'public' }
afterEach(() => vi.unstubAllGlobals())
test('backup requires a session and rejects malformed plans before any network call', async () => {
  const mock = vi.fn()
  vi.stubGlobal('fetch', mock)
  expect((await app.request('/cloud/backup', {}, env)).status).toBe(401)
  expect(
    (
      await app.request(
        '/cloud/backup',
        { method: 'PUT', headers: { Authorization: 'Bearer test' }, body: '[{}]' },
        env
      )
    ).status
  ).toBe(400)
  expect(mock).not.toHaveBeenCalled()
})
test('passes only the signed-in session through to PostgREST', async () => {
  const mock = vi.fn(async () => Response.json([]))
  vi.stubGlobal('fetch', mock)
  const r = await app.request('/cloud/backup', { headers: { Authorization: 'Bearer test' } }, env)
  expect(await r.json()).toBeNull()
  expect(mock).toHaveBeenCalledWith(
    expect.stringContaining('/rest/v1/trip_backups'),
    expect.objectContaining({
      headers: expect.objectContaining({ Authorization: 'Bearer test', apikey: 'public' }),
    })
  )
})
test('backup rejects an injected ticket field in travel details', async () => {
  const mock = vi.fn()
  vi.stubGlobal('fetch', mock)
  const trip = {
    id: crypto.randomUUID(),
    ownerId: crypto.randomUUID(),
    title: 'Test',
    originName: 'Delhi',
    origin: { lat: 28, lng: 77 },
    destinations: [
      { name: 'Jaipur', location: { lat: 26, lng: 75 }, order: 0, id: crypto.randomUUID(), nights: 1 },
    ],
    startDate: '2026-12-19',
    endDate: '2026-12-20',
    travelers: { adults: 1, children: 0, seniors: 0 },
    pace: 'balanced',
    status: 'draft',
    updatedAt: new Date().toISOString(),
  }
  const journey = { legs: {}, stays: {}, tasks: [] }
  const put = (details: unknown) =>
    app.request(
      '/cloud/backup',
      {
        method: 'PUT',
        headers: { Authorization: 'Bearer test' },
        body: JSON.stringify([{ trip, items: [], summary: null, journey: details }]),
      },
      env
    )
  expect((await put({ ...journey, tickets: ['private'] })).status).toBe(400)
  expect(mock).not.toHaveBeenCalled()
  mock.mockResolvedValueOnce(Response.json([]))
  expect((await put(journey)).status).toBe(200)
  expect(mock).toHaveBeenCalledTimes(1)
})
