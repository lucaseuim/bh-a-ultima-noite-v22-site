'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),os=require('node:os'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const kind=process.argv[2];assert.ok(['chromium','webkit'].includes(kind));const browserType=kind==='chromium'?chromium:webkit;
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
function read(root){
 const f=n=>fs.readFileSync(path.join(root,'dist',n),'utf8'),html=f('index.html'),worker=f('index.service.worker.js'),profile=f('perfil.js'),manifest=f('index.manifest.json');
 const build=/<meta name="bh-build" content="([^"]+)"/.exec(html)[1],iface=/<meta name="bh-interface" content="([^"]+)"/.exec(html)[1],perfil=/<script src="(perfil[.]js[^"]*)"/.exec(html)[1],pack=/"mainPack"\s*:\s*"([^"]+\.pck)"/.exec(html)[1],update=/<script id="atualizar-atalho">([\s\S]*?)<\/script>/.exec(html)[1],cache=/const CACHE_VERSION = '([^']+)'/.exec(worker)[1],form=/<form id="perfil"[\s\S]*?<\/form>/.exec(html)[0];
 const pin=JSON.parse(fs.readFileSync(path.join(root,'.github/bh-v4/baseline.json'),'utf8'));for(let [n,d] of Object.entries({'index.html':html,'index.service.worker.js':worker,'perfil.js':profile,'index.manifest.json':manifest}))assert.equal(sha(d),pin.files[n]);
 return {html,worker,profile,manifest,build,iface,perfil,pack,update,cache,form,pin};
}
const old=read('.'),fresh=read('candidate');assert.equal(old.pack,fresh.pack);assert.equal(old.pin.pack,fresh.pin.pack);assert.equal(old.pin.bytes,fresh.pin.bytes);assert.equal(old.manifest,fresh.manifest);assert.equal(old.update,fresh.update);
assert.deepEqual(Object.keys(fresh.pin.files).filter(k=>old.pin.files[k]!==fresh.pin.files[k]).sort(),['identidade-aba.js','index.html','index.service.worker.js','perfil.js','radio-jatinho.js']);assert.ok(fresh.worker.includes(fresh.perfil));assert.ok(fresh.worker.includes(fresh.build));
const nextPack='bh-aaaaaaaaaaaaaaaa.pck',oldPackPrefix=fresh.pack.slice(0,-4),nextPackPrefix=nextPack.slice(0,-4);
const next={...fresh,pack:nextPack,build:'qa-future-session',iface:'qa-future-session',cache:fresh.cache.replace(fresh.build,'qa-future-session').replace(oldPackPrefix,nextPackPrefix),worker:fresh.worker.replaceAll(fresh.build,'qa-future-session').replaceAll(oldPackPrefix,nextPackPrefix)};
const normalized={...fresh,perfil:'perfil.js?v=login10',profile:fs.readFileSync('normalized/dist/perfil.js','utf8')};const variants={old,fresh,next,normalized};
const a='qa-sessao-a',b='qa-sessao-b',pass='Synthetic-QA-Session-Only',passB='Synthetic-QA-Other-Only',id=n=>'bh:perfil:'+n,cpId=n=>'bh:retomar:3:p:'+n,cp=JSON.stringify({owner:'p:'+a,data:'synthetic checkpoint',time:Date.now()});
const grant='bh:sessao-autorizada:v1',TTL=30*24*60*60*1000;
let phase='old',hits=[];
function html(x){return '<!doctype html><html><head><meta charset="utf-8"><meta name="bh-build" content="'+x.build+'"><meta name="bh-interface" content="'+x.iface+'">'+(x===old?'':'<script src="identidade-aba.js"></script>')+'<link rel="manifest" href="index.manifest.json"></head><body><div id="entrada">'+x.form+'</div><button id="nova-versao" hidden>Atualizar jogo</button><script>window.__starts=0;window.jogarBH=function(){const GODOT_CONFIG='+JSON.stringify({mainPack:x.pack})+';window.__starts++;document.body.classList.add("em-jogo");};</script><script id="atualizar-atalho">'+x.update+'</script><script src="'+x.perfil+'"></script></body></html>'}
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1'),x=variants[phase];hits.push({phase,path:u.pathname,rev:u.searchParams.has('rev')});
 let body='',type='text/plain';if(['/bh/','/bh/index.html'].includes(u.pathname)){body=html(x);type='text/html; charset=utf-8'}
 else if(u.pathname==='/bh/index.service.worker.js'){body=x.worker;type='application/javascript'}
 else if(u.pathname==='/bh/perfil.js'){body=u.searchParams.get('v')==='login11'?fresh.profile:u.searchParams.get('v')==='login10'?normalized.profile:old.profile;type='application/javascript'}
 else if(u.pathname==='/bh/identidade-aba.js'){body=fs.readFileSync('candidate/dist/identidade-aba.js','utf8');type='application/javascript'}
 else if(u.pathname==='/bh/radio-jatinho.js'){body=fs.readFileSync('candidate/dist/radio-jatinho.js','utf8');type='application/javascript'}
 else if(u.pathname==='/bh/index.manifest.json'){body=x.manifest;type='application/manifest+json'}
 else if(u.pathname.startsWith('/bh/')){body='fixture-only asset; no actual game assets';type=u.pathname.endsWith('.js')?'application/javascript':'text/plain'}
 else{res.writeHead(404);res.end();return}
 res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','Cross-Origin-Embedder-Policy':'require-corp','Cross-Origin-Opener-Policy':'same-origin'});res.end(body);
});
let context=null,dir=fs.mkdtempSync(path.join(os.tmpdir(),'bh-session-qa-')),url;
function dialogs(page){page.on('dialog',d=>d.type()==='confirm'?d.accept():d.dismiss());page.on('pageerror',e=>console.error('PAGE ERROR',e.name,e.message))}
async function open(){context=await browserType.launchPersistentContext(dir,{headless:true,serviceWorkers:'allow',...(kind==='chromium'?{args:['--no-sandbox']}:{})});let page=context.pages()[0]||await context.newPage();dialogs(page);await page.goto(url);return page}
async function active(page,x){await page.waitForFunction(async cache=>!!navigator.serviceWorker.controller&&(await caches.keys()).filter(k=>k.startsWith('BH — A Última No-sw-cache-')).length===1&&(await caches.keys()).includes('BH — A Última No-sw-cache-'+cache),x.cache,{timeout:30000});assert.equal(await page.locator('meta[name=bh-build]').getAttribute('content'),x.build)}
async function records(page,n){
 return page.evaluate(async({id,cpId})=>{
 const db=await new Promise((ok,err)=>{const r=indexedDB.open('bh-perfis-v1',1);r.onsuccess=()=>ok(r.result);r.onerror=()=>err(r.error);r.onupgradeneeded=()=>r.result.createObjectStore('perfis')});try{const backup=await new Promise((ok,err)=>{const r=db.transaction('perfis','readonly').objectStore('perfis').get(id);r.onsuccess=()=>ok(r.result??null);r.onerror=()=>err(r.error)});return {local:localStorage.getItem(id),backup,cp:localStorage.getItem(cpId)}}finally{db.close()}
 },{id:id(n),cpId:cpId(n)})
}
async function waitRecords(page,n,predicate){let end=Date.now()+10000;while(Date.now()<end){let r=await records(page,n);if(predicate(r))return r;await new Promise(r=>setTimeout(r,100))}throw Error('record timeout')}
async function token(page){
 return page.evaluate(async grant=>{
  const allowed=localStorage.getItem(grant);
  const db=await new Promise((ok,err)=>{const r=indexedDB.open('bh-sessao-local-v1',1);r.onsuccess=()=>ok(r.result);r.onerror=()=>err(r.error);r.onupgradeneeded=()=>r.result.createObjectStore('sessao')});
  try{const s=await new Promise((ok,err)=>{const r=db.transaction('sessao','readonly').objectStore('sessao').get('ativa');r.onsuccess=()=>ok(r.result??null);r.onerror=()=>err(r.error)});
   if(!s)return {allowed,record:null};
   let rawBlocked=false;try{await crypto.subtle.exportKey('raw',s.key)}catch{rawBlocked=true}
   return {allowed,record:{id:s.id,nome:s.nome,nonce:s.nonce,issued:s.issued,expira:s.expira,keys:Object.keys(s).sort(),keyType:s.key.type,extractable:s.key.extractable,algorithm:s.key.algorithm.name,rawBlocked}};
  }finally{db.close()}
 },grant)
}
async function mutateToken(page,mode){
 await page.evaluate(async({mode,TTL})=>{const db=await new Promise((ok,err)=>{const r=indexedDB.open('bh-sessao-local-v1',1);r.onsuccess=()=>ok(r.result);r.onerror=()=>err(r.error)});try{await new Promise((ok,err)=>{const tx=db.transaction('sessao','readwrite'),store=tx.objectStore('sessao'),r=store.get('ativa');r.onsuccess=()=>{const s=r.result;if(mode==='expire'){s.issued=Date.now()-TTL-10000;s.expira=s.issued+TTL}else if(mode==='id'){s.id='bh:perfil:invalid-other'}store.put(s,'ativa')};tx.oncomplete=ok;tx.onerror=()=>err(tx.error)})}finally{db.close()}},{mode,TTL})
}
async function setBackup(page,n,raw){await page.evaluate(async({id,raw})=>{const db=await new Promise((ok,err)=>{const r=indexedDB.open('bh-perfis-v1',1);r.onsuccess=()=>ok(r.result);r.onerror=()=>err(r.error)});try{await new Promise((ok,err)=>{const tx=db.transaction('perfis','readwrite');tx.objectStore('perfis').put(raw,id);tx.oncomplete=ok;tx.onerror=()=>err(tx.error)})}finally{db.close()}},{id:id(n),raw})}
async function go(page,x=variants[phase]){await page.goto(url);await active(page,x)}
async function fill(page,name,password,remember=false,signup=false){
 await page.locator('input[name=nome]').waitFor({state:'visible'});
 if(signup)await page.locator('button[name=troca]').click();
 await page.locator('input[name=nome]').fill(name);await page.locator('input#senha').fill(password);
 if(await page.locator('#sessao-lembrar').count())await page.locator('#sessao-lembrar').setChecked(remember);
 await page.locator('button[name=acessar]').click()
}
async function launched(page,n,xp){await page.waitForFunction(()=>window.__starts===1,{},{timeout:20000});assert.equal(await page.evaluate(()=>window.bhPerfil),'p:'+n);assert.equal(await page.evaluate(()=>window.bhXP),xp)}
async function panel(page,name){await page.locator('#sessao-local').waitFor({state:'visible',timeout:20000});assert.ok((await page.locator('#sessao-continuar').textContent()).includes(name));assert.equal(await page.locator('input#senha').isVisible(),false);assert.equal(await page.evaluate(()=>window.__starts),0)}
async function resume(page,n,xp){await panel(page,n);await page.locator('#sessao-continuar').click();await launched(page,n,xp)}
async function signout(page){await page.locator('#sessao-sair').click();await page.locator('input#senha').waitFor({state:'visible',timeout:10000});assert.deepEqual(await token(page),{allowed:null,record:null})}

async function run(){
 await new Promise(r=>server.listen(0,'127.0.0.1',r));url='http://127.0.0.1:'+server.address().port+'/bh/index.html';
 phase='normalized';let page=await open();await active(page,normalized);
 const name='qa-normalized-cadastro', entered=' Synthetic-e\u0301-QA ', canonical=entered.trim().normalize('NFC');
 assert.notEqual(entered,canonical);await fill(page,name,entered,true,true);await launched(page,name,0);
 let created=await waitRecords(page,name,r=>r.local&&r.local===r.backup),remembered=await token(page);
 await page.evaluate(()=>window.bhSalvar(42));let saved=await waitRecords(page,name,r=>r.local&&r.local===r.backup&&r.local!==created.local);
 await context.close();context=null;phase='fresh';page=await open();
 await panel(page,name);assert.deepEqual(await token(page),remembered);assert.deepEqual(await records(page,name),saved);
 await resume(page,name,42);await go(page,fresh);await panel(page,name);await signout(page);
 await fill(page,name,entered,false);await page.waitForFunction(()=>document.querySelector('#msg')?.textContent.includes('segunda verificação'),{},{timeout:20000});
 assert.equal(await page.evaluate(()=>window.__starts),0);assert.deepEqual(await records(page,name),saved);
 await fill(page,name,canonical,false);await launched(page,name,42);assert.deepEqual(await records(page,name),saved);
 console.log('PASS sessão criada pela versão temporária normalizada continua válida, ciphertext/XP intactos; após logout só senha efetivamente cadastrada (canônica) abre');
 const exactName='qa-nfd-real',exact='Synthetic-e\u0301-QA',other=exact.normalize('NFC');assert.notEqual(exact,other);
 await go(page,fresh);await fill(page,exactName,exact,false,true);await launched(page,exactName,0);
 let exactSaved=await waitRecords(page,exactName,r=>r.local&&r.local===r.backup);
 await go(page,fresh);await fill(page,exactName,other,false);await page.waitForFunction(()=>document.querySelector('#msg')?.textContent.includes('segunda verificação'),{},{timeout:20000});
 assert.equal(await page.evaluate(()=>window.__starts),0);assert.deepEqual(await records(page,exactName),exactSaved);
 await fill(page,exactName,exact,false);await launched(page,exactName,0);
 console.log('PASS NFC não abre senha NFD, armazenamento intacto; senha NFD efetiva abre');
 console.log('BH_EXACT_COMPAT PASS '+kind+' 2/2');
}
run().catch(e=>{console.error('BH_EXACT_COMPAT FAIL '+kind,e.stack);process.exitCode=1}).finally(async()=>{try{if(context)await context.close()}finally{server.close();fs.rmSync(dir,{recursive:true,force:true})}});
