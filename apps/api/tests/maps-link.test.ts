import { afterEach, expect, test, vi } from 'vitest';
import app from '../src/index';
afterEach(()=>vi.unstubAllGlobals());
const post=(url:string)=>app.request('https://api.test/maps-link',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url})});
test('short Maps link redirects only to approved explicit Maps hosts, no final fetch',async()=>{
  const fetcher=vi.fn(async()=>new Response(null,{status:302,headers:{Location:'https://www.google.com/maps/place/Jaipur/data=!3d26.9!4d75.8'}}));
  vi.stubGlobal('fetch',fetcher);
  const r=await post('https://maps.app.goo.gl/Abcd1234');
  expect(r.status).toBe(200);
  expect((await r.json() as {url:string}).url).toContain('google.com/maps/place/');
  expect(fetcher).toHaveBeenCalledTimes(1);
});
test('does not follow private IP, lookalike or loop redirects',async()=>{
  for(const url of ['https://maps.app.goo.gl.evil.test/Abcd123','https://127.0.0.1/abc','https://x@maps.app.goo.gl/Abcd123','http://maps.app.goo.gl/Abcd123'])expect((await post(url)).status).toBe(400);
  const fetcher=vi.fn(async()=>new Response(null,{status:302,headers:{Location:'https://127.0.0.1/admin'}}));
  vi.stubGlobal('fetch',fetcher);
  expect((await post('https://maps.app.goo.gl/Abcd1234')).status).toBe(422);
  expect(fetcher).toHaveBeenCalledTimes(1);
});
