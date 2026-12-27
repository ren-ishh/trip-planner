import type { Ticket } from './journey';
import { getBrowserTicket } from './browserVault';

declare global { interface Window { wayfinderOcr?: (blob:Blob)=>Promise<string> } }
let loader:Promise<void>|undefined;
function load(){
  if(window.wayfinderOcr)return Promise.resolve();
  if(loader)return loader;
  loader=new Promise<void>((resolve,reject)=>{
    const script=document.createElement('script');
    script.type='module';script.src='/ocr/loader.js';
    script.onload=()=>window.wayfinderOcr?resolve():reject(Error('OCR engine unavailable.'));
    script.onerror=()=>{script.remove();reject(Error('OCR engine unavailable. Connect once to load the scanner.'));};
    document.head.appendChild(script);
  }).catch(e=>{loader=undefined;throw e;});
  return loader;
}
export async function recognizeTicket(ticket:Ticket){
  const blob=await getBrowserTicket(ticket);
  if(!blob)throw Error('Private file missing.');
  await load();
  return window.wayfinderOcr!(blob);
}
