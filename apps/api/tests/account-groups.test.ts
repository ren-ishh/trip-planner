import {afterEach,expect,test,vi} from 'vitest';
import app from '../src/index';
import {validTicketSignature} from '../src/account-groups';
const env={SUPABASE_URL:'https://example.invalid',SUPABASE_KEY:'public-key'};
const gid=crypto.randomUUID(),tid=crypto.randomUUID();
afterEach(()=>vi.unstubAllGlobals());
test('account-required endpoints reject unsigned and malformed claims before network',async()=>{
 const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);
 expect((await app.request('/account-group/read/'+gid,{method:'POST',body:'{}'},env)).status).toBe(401);
 expect((await app.request('/account-group/claim_owner/'+gid,{method:'POST',headers:{Authorization:'Bearer test'},body:JSON.stringify({token:'invalid'})},env)).status).toBe(400);
 expect(fetcher).not.toHaveBeenCalled();
});
test('member file access forwards caller JWT to private authenticated storage and does not expose signed URLs',async()=>{
 const bytes=new Uint8Array([37,80,68,70,45,49,46,55,10]);
 const fetcher=vi.fn(async()=>new Response(bytes));vi.stubGlobal('fetch',fetcher);
 const r=await app.request('/account-group/ticket/'+gid+'/'+tid+'/pdf',{headers:{Authorization:'Bearer test'}},env);
 expect(r.status).toBe(200);expect(r.headers.get('cache-control')).toContain('no-store');
 expect(fetcher).toHaveBeenCalledWith('https://example.invalid/storage/v1/object/authenticated/wayfinder-shared-tickets/'+gid+'/'+tid+'.pdf',expect.objectContaining({headers:expect.objectContaining({Authorization:'Bearer test',apikey:'public-key'})}));
 expect(validTicketSignature(bytes,'png')).toBe(false);
});
