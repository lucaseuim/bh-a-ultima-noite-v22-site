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
const variants={old,fresh,next};
const a='qa-sessao-a',b='qa-sessao-b',pass='Synthetic-QA-Session-Only',passB='Synthetic-QA-Other-Only',id=n=>'bh:perfil:'+n,cpId=n=>'bh:retomar:3:p:'+n,cp=JSON.stringify({owner:'p:'+a,data:'synthetic checkpoint',time:Date.now()});
const grant='bh:sessao-autorizada:v1',TTL=30*24*60*60*1000;
let phase='old',hits=[];
function html(x){return '<!doctype html><html><head><meta charset="utf-8"><meta name="bh-build" content="'+x.build+'"><meta name="bh-interface" content="'+x.iface+'">'+(x===old?'':'<script src="identidade-aba.js"></script>')+'<link rel="manifest" href="index.manifest.json"></head><body><div id="entrada">'+x.form+'</div><button id="nova-versao" hidden>Atualizar jogo</button><script>window.__starts=0;window.jogarBH=function(){const GODOT_CONFIG='+JSON.stringify({mainPack:x.pack})+';window.__starts++;document.body.classList.add("em-jogo");};</script><script id="atualizar-atalho">'+x.update+'</script><script src="'+x.perfil+'"></script></body></html>'}
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1'),x=variants[phase];hits.push({phase,path:u.pathname,rev:u.searchParams.has('rev')});
 let body='',type='text/plain';if(['/bh/','/bh/index.html'].includes(u.pathname)){body=html(x);type='text/html; charset=utf-8'}
 else if(u.pathname==='/bh/index.service.worker.js'){body=x.worker;type='application/javascript'}
 else if(u.pathname==='/bh/perfil.js'){body=u.searchParams.get('v')==='login11'?fresh.profile:old.profile;type='application/javascript'}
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
 let page=await open();await active(page,old);
 await fill(page,a,pass,false,true);await launched(page,a,0);
 const first=await waitRecords(page,a,r=>r.local&&r.local===r.backup);await page.evaluate(({k,cp})=>{window.bhSalvar(83);localStorage.setItem(k,cp)},{k:cpId(a),cp});
 let saved=await waitRecords(page,a,r=>r.local&&r.local===r.backup&&r.local!==first.local&&r.cp===cp);
 await context.close();context=null;
 phase='fresh';page=await open();await active(page,fresh);
 assert.deepEqual(await records(page,a),saved);assert.equal(await page.locator('#sessao-lembrar').isChecked(),false);
 assert.equal(await page.locator('#sessao-local').isVisible(),false);
 console.log('PASS login antigo/novo: perfil e checkpoint intactos, consentimento explícito desmarcado, nenhum login automático');
 await fill(page,a,pass+'-wrong',true);await page.waitForFunction(()=>document.querySelector('#msg')?.textContent.includes('segunda verificação'),{},{timeout:20000});
 assert.equal(await page.evaluate(()=>window.__starts),0);assert.deepEqual(await token(page),{allowed:null,record:null});assert.deepEqual(await records(page,a),saved);
 console.log('PASS senha errada não cria sessão nem altera os registros');
 await fill(page,a,pass,true);await launched(page,a,83);let remembered=await token(page);
 assert.equal(remembered.allowed,remembered.record.nonce);assert.equal(remembered.record.id,id(a));assert.equal(remembered.record.expira-remembered.record.issued,TTL);assert.deepEqual(remembered.record.keys,['expira','id','issued','key','nome','nonce','sal','v']);assert.equal(remembered.record.extractable,false);assert.equal(remembered.record.rawBlocked,true);assert.equal(remembered.record.algorithm,'AES-GCM');
 assert.deepEqual(await records(page,a),saved);
 await page.evaluate(()=>window.bhSalvar(95));saved=await waitRecords(page,a,r=>r.local&&r.local===r.backup&&r.local!==saved.local&&r.cp===cp);
 console.log('PASS opt-in persiste CryptoKey não extraível (exportação bloqueada), prazo 30d e nenhuma senha; XP salva');
 await context.close();context=null;page=await open();await active(page,fresh);await resume(page,a,95);assert.deepEqual(await token(page),remembered);assert.deepEqual(await records(page,a),saved);
 await page.evaluate(()=>window.bhSalvar(100));saved=await waitRecords(page,a,r=>r.local&&r.local===r.backup&&r.local!==saved.local&&r.cp===cp);
 console.log('PASS fechar/reabrir o navegador e continuar sem senha, progresso 95→100, prazo não renovado');
 await go(page,fresh);await panel(page,a);phase='next';await page.evaluate(async()=>{const r=await navigator.serviceWorker.ready;await r.update();window.dispatchEvent(new Event('online'))});
 await page.waitForFunction(b=>document.querySelector('meta[name=bh-build]')?.content===b,next.build,{timeout:20000});
 await active(page,next);await panel(page,a);assert.deepEqual(await token(page),remembered);assert.deepEqual(await records(page,a),saved);assert.ok(hits.some(h=>h.phase==='next'&&h.rev));
 await resume(page,a,100);console.log('PASS update real do SW/HTML com pacote diferente na mesma URL, painel conectado e retomada sem senha; grant/XP/checkpoint intactos');
 await go(page,next);await panel(page,a);await page.locator('button[name=visita]').click();await page.waitForFunction(()=>window.__starts===1);
 assert.equal(await page.evaluate(()=>window.bhPerfil),'guest');assert.equal(await page.evaluate(()=>window.bhXP),0);assert.deepEqual(await records(page,a),saved);assert.deepEqual(await token(page),remembered);
 console.log('PASS convidado isolado da sessão nomeada');
 // Duas abas: revogar pela tela de entrada e impedir nova gravação por
 // sessão lembrada já ativa; não toca o perfil.
 await go(page,next);await resume(page,a,100);let other=await context.newPage();dialogs(other);await go(other,next);await panel(other,a);await signout(other);
 await page.evaluate(()=>window.bhSalvar(999));await new Promise(r=>setTimeout(r,800));assert.deepEqual(await records(other,a),saved);await page.close();page=other;
 assert.equal(await page.locator('#sessao-local').isVisible(),false);assert.deepEqual(await token(page),{allowed:null,record:null});
 console.log('PASS logout de entrada revoga grant/chave e bloqueia gravação da sessão lembrada em outra aba');
 // Sem consentimento, senha correta funciona e não cria sessão.
 await fill(page,a,pass,false);await launched(page,a,100);assert.deepEqual(await token(page),{allowed:null,record:null});
 await go(page,next);await fill(page,a,pass,true);await launched(page,a,100);
 assert.equal(await page.locator('#sessao-sair-jogo').isVisible(),false);await page.evaluate(()=>window.bhMenuAtualizacoes(true));await page.locator('#sessao-sair-jogo').waitFor({state:'visible'});
 await page.evaluate(()=>window.bhMenuAtualizacoes(false));assert.equal(await page.locator('#sessao-sair-jogo').isVisible(),false);
 await page.evaluate(()=>window.bhMenuAtualizacoes(true));await page.locator('#sessao-sair-jogo').click();
 await page.locator('input#senha').waitFor({state:'visible',timeout:20000});assert.deepEqual(await token(page),{allowed:null,record:null});assert.deepEqual(await records(page,a),saved);
 console.log('PASS logout no menu após jogo, botão ausente durante partida; login sem opt-in não persiste autorização');
 // Segundo perfil do mesmo navegador, sessão vinculada ao ID exato.
 await fill(page,b,passB,true,true);await launched(page,b,0);
 let bSaved=await waitRecords(page,b,r=>r.local&&r.local===r.backup);
 assert.equal((await token(page)).record.id,id(b));await go(page,next);await panel(page,b);await signout(page);
 await fill(page,a,pass,true);await launched(page,a,100);assert.equal((await token(page)).record.id,id(a));
 console.log('PASS múltiplos perfis: troca explícita, sessão vinculada ao perfil autenticado');
 // Expiração legítima, sem apagar perfil.
 await mutateToken(page,'expire');await go(page,next);await page.waitForFunction(()=>document.querySelector('input#senha')&&!document.querySelector('input#senha').hidden);
 await new Promise(r=>setTimeout(r,400));assert.equal(await page.locator('#sessao-local').isVisible(),false);assert.deepEqual(await records(page,a),saved);
 await fill(page,a,pass,true);await launched(page,a,100);
 console.log('PASS sessão expirada pede senha original e não altera perfil/progresso');
 // Revogar em conflito de sal/cópia de outro perfil: não autentica, não
 // escolhe nem mistura checkpoint por nome.
 await setBackup(page,a,bSaved.backup);await go(page,next);await panel(page,a);await page.locator('#sessao-continuar').click();await page.locator('input#senha').waitFor({state:'visible'});
 assert.equal(await page.evaluate(()=>window.__starts),0);let conflict=await records(page,a);assert.equal(conflict.local,saved.local);assert.equal(conflict.backup,bSaved.backup);assert.equal(conflict.cp,saved.cp);
 await setBackup(page,a,saved.backup);
 console.log('PASS identidade conflitante não entra nem altera qualquer cópia');
 // Ciphertext corrompido no mesmo sal também exige senha/manual repair.
 const bad=JSON.parse(saved.backup);bad.dados[0]^=1;const corrupt=JSON.stringify(bad);await setBackup(page,a,corrupt);
 await go(page,next);await panel(page,a);await page.locator('#sessao-continuar').click();await page.locator('input#senha').waitFor({state:'visible'});
 assert.equal(await page.evaluate(()=>window.__starts),0);const broken=await records(page,a);assert.equal(broken.local,saved.local);assert.equal(broken.backup,corrupt);assert.equal(broken.cp,saved.cp);await setBackup(page,a,saved.backup);
 console.log('PASS ciphertext corrompido no mesmo sal não usa sessão para abrir ou sobrescrever');
 // Indisponibilidade real do armazenamento de sessão injetada,
 // mas login por senha permanece disponível.
 let isolated=await context.newPage();dialogs(isolated);await isolated.addInitScript(()=>{const real=indexedDB.open.bind(indexedDB);indexedDB.open=(name,...args)=>{if(name==='bh-sessao-local-v1')throw new DOMException('fixture blocked IDB','InvalidStateError');return real(name,...args)}});
 await go(isolated,next);await isolated.locator('input#senha').waitFor({state:'visible'});await fill(isolated,a,pass,true);await launched(isolated,a,100);assert.deepEqual(await records(isolated,a),saved);await isolated.close();
 console.log('PASS IDB de sessão indisponível: senha manual funciona, perfil não se perde');

 // Exact authentication contract; registration with trailing space must not authenticate trimmed password.
 await go(page,next);if(await page.locator('#sessao-sair').isVisible())await signout(page);
 const exactName='qa-exact-password',exactPass='Synthetic-Exact-Only ';
 await fill(page,exactName,exactPass,false,true);await launched(page,exactName,0);const exactSaved=await waitRecords(page,exactName,r=>r.local&&r.local===r.backup);
 await go(page,next);await fill(page,exactName,exactPass.trim(),false);await page.waitForFunction(()=>document.querySelector('#msg')?.textContent.includes('segunda verificação'),{},{timeout:20000});
 assert.equal(await page.evaluate(()=>window.__starts),0);assert.deepEqual(await records(page,exactName),exactSaved);
 await fill(page,exactName,exactPass,false);await launched(page,exactName,0);console.log('PASS senha com espaço final mantém semântica exata; trim não autentica');
 // Separate local test origin via same server; real browser Web Locks and Storage.
 await context.close();context=null;page=await open();await active(page,next);
 const rtc='bh:rtc-auth:fixture',sentinel='qa-nonrtc';
 const ready=async p=>p.evaluate(async()=>{await window.bhIdentidadePronta;return window.bhIdentidadeDona});
 const readRtc=p=>p.evaluate(k=>localStorage.getItem(k),rtc);
 const writeRtc=(p,v)=>p.evaluate(({k,v})=>localStorage.setItem(k,v),{k:rtc,v});
 const spawn=async p=>{const pop=context.waitForEvent('page');await p.evaluate(()=>window.open(location.href,'_blank'));const t=await pop;await t.waitForLoadState();return t};
 assert.equal(await ready(page),true);await writeRtc(page,'owner-fixture');await page.evaluate(k=>localStorage.setItem(k,'unchanged'),sentinel);
 let guest=await spawn(page);assert.equal(await ready(guest),false);assert.equal(await readRtc(guest),null);await writeRtc(guest,'guest-fixture');assert.equal(await readRtc(page),'owner-fixture');
 let duplicate=await spawn(guest);assert.equal(await ready(duplicate),false);assert.equal(await readRtc(duplicate),null);await writeRtc(duplicate,'duplicate-fixture');assert.equal(await readRtc(guest),'guest-fixture');assert.equal(await readRtc(page),'owner-fixture');
 await guest.reload();assert.equal(await ready(guest),false);assert.equal(await readRtc(guest),'guest-fixture');await duplicate.close();
 assert.equal(await guest.evaluate(k=>localStorage.getItem(k),sentinel),'unchanged');await page.close();page=guest;await page.reload();assert.equal(await ready(page),false);assert.equal(await readRtc(page),'guest-fixture');
 const spare=await context.newPage();await page.close();page=spare;await go(page,next);assert.equal(await ready(page),true);assert.equal(await readRtc(page),'owner-fixture');
 console.log('PASS RTC owner, nova aba, duplicada de convidado, reload, fechamento/reabertura e armazenamento não RTC preservado');
 const fallback=async()=>{const p=await context.newPage();await p.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined,configurable:true}));await go(p,next);assert.equal(await ready(p),false);assert.equal(await readRtc(p),null);return p};
 const f1=await fallback(),f2=await fallback();await writeRtc(f1,'fallback-1');await writeRtc(f2,'fallback-2');assert.equal(await readRtc(f1),'fallback-1');assert.equal(await readRtc(f2),'fallback-2');assert.equal(await readRtc(page),'owner-fixture');
 await f1.reload();await ready(f1);assert.equal(await readRtc(f1),null);await f1.close();await f2.close();
 console.log('PASS sem Web Locks: memória efêmera por aba, sem sobrescrever ou ler identidade persistida');
 // Rollback login8 continua compatível: banco de perfil não foi migrado.
 await context.close();context=null;phase='old';page=await open();await active(page,old);await fill(page,a,pass,false);await launched(page,a,100);assert.deepEqual(await records(page,a),saved);
 console.log('PASS rollback login8 lê o mesmo banco v1 e perfil intacto');
 console.log('BH_SESSION_QA PASS '+kind+' 17/17; shell/SW/IDB/WebCrypto reais, fixture local; sem Godot ou iPhone físico');
}
run().catch(e=>{console.error('BH_SESSION_QA FAIL '+kind,e.stack);process.exitCode=1}).finally(async()=>{try{if(context)await context.close()}finally{server.close();fs.rmSync(dir,{recursive:true,force:true})}});
