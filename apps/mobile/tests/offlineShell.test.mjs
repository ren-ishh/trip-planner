import { test, expect, vi } from 'vitest';
import { runInNewContext } from 'node:vm';
import { createOfflineWorker } from '../scripts/offline-shell.mjs';

function harness(){
  const handlers={};
  const entries=new Map();
  const cached={addAll:vi.fn(async()=>{}), match:vi.fn(async req=>entries.get(req.url)),put:vi.fn(async(req,res)=>{entries.set(req.url,res);})};
  const claim=vi.fn(async()=>{});
  const remove=vi.fn(async()=>true);
  const caches={open:vi.fn(async()=>cached),keys:vi.fn(async()=>['wayfinder-shell-old','wayfinder-shell-test','other-app']),delete:remove};
  const fetch=vi.fn(async()=>new Response('static asset'));
  runInNewContext(createOfflineWorker('test',['/index.html','/assets/example.js'],['/ocr/loader.js']),{
    self:{location:{origin:'https://example.test'},clients:{claim},addEventListener:(name,fn)=>{handlers[name]=fn;}},
    caches,fetch,URL,
  });
  function dispatch(name,request){
    let pending;
    handlers[name]({request,waitUntil:p=>{pending=p;},respondWith:p=>{pending=p;}});
    return pending;
  }
  return {dispatch,claim,remove,cached,fetch};
}

test('first activated worker claims the current tab after deleting only obsolete Wayfinder caches', async()=>{
  const h=harness();
  await h.dispatch('install');
  expect(h.cached.addAll).toHaveBeenCalledWith(['/index.html','/assets/example.js']);
  await h.dispatch('activate');
  expect(h.remove.mock.calls).toEqual([['wayfinder-shell-old']]);
  expect(h.claim).toHaveBeenCalledTimes(1);
  expect(h.remove.mock.invocationCallOrder[0]).toBeLessThan(h.claim.mock.invocationCallOrder[0]);
});

test('on-demand OCR modules are cached once; private and external requests bypass the worker',async()=>{
  const h=harness();
  const req={url:'https://example.test/ocr/loader.js',method:'GET',mode:'cors'};
  const first=await h.dispatch('fetch',req);
  const again=await h.dispatch('fetch',req);
  expect(await first.text()).toBe('static asset');
  expect(await again.text()).toBe('static asset');
  expect(h.fetch).toHaveBeenCalledTimes(1);
  expect(h.cached.put).toHaveBeenCalledTimes(1);
  for(const request of [
    {...req,url:'https://example.test/ocr/private-ticket.pdf'},
    {...req,url:'https://example.test/ocr/loader.js?opaque=private'},
    {...req,url:'https://example.test/share/group',mode:'navigate'},
    {...req,url:'https://example.test/account-group/ticket/one'},
    {...req,url:'https://other.test/ocr/loader.js'},
    {...req,method:'POST'},
  ])expect(h.dispatch('fetch',request)).toBeUndefined();
});
