'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const kind=process.argv[2];assert.ok(['chromium','webkit'].includes(kind));const bt=kind==='chromium'?chromium:webkit;
const ROOT=process.cwd(), QA=path.join(ROOT,'.github/bh-v4/profile-fixtures');
const read=(p)=>fs.readFileSync(path.join(ROOT,p),'utf8'), sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const old=fs.readFileSync(path.join(QA,'perfil-pre-enrollment.js'),'utf8'), legacy=fs.readFileSync(path.join(QA,'perfil-legacy.js'),'utf8'), prevSw=fs.readFileSync(path.join(QA,'worker-prior.js'),'utf8');
const profile=read('dist/perfil.js'), full=read('dist/index.html'), nextSw=read('dist/index.service.worker.js');
// Aviso extenso removido: rejeite a frase e variantes antigas no shell efetivo.
const LOGIN_FAILURE='Não foi possível entrar. Confira sua senha.';
const oldWarning=/perfil\s+(?:encontrado|localizado)|segunda\s+verifica(?:ção|cao)|não\s+(?:abriu|foi possível abrir)\s+as\s+cópias\s+locais|digite\s+a\s+senha\s+original\s+manualmente/iu;
for(const actual of [profile,full,nextSw])assert.doesNotMatch(actual,oldWarning);
assert.ok(profile.includes(LOGIN_FAILURE));
const deployment=read('.github/workflows/pages.yml');assert.match(deployment,/\n  profile_regression:\s*\n    uses: \.\/\.github\/workflows\/qa-login-regression\.yml/);assert.match(deployment,/\n  deploy:\s*\n    needs: profile_regression/);
const pin=JSON.parse(read('.github/bh-v4/baseline.json')), form=/<form id="perfil"[\s\S]*?<\/form>/.exec(full)?.[0];assert.ok(form);
const nextRef=/<script src="(perfil\.js\?[^"]+)"><\/script>/.exec(full)?.[1];assert.ok(nextRef);
assert.ok(nextRef.includes('bh-profile='+sha(profile).slice(0,16)));assert.ok(nextSw.includes('"'+nextRef+'"'));
assert.equal(sha(profile),pin.files['perfil.js']);assert.equal(sha(full),pin.files['index.html']);assert.equal(sha(nextSw),pin.files['index.service.worker.js']);
assert.equal((full.match(/<script[^>]*src=["']perfil\.js/g)||[]).length,1);
const oldRef='perfil.js?v=login11&bh-profile=e75ec788f70b1b39';
assert.equal(sha(old),'e75ec788f70b1b397da8c382cd6557e8c6f90ef9de01b45976f9162dedfe7f06');
assert.ok(prevSw.includes('"'+oldRef+'"'));
assert.equal(sha(legacy),'2867228dccb72bd9cbbebde912308dfdd0bb03700e3ed6c0a166df1ca174b19a');
assert.equal(sha(prevSw),'6f8cf221551f2734f300a83cacf60e2d62b70c918cb7dfd3b56ba3ad127c6189');
let variant='prior',checks=0,errors=[];
const cp=JSON.stringify({owner:'p:qa_old',sentinel:'synthetic-checkpoint-preserved'}), pass='Synthetic QA — e\u0301  ', pass2='Different syntheticQA !';
const codeFor=(ref)=>ref==='legacy-profile.js'?legacy:ref===oldRef?old:ref===nextRef?profile:null;
function pageHtml(ref,{race=false,sw=false,autofill=false}={}){const r=race?'<script>document.querySelector("[name=nome]").dispatchEvent(new Event("pointerdown"))</script>':'';const silent=autofill?'<script>document.querySelector("[name=nome]").value="QA_Duplicate";document.querySelector("#senha").value='+JSON.stringify(pass)+';</script>':'';const reg=sw?'<script>window.qaRegistration=navigator.serviceWorker.register("index.service.worker.js",{updateViaCache:"none"});</script>':'';return '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body><section id="entrada">'+form+'</section><script>window.__starts=0;window.jogarBH=()=>{window.__starts++}</script><script src="'+ref+'"></script>'+r+silent+reg+'</body></html>'}
function good(label,v){assert.ok(v,label);checks++;console.log('PASS',kind,label)}
function packName(sw){return /const CACHE_VERSION = '([^']+)'/.exec(sw)[1]}
const scope='/bh-a-ultima-noite-v22-site/';
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(!u.pathname.startsWith(scope)){res.writeHead(404);return res.end()};const leaf=u.pathname.slice(scope.length)+u.search;
 let body='',ct='text/plain';
 if(u.pathname===scope||u.pathname===scope+'index.html'){ct='text/html';body=pageHtml(variant==='legacy'?'legacy-profile.js':variant==='prior'?oldRef:nextRef,{race:u.searchParams.get('race')==='1',sw:variant!=='legacy',autofill:u.searchParams.get('autofill')==='1'});}
 else if(codeFor(leaf)!==null){ct='application/javascript';body=codeFor(leaf)}
 else if(u.pathname===scope+'index.service.worker.js'){ct='application/javascript';body=variant==='prior'?prevSw:nextSw}
 else if(u.pathname===scope+'index.offline.html'){ct='text/html';body='OFFLINE TEST FIXTURE'}
 else{body='SYNTHETIC_NON_PROFILE_ASSET'}
 res.writeHead(200,{'Content-Type':ct,'Cache-Control':'no-store'});res.end(body);
});
async function open(dir){const c=await bt.launchPersistentContext(dir,{headless:true,viewport:{width:390,height:844},...(kind==='chromium'?{args:['--no-sandbox']}:{})});const p=c.pages()[0]||await c.newPage();p.on('dialog',d=>d.accept());p.on('pageerror',e=>errors.push(e.name));return {c,p}}
async function waitStart(p){await p.waitForFunction(()=>window.__starts===1,null,{timeout:40000})}
async function create(p,n,pwd,remember){await p.locator('[name=troca]').click();await p.locator('[name=nome]').fill(n);await p.locator('#senha').fill(pwd);if(remember)await p.locator('#sessao-lembrar').check();await p.locator('[name=acessar]').click();await waitStart(p)}
async function enter(p,n,pwd){await p.locator('[name=nome]').fill(n);await p.locator('#senha').fill(pwd);await p.locator('[name=acessar]').click()}
async function login(p,n,pwd){await enter(p,n,pwd);await waitStart(p)}
async function resume(p){await p.locator('#sessao-continuar').waitFor({state:'visible',timeout:20000});await p.locator('#sessao-continuar').click();await waitStart(p)}
async function grab(p,id){return p.evaluate(async name=>{const raw=localStorage.getItem(name);const db=await new Promise((ok,err)=>{const r=indexedDB.open('bh-perfis-v1',1);r.onsuccess=()=>ok(r.result);r.onerror=()=>err(r.error)});try{return {raw,backup:await new Promise((ok,err)=>{const r=db.transaction('perfis','readonly').objectStore('perfis').get(name);r.onsuccess=()=>ok(r.result??null);r.onerror=()=>err(r.error)})}}finally{db.close()}},id)}
async function saved(p,id,expected){await p.waitForFunction(async ([key,want])=>{const raw=localStorage.getItem(key);if(!raw)return false;const r=JSON.parse(raw);return Array.isArray(r.dados)&&r.dados.length>16&&window.bhXP===want},[id,expected]);await p.waitForTimeout(700)}
async function waitWorker(p,name){await p.evaluate(async()=>{await navigator.serviceWorker.ready;const r=await window.qaRegistration;await r.update()});await p.waitForFunction(n=>caches.keys().then(x=>x.some(k=>k.endsWith(n))),name,{timeout:30000});await p.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:30000})}
const temp=()=>fs.mkdtempSync(path.join(os.tmpdir(),'bh-prof-contract-'+kind+'-'));
(async()=>{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const base='http://127.0.0.1:'+server.address().port+scope;
 // Historical deployed profile without revision or remembered session.
 let {c,p}=await open(temp());try{
  variant='legacy';await p.goto(base);await create(p,'QA_old',pass,false);await p.evaluate(s=>{window.bhSalvar(77);localStorage.setItem('bh:retomar:3:p:qa_old',s)},cp);await saved(p,'bh:perfil:qa_old',77);
  const legacyRaw=await grab(p,'bh:perfil:qa_old');good('legacy reais duas copias, sem rev',!!legacyRaw.raw&&!!legacyRaw.backup&&!Object.hasOwn(JSON.parse(legacyRaw.raw),'rev'));
  variant='candidate';await p.goto(base+'?upgrade=legacy');await login(p,'QA_old',pass);
  good('legacy autenticado, XP e retomada preserved',await p.evaluate(s=>window.bhPerfilAutenticado==='p:qa_old'&&window.bhXP===77&&localStorage.getItem('bh:retomar:3:p:qa_old')===s,cp));
  await p.goto(base+'?upgrade=bad');const oldBytes=await grab(p,'bh:perfil:qa_old');await enter(p,'QA_old',pass.trim());await p.locator('#msg').filter({hasText:LOGIN_FAILURE}).waitFor({timeout:40000});
  good('aviso curto exato, sem mensagem antiga',await p.locator('#msg').textContent()===LOGIN_FAILURE);
  good('senha diferente (trim) rejeitada, sem autorização',await p.evaluate(()=>window.__starts===0&&window.bhPerfilAutenticado===null));
  good('rejeição mantém as duas cópias byte iguais',JSON.stringify(await grab(p,'bh:perfil:qa_old'))===JSON.stringify(oldBytes));
  // Real read-only diagnosis using explicit route, no leaking values.
  await p.goto(base+'#diagnostico-perfil');await p.locator('[name=nome]').fill('QA_old');await p.locator('#senha').fill(pass);
  const diagBefore=await grab(p,'bh:perfil:qa_old');await p.locator('#diagnostico-copias').click();await p.locator('#diagnostico-resultado').filter({hasText:'Senha não testada'}).waitFor();
  await p.locator('#diagnostico-senha').click();await p.locator('#diagnostico-resultado').filter({hasText:'Conteúdos atuais distintos autenticados:'}).waitFor({timeout:30000});
  let t=await p.locator('#diagnostico-resultado').textContent();good('diagnostico somente contagens, nenhum segredo ou ID',t.includes('autenticados: 1')&&!t.includes(pass)&&!t.includes('QA_old')&&!t.includes('bh:perfil:')&&!t.includes(diagBefore.raw));
  good('diagnostico não grava nenhuma cópia',JSON.stringify(await grab(p,'bh:perfil:qa_old'))===JSON.stringify(diagBefore));
 }finally{await c.close()}
 // Corromper somente uma conta sintética em contexto isolado para provar falha segura.
 ({c,p}=await open(temp()));try{
  variant='candidate';await p.goto(base);await create(p,'QA_Broken',pass,false);await p.goto(base+'?broken');
  const id='bh:perfil:qa_broken';await p.evaluate(async id=>{const raw=JSON.parse(localStorage.getItem(id));raw.dados[0]^=1;const damaged=JSON.stringify(raw);localStorage.setItem(id,damaged);const db=await new Promise((ok,err)=>{const r=indexedDB.open('bh-perfis-v1',1);r.onsuccess=()=>ok(r.result);r.onerror=()=>err(r.error)});try{await new Promise((ok,err)=>{const tx=db.transaction('perfis','readwrite');tx.objectStore('perfis').put(damaged,id);tx.oncomplete=ok;tx.onerror=()=>err(tx.error)})}finally{db.close()}},id);
  const broken=await grab(p,id);await enter(p,'QA_Broken',pass);await p.locator('#msg').filter({hasText:LOGIN_FAILURE}).waitFor({timeout:40000});
  good('duas cópias ilegíveis: aviso curto, sem autenticação',await p.locator('#msg').textContent()===LOGIN_FAILURE&&await p.evaluate(()=>window.__starts===0&&window.bhPerfilAutenticado===null));
  good('duas cópias ilegíveis: bytes originais preservados',JSON.stringify(await grab(p,id))===JSON.stringify(broken));
 }finally{await c.close()}
 // Cadastro duplicado: não escreva perfil, não limpe senha, não entre sem clique.
 ({c,p}=await open(temp()));try{
  variant='candidate';await p.goto(base);await create(p,'QA_Duplicate',pass,false);await p.evaluate(()=>window.bhSalvar(64));await saved(p,'bh:perfil:qa_duplicate',64);
  const id='bh:perfil:qa_duplicate';await p.goto(base+'?duplicate');await p.locator('#msg').waitFor({state:'attached'});good('entrada normal sem aviso automático',await p.locator('#msg').textContent()==='');
  const untouched=await grab(p,id);
  // Prolongue apenas a espera no fixture; depois execute o abrir real.
  await p.locator('[name=troca]').click();await p.locator('[name=nome]').fill('QA_Duplicate');await p.locator('#senha').fill(pass);
  await p.evaluate(()=>{const real=window.abrir;window.abrir=async(...args)=>{await new Promise(ok=>{window.__qaRelease=ok});try{return await real(...args)}finally{window.abrir=real;setTimeout(()=>{window.__qaSettled=true},0)}}});
  await p.locator('[name=acessar]').click();await p.waitForFunction(()=>typeof window.__qaRelease==='function');
  await p.locator('[name=nome]').fill('QA_Changed');await p.locator('#senha').fill('ChangedSynthetic-NotSubmitted!');await p.evaluate(()=>window.__qaRelease());await p.waitForFunction(()=>window.__qaSettled===true);
  good('resultado assíncrono obsoleto não troca modo nem limpa campos',await p.locator('[name=acessar]').textContent()==='Cadastrar e jogar'&&await p.locator('[name=nome]').inputValue()==='QA_Changed'&&await p.locator('#senha').inputValue()==='ChangedSynthetic-NotSubmitted!'&&await p.locator('#msg').textContent()==='');
  good('resultado obsoleto não libera partida, cria perfil ou altera cópias',await p.evaluate(()=>window.__starts===0&&window.bhPerfilAutenticado===null&&!localStorage.getItem('bh:perfil:qa_changed')&&!localStorage.getItem('bh:sessao-autorizada:v1'))&&JSON.stringify(await grab(p,id))===JSON.stringify(untouched)&&JSON.stringify(await grab(p,'bh:perfil:qa_changed'))===JSON.stringify({raw:null,backup:null}));
  await p.locator('[name=troca]').click();
  async function duplicate(typed){
   await p.locator('[name=troca]').click();await p.locator('[name=nome]').fill('QA_Duplicate');await p.locator('#senha').fill(typed);await p.locator('[name=acessar]').click();
   await p.locator('[name=acessar]').filter({hasText:'Entrar'}).waitFor({timeout:40000});
   good('cadastro duplicado volta a Entrar sem aviso e mantém senha mascarada',await p.locator('#msg').textContent()===''&&await p.locator('#senha').inputValue()===typed&&await p.locator('#senha').getAttribute('type')==='password'&&await p.locator('#senha').getAttribute('autocomplete')==='current-password');
   good('cadastro duplicado não autentica nem grava dados',await p.evaluate(()=>window.__starts===0&&window.bhPerfilAutenticado===null)&&JSON.stringify(await grab(p,id))===JSON.stringify(untouched));
  }
  await duplicate('Wrong-Synthetic-Duplicate!');await p.locator('[name=acessar]').click();await p.locator('#msg').filter({hasText:LOGIN_FAILURE}).waitFor({timeout:40000});good('senha errada em Entrar continua falhando, sem sobrescrever',await p.evaluate(()=>window.__starts===0&&window.bhPerfilAutenticado===null)&&JSON.stringify(await grab(p,id))===JSON.stringify(untouched));
  await duplicate(pass);await p.locator('#sessao-lembrar').check();await p.locator('[name=acessar]').click();await waitStart(p);good('senha original mantida autentica só por Entrar explícito e XP64',await p.evaluate(()=>window.bhPerfilAutenticado==='p:qa_duplicate'&&window.bhXP===64));
  const grant2=await p.evaluate(()=>localStorage.getItem('bh:sessao-autorizada:v1'));good('sessão legitimamente criada após Entrar',/^[0-9a-f]{32}$/.test(grant2));
  await p.goto(base+'?autofill=1');await p.locator('#sessao-continuar').waitFor({state:'visible',timeout:30000});
  good('autofill silencioso mantém campo e senha, sem autenticar automaticamente',await p.locator('#senha').isVisible()&&await p.locator('#senha').inputValue()===pass&&await p.locator('#msg').textContent()===''&&await p.evaluate(()=>window.__starts===0&&window.bhPerfilAutenticado===null));
  await p.locator('#sessao-lembrar').check();await p.locator('[name=acessar]').click();await waitStart(p);good('autofill correto autentica por ação explícita com XP64',await p.evaluate(()=>window.bhPerfilAutenticado==='p:qa_duplicate'&&window.bhXP===64));
 }finally{await c.close()}
 // Previously published shell + real browser service worker upgrade + explicit remembered grant.
 const dir=temp();({c,p}=await open(dir));try{
  variant='prior';await p.goto(base);await create(p,'QA_Sess',pass2,true);await p.evaluate(()=>window.bhSalvar(42));await saved(p,'bh:perfil:qa_sess',42);await waitWorker(p,packName(prevSw));
  const grant=await p.evaluate(()=>localStorage.getItem('bh:sessao-autorizada:v1'));good('autorização anterior existe',/^[0-9a-f]{32}$/.test(grant));
  await p.goto(base+'?race=1&old-warning');await p.waitForTimeout(450);good('repro deterministico: versão anterior oculta sessão após toque',await p.locator('#sessao-continuar').isHidden());const priorBytes=await grab(p,'bh:perfil:qa_sess');await enter(p,'QA_Sess','InvalidSynthetic-Prior');await p.locator('#msg').filter({hasText:'A segunda verificação também não abriu as cópias locais'}).waitFor({timeout:40000});
  good('repro do aviso antigo em release fixada, sem alteração de dados',await p.evaluate(()=>window.__starts===0)&&JSON.stringify(await grab(p,'bh:perfil:qa_sess'))===JSON.stringify(priorBytes));
  variant='candidate';await p.goto(base+'?race=1&new');await p.locator('#sessao-continuar').waitFor({state:'visible',timeout:30000});
  good('candidata mantém opção de sessão depois de interação',await p.locator('#senha').isVisible());good('não entra sem toque explícito',await p.evaluate(()=>window.__starts===0&&window.bhPerfilAutenticado===null));
  await waitWorker(p,packName(nextSw));good('service worker real ativa cache novo',await p.evaluate(n=>caches.keys().then(x=>x.some(k=>k.endsWith(n))),packName(nextSw)));
  await p.locator('[name=nome]').fill('QA_Sess');await p.locator('#senha').fill('InvalidSynthetic-QA');const bad=await grab(p,'bh:perfil:qa_sess');await p.locator('[name=acessar]').click();
  await p.locator('#msg').filter({hasText:LOGIN_FAILURE}).waitFor({timeout:40000});
  good('aviso curto exato com sessão válida',await p.locator('#msg').textContent()===LOGIN_FAILURE);
  await p.locator('#sessao-continuar').waitFor({state:'visible',timeout:30000});good('senha errada não entra nem elimina sessão válida',await p.evaluate(g=>window.__starts===0&&window.bhPerfilAutenticado===null&&localStorage.getItem('bh:sessao-autorizada:v1')===g,grant));
  good('senha errada não sobrescreve perfil',JSON.stringify(await grab(p,'bh:perfil:qa_sess'))===JSON.stringify(bad));
  await resume(p);good('continuação EXPLÍCITA autentica chave e mantém XP42',await p.evaluate(()=>window.bhPerfilAutenticado==='p:qa_sess'&&window.bhXP===42));
  await c.close();({c,p}=await open(dir));await p.goto(base+'?reopen');await resume(p);good('sessão real persiste em novo processo do navegador',await p.evaluate(g=>window.bhXP===42&&localStorage.getItem('bh:sessao-autorizada:v1')===g,grant));
  await p.goto(base+'?logout');await p.locator('#sessao-sair').waitFor({state:'visible'});await p.locator('#sessao-sair').click();await p.locator('[name=nome]').waitFor({state:'visible'});
  good('revogação limpa grant, sem apagar perfil',await p.evaluate(()=>!localStorage.getItem('bh:sessao-autorizada:v1')&&!!localStorage.getItem('bh:perfil:qa_sess')));
  await p.goto(base+'?logout2');await p.waitForTimeout(400);good('sessão desligada não volta após atualização',await p.locator('#sessao-continuar').isHidden());await login(p,'QA_Sess',pass2);
  good('senha original ainda autenticada com XP42',await p.evaluate(()=>window.bhXP===42));
 }finally{await c.close()}
 // King exact official origin, isolated network routes and synthetic identity.
 ({c,p}=await open(temp()));try{
  const origin='https://lucaseuim.github.io', url=origin+scope, nonce='1'.repeat(64);await c.route('**/*',async route=>{let u=new URL(route.request().url());if(u.origin!==origin||!u.pathname.startsWith(scope))return route.abort();if(u.pathname===scope)return route.fulfill({status:200,contentType:'text/html',body:pageHtml(nextRef)});if(u.pathname===scope+'perfil.js')return route.fulfill({status:200,contentType:'application/javascript',body:profile});return route.abort()});
  await p.goto(url);await create(p,'Lucas',pass,false);
  await p.goto(url+'?qa=enroll#king-enroll='+nonce);await enter(p,'Lucas',pass);await p.locator('#king-enrollment').waitFor({timeout:30000});good('King não inicia jogo nem altera senha ou grant',await p.evaluate(()=>window.__starts===0&&window.bhPerfilAutenticado==='p:lucas'&&!localStorage.getItem('bh:sessao-autorizada:v1')&&document.querySelector('#senha').value===''));
  await p.getByRole('button',{name:'Gerar prova neste aparelho'}).click();const proof=p.getByRole('textbox',{name:'Prova pública para copiar'});await proof.waitFor({state:'visible',timeout:30000});
  const d=JSON.parse(await proof.inputValue()), spki=Buffer.from(d.publicKeySpki,'base64');
  good('King proof verifica externamente, sem campos privados',d.challenge===nonce&&Object.keys(d).sort().join(',')==='challenge,fingerprint,origin,profile,publicKeySpki,purpose,signature,version'&&crypto.verify('sha256',Buffer.from('BH-KING-ENROLL-v1\n'+d.origin+'\n'+d.profile+'\n'+d.challenge+'\n'+d.fingerprint),crypto.createPublicKey({key:spki,format:'der',type:'spki'}),Buffer.from(d.signature,'base64')));
 }finally{await c.close()}
 good('sem erros JS no fluxo de perfil',errors.length===0);console.log('BH_PROFILE_REGRESSION_PASS',kind,checks)
})().catch(e=>{console.error(e.name,e.message);process.exitCode=1}).finally(()=>server.close());
