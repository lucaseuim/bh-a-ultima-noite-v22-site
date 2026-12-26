const assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
const vm=require('node:vm');
function sandbox(src,withLocks=false){
 const local=new Map(),db=new Map(),state={localFail:false,localReadFail:false,dbFail:false,dbReads:0,lockActive:0,lockMax:0};
 const tails=new Map();
 const locks={request(name,{signal},fn){
  const run=(tails.get(name)||Promise.resolve()).then(async()=>{
   if(signal.aborted)throw Error('aborted');
   state.lockActive++;state.lockMax=Math.max(state.lockMax,state.lockActive);
   try{return await fn()}finally{state.lockActive--}
  });
  tails.set(name,run.catch(()=>{}));return run;
 }};
 // The production repair uses a read-write IndexedDB transaction rather than
 // copiaPerfil. Model the get/put/commit callbacks on the same backup map.
 const mockPerfilDB=async()=>{
  if(state.dbFail)throw Error('Banco local ocupado');
  return {close(){},transaction(_store,mode){
   assert.equal(mode,'readwrite');
   let aborted=false;
   const writes=new Map(),tx={error:null,abort(){if(!aborted){aborted=true;tx.onabort?.()}},objectStore(){
    return {get(key){
     const req={result:undefined};
     setImmediate(()=>{
      if(aborted)return;
      if(state.dbFail){tx.error=Error('Banco local ocupado');aborted=true;tx.onerror?.();return}
      req.result=db.get(key);req.onsuccess?.();
      if(!aborted){for(const [k,v] of writes)db.set(k,v);tx.oncomplete?.()}
     });
     return req;
    },put(value,key){writes.set(key,value);return {}}};
   }};
   return tx;
  }};
 };
 const c=vm.createContext({crypto:webcrypto,TextEncoder,TextDecoder,Date,Uint8Array,setTimeout,clearTimeout,AbortController,mockPerfilDB,navigator:withLocks?{locks}:{},
  localStorage:{getItem(id){if(state.localReadFail)throw Error('Local indisponível');return local.get(id)??null},setItem(id,v){if(state.localFail)throw Error('Quota');local.set(id,v)}},
  mockDB:async(id,v)=>{if(state.dbFail)throw Error('Banco local ocupado');if(v===undefined){state.dbReads++;return db.get(id)};db.set(id,v);return id}
 });
 vm.runInContext(src+"\ncopiaPerfil=mockDB;perfilDB=mockPerfilDB;",c);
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
 // Allow asynchronous SHA-256 and IndexedDB commit without weakening equality.
 const repairDeadline=Date.now()+3500;
 while(f.local.get(id)!==f.db.get(id)&&Date.now()<repairDeadline)await new Promise(resolve=>setTimeout(resolve,10));
 assert.equal(f.local.get(id),f.db.get(id));
 assert.ok([...f.db.keys()].some(k=>k.startsWith("bh:perfil-reserva:qa:")),"Backup antigo não foi arquivado"); console.log('FIX: local-only save, XP 80 restored to backup');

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
 const readOld=await old.call('qa',pass,false);
 const readNew=await old.call('qa','new-synthetic-pass',false);
 assert.equal(readOld.xp,41);assert.equal(readNew.xp,5);
 assert.equal(readOld.conflitoIdentidade,true);assert.equal(readNew.conflitoIdentidade,true);
 assert.equal(old.local.get(id),aRaw);assert.equal(old.db.get(id),bRaw);
 old.state.dbFail=true;
 await assert.rejects(readOld.salvar(66),/Cópias conflitantes/);
 old.state.dbFail=false;
 await assert.rejects(readNew.salvar(30),/Cópias conflitantes/);
 await assert.rejects(stale.salvar(66),/Cópias conflitantes/);
 assert.equal(old.local.get(id),aRaw);assert.equal(old.db.get(id),bRaw);
 old.local.set(id,fresh.local.get(id));const created=old.local.get(id);
 await assert.rejects(stale.salvar(91),/Cópias conflitantes/);
 assert.equal(old.local.get(id),created);assert.equal(old.db.get(id),bRaw);
 console.log('FIX: one authenticated identity can log in without overwriting another; conflicting saves blocked');

 // If the password authenticates both independently created identities, the
 // login is ambiguous and must not choose one, even when XP differs.
 const left=sandbox(fixedSource,true),right=sandbox(fixedSource,true);
 await left.call('qa',pass,true,false,100);
 await right.call('qa',pass,true,false,200);
 left.db.set(id,right.db.get(id));
 const leftRaw=left.local.get(id),rightRaw=left.db.get(id);
 await assert.rejects(left.call('qa',pass,false),/Duas cópias distintas autenticaram/);
 assert.equal(left.local.get(id),leftRaw);assert.equal(left.db.get(id),rightRaw);
 console.log('FIX: ambiguous password across two salts does not choose or overwrite identity');

 const blocked=sandbox(fixedSource,true),account=await blocked.call('qa',pass,true,false,13);
 const beforeA=blocked.local.get(id),beforeB=blocked.db.get(id);
 blocked.state.localFail=true;blocked.state.dbFail=true;
 await assert.rejects(account.salvar(38),/Armazenamento indisponível/);
 assert.equal(blocked.local.get(id),beforeA);assert.equal(blocked.db.get(id),beforeB);
 console.log('FIX: both stores unavailable does not overwrite records');

 // A store that could not be read is never overwritten during a save, even
 // if its write method becomes available before that save completes.
 const inaccessible=sandbox(fixedSource,true),replacement=sandbox(fixedSource,true);
 const oldAccount=await inaccessible.call('qa',pass,true,false,20);
 await replacement.call('qa','different-pass',true,false,90);
 inaccessible.local.set(id,replacement.local.get(id));
 const protectedRaw=inaccessible.local.get(id);
 inaccessible.state.localReadFail=true;
 assert.equal(await oldAccount.salvar(45),45);
 inaccessible.state.localReadFail=false;
 assert.equal(inaccessible.local.get(id),protectedRaw);
 console.log('FIX: inaccessible identity copy is not overwritten on save');

 // The actual login form must not start a game when same-name checkpoints
 // would be shared by different identities, even after one authenticates.
 // A regular authenticated session must continue to start as before.
 let starts=0,removed=0;
 const values=new Map(),msg={textContent:''};
 const form={nome:{value:'qa-teste',addEventListener(){}},senha:{value:'test'},
             troca:{},acessar:{},visita:{},reset(){}};
 const window={bhPerfil:'guest',jogarBH(){starts++}};
 const c=vm.createContext({crypto:webcrypto,TextEncoder,TextDecoder,Uint8Array,
       navigator:{},window,Date,setTimeout,clearTimeout,AbortController,
       localStorage:{getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)}});
 vm.runInContext(fixedSource,c);
 c.document={querySelector(selector){
  if(selector==='#perfil')return form;
  if(selector==='#msg')return msg;
  if(selector==='#entrada')return {remove(){removed++}};
  return null;
 }};
 c.nomesLocais=async()=>[];
 c.abrir=async()=>({xp:41,conflitoIdentidade:true,salvar:async()=>41});
 c.iniciarPerfil();
 await form.onsubmit({preventDefault(){}});
 assert.equal(starts,0);assert.equal(removed,0);
 assert.equal(window.bhPerfil,'guest');assert.equal(window.bhXP,undefined);assert.equal(values.size,0);
 assert.match(msg.textContent,/O progresso não pode ser salvo/);
 assert.match(msg.textContent,/partida não foi iniciada/);
 c.abrir=async()=>({xp:41,conflitoIdentidade:false,salvar:async()=>41});
 await form.onsubmit({preventDefault(){}});
 assert.equal(starts,1);assert.equal(removed,1);
 assert.equal(window.bhPerfil,'p:qa-teste');assert.equal(window.bhXP,41);
 console.log('FIX: ambiguous login cannot launch shared checkpoint; regular login still starts');
}
run().catch(e=>{console.error(e);process.exitCode=1});
