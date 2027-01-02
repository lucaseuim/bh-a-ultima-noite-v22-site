const {chromium}=require('playwright');
const fs=require('fs'),cp=require('child_process'),assert=require('assert');
const route=process.argv[2];
const dir='qa-results';
fs.mkdirSync(dir,{recursive:true});
function norm(s){return s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/ +/g,' ').trim();}
function inspect(file){
 let t=cp.execFileSync('tesseract',[file,'stdout','--psm','11','tsv'],{encoding:'utf8',stdio:['ignore','pipe','ignore']});
 let groups=new Map();for(let s of t.trim().split('\n').slice(1)){let a=s.split('\t');if(a[0]!=='5'||a.length<12||!a[11].trim())continue;let key=a.slice(1,5).join('-');let l=groups.get(key)||[];
 l.push({text:a[11],x:+a[6],y:+a[7],w:+a[8],h:+a[9]});groups.set(key,l)}
 return [...groups.values()].map(l=>({text:l.map(w=>w.text).join(' '),x:Math.min(...l.map(w=>w.x)),y:Math.min(...l.map(w=>w.y)),r:Math.max(...l.map(w=>w.x+w.w)),b:Math.max(...l.map(w=>w.y+w.h))}));
}

function decode(data){
 const b=Buffer.from(data,'base64');let p=0;
 function u(){if(p+4>b.length)throw Error('truncated variant '+p);let n=b.readUInt32LE(p);p+=4;return n}
 function numeric(wide,integer=false){let n;if(integer){n=wide?Number(b.readBigInt64LE(p)):b.readInt32LE(p);}else n=wide?b.readDoubleLE(p):b.readFloatLE(p);p+=wide?8:4;return n}
 function str(){let n=u();if(n>1e6||p+n>b.length)throw Error('bad string '+p+' '+n);let s=b.toString('utf8',p,p+n);p+=(n+3)&~3;return s}
 function array(n,read){if(n>1e6)throw Error('large count '+n);let a=[];for(let i=0;i<n;i++)a.push(read());return a}
 function read(){let at=p,h=u(),t=h&65535,w=!!(h&65536);switch(t){
 case 0:return null;case 1:return !!u();case 2:return numeric(w,true);case 3:return numeric(w);case 4:case 21:return str();
 case 5:return array(2,()=>numeric(w));case 6:return array(2,()=>numeric(false,true));
 case 7:return array(4,()=>numeric(w));case 8:return array(4,()=>numeric(false,true));
 case 9:return array(3,()=>numeric(w));case 10:return array(3,()=>numeric(false,true));
 case 11:return array(6,()=>numeric(w));case 12:return array(4,()=>numeric(w));case 13:return array(4,()=>numeric(false,true));
 case 14:return array(4,()=>numeric(w));case 15:return array(4,()=>numeric(w));
 case 16:return array(6,()=>numeric(w));case 17:return array(9,()=>numeric(w));case 18:return array(12,()=>numeric(w));case 19:return array(16,()=>numeric(w));case 20:return array(4,()=>numeric(false));
 case 27:{if(h>>>17)throw Error('typed dict unsupported '+h+' @'+at);let n=u()&0x7fffffff;if(n>1e5)throw Error('dictionary count '+n);let res=Object.create(null);for(let i=0;i<n;i++){let k=read(),v=read();res[typeof k==='string'||typeof k==='number'?k:JSON.stringify(k)]=v;}return res}
 case 28:{if(h>>>17)throw Error('typed array unsupported '+h+' @'+at);return array(u()&0x7fffffff,read)}
 case 29:{let n=u();p+=(n+3)&~3;return ['bytes',n]}
 case 30:return array(u(),()=>numeric(false,true));case 31:return array(u(),()=>numeric(true,true));case 32:return array(u(),()=>numeric(false));case 33:return array(u(),()=>numeric(true));
 case 34:return array(u(),str);case 35:return array(u(),()=>array(2,()=>numeric(w)));case 36:return array(u(),()=>array(3,()=>numeric(w)));case 37:return array(u(),()=>array(4,()=>numeric(false)));case 38:return array(u(),()=>array(4,()=>numeric(w)));
 default:throw Error('unsupported variant '+t+' header='+h+' offset='+at)}}let d=read();if(p!==b.length)throw Error('variant bytes remaining '+(b.length-p));return d;
}
function reduce(d){let a=d.jogadores?.[d.id];if(!a||!Array.isArray(a.p))throw Error('no actor checkpoint');return {id:d.id,normal:d.visita===false,online:d.online,mapa:d.mapa,circuito:d.unido,yaw:d.yaw,pos:a.p,hp:a.hp,andar:a.andar_cine,preparo:d.preparo,tempo:d.tempo,ativa:d.missoes?.ativa,indice:d.missoes?.indice,passo:d.missoes?.passo}}

(async()=>{
 const expected=route==='candidate'?'99a8d2c37f30a93b':'571574df104b22da';
 assert(['base','candidate'].includes(route));
 const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 const ctx=await b.newContext({viewport:{width:896,height:414},deviceScaleFactor:2,hasTouch:true,isMobile:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',serviceWorkers:'allow'});
 const p=await ctx.newPage();let errs=[],phases=[];p.on('pageerror',e=>{errs.push(e.message);console.log('PAGEERROR',e.message)});
 p.on('console',m=>{let s=m.text();if(/BH_INICIO_ETAPA|BH_INICIO_MS/.test(s)){phases.push(s);console.log('ENGINE_PHASE',s.slice(0,250))}if(/SCRIPT ERROR|Parse Error|WebGL context lost|Shader.*[Ee]rror/.test(s)){errs.push(s);console.log('RUNTIME',s.slice(0,450))}});
 const fixture=fs.readFileSync('.github/cftv-qa/fixture.b64','utf8').trim();
 const key='bh:retomar:3:guest';const seed=decode(fixture);
 assert(seed.missoes.indice===1&&seed.missoes.passo===1&&seed.missoes.xp===25&&seed.visita===false&&seed.online===false);
 // This is a synthetic checkpoint made by the official native engine after four authoritative actions.
 // Only the fresh test context is seeded, never a user's profile or browser.
 await p.addInitScript(({fixture,key})=>{
  window.qaLoss=0;document.addEventListener('webglcontextlost',()=>window.qaLoss++,true);
  if(!sessionStorage.getItem('qa-cftv-fixture')){let t=Date.now();sessionStorage.setItem('qa-cftv-fixture',String(t));sessionStorage.setItem(key,JSON.stringify({data:fixture,time:t,owner:'guest',online:false}));}
 },{fixture,key});
 let ordinal=0,result={route,stage:'initial',errors:errs};
 async function shot(name){
  const path=dir+'/'+route+'-'+name+'.png';await p.screenshot({path,timeout:60000});
  const l=inspect(path);console.log('OCR',name,JSON.stringify(l.map(x=>x.text)));return l;
 }
 async function clickPattern(pattern,name,wait=240000){
  let t=Date.now();while(Date.now()-t<wait){let l=await shot(name+'-'+(++ordinal)),m=l.find(x=>pattern.test(norm(x.text)));
   if(m){await p.touchscreen.tap((m.x+m.r)/4,(m.y+m.b)/4);console.log('TAPPED',name,m.text);return}
   if(await p.evaluate(()=>window.qaLoss>0))throw Error('context lost');if(phases.some(s=>s.includes('retomada-invalida')||s.includes('retomada-sem-dados')))throw Error('retomada engine rejeitada '+JSON.stringify(phases.slice(-8)));await p.waitForTimeout(3000);
  }throw Error('target not found '+name)
 }
 async function telemetry(){return p.evaluate(()=>{try{return JSON.parse(sessionStorage.getItem('bh:diag-render:v1')||'null')}catch{return null}})}
 async function current(){
  const row=await p.evaluate(k=>{let raw=sessionStorage.getItem(k);return raw?JSON.parse(raw):null},key);
  if(!row?.data||row.owner!=='guest')return null;
  const d=decode(row.data),u=d.jogadores[d.id];
  return {time:row.time,indice:d.missoes.indice,passo:d.missoes.passo,xp:d.missoes.xp,concluidas:d.missoes.concluidas,ativa:d.missoes.ativa,online:d.online,visita:d.visita,unido:d.unido,nota:u.nota,pos:u.p,portas:d.portas[1],aberto:d.portas[0]};
 }
 async function checkpoint(after,condition,wait=180000){
  let t=Date.now();while(Date.now()-t<wait){let c=await current();if(c&&c.time>after&&condition(c))return c;if(await p.evaluate(()=>window.qaLoss>0))throw Error('context lost');await p.waitForTimeout(2500)}
  throw Error('checkpoint timeout; last '+JSON.stringify(await current()))
 }
 async function entry(after){
  await p.locator('#perfil').waitFor({state:'visible',timeout:60000});
  assert(/Partida de convidado salva nesta aba/i.test(await p.locator('#msg').textContent()));
  console.log('SHELL_PRE',JSON.stringify(await p.evaluate(k=>({len:window.bhLer?.().length,owner:window.bhPerfil,record:JSON.parse(sessionStorage.getItem(k)||'null')?.time,msg:document.querySelector('#msg')?.textContent}),key)));await p.getByRole('button',{name:/jogar como convidado/i}).click();
  console.log('SHELL_AFTER',JSON.stringify(await p.evaluate(k=>({len:window.bhLer?.().length,owner:window.bhPerfil,record:JSON.parse(sessionStorage.getItem(k)||'null')?.time}),key)));await clickPattern(/continuar partida/,'continue',130000);
  return checkpoint(after,c=>c.ativa&&!c.visita&&!c.online,300000);
 }
 try{
  await p.goto('http://127.0.0.1:8778/dist/',{timeout:60000});
  assert.equal(await p.locator('meta[name=bh-build]').getAttribute('content'),expected);
  const t=await p.evaluate(()=>Number(sessionStorage.getItem('qa-cftv-fixture')));
  result.stage='resume-initial';const before=await entry(t);result.before=before;result.fixtureEngine='4.7.2-stable';
  assert(before.indice===1&&before.passo===1&&before.xp===25);
  await shot('before-action');result.perfBefore=await telemetry();console.log('CFTV_PERF_BEFORE',JSON.stringify(result.perfBefore));
  // KEY_M on the actual canvas dispatches the normal authoritative mission action (27).
  result.stage='action';
  await p.keyboard.press('m');
  const after=await checkpoint(before.time,c=>route==='candidate'?c.indice===2&&c.passo===0:Object.keys(c.portas).length>=10&&c.indice===1&&c.passo===1,150000);
  result.after=after;console.log('CFTV_AFTER',JSON.stringify(after));
  assert(!Object.prototype.hasOwnProperty.call(after.portas,'10'),'Delegacia independent');
  assert(Object.keys(after.portas).length===10);
  assert(route==='candidate'?after.xp===50&&after.concluidas.includes('observando'):after.xp===25&&!after.concluidas.includes('observando'));
  result.hudBeforeReload=(await shot('after-action')).map(x=>x.text);result.perfAfter=await telemetry();console.log('CFTV_PERF_AFTER',JSON.stringify(result.perfAfter));
  result.stage='same-tab-reload';
  const beforeReload=await current();
  await p.reload({waitUntil:'domcontentloaded',timeout:120000});
  let old=await current();
  assert(old.indice===beforeReload.indice&&old.passo===beforeReload.passo&&old.xp===beforeReload.xp);
  const resumed=await entry(old.time);result.resumed=resumed;console.log('CFTV_RESUMED',JSON.stringify(resumed));
  assert(resumed.indice===after.indice&&resumed.passo===after.passo&&resumed.xp===after.xp);
  result.hudAfterReload=(await shot('after-reload')).map(x=>x.text);result.perfResumed=await telemetry();console.log('CFTV_PERF_RESUMED',JSON.stringify(result.perfResumed));
  result.guest=await p.evaluate(k=>({owner:window.bhPerfil,auth:window.bhPerfilAutenticado,localAbsent:localStorage.getItem(k)===null,loss:window.qaLoss,canvas:[document.querySelector('canvas').width,document.querySelector('canvas').height],samples:window.bhMonitor?.samples||[]}),key);
  assert(result.guest.owner==='guest'&&result.guest.localAbsent&&!result.guest.loss&&!errs.length);
  result.stage='pass';console.log('CFTV_WEB_PASS',JSON.stringify({route,before,after,resumed,canvas:result.guest.canvas}));
 }catch(e){result.error=String(e.stack||e);console.error('CFTV_WEB_FAIL',result.error);process.exitCode=1}
 finally{result.phases=phases;try{result.shell=await p.evaluate(k=>({len:window.bhLer?.().length,owner:window.bhPerfil,record:JSON.parse(sessionStorage.getItem(k)||'null')?.time}),key)}catch{}fs.writeFileSync(dir+'/'+route+'-result.json',JSON.stringify(result,null,2));await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
