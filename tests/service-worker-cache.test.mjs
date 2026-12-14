import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import test from 'node:test';
const source=await readFile(new URL('../public/sw.js',import.meta.url),'utf8');
function worker(fetcher=async()=>new Response('ok')){
 const handlers={},writes=[],deletes=[],waits=[];
 const context=vm.createContext({URL,Response,Promise,fetch:fetcher,caches:{keys:async()=>['gamcc-municipio-digital-v4','gamcc-municipio-digital-v5','other-application'],delete:async key=>{deletes.push(key);return true},open:async()=>({put:async request=>writes.push(request.url),addAll:async()=>{}}),match:async request=>request==='/'?new Response('<html>portal</html>',{headers:{'Content-Type':'text/html'}}):undefined},self:{location:{origin:'https://sigem.test'},addEventListener:(name,handler)=>{handlers[name]=handler},skipWaiting(){},clients:{claim:async()=>{}}}});
 vm.runInContext(source,context);
 return{writes,deletes,activate:async()=>{handlers.activate({waitUntil:p=>waits.push(p)});await Promise.all(waits)},fetch:async(url,options={})=>{let response;handlers.fetch({request:{url,method:'GET',mode:options.mode??'cors',headers:new Headers(options.headers)},respondWith:p=>{response=p},waitUntil:p=>waits.push(p)});if(response){const result=await response;await Promise.all(waits);return result;}}};
}
test('never intercepts authenticated requests, API data or external Auth calls',async()=>{
 const w=worker();
 assert.equal(await w.fetch('https://sigem.test/api/hojas-ruta'),undefined);
 assert.equal(await w.fetch('https://sigem.test/',{headers:{Authorization:'Bearer private'}}),undefined);
 assert.equal(await w.fetch('https://auth.test/auth/v1/user'),undefined);
 assert.deepEqual(w.writes,[]);
});
test('an offline JavaScript request never receives cached portal HTML',async()=>{
 const w=worker(async()=>{throw new TypeError('offline')});
 const response=await w.fetch('https://sigem.test/_next/static/chunks/missing.js');
 assert.equal(response.type,'error');assert.equal(response.status,0);
 const page=await w.fetch('https://sigem.test/?access=1',{mode:'navigate'});
 assert.match(await page.text(),/portal/);
});
test('caches successful static resources and ignores unsuccessful responses',async()=>{
 const w=worker();await w.fetch('https://sigem.test/marca-cuatro-canadas.png');assert.equal(w.writes.length,1);
 const failing=worker(async()=>new Response('missing',{status:404}));await failing.fetch('https://sigem.test/_next/static/chunks/missing.js');assert.equal(failing.writes.length,0);
});
test('only removes older SIGEM caches on activation',async()=>{
 const w=worker();await w.activate();assert.deepEqual(w.deletes,['gamcc-municipio-digital-v4']);
});
