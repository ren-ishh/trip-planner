// Secrets live in the recipient's URL fragment. No third-party scripts,
// remote assets or HTML interpolation of trip data.
export function page(nonce: string) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Wayfinder · Shared trip</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#faf8f5;color:#161514;font:16px/1.55 system-ui}
main{max-width:640px;margin:auto;padding:32px 20px 64px}header{display:flex;align-items:center;justify-content:space-between;color:#a94425;font-weight:700}
h1{font-size:36px;line-height:1.14;margin:26px 0 8px;letter-spacing:-1px}h2{font-size:20px;margin:26px 0 8px}
article,section{background:white;border:1px solid #ebe7df;border-radius:20px;padding:16px 20px;margin-top:12px}
article p{margin:0;padding:9px 0}article p+p,label+label{border-top:1px solid #ebe7df}
label{display:flex;align-items:center;gap:12px;padding:14px 0}input{width:22px;height:22px;accent-color:#2e6f5e}
small,footer{color:#686459;font-size:14px}strong{color:#2e6f5e}footer{margin-top:24px}
button{background:#161514;color:white;border:0;border-radius:24px;padding:12px 18px;font-weight:600}
@media print{button{display:none}article,label{break-inside:avoid}}main{overflow-wrap:anywhere}
</style></head><body><main><header>WAYFINDER <button id="refresh">Refresh</button></header>
<p id="status" role="status">Getting the latest plan…</p><div id="trip"></div>
<footer>Shared with Wayfinder · Anyone with this link can view the plan. Tickets stay private.</footer></main>
<script nonce="${nonce}">
const [id,secret] = location.hash.slice(1).split('.');
const statusLine = document.querySelector('#status'), trip = document.querySelector('#trip');
let previous=0,busy=false,ended=false;
function put(root,tag,text){const e=document.createElement(tag);e.textContent=text;root.append(e);return e}
function draw(data) {
 const doc=data.document, lines=doc.itinerary.split('\\n');
 trip.replaceChildren();put(trip,'h1',lines.shift());put(trip,'strong',lines.shift());put(trip,'p',lines.shift());
 for (const [kind,title] of [['visit','Places visited'],['task','Trip checklist']]) {
   const rows=doc.checks.filter(c=>c.kind===kind);
   if (!rows.length) continue;
   put(trip,'h2',title+' · '+rows.filter(t=>t.done).length+'/'+rows.length);
   const section=put(trip,'section','');
   for(const t of rows) {
     const label=put(section,'label',''), box=put(label,'input','');
     box.type='checkbox';box.checked=t.done;box.disabled=data.role!=='collaborator';
     put(label,'span',t.title);
     box.onchange=()=>{const done=box.checked;box.checked=t.done;send('toggle',{revision:data.revision,item:t.id,done})};
   }
 }
 let card=null;
 for (const line of lines) {
  if(!line){card=null;continue}
  if (!card) {put(trip,'h2',line);card=put(trip,'article','')}
  else put(card,'p',line);
 }
 put(trip,'small','Available through '+new Date(data.expires).toLocaleDateString());
}
async function send(action='read',body={}) {
 if(busy||ended)return;
 if(!/^[a-f0-9-]{36}$/.test(id)||!/^[a-f0-9]{64}$/.test(secret)) {statusLine.textContent='Open the complete invitation link.';ended=true;return}
 busy=true;
 try{
  const res=await fetch('/group/'+action+'/'+id,{method:'POST',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
  const data=await res.json();
  if(!res.ok) {
   if(res.status===404||res.status===403){trip.replaceChildren();ended=true}
   statusLine.textContent=data.error.message;return;
  }
  if(data.revision!==previous){draw(data);previous=data.revision}
  statusLine.textContent=(data.role==='viewer'?'View only':'Collaborator')+' · Updated '+new Date().toLocaleTimeString();
 }catch{statusLine.textContent='Connection interrupted. Retrying automatically.'}
 finally{busy=false}
}
document.querySelector('#refresh').onclick=()=>send();
window.addEventListener('hashchange',()=>location.reload());
setInterval(()=>{if(!document.hidden)send()},20000);send();
</script></body></html>`
}
