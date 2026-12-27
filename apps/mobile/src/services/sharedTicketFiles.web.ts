import type { Ticket } from './journey';
import { getBrowserTicket,importBrowserTicket,deleteBrowserTicket } from './browserVault';
import type { AccountTicket } from './accountGroups';
const mime={pdf:'application/pdf',jpg:'image/jpeg',png:'image/png'} as const;
export async function readPrivateTicket(ticket:Ticket){
 const blob=await getBrowserTicket(ticket);
 if(!blob||blob.size>4*1024*1024)throw Error('Private copy missing or exceeds the shared 4 MB limit.');
 return blob.arrayBuffer();
}
export async function previewSharedFile(ticket:AccountTicket,data:ArrayBuffer):Promise<Ticket>{
 return importBrowserTicket(new File([data],'Shared ticket.'+ticket.ext,{type:mime[ticket.ext]}),'temporary',ticket.label);
}
export async function discardSharedPreview(ticket:Ticket){await deleteBrowserTicket(ticket);}
