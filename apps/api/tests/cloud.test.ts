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

test('conditional backup PATCH prevents overwriting a newer revision',async()=>{
 const trip={id:crypto.randomUUID(),ownerId:crypto.randomUUID(),title:'Test',originName:'Delhi',origin:{lat:28,lng:77},destinations:[{id:crypto.randomUUID(),name:'Jaipur',location:{lat:26,lng:75},order:0,nights:1}],startDate:'2026-12-19',endDate:'2026-12-20',travelers:{adults:1,children:0,seniors:0},pace:'balanced',status:'draft',updatedAt:new Date().toISOString()};
 const payload=[{trip,items:[],summary:null}];
 const revision='2026-12-19T12:00:00.123Z';
 const mock=vi.fn(async (_url:string,_init:RequestInit)=>Response.json([]));
 vi.stubGlobal('fetch',mock);
 const response=await app.request('/cloud/backup',{method:'PUT',headers:{Authorization:'Bearer test','X-Wayfinder-Revision':revision},body:JSON.stringify(payload)},env);
 expect(response.status).toBe(409);
 expect(mock.mock.calls[0][0]).toContain('updated_at=eq.'+encodeURIComponent(revision));
 expect(mock.mock.calls[0][1].method).toBe('PATCH');
 expect((mock.mock.calls[0][1].headers as Record<string,string>).Prefer).toBe('return=representation');
});

test('Google OAuth only returns registered redirect and enabled provider with PKCE challenge',async()=>{
 const mock=vi.fn(async()=>Response.json({external:{google:true}}));vi.stubGlobal('fetch',mock);
 const post=(redirect:string)=>app.request('/cloud/auth/google/start',{method:'POST',body:JSON.stringify({redirect,challenge:'a'.repeat(43)})},env);
 expect((await post('https://evil.invalid/oauth-callback')).status).toBe(400);
 expect(mock).not.toHaveBeenCalled();
 const good=await post('tripplanner://oauth-callback');
 const url=new URL((await good.json() as {url:string}).url);
 expect(url.host).toBe('example.invalid');expect(url.searchParams.get('code_challenge_method')).toBe('s256');expect(url.searchParams.get('redirect_to')).toBe('tripplanner://oauth-callback');
 vi.stubGlobal('fetch',async()=>Response.json({external:{google:false}}));
 expect((await post('tripplanner://oauth-callback')).status).toBe(503);
});
