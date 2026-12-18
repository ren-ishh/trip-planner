import { afterEach, expect, test, vi } from 'vitest'
import app from '../src/index'
const env = { SUPABASE_URL: 'https://example.invalid', SUPABASE_KEY: 'public' }
afterEach(() => vi.unstubAllGlobals())
test('backup requires a session and rejects malformed plans before any network call', async () => {
  const mock = vi.fn()
  vi.stubGlobal('fetch', mock)
  expect((await app.request('/cloud/backup', {}, env)).status).toBe(401)
  expect((await app.request('/cloud/backup', { method:'PUT', headers:{Authorization:'Bearer test'}, body:'[{}]' }, env)).status).toBe(400)
  expect(mock).not.toHaveBeenCalled()
})
test('passes only the signed-in session through to PostgREST', async () => {
  const mock = vi.fn(async () => Response.json([]))
  vi.stubGlobal('fetch', mock)
  const r = await app.request('/cloud/backup', { headers:{Authorization:'Bearer test'} }, env)
  expect(await r.json()).toBeNull()
  expect(mock).toHaveBeenCalledWith(expect.stringContaining('/rest/v1/trip_backups'),expect.objectContaining({
    headers:expect.objectContaining({Authorization:'Bearer test',apikey:'public'})
  }))
})
