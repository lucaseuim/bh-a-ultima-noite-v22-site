const assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
const vm=require('node:vm');
function sandbox(src,withLocks=false){
 const local=new Map(),db=new Map(),state={localFail:false,dbFail:false,dbReads:0,lockActive:0,lockMax:0};
 const tails=new Map();
 const locks={request(name,{signal},fn){
  const run=(tails.get(name)||Promise.resolve()).then(async()=>{
   if(signal.aborted)throw Error('aborted');
   state.lockActive++;state.lockMax=Math.max(state.lockMax,state.lockActive);
   try{return await fn()}finally{state.lockActive--}
  });
  tails.set(name,run.catch(()=>{}));return run;
 }};
 const c=vm.createContext({crypto:webcrypto,TextEncoder,TextDecoder,Date,Uint8Array,setTimeout,clearTimeout,AbortController,navigator:withLocks?{locks}:{},
  localStorage:{getItem:id=>local.get(id)??null,setItem(id,v){if(state.localFail)throw Error('Quota');local.set(id,v)}},
  mockDB:async(id,v)=>{if(state.dbFail)throw Error('Banco local ocupado');if(v===undefined){state.dbReads++;return db.get(id)};db.set(id,v);return id}
 });
 vm.runInContext(src+"\ncopiaPerfil=mockDB;",c);
 return {local,db,state,call:(...args)=>c.abrir(...args)};
}
const fs=require('node:fs');
const path=require('node:path');
const fixedSource=fs.readFileSync(path.join(__dirname,'../dist/perfil.js'),'utf8');
const id='bh:perfil:qa',id2='bh:perfil:other',pass='synthetic-QA-only';
function semRevisao(raw){const registro=JSON.parse(raw);delete registro.rev;return JSON.stringify(registro)}
async function run(){
 const f=sandbox(fixedSource);
 await f.call('qa',pass,true,false,10);
 const legacy=semRevisao(f.local.get(id));f.local.set(id,legacy);f.db.set(id,legacy);
 const first=await f.call('qa',pass,false);assert.equal(first.xp,10);
 f.state.localFail=true;await first.salvar(55);f.state.localFail=false;
 assert.equal(JSON.parse(f.local.get(id)).rev,undefined);
 assert.ok(JSON.parse(f.db.get(id)).rev>0);
 const second=await f.call('qa',pass,false);assert.equal(second.xp,55);
 assert.equal(f.local.get(id),f.db.get(id));
 console.log('FIX: legacy login, backup-only save and recovered XP 55');

 f.state.dbFail=true;
 const third=await f.call('qa',pass,false);assert.equal(third.xp,55);
 await third.salvar(80);f.state.dbFail=false;
 assert.ok(JSON.parse(f.local.get(id)).rev>JSON.parse(f.db.get(id)).rev);
 const fourth=await f.call('qa',pass,false);assert.equal(fourth.xp,80);
 await new Promise(resolve=>setTimeout(resolve,0)); // background backup repair must not delay login
 assert.equal(f.local.get(id),f.db.get(id)); console.log('FIX: local-only save, XP 80 restored to backup');

 await f.call('other','other-pass',true,false,999);
 const beforeLocal=f.local.get(id),beforeDB=f.db.get(id),other=f.db.get(id2);
 await assert.rejects(f.call('qa','wrong-password',false),/Senha incorreta/);
 assert.equal(f.local.get(id),beforeLocal);assert.equal(f.db.get(id),beforeDB);
 assert.equal(f.db.get(id2),other);
 f.local.set(id,'{malformed');
 const repaired=await f.call('qa',pass,false);assert.equal(repaired.xp,80);
 assert.equal(f.local.get(id),f.db.get(id));
 console.log('FIX: wrong password preserves data, corrupt local copy restored, profiles independent');

 const g=sandbox(fixedSource);
 const g1=await g.call('qa',pass,true,false,11);
 g.state.localFail=true;await g1.salvar(25);g.state.localFail=false;
 g.local.set(id,semRevisao(g.local.get(id)));g.db.set(id,semRevisao(g.db.get(id)));
 const oldBackup=g.db.get(id);
 const lg=await g.call('qa',pass,false);assert.equal(lg.xp,11);assert.equal(g.db.get(id),oldBackup);
 console.log('FIX: no destructive reconciliation for divergent legacy records');

 // Two stale tabs sending absolute XP: sequential fallback must not regress;
 // the Web Locks path serializes concurrent writes from the same profile.
 for(const withLocks of [false,true]){
  const s=sandbox(fixedSource,withLocks);
  await s.call('qa',pass,true,false,25);
  const a=await s.call('qa',pass,false),b=await s.call('qa',pass,false);
  assert.equal(a.xp,25);assert.equal(b.xp,25);
  if(withLocks)await Promise.all([a.salvar(75),b.salvar(50)]);
  else {await a.salvar(75);assert.equal(await b.salvar(50),75)}
  const read=await s.call('qa',pass,false);assert.equal(read.xp,75);
  if(withLocks)assert.equal(s.state.lockMax,1);
 }
 console.log('FIX: stale sequential and concurrent locked saves cannot lower XP');

 // The two copies may have different salts only if their identity is
 // ambiguous (for example, a deleted account recreated by another tab).
 // Neither login repair nor a stale authenticated tab may overwrite them.
 const old=sandbox(fixedSource,true),fresh=sandbox(fixedSource,true);
 const stale=await old.call('qa',pass,true,false,41);
 await fresh.call('qa','new-synthetic-pass',true,false,5);
 old.db.set(id,fresh.db.get(id));
 const aRaw=old.local.get(id),bRaw=old.db.get(id);
 await assert.rejects(old.call('qa',pass,false),/Cópias conflitantes/);
 await assert.rejects(stale.salvar(66),/Cópias conflitantes/);
 assert.equal(old.local.get(id),aRaw);assert.equal(old.db.get(id),bRaw);
 old.local.set(id,fresh.local.get(id));const created=old.local.get(id);
 await assert.rejects(stale.salvar(91),/Cópias conflitantes/);
 assert.equal(old.local.get(id),created);assert.equal(old.db.get(id),bRaw);
 console.log('FIX: conflicting salts and stale account session preserve both copies');

 const blocked=sandbox(fixedSource,true),account=await blocked.call('qa',pass,true,false,13);
 const beforeA=blocked.local.get(id),beforeB=blocked.db.get(id);
 blocked.state.localFail=true;blocked.state.dbFail=true;
 await assert.rejects(account.salvar(38),/Armazenamento indisponível/);
 assert.equal(blocked.local.get(id),beforeA);assert.equal(blocked.db.get(id),beforeB);
 console.log('FIX: both stores unavailable does not overwrite records');
}
run().catch(e=>{console.error(e);process.exitCode=1});
