// Obsolete Safari test routes must use the maintained official profile code.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const preview=path.join(__dirname,'../dist/teste-safari');
const html=fs.readFileSync(path.join(preview,'index.html'),'utf8');
const guard=fs.readFileSync(path.join(preview,'perfil.js'),'utf8');
const worker=fs.readFileSync(path.join(preview,'index.service.worker.js'),'utf8');
const main='https://lucaseuim.github.io/bh-a-ultima-noite-v22-site/';
const origin=new URL(main).origin;
const root=main+'teste-safari/';
const script=html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(script);
function redirect(code,url){
 const location=new URL(url);let dest;
 location.replace=value=>dest=value;
 const env={location,URL,URLSearchParams};
 // Any access to profile/checkpoint/cache storage is a regression.
 for(const name of ['localStorage','sessionStorage','indexedDB','caches']){
  Object.defineProperty(env,name,{get(){throw Error(name+' must not be accessed')}});
 }
 vm.runInNewContext(code,env);
 return dest;
}
for(const code of [script,guard]){
 for(const [query,expected] of [['',''],['?teste-grafico=leve','?teste-grafico=leve'],
 ['?teste-grafico=nitido','?teste-grafico=nitido'],['?teste-grafico=https%3A%2F%2Fevil.invalid&token=private#ativar=AB',''],
 ['?teste-grafico=leve&next=https://evil.invalid#ativar=AB','?teste-grafico=leve']]){
  assert.equal(redirect(code,root+'index.html'+query),main+expected);
  assert.equal(redirect(code,root+query),main+expected);
 }
}
assert.match(html,/href="\/bh-a-ultima-noite-v22-site\/\?teste-grafico=nitido"/);
assert.match(html,/href="\/bh-a-ultima-noite-v22-site\/\?teste-grafico=leve"/);
assert.equal(html.includes('index.js'),false);
assert.equal(html.includes('perfil.js'),false);
const events={};let waiting=0,claimed=0;
const env={URL,Response,self:{registration:{scope:root},addEventListener(k,fn){events[k]=fn},
 skipWaiting(){waiting++;return Promise.resolve()},clients:{claim(){claimed++;return Promise.resolve()}}}};
for(const name of ['caches','localStorage','sessionStorage','indexedDB','fetch']){
 Object.defineProperty(env,name,{get(){throw Error(name+' must not be accessed in offline migration')}});
}
vm.runInNewContext(worker,env);
async function dispatch(name){let promise;events[name]({waitUntil:x=>promise=x});await promise;}
async function response(url,mode='navigate'){let value;events.fetch({request:{url,mode},respondWith:x=>value=x});return value;}
(async()=>{
 await dispatch('install');await dispatch('activate');assert.equal(waiting,1);assert.equal(claimed,1);
 for(const route of [root,root+'index.html?teste-grafico=leve']){
  const r=await response(route);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');
  assert.equal(await r.text(),html);
 }
 const oldProfile=await response(root+'perfil.js?v=login5','cors');
 assert.equal(await oldProfile.text(),guard);
 assert.equal(await response(main),undefined);
 assert.equal(await response(main+'perfil.js?v=login7','cors'),undefined);
 assert.equal(await response('https://example.invalid/teste-safari/'),undefined);
 assert.equal(await response(root+'motor.bin','cors'),undefined);
 console.log('PREVIEW: old login replaced, official test modes retained, offline SW cannot serve stale account and does not touch official caches');
})().catch(err=>{console.error(err);process.exitCode=1});
