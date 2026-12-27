import { requireOptionalNativeModule } from 'expo';
import type { Ticket } from './journey';
import { available } from './vault';

export async function recognizeTicket(ticket:Ticket){
  if(!available(ticket))throw Error('Private file missing.');
  const reader=requireOptionalNativeModule<{recognize(name:string):Promise<string>}>('WayfinderPdf');
  if(!reader?.recognize)throw Error('Ticket scanning requires a new compatible native build. Enter details manually for now.');
  return reader.recognize(ticket.id+'.'+ticket.ext);
}
