import { z } from 'zod';
import { getRandomBytesAsync,randomUUID } from 'expo-crypto';
import { accountGroupRequest } from './cloud';
import type { Ticket } from './journey';
const role=z.enum(['owner','collaborator','viewer']);
const uuid=z.string().uuid();
export const accountTicket=z.object({id:uuid,label:z.string(),ext:z.enum(['pdf','jpg','png']),bytes:z.number().int().positive(),published:z.boolean()});
export type AccountTicket=z.infer<typeof accountTicket>;
export const accountDocument=z.object({role,itinerary:z.string(),revision:z.number().int().positive(),checks:z.array(z.object({id:uuid,title:z.string(),kind:z.enum(['task','visit']),done:z.boolean()})),tickets:z.array(accountTicket),members:z.array(z.object({uid:uuid,role}))});
export type AccountDocument=z.infer<typeof accountDocument>;
const ok=z.object({ok:z.literal(true)});
const groups=z.object({groups:z.array(z.object({id:uuid,role,expires:z.string()}))});
export type AccountMembership=z.infer<typeof groups>['groups'][number];
const mime={pdf:'application/pdf',jpg:'image/jpeg',png:'image/png'} as const;
async function invoke(action:string,gid:string,args:Record<string,unknown>={}){
 const result=await accountGroupRequest(action+'/'+gid,'POST',JSON.stringify(args));
 return result.json();
}
export async function claimAccountOwner(gid:string,credential:string){
 return z.object({role:z.literal('owner')}).parse(await invoke('claim_owner',gid,{token:credential}));
}
export async function listAccountGroups(){return groups.parse(await invoke('list',randomUUID())).groups;}
export async function readAccountGroup(gid:string){return accountDocument.parse(await invoke('read',gid));}
export async function inviteAccount(gid:string,role:'viewer'|'collaborator'){
 const token=Array.from(await getRandomBytesAsync(32),b=>b.toString(16).padStart(2,'0')).join('');
 ok.parse(await invoke('invite',gid,{token,role}));
 return gid+'.'+token;
}
export async function joinAccountGroup(code:string){
 const match=code.trim().match(/^([0-9a-f-]{36})\.([0-9a-f]{64})$/);
 if(!match||!uuid.safeParse(match[1]).success)throw new Error('Enter the complete account invitation code.');
 z.object({role}).parse(await invoke('claim_invite',match[1],{token:match[2]}));
 return match[1];
}
export async function revokeAccountMember(gid:string,uid:string){ok.parse(await invoke('revoke_member',gid,{uid}));}
export async function revokePendingInvites(gid:string){ok.parse(await invoke('revoke_invites',gid));}
export async function toggleAccountProgress(gid:string,item:string,done:boolean,revision:number){ok.parse(await invoke('toggle',gid,{item,done,revision}));}
export async function sharePrivateTicket(gid:string,ticket:Ticket,buffer:ArrayBuffer){
 if(!buffer.byteLength||buffer.byteLength>4*1024*1024)throw new Error('Shared files must be 4 MB or smaller. Your private original is unchanged.');
 ok.parse(await invoke('reserve_ticket',gid,{id:ticket.id,label:ticket.label.slice(0,160),ext:ticket.ext,bytes:buffer.byteLength}));
 try{
   const response=await accountGroupRequest('ticket/'+gid+'/'+ticket.id+'/'+ticket.ext,'POST',buffer,mime[ticket.ext]);
   ok.parse(await response.json());
   ok.parse(await invoke('publish_ticket',gid,{id:ticket.id}));
 }catch(e){
   // Incomplete reservations stay private and can be explicitly removed.
   throw e;
 }
}
export async function unshareTicket(gid:string,ticket:Pick<AccountTicket,'id'|'ext'>){
 ok.parse(await invoke('unpublish_ticket',gid,{id:ticket.id}));
 // Authorization is already revoked even if cleanup fails. Retry cleanup
 // using the unpublished metadata row; member reads are denied immediately.
 await accountGroupRequest('ticket/'+gid+'/'+ticket.id+'/'+ticket.ext,'DELETE').catch(()=>undefined);
 ok.parse(await invoke('forget_ticket',gid,{id:ticket.id}));
}
export async function downloadSharedTicket(gid:string,ticket:AccountTicket){
 return (await accountGroupRequest('ticket/'+gid+'/'+ticket.id+'/'+ticket.ext,'GET')).arrayBuffer();
}

export async function cleanupRevokedCopies(){
 const data=z.object({orphans:z.array(z.object({gid:uuid,id:uuid,ext:z.enum(['pdf','jpg','png'])})).max(30)}).parse(await invoke('orphans',randomUUID()));
 let removed=0;
 for(const file of data.orphans) {
   try{await accountGroupRequest('ticket/'+file.gid+'/'+file.id+'/'+file.ext,'DELETE');removed++;}catch{/* report remaining, never affect local original */}
 }
 return {removed,remaining:data.orphans.length-removed};
}
