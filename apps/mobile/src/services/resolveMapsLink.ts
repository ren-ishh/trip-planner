import { z } from 'zod';
import { getApiBaseUrl } from './api';
import { mapsPin } from './mapsLink';

export function shortMapsLink(input: string) {
  const normalized=/^(maps\.app\.goo\.gl|goo\.gl\/maps)\//i.test(input.trim())?'https://'+input.trim():input.trim();
  try {
    const u=new URL(normalized);
    if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&(
      (u.hostname==='maps.app.goo.gl'&&/^\/[A-Za-z0-9_-]{5,100}\/?$/.test(u.pathname))||
      (u.hostname==='goo.gl'&&/^\/maps\/[A-Za-z0-9_-]{5,100}\/?$/.test(u.pathname))
    ))return u.toString();
  }catch{/* invalid */}
  return null;
}
export async function resolveMapsPin(input:string,signal?:AbortSignal) {
  const url=shortMapsLink(input);
  if(!url)throw new Error('Not a supported short Google Maps link.');
  const controller=new AbortController();
  const abort=()=>controller.abort();
  const timer=setTimeout(abort,12000);
  signal?.addEventListener('abort',abort,{once:true});
  if(signal?.aborted)abort();
  try {
    const response=await fetch(getApiBaseUrl()+'/maps-link',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url}),signal:controller.signal});
    if(!response.ok)throw new Error();
    const final=z.object({url:z.string().max(4000)}).parse(await response.json());
    const pin=mapsPin(final.url);
    if(!pin)throw new Error();
    return pin;
  }catch{
    throw new Error('Could not find an explicit pin. Open the full Maps link or enter coordinates.');
  }finally{
    clearTimeout(timer);signal?.removeEventListener('abort',abort);
  }
}
