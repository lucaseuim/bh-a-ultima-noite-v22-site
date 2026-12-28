'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),os=require('node:os'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const kind=process.argv[2];assert.ok(['chromium','webkit'].includes(kind));const browserType=kind==='chromium'?chromium:webkit;
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
function read(root){
 const f=n=>fs.readFileSync(path.join(root,'dist',n),'utf8');const html=f('index.html'),worker=f('index.service.worker.js'),profile=f('perfil.js'),manifest=f('index.manifest.json');
 const build=/<meta name="bh-build" content="([^"]+)"/.exec(html)[1],iface=/<meta name="bh-interface" content="([^"]+)"/.exec(html)[1],perfil=/<script src="(perfil[.]js[^"]*)"/.exec(html)[1],pack=/"mainPack"\s*:\s*"([^"]+\.pck)"/.exec(html)[1],canvas=/const testeGrafico.*\|\| "([^"]+)"/.exec(html)[1],update=/<script id="atualizar-atalho">([\s\S]*?)<\/script>/.exec(html)[1],cache=/const CACHE_VERSION = '([^']+)'/.exec(worker)[1];
 const pin=JSON.parse(fs.readFileSync(path.join(root,'.github/bh-v4/baseline.json'),'utf8'));for(let [name,data] of Object.entries({'index.html':html,'index.service.worker.js':worker,'perfil.js':profile,'index.manifest.json':manifest}))assert.equal(sha(data),pin.files[name]);
 return {html,worker,profile,manifest,build,iface,perfil,pack,canvas,update,cache,pin};
}
const v={old:read('old'),current:read('.'),repair:read('repair')};
for(let k of ['build','iface','perfil','pack','update','profile','manifest'])assert.equal(v.old[k],v.current[k],'PR17 keeps '+k);
assert.equal(v.old.canvas,'nitido');assert.equal(v.current.canvas,'auto');assert.notEqual(v.old.cache,v.current.cache);
assert.notEqual(v.current.build,v.repair.build);
assert.equal(v.repair.html.replaceAll(v.repair.build,v.current.build),v.current.html);
assert.equal(v.repair.worker.replaceAll(v.repair.build,v.current.build).replace("shell"+v.current.build+"';","shell"+v.current.build+"-canvas1';"),v.current.worker);
assert.equal(v.repair.canvas,'auto');assert.equal(v.repair.profile,v.current.profile);assert.equal(v.repair.manifest,v.current.manifest);
assert.equal(v.repair.pin.pack,v.current.pin.pack);assert.equal(v.repair.pin.bytes,v.current.pin.bytes);
assert.deepEqual(Object.keys(v.repair.pin.files).filter(k=>v.repair.pin.files[k]!==v.current.pin.files[k]).sort(),['index.html','index.service.worker.js']);
console.log('PASS hash: PR17 mudou canvas/cache, quatro marcadores iguais; reparo altera apenas marcador/URL/cache version e dois hashes; canvas auto, PCK/perfil/motor intactos');
const name='qa-canvas-browser',pass='Synthetic-Only-QA-83',id='bh:perfil:'+name,cpId='bh:retomar:3:p:'+name,cp=JSON.stringify({owner:'p:'+name,time:Date.now(),data:'synthetic only'});
const placeholder='fixture-only package cache; not real game assets';
let phase='old',hits=[];
function html(x){return '<!doctype html><html><head><meta charset="utf-8"><meta name="bh-build" content="'+x.build+'"><meta name="bh-interface" content="'+x.iface+'"><meta name="qa-canvas-fixture" content="'+x.canvas+'"><link rel="manifest" href="index.manifest.json"></head><body><div id="entrada"><form id="perfil"><input name="nome" required autocomplete="username"><input name="senha" required type="password" autocomplete="current-password"><datalist id="perfis-salvos"></datalist><button id="conferir-senha" type="button">Mostrar senha</button><span id="msg"></span><button name="acessar">Entrar</button><button name="troca" type="button">Criar perfil</button><button name="visita" type="button">Jogar como convidado</button></form></div><button id="nova-versao" hidden>Atualizar jogo</button><script>window.__starts=0;window.__controllerChanges=0;navigator.serviceWorker.addEventListener("controllerchange",()=>window.__controllerChanges++);window.jogarBH=function(){const GODOT_CONFIG='+JSON.stringify({mainPack:x.pack})+';window.__starts++;document.body.classList.add("em-jogo");};</script><script id="atualizar-atalho">'+x.update+'</script><script src="'+x.perfil+'"></script></body></html>'}
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1'),x=v[phase];
 hits.push({phase,path:u.pathname,rev:u.searchParams.has('rev'),mode:req.headers['sec-fetch-mode']});
 let body='',type='text/plain';
 if(['/bh/','/bh/index.html'].includes(u.pathname)){body=html(x);type='text/html; charset=utf-8'}
 else if(u.pathname==='/bh/index.service.worker.js'){body=x.worker;type='application/javascript'}
 else if(u.pathname==='/bh/perfil.js'){body=x.profile;type='application/javascript'}
 else if(u.pathname==='/bh/index.manifest.json'){body=x.manifest;type='application/manifest+json'}
 else if(u.pathname.startsWith('/bh/')){body=placeholder;type=u.pathname.endsWith('.js')?'application/javascript':'text/plain'}
 else{res.writeHead(404);res.end();return}
 res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','Cross-Origin-Embedder-Policy':'require-corp','Cross-Origin-Opener-Policy':'same-origin'});res.end(body);
});
let context=null,dir=fs.mkdtempSync(path.join(os.tmpdir(),'bh-canvas-qa-'));
async function records(page){
 return page.evaluate(async({id,cpId})=>{const db=await new Promise((ok,err)=>{const r=indexedDB.open('bh-perfis-v1',1);r.onsuccess=()=>ok(r.result);r.onerror=()=>err(r.error);r.onupgradeneeded=()=>r.result.createObjectStore('perfis')});try{const backup=await new Promise((ok,err)=>{const r=db.transaction('perfis','readonly').objectStore('perfis').get(id);r.onsuccess=()=>ok(r.result??null);r.onerror=()=>err(r.error)});return{local:localStorage.getItem(id),backup,cp:localStorage.getItem(cpId)}}finally{db.close()}},{id,cpId});
}
async function waitRecords(page,predicate){let end=Date.now()+10000;while(Date.now()<end){let x=await records(page);if(predicate(x))return x;await new Promise(r=>setTimeout(r,100))}throw Error('profile record timeout')}
async function active(page,x){await page.waitForFunction(async cache=>!!navigator.serviceWorker.controller&&(await caches.keys()).filter(k=>k.startsWith('BH — A Última No-sw-cache-')).length===1&&(await caches.keys()).includes('BH — A Última No-sw-cache-'+cache),x.cache,{timeout:30000})}
async function expectShell(page,x){assert.equal(await page.locator('meta[name=bh-build]').getAttribute('content'),x.build);assert.equal(await page.locator('meta[name=qa-canvas-fixture]').getAttribute('content'),x.canvas)}
async function waitPack(page,x){await page.waitForFunction(async({cache,pack,placeholder})=>{let c=await caches.open('BH — A Última No-sw-cache-'+cache),r=await c.match(new URL(pack,location.href).href);return !!r&&await r.text()===placeholder},{cache:x.cache,pack:x.pack,placeholder},{timeout:20000})}
async function login(page){await page.locator('input[name=nome]').fill(name);await page.locator('input[name=senha]').fill(pass);await page.locator('button[name=acessar]').click();await page.waitForFunction(()=>window.__starts===1)}
async function update(page){await page.evaluate(async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()})}
async function run(){
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/bh/index.html';
 context=await browserType.launchPersistentContext(dir,{headless:true,serviceWorkers:'allow',...(kind==='chromium'?{args:['--no-sandbox']}:{})});let page=context.pages()[0]||await context.newPage();
 await page.goto(url);await active(page,v.old);await expectShell(page,v.old);
 await page.locator('button[name=troca]').click();await login(page);
 const first=await waitRecords(page,r=>r.local&&r.local===r.backup);
 await page.evaluate(({cpId,cp})=>{window.bhSalvar(83);localStorage.setItem(cpId,cp)},{cpId,cp});
 const before=await waitRecords(page,r=>r.local&&r.local===r.backup&&r.local!==first.local&&r.cp===cp);
 await page.evaluate(async(pack)=>{let r=await fetch(pack);await r.text()},v.old.pack);await waitPack(page,v.old);
 await page.goto(url);await active(page,v.old);await expectShell(page,v.old);
 const changes=await page.evaluate(()=>window.__controllerChanges);
 phase='current';await update(page);await active(page,v.current);
 await page.waitForFunction(n=>window.__controllerChanges>n,changes,{timeout:30000});
 const hitsBefore=hits.filter(h=>h.phase==='current'&&h.path==='/bh/index.html').length;
 await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 // Allow asynchronous fresh index query to return and update logic to settle.
 await new Promise(r=>setTimeout(r,1200));
 assert.ok(hits.filter(h=>h.phase==='current'&&h.path==='/bh/index.html').length>=hitsBefore);
 assert.ok(hits.some(h=>h.phase==='current'&&h.path==='/bh/index.html'));
 await expectShell(page,v.old);assert.equal(await page.locator('#nova-versao').isVisible(),false);await waitPack(page,v.current);assert.deepEqual(await records(page),before);
 console.log('A/B reproduction: SW novo ativou/controllerchange; HTML novo disponível, quatro marcadores iguais; página antiga continua nitido e botão oculto. Cache fixture e perfil intactos.');
 await page.goto(url);await active(page,v.current);await expectShell(page,v.current);assert.deepEqual(await records(page),before);await waitPack(page,v.current);
 console.log('PASS reabrir a mesma URL sem reinstalar já carrega auto (não é falha permanente)');
 await page.locator('input[name=nome]').fill(name);await page.locator('input[name=senha]').fill(pass);
 const marker='bh:atualizacao:'+v.repair.pack+v.repair.iface+v.repair.perfil+v.repair.build;
 await page.evaluate(marker=>sessionStorage.setItem(marker,String(Date.now())),marker);
 phase='repair';await update(page);await active(page,v.repair);
 await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await page.locator('#nova-versao').waitFor({state:'visible',timeout:20000});
 await expectShell(page,v.current);assert.equal(await page.locator('input[name=senha]').inputValue(),pass);
 await page.locator('#nova-versao').click();await page.waitForFunction(b=>document.querySelector('meta[name=bh-build]')?.content===b,v.repair.build,{timeout:20000});
 await active(page,v.repair);await expectShell(page,v.repair);await page.waitForURL(u=>u.pathname==='/bh/'&&!u.search);
 assert.ok(hits.some(h=>h.phase==='repair'&&h.rev));assert.deepEqual(await records(page),before);await waitPack(page,v.repair);
 assert.equal(await page.evaluate(()=>navigator.serviceWorker.ready.then(r=>r.scope.endsWith('/bh/'))),true);
 console.log('PASS correção: controllerchange detecta marcador novo, opção manual preserva digitação e retorna à URL única; cache fixture e perfil preservados');
 await login(page);assert.equal(await page.evaluate(()=>window.bhXP),83);assert.deepEqual(await records(page),before);
 console.log('PASS login após troca: XP 83, duas réplicas e checkpoint sintético intactos');
 // Novo contexto de página: sem marcador de tentativa anterior, atualiza
 // automaticamente. Reutiliza o mesmo armazenamento persistente.
 phase='current';let auto=await context.newPage();await auto.goto(url);await active(auto,v.current);await expectShell(auto,v.current);await auto.waitForFunction(()=>!document.querySelector('[name=senha]').value);
 phase='repair';await update(auto);await auto.evaluate(()=>window.dispatchEvent(new Event('online')));
 await auto.waitForFunction(b=>document.querySelector('meta[name=bh-build]')?.content===b,v.repair.build,{timeout:20000});
 await active(auto,v.repair);await expectShell(auto,v.repair);assert.deepEqual(await records(auto),before);await waitPack(auto,v.repair);
 console.log('PASS atualização automática sem tentativa recente, no mesmo perfil/escopo');
 console.log('BH_CANVAS_MARKER_QA PASS '+kind+' 5/5; SW/IDB reais, shell fixture, sem Godot/iPhone físico');
}
run().catch(e=>{console.error('BH_CANVAS_MARKER_QA FAIL '+kind,e.stack);process.exitCode=1}).finally(async()=>{try{if(context)await context.close()}finally{server.close();fs.rmSync(dir,{recursive:true,force:true})}});
