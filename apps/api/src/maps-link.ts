import { ApiError } from '@trip/shared';
import { Hono } from 'hono';

const issue = (code:string,message:string)=>ApiError.parse({error:{code,message}});
function approved(url: URL) {
  return url.protocol==='https:'&&!url.username&&!url.password&&!url.port;
}
export function isShortMapsLink(url: URL) {
  return approved(url)&&((url.hostname==='maps.app.goo.gl'&&/^\/[a-zA-Z0-9_-]{5,100}\/?$/.test(url.pathname)) ||
    (url.hostname==='goo.gl'&&/^\/maps\/[a-zA-Z0-9_-]{5,100}\/?$/.test(url.pathname)));
}
export function isFullMapsLink(url: URL) {
  return approved(url)&&/^(www\.|maps\.)?google\.(com|co\.in)$/.test(url.hostname)&&
    (url.hostname.startsWith('maps.')||/^\/maps(\/|$)/.test(url.pathname));
}
export const mapsLinks=new Hono<{Bindings:Env}>();
mapsLinks.post('/',async c=>{
  c.header('Cache-Control','no-store');
  const body:unknown=await c.req.json().catch(()=>null);
  if(!body||typeof body!=='object'||!('url' in body)||typeof body.url!=='string'||body.url.length>2000) return c.json(issue('INVALID_LINK','Paste a short Google Maps link.'),400);
  let url: URL;
  try{url=new URL(body.url);}catch{return c.json(issue('INVALID_LINK','Paste a valid HTTPS Google Maps link.'),400);}
  if(!isShortMapsLink(url))return c.json(issue('INVALID_LINK','Only Google Maps short links are supported.'),400);
  try{
    for(let i=0;i<3;i++){
      // Only approved public short-link URLs are requested; decline arbitrary
      // hosts, credentials, ports and unexpected redirect destinations.
      const res=await fetch(url.toString(),{method:'GET',redirect:'manual',signal:AbortSignal.timeout(3500),headers:{'Accept':'text/html'}});
      const location=res.status>=300&&res.status<400&&res.headers.get('Location');
      await res.body?.cancel().catch(()=>{});
      if(!location)break;
      url=new URL(location,url);
      if(isFullMapsLink(url))return c.json({url:url.toString()});
      if(!isShortMapsLink(url))break;
    }
  }catch{/* unresolved; never fetch the final long map page */}
  return c.json(issue('UNRESOLVED_LINK','Could not expand that link. Open it in Maps and copy the full pin link instead.'),422);
});
