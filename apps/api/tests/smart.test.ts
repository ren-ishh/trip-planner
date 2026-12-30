import {afterEach,expect,test,vi} from 'vitest';
import app from '../src/index';
afterEach(()=>vi.unstubAllGlobals());
test('validates coordinates and forecast shape; never turns failure into invented weather',async()=>{
 const f=vi.fn(async(_url:URL)=>new Response(JSON.stringify({daily:{time:['2026-12-28'],weather_code:[61],temperature_2m_max:[20],temperature_2m_min:[11],precipitation_probability_max:[80]}})));
 vi.stubGlobal('fetch',f);
 expect((await app.request('https://api.test/smart/weather?lat=91&lng=76')).status).toBe(400);
 expect(f).not.toHaveBeenCalled();
 const response=await app.request('https://api.test/smart/weather?lat=11&lng=76');
 expect(response.status).toBe(200);
 expect((await response.json() as {days:unknown}).days).toEqual([{date:'2026-12-28',code:61,high:20,low:11,rain:80}]);
 expect(String(f.mock.calls[0]?.[0])).toContain('api.open-meteo.com');
 f.mockImplementation(async()=>new Response(JSON.stringify({daily:{time:['bad']}})));
 expect((await app.request('https://api.test/smart/weather?lat=11&lng=76')).status).toBe(503);
});
test('video title accepts only plain video IDs and requests official fixed origin',async()=>{
 const f=vi.fn(async(_url:URL)=>new Response(JSON.stringify({title:'Visit Jaipur',author_name:'Example'})));
 vi.stubGlobal('fetch',f);
 expect((await app.request('https://api.test/smart/video-title?id=https://127.0.0.1')).status).toBe(400);
 expect(f).not.toHaveBeenCalled();
 const r=await app.request('https://api.test/smart/video-title?id=ABCDEFGHIJK');
 expect(await r.json()).toEqual({title:'Visit Jaipur'});
 expect(new URL(String(f.mock.calls[0][0])).origin).toBe('https://www.youtube.com');
});
