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
// A fresh browser may still be installing its offline shell when the
// traveler scans the first ticket. Give the active worker a bounded chance to
// claim this page so the lazy modules can be reused on the next offline visit.
// Browsers without service-worker support can still scan online.
async function waitForOfflineController(){
  if(!('serviceWorker' in navigator)||navigator.serviceWorker.controller)return;
  const workers=navigator.serviceWorker;
  await new Promise<void>(resolve=>{
    let timer:ReturnType<typeof setTimeout>;
    const finish=()=>{clearTimeout(timer);workers.removeEventListener('controllerchange',changed);resolve();};
    const changed=()=>{if(workers.controller)finish();};
    timer=setTimeout(finish,5000);
    workers.addEventListener('controllerchange',changed);
    changed();
  });
}
export async function recognizeTicket(ticket:Ticket){
  const blob=await getBrowserTicket(ticket);
  if(!blob)throw Error('Private file missing.');
  await waitForOfflineController();
  await load();
  return window.wayfinderOcr!(blob);
}
