'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {chromium,webkit}=require('playwright');
const engine=process.argv[2];assert.ok(engine==='chromium'||engine==='webkit');
const browserType=engine==='chromium'?chromium:webkit;
const baseHtml=fs.readFileSync('dist/index.html','utf8'),baseProfile=fs.readFileSync('dist/perfil.js','utf8'),baseWorker=fs.readFileSync('dist/index.service.worker.js','utf8'),manifest=fs.readFileSync('dist/index.manifest.json','utf8');
const candidateProfile=fs.readFileSync('qa-atalho-browser/perfil.candidate.js','utf8'),candidateUpdate=fs.readFileSync('qa-atalho-browser/update.candidate.js','utf8');
const integratedDir=process.env.BH_INTEGRATED_DIR;
let integrated=null;
if(integratedDir){
 const html=fs.readFileSync(path.join(integratedDir,'dist/index.html'),'utf8'),p=fs.readFileSync(path.join(integratedDir,'dist/perfil.js'),'utf8'),sw=fs.readFileSync(path.join(integratedDir,'dist/index.service.worker.js'),'utf8');
 assert.equal(p,candidateProfile);
 assert.equal(/<script id="atualizar-atalho">([\s\S]*?)<\/script>/.exec(html)[1],candidateUpdate);
 const build=/<meta name="bh-build" content="([^"]+)"/.exec(html)[1],iface=/<meta name="bh-interface" content="([^"]+)"/.exec(html)[1],perfil=/<script src="(perfil[.]js[^"]*)"/.exec(html)[1];
 assert.ok(sw.includes(perfil)&&sw.includes(build));
 const js=/<script src="(index[.]js[^"]*)"/.exec(html)?.[1];assert.ok(js&&js.includes(build)&&sw.includes(js));
 assert.equal(fs.readFileSync(path.join(integratedDir,'dist/index.manifest.json'),'utf8'),manifest);
 const pin=JSON.parse(fs.readFileSync(path.join(integratedDir,'.github/bh-v4/baseline.json'),'utf8')),basePin=JSON.parse(fs.readFileSync('.github/bh-v4/baseline.json','utf8'));
 assert.equal(pin.pack,basePin.pack);assert.equal(pin.bytes,basePin.bytes);
 assert.deepEqual(Object.keys(pin.files).filter(k=>pin.files[k]!==basePin.files[k]).sort(),['index.html','index.service.worker.js','perfil.js']);
 for(const [name,data] of Object.entries({'index.html':html,'perfil.js':p,'index.service.worker.js':sw}))assert.equal(crypto.createHash('sha256').update(data).digest('hex'),pin.files[name]);
 integrated={build,iface,perfil,sw};console.log('PASS integração exata: três hashes shell, nove pins iguais, PCK/motor/manifest intactos');
}
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
assert.equal(sha(baseProfile),'e50515c025a0c1b849808d9ab33b0aad9223cf55d39b9f18f5842ba69bca88e2');
assert.equal(sha(candidateProfile),'c37985e809bbc2b4f40358d55c2990385d9d2e599e8ef8ad4373a48afa970a4e');
const baseUpdate=/<script id="atualizar-atalho">([\s\S]*?)<\/script>/.exec(baseHtml)[1];
assert.equal(sha(baseUpdate),process.env.BH_BASE_UPDATE_SHA);
const baseBuild=/<meta name="bh-build" content="([^"]+)"/.exec(baseHtml)[1],baseInterface=/<meta name="bh-interface" content="([^"]+)"/.exec(baseHtml)[1];
const oldPerfil=/<script src="(perfil[.]js[^"]*)"/.exec(baseHtml)[1],newPerfil='perfil.js?v=login8&bh-profile='+sha(candidateProfile).slice(0,16);
const pack=/"mainPack"\s*:\s*"([^"]+\.pck)"/.exec(baseHtml)[1];
assert.equal(JSON.parse(manifest).start_url,'./index.html');assert.equal(JSON.parse(manifest).scope,'./');
const profileName='qa-browser-fixture',password='Synthetic-Only-QA-83',id='bh:perfil:'+profileName,cpId='bh:retomar:3:p:'+profileName;
const checkpoints=JSON.stringify({owner:'p:'+profileName,time:Date.now(),data:'synthetic checkpoint; no account data'});
const variants={
 old:{build:baseBuild,iface:baseInterface,perfil:oldPerfil,update:baseUpdate},
 candidate:{build:integrated?.build||'qa-shell-candidate',iface:integrated?.iface||'qa-candidate',perfil:integrated?.perfil||newPerfil,update:candidateUpdate},
 future:{build:'qa-shell-future',iface:'qa-future',perfil:newPerfil,update:candidateUpdate},
 next:{build:'qa-shell-next',iface:'qa-next',perfil:newPerfil,update:candidateUpdate}
};
let phase='old',requests=[];
function worker(v){
 if(v===variants.old)return baseWorker;
 if(v===variants.candidate&&integrated)return integrated.sw;
 let w=baseWorker.replace(/const CACHE_VERSION = '[^']+';/,"const CACHE_VERSION = 'bh-qa-browser-"+v.build+"';");
 w=w.replace(oldPerfil,newPerfil);
 assert.ok(w.includes(newPerfil));return w;
}
function html(v){
 return '<!doctype html><html><head><meta charset="utf-8"><meta name="bh-build" content="'+v.build+'"><meta name="bh-interface" content="'+v.iface+'"><link rel="manifest" href="index.manifest.json"></head><body><div id="entrada"><form id="perfil"><input name="nome" required autocomplete="username"><input name="senha" type="password" required autocomplete="current-password"><datalist id="perfis-salvos"></datalist><button id="conferir-senha" type="button">Mostrar senha</button><span id="msg" role="status"></span><button name="acessar">Entrar</button><button name="troca" type="button">Criar perfil</button><button name="visita" type="button">Jogar como convidado</button></form></div><button id="nova-versao" hidden>Atualizar jogo</button><script>window.__starts=0;window.jogarBH=function(){const GODOT_CONFIG = '+JSON.stringify({mainPack:pack})+';window.__starts++;document.body.classList.add("em-jogo");};</script><script id="atualizar-atalho">'+v.update+'</script><script src="'+v.perfil+'"></script></body></html>';
}
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');const v=variants[phase];requests.push({phase,path:u.pathname,rev:u.searchParams.has('rev'),navigate:req.headers['sec-fetch-mode']==='navigate'});
 const headers={'Cache-Control':'no-store','Cross-Origin-Embedder-Policy':'require-corp','Cross-Origin-Opener-Policy':'same-origin'};
 let body='',type='text/plain';
 if(u.pathname==='/bh/'||u.pathname==='/bh/index.html'){body=html(v);type='text/html; charset=utf-8'}
 else if(u.pathname==='/bh/index.service.worker.js'){body=worker(v);type='application/javascript'}
 else if(u.pathname==='/bh/perfil.js'){body=u.searchParams.get('v')==='login8'?candidateProfile:baseProfile;type='application/javascript'}
 else if(u.pathname==='/bh/index.manifest.json'){body=manifest;type='application/manifest+json'}
 else if(u.pathname.startsWith('/bh/')){body='fixture-only resource, no actual game assets';type=u.pathname.endsWith('.js')?'application/javascript':'text/plain'}
 else{res.writeHead(404);res.end();return}
 res.writeHead(200,{...headers,'Content-Type':type});res.end(body);
});
const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'bh-pwa-browser-qa-'));
let context=null;
async function readRecords(page){
 return page.evaluate(async ({id,cpId})=>{
  const db=await new Promise((resolve,reject)=>{const req=indexedDB.open('bh-perfis-v1',1);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onupgradeneeded=()=>req.result.createObjectStore('perfis')});
  try{
   const backup=await new Promise((resolve,reject)=>{const t=db.transaction('perfis','readonly'),r=t.objectStore('perfis').get(id);r.onsuccess=()=>resolve(r.result??null);r.onerror=()=>reject(r.error)});
   return {local:localStorage.getItem(id),backup,cp:localStorage.getItem(cpId)};
  }finally{db.close()}
 },{id,cpId});
}
async function waitRecords(page,predicate,label,ms=10000){
 let deadline=Date.now()+ms;
 do{let r=await readRecords(page);if(predicate(r))return r;await new Promise(r=>setTimeout(r,100))}while(Date.now()<deadline);
 throw new Error('timeout '+label);
}
async function clickLogin(page,pass){
 await page.locator('input[name=nome]').fill(profileName);
 await page.locator('input[name=senha]').fill(pass);
 await page.locator('button[name=acessar]').click()
}
async function open(){
 context=await browserType.launchPersistentContext(dataDir,{headless:true,serviceWorkers:'allow',...(engine==='chromium'?{args:['--no-sandbox']}:{})});
 const page=context.pages()[0]||await context.newPage();
 page.on('pageerror',e=>console.error('PAGE ERROR',e.name,e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/bh/index.html');
 return page;
}
async function active(page,build){
 const ver=Object.values(variants).find(v=>v.build===build);assert.ok(ver);
 const expected=/const CACHE_VERSION = '([^']+)'/.exec(worker(ver))[1];
 await page.waitForFunction(async expected=>!!navigator.serviceWorker?.controller&&(await caches.keys()).filter(k=>k.startsWith('BH — A Última No-sw-cache-')).length===1&&(await caches.keys()).includes('BH — A Última No-sw-cache-'+expected),expected,{timeout:30000});
 assert.equal(await page.locator('meta[name=bh-build]').getAttribute('content'),build);
 const scope=await page.evaluate(async()=>{const r=await navigator.serviceWorker.ready;return r.scope});
 assert.ok(scope.endsWith('/bh/'));
}
async function run(){
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let page=await open();
 await active(page,baseBuild);
 await page.locator('button[name=troca]').click();
 await clickLogin(page,password);await page.waitForFunction(()=>window.__starts===1);
 assert.equal(await page.evaluate(()=>window.bhPerfil),'p:'+profileName);
 const first=await waitRecords(page,r=>!!r.local&&r.local===r.backup,'signup');
 await page.evaluate(c=>{window.bhSalvar(83);localStorage.setItem(c.cpId,c.checkpoints)},{cpId,checkpoints});
 const before=await waitRecords(page,r=>!!r.local&&r.local===r.backup&&r.local!==first.local&&r.cp===checkpoints,'save');
 assert.equal(await page.evaluate(()=>window.bhXP),83);
 console.log('PASS perfil sintético salvo com WebCrypto e IndexedDB real; SW ativo e escopo permanente');
 await context.close();context=null;
 // A instalação do worker e os registros persistem na mesma pasta do navegador;
 // a origem e a URL permanente não mudam durante a troca de shell.
 phase='candidate';page=await open();await active(page,variants.candidate.build);
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('#perfis-salvos option')).some(x=>x.value==='qa-browser-fixture'));
 assert.deepEqual(await readRecords(page),before);
 console.log('PASS retorno ao mesmo endereço/perfil persistente após troca de shell, sem apagar dados ou instalar outro atalho');
 // Login com senha incorreta não dá acesso e não grava nenhum registro.
 await clickLogin(page,password+'-wrong');
 await page.waitForFunction(()=>document.querySelector('#msg')?.textContent.includes('segunda verificação'),{},{timeout:20000});
 assert.equal(await page.evaluate(()=>window.__starts),0);assert.deepEqual(await readRecords(page),before);
 console.log('PASS senha incorreta reprovada na UI real, zero alterações persistentes');
 // Falha transitória de WebCrypto injetada apenas no contexto de teste,
 // segunda verificação usa o WebCrypto real com a senha original.
 await page.evaluate(()=>{let fault=1,real=crypto.subtle.decrypt.bind(crypto.subtle);crypto.subtle.decrypt=(...args)=>fault-- > 0?Promise.reject(new DOMException('fixture transient failure','OperationError')):real(...args)});
 await clickLogin(page,password);await page.waitForFunction(()=>window.__starts===1,{},{timeout:20000});
 assert.equal(await page.evaluate(()=>window.bhXP),83);assert.deepEqual(await readRecords(page),before);
 console.log('PASS segunda autenticação real recupera a falha transitória injetada; XP 83 e checkpoint intactos');
 // Reinicia a página normal, sem criar novo perfil. Teste somente sintético:
 // a cópia IndexedDB continua válida, a cópia local não existe; a primeira
 // abertura do IDB falha e a segunda lê a cópia original pelo ID exato.
 await page.goto('http://127.0.0.1:'+server.address().port+'/bh/index.html');await active(page,variants.candidate.build);
 await page.waitForFunction(()=>document.querySelectorAll('#perfis-salvos option').length>0);
 await page.evaluate(id=>{localStorage.removeItem(id);let fault=1,real=indexedDB.open.bind(indexedDB);indexedDB.open=(...args)=>{if(fault-- > 0)throw new DOMException('fixture transient IDB failure','InvalidStateError');return real(...args)}},id);
 await clickLogin(page,password);await page.waitForFunction(()=>window.__starts===1,{},{timeout:20000});
 assert.equal(await page.evaluate(()=>window.bhXP),83);
 await waitRecords(page,r=>r.local===before.local&&r.backup===before.backup&&r.cp===before.cp,'IDB repair');
 console.log('PASS IndexedDB real após falha transitória injetada e réplica local ausente; restaura cópia autenticada');
 // Novo shell servido enquanto usuário digita na tela existente. Simula
 // tentativa de atualização recente, condição que escondia o botão antes.
 await page.goto('http://127.0.0.1:'+server.address().port+'/bh/index.html');await active(page,variants.candidate.build);
 await page.locator('input[name=nome]').fill(profileName);
 await page.locator('input[name=senha]').fill(password);
 const future=variants.future,marker='bh:atualizacao:'+pack+future.iface+future.perfil+future.build;
 await page.evaluate(marker=>sessionStorage.setItem(marker,String(Date.now())),marker);
 phase='future';await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await page.locator('#nova-versao').waitFor({state:'visible',timeout:20000});
 assert.equal(await page.locator('meta[name=bh-build]').getAttribute('content'),variants.candidate.build);
 assert.equal(await page.locator('input[name=senha]').inputValue(),password);
 assert.deepEqual(await readRecords(page),before);
 await page.locator('#nova-versao').click();
 await page.waitForFunction(b=>document.querySelector('meta[name=bh-build]')?.content===b,future.build,{timeout:20000});
 assert.ok(requests.some(r=>r.phase==='future'&&r.path==='/bh/index.html'&&r.rev));
 await page.waitForURL(u=>u.pathname==='/bh/'&&!u.search);
 await active(page,future.build);
 assert.deepEqual(await readRecords(page),before);
 console.log('PASS versão nova, tentativa recente, botão mostrado; navega com rev transitório e retorna ao endereço único sem perder dados');
 // Verifica atualização automática de outro build com login vazio, sem
 // necessidade de novo atalho nem apagar caches/perfil.
 await page.waitForFunction(()=>!document.querySelector('[name=senha]').value);
 phase='next';await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await page.waitForFunction(b=>document.querySelector('meta[name=bh-build]')?.content===b,variants.next.build,{timeout:20000});
 assert.ok(requests.some(r=>r.phase==='next'&&r.path==='/bh/index.html'&&r.rev));
 await page.waitForURL(u=>u.pathname==='/bh/'&&!u.search);await active(page,variants.next.build);
 assert.deepEqual(await readRecords(page),before);
 await clickLogin(page,password);await page.waitForFunction(()=>window.__starts===1,{},{timeout:20000});
 assert.equal(await page.evaluate(()=>window.bhXP),83);
 console.log('PASS atualização automática futura e login real, perfil/XP/checkpoint permanecem');
 console.log('BH_BROWSER_QA PASS '+engine+' 7/7; SW/IDB/WebCrypto reais; shell fixture; sem Godot e sem iPhone físico');
}
run().catch(e=>{console.error('BH_BROWSER_QA FAIL '+engine,e.stack);process.exitCode=1}).finally(async()=>{try{if(context)await context.close()}finally{server.close();fs.rmSync(dataDir,{recursive:true,force:true})}});
