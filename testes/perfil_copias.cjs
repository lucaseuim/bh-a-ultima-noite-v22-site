const assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
const vm=require('node:vm');
function sandbox(src){
 const local=new Map(),db=new Map(),state={localFail:false,dbFail:false,dbReads:0};
 const c=vm.createContext({crypto:webcrypto,TextEncoder,TextDecoder,Date,Uint8Array,setTimeout,clearTimeout,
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
}
run().catch(e=>{console.error(e);process.exitCode=1});
