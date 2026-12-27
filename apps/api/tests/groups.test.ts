import { expect, test, vi, afterEach } from 'vitest'
import app from '../src/index'
const env = {
  SUPABASE_URL: 'https://example.invalid',
  SUPABASE_KEY: 'public',
  WAYFINDER_GROUP_KEY: 'server-only',
}
const id = crypto.randomUUID()
const req = (op: string, body: unknown) =>
  app.request(
    '/group/' + op + '/' + id,
    { method: 'POST', headers: { authorization: 'Bearer ' + 'a'.repeat(64) }, body: JSON.stringify(body) },
    env
  )
afterEach(() => vi.unstubAllGlobals())
test('ticket paths and arbitrary additional fields cannot be published', async () => {
  const network = vi.fn()
  vi.stubGlobal('fetch', network)
  const document = { itinerary: 'Trip', checks: [], tickets: [{ storage_path: 'private' }] }
  expect((await req('update', { document, revision: 1 })).status).toBe(400)
  expect((await req('toggle', { item: id, done: true, revision: 1, role: 'owner' })).status).toBe(400)
  expect(network).not.toHaveBeenCalled()
})
test('viewer scope and revision conflicts survive the proxy', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ error: 'denied' }))
  expect((await req('toggle', { item: id, done: true, revision: 1 })).status).toBe(403)
  vi.stubGlobal('fetch', async () => Response.json({ error: 'conflict' }))
  expect((await req('toggle', { item: id, done: true, revision: 1 })).status).toBe(409)
})
test('the web shell contains no credentials and inserts only text', async () => {
  const res = await app.request('/group', {}, env)
  expect(res.headers.get('cache-control')).toBe('no-store')
  expect(res.headers.get('referrer-policy')).toBe('no-referrer')
  const html = await res.text()
  expect(html).not.toContain('innerHTML')
  expect(html).not.toContain('server-only')
  expect(html).toContain('location.hash')
})

test('public viewer projection strips shared checklist and progress even if database returned it',async()=>{
 const checks=[{id,kind:'task',title:'Private task note',done:false},{id:crypto.randomUUID(),kind:'visit',title:'Visit',done:true}];
 vi.stubGlobal('fetch',async()=>Response.json({role:'viewer',revision:1,document:{itinerary:'Public itinerary',checks},expires:'2027-01-10T00:00:00Z'}));
 const res=await req('read',{});
 expect(res.status).toBe(200);
 expect((await res.json() as {document:{checks:unknown[]}}).document.checks).toEqual([]);
});
