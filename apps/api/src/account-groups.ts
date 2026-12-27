import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { ApiError, ItineraryItem } from '@trip/shared';
import { z } from 'zod';

const uuid=ItineraryItem.shape.id;
const token=z.string().regex(/^[a-f0-9]{64}$/);
const role=z.enum(['owner','collaborator','viewer']);
const ext=z.enum(['jpg','png','pdf']);
const mime={jpg:'image/jpeg',png:'image/png',pdf:'application/pdf'} as const;
const limit=4*1024*1024;
const empty=z.object({}).strict();
const args={
 list:empty, orphans:empty, read:empty, claim_owner:z.object({token}).strict(), claim_invite:z.object({token}).strict(),
 invite:z.object({token,role:z.enum(['collaborator','viewer'])}).strict(), revoke_member:z.object({uid:uuid}).strict(), revoke_invites:empty,
 toggle:z.object({item:uuid,done:z.boolean(),revision:z.number().int().positive()}).strict(),
 reserve_ticket:z.object({id:uuid,label:z.string().min(1).max(160),ext,bytes:z.number().int().positive().max(limit)}).strict(),
 publish_ticket:z.object({id:uuid}).strict(),unpublish_ticket:z.object({id:uuid}).strict(),forget_ticket:z.object({id:uuid}).strict(),
};
const reply=z.union([
 z.object({ok:z.literal(true)}).strict(), z.object({role}).strict(),
 z.object({orphans:z.array(z.object({gid:uuid,id:uuid,ext})).max(30)}).strict(),
 z.object({groups:z.array(z.object({id:uuid,role,expires:z.string()})).max(100)}).strict(),
 z.object({role,itinerary:z.string().max(20000),revision:z.number().int().positive(),
 checks:z.array(z.object({id:uuid,kind:z.enum(['visit','task']),title:z.string().max(200),done:z.boolean()})).max(250),
 tickets:z.array(z.object({id:uuid,label:z.string().max(160),ext,bytes:z.number().int().positive().max(limit),published:z.boolean()})).max(12),
 members:z.array(z.object({uid:uuid,role})).max(30)}).strict(),
]);
const issue=(code:string,message:string)=>ApiError.parse({error:{code,message}});
const auth=(s:string|undefined)=>s?.match(/^Bearer [\w.-]+$/)?s:null;
export function validTicketSignature(bytes:Uint8Array,type:z.infer<typeof ext>){
 const header=type==='pdf'?[37,80,68,70,45]:type==='jpg'?[255,216,255]:[137,80,78,71,13,10,26,10];
 return header.every((v,i)=>bytes[i]===v);
}
export const accountGroups=new Hono<{Bindings:Env}>();
accountGroups.use('*',async(c,next)=>{
 c.header('Cache-Control','no-store');c.header('Referrer-Policy','no-referrer');c.header('X-Content-Type-Options','nosniff');
 if(!auth(c.req.header('Authorization')))return c.json(issue('AUTH','Sign in first.'),401);
 if(!c.env.SUPABASE_KEY)return c.json(issue('UNAVAILABLE','Account sharing is unavailable.'),503);
 await next();
});
accountGroups.post('/:action/:gid',bodyLimit({maxSize:12000,onError:c=>c.json(issue('LIMIT','Request too large.'),413)}),async c=>{
 const action=z.enum(Object.keys(args) as [keyof typeof args,...(keyof typeof args)[]]).safeParse(c.req.param('action'));
 const gid=uuid.safeParse(c.req.param('gid'));
 if(!action.success||!gid.success)return c.json(issue('INVALID','Invalid account group request.'),400);
 const data=args[action.data].safeParse(await c.req.json().catch(()=>null));
 if(!data.success)return c.json(issue('INVALID','Check the invitation or file details.'),400);
 try{
  const res=await fetch(c.env.SUPABASE_URL+'/rest/v1/rpc/wayfinder_account_group',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
   headers:{apikey:c.env.SUPABASE_KEY,Authorization:auth(c.req.header('Authorization'))!,'Content-Type':'application/json'},
   body:JSON.stringify({action:action.data,gid:gid.data,args:data.data}),
  });
  if(res.status===401||res.status===403)return c.json(issue('AUTH','Sign in again.'),401);
  if(!res.ok)throw Error();
  const result:unknown=await res.json();
  const error=z.object({error:z.enum(['denied','missing','limit','conflict','invalid'])}).safeParse(result);
  if(error.success){
   const status=error.data.error==='denied'?403:error.data.error==='missing'?404:error.data.error==='conflict'?409:error.data.error==='limit'?413:400;
   return c.json(issue(error.data.error.toUpperCase(),'This account action is not available. Check your invitation, permissions or sharing limits.'),status);
  }
  return c.json(reply.parse(result));
 }catch{return c.json(issue('UNAVAILABLE','Account sharing is temporarily unavailable.'),503);}
});
accountGroups.on(['GET','POST','DELETE'],'/ticket/:gid/:id/:ext',bodyLimit({maxSize:limit,onError:c=>c.json(issue('LIMIT','Shared ticket must be 4 MB or smaller.'),413)}),async c=>{
 const gid=uuid.safeParse(c.req.param('gid')),id=uuid.safeParse(c.req.param('id')),format=ext.safeParse(c.req.param('ext'));
 if(!gid.success||!id.success||!format.success)return c.json(issue('INVALID','Invalid ticket.'),400);
 const path=gid.data+'/'+id.data+'.'+format.data;
 const method=c.req.method;
 try{
  let bytes:Uint8Array|undefined;
  if(method==='POST'){
   bytes=new Uint8Array(await c.req.arrayBuffer());
   if(!bytes.length||bytes.length>limit||!validTicketSignature(bytes,format.data))return c.json(issue('INVALID_FILE','Use a valid PDF, JPG or PNG under 4 MB.'),400);
  }
  const url=c.env.SUPABASE_URL+'/storage/v1/object/'+(method==='GET'?'authenticated/':'')+'wayfinder-shared-tickets/'+path;
  const res=await fetch(url,{
   method,redirect:'error',signal:AbortSignal.timeout(18000),
   headers:{apikey:c.env.SUPABASE_KEY,Authorization:auth(c.req.header('Authorization'))!,
     'Content-Type':mime[format.data],...(method==='POST'?{'x-upsert':'false','cache-control':'no-store'}:{})},
   ...(bytes?{body:bytes}:{}),
  });
  if(!res.ok)return c.json(issue('DENIED','The file is unavailable or you do not have permission.'),res.status===404?404:403);
  if(method==='GET'){
   const body=await res.arrayBuffer();if(body.byteLength>limit||!validTicketSignature(new Uint8Array(body),format.data))return c.json(issue('INVALID_FILE','Could not open shared file.'),422);
   return new Response(body,{headers:{'Content-Type':mime[format.data],'Cache-Control':'private, no-store','Cross-Origin-Resource-Policy':'cross-origin','Access-Control-Allow-Origin':'*','Content-Disposition':'attachment; filename="wayfinder-ticket.'+format.data+'"','X-Content-Type-Options':'nosniff'}});
  }
  return c.json({ok:true});
 }catch{return c.json(issue('UNAVAILABLE','Private ticket sharing is temporarily unavailable.'),503);}
});
