import { describe, expect, it, vi, afterEach } from 'vitest';
import { mapTiles, validMapAsset, rewriteMapMetadata } from '../src/map-tiles';
import app from '../src/index';
afterEach(()=>vi.unstubAllGlobals());
describe('bounded public basemap proxy',()=>{
  it('permits only known provider asset paths and valid tile ranges',()=>{
    expect(validMapAsset('planet/20261220_080001_pt/7/72/50.pbf')).toBe(true);
    expect(validMapAsset('fonts/Noto Sans Regular/0-255.pbf')).toBe(true);
    for(const p of ['https://example.org/x','styles/../planet','planet/20261220_080001_pt/7/128/0.pbf','planet/20261220_080001_pt/22/0/0.pbf','fonts/../../0-255.pbf','sprites/bad/ofm.png']) expect(validMapAsset(p)).toBe(false);
  });
  it('rewrites style and tilejson URLs to same Worker with no provider key',()=>{
    const result=rewriteMapMetadata({glyphs:'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',sources:{base:{url:'https://tiles.openfreemap.org/planet'}}},'https://api.test');
    expect(JSON.stringify(result)).toContain('https://api.test/map/planet');
    expect(JSON.stringify(result)).not.toContain('tiles.openfreemap.org');
  });
  it('proxies only the approved provider with bounded response and graceful failure',async()=>{
    const fetcher=vi.fn(async()=>Response.json({version:8,sources:{base:{url:'https://tiles.openfreemap.org/planet'}}}));
    vi.stubGlobal('fetch',fetcher);
    const r=await app.request('https://api.test/map/styles/liberty');
    expect(r.status).toBe(200);
    expect((await r.json() as any).sources.base.url).toBe('https://api.test/map/planet');
    expect(fetcher.mock.calls[0][0]).toBe('https://tiles.openfreemap.org/styles/liberty');
    expect((await app.request('https://api.test/map/planet?url=https://evil.test')).status).toBe(400);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
