'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');const kind=process.argv[2],browserType=kind==='chromium'?chromium:webkit;
const ORIGIN='https://lucaseuim.github.io',BASE=ORIGIN+'/bh-a-ultima-noite-v22-site/',FORM=/<form id="perfil"[\s\S]*?<\/form>/.exec(fs.readFileSync('dist/index.html','utf8'))[0];
const old=fs.readFileSync('dist/perfil.js','utf8'),next=fs.readFileSync('qa/king-enroll/perfil.candidate.js','utf8'),sha=s=>crypto.createHash('sha256').update(s).digest('hex');
assert.equal(sha(old),'67fc179b5b19a5e0e19826bc948e849510767a9a3fca89131f1bfdec743fb6b1');assert.equal(sha(next),'e75ec788f70b1b397da8c382cd6557e8c6f90ef9de01b45976f9162dedfe7f06');
const TEST_PASS='Synthetic-King-QA-only-20261229';const A='a'.repeat(64),B='b'.repeat(64),CP=JSON.stringify({owner:'p:lucas',data:'synthetic-save-preserved',time:Date.now()});let count=0,variant='old',errors=[];
const html=()=>'<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><section id="entrada">'+FORM+'</section><script>window.__starts=0;window.jogarBH=()=>{window.__starts++}</script><script src="perfil.js"></script></body></html>';
async function open(dir){
 const c=await browserType.launchPersistentContext(dir,{headless:true,viewport:{width:390,height:844},...(kind==='chromium'?{args:['--no-sandbox']}:{})});
 await c.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin!==ORIGIN||!u.pathname.startsWith('/bh-a-ultima-noite-v22-site/'))return r.abort();
  if(u.pathname.endsWith('perfil.js'))return r.fulfill({status:200,contentType:'application/javascript',body:variant==='old'?old:next});
  if(u.pathname===new URL(BASE).pathname||u.pathname===new URL(BASE+'index.html').pathname)return r.fulfill({status:200,contentType:'text/html',body:html()});
  return r.abort()});
 const p=c.pages()[0]||await c.newPage();p.on('dialog',d=>d.accept());p.on('pageerror',e=>{errors.push(e.message);console.error('PAGE ERROR',e.message)});return {c,p}
}
function ok(label,v){assert.ok(v,label);count++;console.log('PASS',kind,label)}
async function playStarted(p){await p.waitForFunction(()=>window.__starts===1,null,{timeout:30000});}
async function create(p,n,remember){await p.locator('button[name=troca]').click();await p.locator('input[name=nome]').fill(n);await p.locator('#senha').fill(TEST_PASS);if(remember)await p.locator('#sessao-lembrar').check();await p.locator('button[name=acessar]').click();await playStarted(p)}
async function enterExisting(p){await p.locator('#sessao-continuar').waitFor({state:'visible',timeout:20000});await p.locator('#sessao-continuar').click()}
async function proof(p,nonce){await p.locator('#king-enrollment').waitFor({timeout:30000});ok('enrollment not launching game',await p.evaluate(()=>window.__starts===0));ok('password cleared & no new profile UI',await p.evaluate(()=>document.querySelector('#senha').value===''&&document.querySelector('[name=troca]').hidden));await p.getByRole('button',{name:'Gerar prova neste aparelho'}).click();const ta=p.getByRole('textbox',{name:'Prova pública para copiar'});await ta.waitFor({state:'visible',timeout:30000});const d=JSON.parse(await ta.inputValue());const msg='BH-KING-ENROLL-v1\n'+d.origin+'\n'+d.profile+'\n'+d.challenge+'\n'+d.fingerprint;
 ok('public proof correct scope',d.origin===ORIGIN&&d.profile==='p:lucas'&&d.challenge===nonce&&d.purpose==='king-device-enroll');
 ok('proof has no private fields',Object.keys(d).sort().join(',')==='challenge,fingerprint,origin,profile,publicKeySpki,purpose,signature,version');
 const pk=Buffer.from(d.publicKeySpki,'base64');ok('fingerprint equals SPKI',sha(pk)===d.fingerprint);
 ok('RSA proof verified outside browser',crypto.verify('sha256',Buffer.from(msg),crypto.createPublicKey({key:pk,format:'der',type:'spki'}),Buffer.from(d.signature,'base64')));
 const local=await p.evaluate(async()=>{const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('bh-king-dispositivo-v1',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});try{const item=await new Promise((ok,err)=>{const r=db.transaction('chaves','readonly').objectStore('chaves').get('p:lucas');r.onsuccess=()=>ok(r.result);r.onerror=()=>err(r.error)});let denied=false;try{await crypto.subtle.exportKey('pkcs8',item.privada)}catch{denied=true}return {nonextractable:item.privada.extractable===false,exportDenied:denied}}finally{db.close()}});
 ok('actual IndexedDB stored private CryptoKey nonextractable, export denied',local.nonextractable&&local.exportDenied);
 return d
}
(async()=>{const persistent=fs.mkdtempSync(path.join(os.tmpdir(),'qa-king-persist-'+kind+'-'));let {c,p}=await open(persistent);
 try{
  variant='old';await p.goto(BASE+'?baseline=1');await create(p,'Lucas',true);ok('baseline actual login works',await p.evaluate(()=>window.bhPerfilAutenticado==='p:lucas'));
  await p.evaluate(cp=>{window.bhSalvar(42);localStorage.setItem('bh:retomar:3:p:lucas',cp)},CP);
  await p.waitForTimeout(1200);await p.goto(BASE+'?baseline=2');await enterExisting(p);await playStarted(p);ok('baseline remembered session and XP',await p.evaluate(()=>window.bhXP>=42));
  variant='candidate';await p.goto(BASE+'?candidate=normal');await enterExisting(p);await playStarted(p);ok('candidate ordinary login same existing progress',await p.evaluate(()=>window.bhPerfilAutenticado==='p:lucas'&&window.bhXP>=42));
  await p.goto(BASE+'?candidate=enroll1#king-enroll='+A);await enterExisting(p);const first=await proof(p,A);
  ok('checkpoint and remembered grant preserved',await p.evaluate(cp=>localStorage.getItem('bh:retomar:3:p:lucas')===cp&&!!localStorage.getItem('bh:sessao-autorizada:v1'),CP));
  await p.getByRole('button',{name:'Voltar ao jogo sem alterar perfil'}).click();await p.waitForURL(url=>url.hash==='');await enterExisting(p);await playStarted(p);ok('return ordinary flow preserves XP and checkpoint',await p.evaluate(cp=>window.bhXP>=42&&localStorage.getItem('bh:retomar:3:p:lucas')===cp,CP));
  await c.close();({c,p}=await open(persistent));variant='candidate';await p.goto(BASE+'?candidate=enroll2#king-enroll='+B);await enterExisting(p);const second=await proof(p,B);
  ok('private key retained across real browser close/reopen; no rotation',second.fingerprint===first.fingerprint&&second.publicKeySpki===first.publicKeySpki&&second.signature!==first.signature);
 }finally{await c.close()}
 const other=fs.mkdtempSync(path.join(os.tmpdir(),'qa-king-other-'+kind+'-'));({c,p}=await open(other));try{variant='old';await p.goto(BASE+'?other=1');await create(p,'Outro',true);variant='candidate';await p.goto(BASE+'?other=2#king-enroll='+A);await enterExisting(p);await p.locator('#king-enrollment').waitFor();ok('other profile cannot enroll',await p.getByRole('button',{name:'Gerar prova neste aparelho'}).isDisabled());ok('other profile has no proof',await p.getByRole('textbox',{name:'Prova pública para copiar'}).isHidden())}finally{await c.close()}
 ({c,p}=await open(fs.mkdtempSync(path.join(os.tmpdir(),'qa-king-guest-'+kind+'-'))));try{variant='candidate';await p.goto(BASE+'?guest=1#king-enroll='+A);ok('new-profile control hidden',await p.locator('[name=troca]').isHidden());await p.evaluate(()=>document.querySelector('[name=visita]').click());await p.locator('#king-enrollment').waitFor();ok('guest cannot enroll',await p.getByRole('button',{name:'Gerar prova neste aparelho'}).isDisabled())}finally{await c.close()}
 ({c,p}=await open(fs.mkdtempSync(path.join(os.tmpdir(),'qa-king-manual-'+kind+'-'))));try{variant='old';await p.goto(BASE+'?manual=base');await create(p,'Lucas',false);variant='candidate';await p.goto(BASE+'?manual=enroll#king-enroll='+A);await p.locator('input[name=nome]').fill('Lucas');await p.locator('#senha').fill(TEST_PASS);await p.locator('button[name=acessar]').click();await proof(p,A);ok('manual existing login also enrolls without remembered session',await p.evaluate(()=>!localStorage.getItem('bh:sessao-autorizada:v1')))}finally{await c.close()}
 ok('no runtime browser error',errors.length===0);console.log('KING_ENROLL_BROWSER_PASS',kind,count);
})().catch(e=>{console.error(e.stack);process.exitCode=1});
