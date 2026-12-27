import { Hono } from 'hono';
import { ApiError } from '@trip/shared';
import { z } from 'zod';

const provider = 'https://tiles.openfreemap.org';
const issue = (code: string, message: string) => ApiError.parse({ error: { code, message } });
const tile = /^(?:planet\/\d{8}_\d{6}_pt|natural_earth\/ne2sr)\/(\d{1,2})\/(\d{1,6})\/(\d{1,6})\.(pbf|png)$/;
const fonts = /^fonts\/[\p{L}\p{N} _.,-]{1,140}\/\d{1,6}-\d{1,6}\.pbf$/u;
const sprites = /^sprites\/ofm_[a-z0-9]{1,20}\/ofm(?:@2x)?\.(?:png|json)$/;

export function validMapAsset(path: string) {
  if (path === 'styles/liberty' || path === 'planet') return true;
  if (fonts.test(path) || sprites.test(path)) return true;
  const m = tile.exec(path);
  if (!m) return false;
  const zoom = Number(m[1]);
  return zoom <= 16 && Number(m[2]) < 2 ** zoom && Number(m[3]) < 2 ** zoom;
}

const jsonObject = z.record(z.string(),z.unknown());
export function rewriteMapMetadata(value: unknown, origin: string) {
  const data = jsonObject.parse(value);
  // Only public provider asset references are rewritten. Provider attribution
  // and original vector layer definitions are retained.
  return JSON.parse(JSON.stringify(data).replaceAll(provider + '/', origin + '/map/')) as Record<string,unknown>;
}

export const mapTiles = new Hono<{ Bindings: Env }>();
mapTiles.get('/*', async c => {
  const url = new URL(c.req.url);
  let path: string;
  try { path = decodeURIComponent(url.pathname.slice('/map/'.length)); } catch { return c.json(issue('INVALID_MAP', 'Invalid map asset.'),400); }
  if (url.search || !validMapAsset(path)) return c.json(issue('INVALID_MAP','Invalid map asset.'),400);
  try {
    const metadata = path === 'styles/liberty' || path === 'planet';
    const res = await fetch(provider + '/' + path.split('/').map(encodeURIComponent).join('/'),{
      signal: AbortSignal.timeout(8000), redirect:'error', headers: { 'User-Agent': 'Wayfinder/1.1 (map tiles)' },
      // Versioned upstream tiles are immutable; no offline bulk download.
      cf: { cacheTtl: metadata ? 600 : 86400, cacheEverything: true },
    });
    if (!res.ok) throw Error();
    c.header('Cross-Origin-Resource-Policy','cross-origin');
    c.header('Cache-Control',metadata ? 'public, max-age=600' : 'public, max-age=86400');
    c.header('X-Attribution','OpenFreeMap | OpenMapTiles | OpenStreetMap contributors');
    if (metadata) return c.json(rewriteMapMetadata(await res.json(),url.origin));
    const mime=res.headers.get('Content-Type')?.split(';')[0] ?? '';
    if (!res.body || !/^(?:application\/(?:json|x-protobuf|vnd.mapbox-vector-tile|octet-stream|protobuf)|image\/png)$/.test(mime)) throw Error();
    const headers = new Headers({
      'Content-Type':mime, 'Access-Control-Allow-Origin':'*', 'Cross-Origin-Resource-Policy':'cross-origin',
      'Cache-Control':'public, max-age=86400', 'X-Attribution':'OpenFreeMap | OpenMapTiles | OpenStreetMap contributors',
    });
    // Fetch transparently decompresses upstream content; don't forward Content-Encoding/Length.
    return new Response(res.body,{headers});
  } catch { c.header('Cache-Control','no-store'); return c.json(issue('MAP_UNAVAILABLE','Map background unavailable. Use the offline sketch.'),503); }
});
