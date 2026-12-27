import { randomUUID } from 'expo-crypto';
import type { Ticket } from './journey';
import { ticketFile,discardTickets } from './vault';
import type { AccountTicket } from './accountGroups';

export async function readPrivateTicket(ticket:Ticket){
 const file=ticketFile(ticket);
 if(!file.exists||file.size>4*1024*1024)throw Error('Private copy missing or exceeds the shared 4 MB limit.');
 return (await file.bytes()).slice().buffer;
}
export async function previewSharedFile(ticket:AccountTicket,data:ArrayBuffer):Promise<Ticket>{
 const copy:Ticket={id:randomUUID(),parent:'temporary',label:ticket.label,name:'Shared ticket',ext:ticket.ext,is_private:true};
 const target=ticketFile(copy);
 target.parentDirectory.create({idempotent:true,intermediates:true});
 await target.write(new Uint8Array(data));
 return copy;
}
export async function discardSharedPreview(ticket:Ticket){discardTickets([ticket]);}
