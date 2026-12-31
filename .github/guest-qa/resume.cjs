const {chromium}=require('playwright');
const fs=require('fs'),cp=require('child_process'),assert=require('assert');
const route='resume';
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
 const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 const ctx=await b.newContext({viewport:{width:896,height:414},deviceScaleFactor:2,hasTouch:true,isMobile:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',serviceWorkers:'allow'});
 const p=await ctx.newPage();let errs=[];p.on('pageerror',e=>{errs.push(e.message);console.log('PAGEERROR',e.message)});
 p.on('console',m=>{let s=m.text();if(/SCRIPT ERROR|Parse Error|WebGL context lost|Shader.*[Ee]rror/.test(s)){errs.push(s);console.log('RUNTIME',s.slice(0,450))}})
 await p.addInitScript(()=>{window.qaLoss=0;document.addEventListener('webglcontextlost',()=>window.qaLoss++,true)});
 let ordinal=0;let result={stage:'initial',errors:errs,steps:[]};
 async function shot(name){
  const path=dir+'/'+route+'-'+name+'.png';await p.screenshot({path,timeout:60000});
  const l=inspect(path);console.log('OCR',name,JSON.stringify(l.map(x=>x.text)));return l;
 }
 async function find(pattern,name,wait=150000){
  const t=Date.now();while(Date.now()-t<wait){
   let l=await shot(name+'-'+(++ordinal));let m=l.find(x=>pattern.test(norm(x.text)));
   if(m)return [m,l];if(await p.evaluate(()=>window.qaLoss>0))throw Error('WebGL context lost');await p.waitForTimeout(3000)
  }throw Error('target UI not found '+name);
 }
 async function clickPattern(pattern,name,limit){
  let [m]=await find(pattern,name,limit);await p.touchscreen.tap((m.x+m.r)/4,(m.y+m.b)/4);console.log('TAPPED',name,m.text);
 }

 const url='http://127.0.0.1:8778/dist/';
 const key='bh:retomar:3:guest';
 async function checkpoint(wait=45000,newer=0){
  const t=Date.now();
  while(Date.now()-t<wait){
   const row=await p.evaluate(k=>{let raw=sessionStorage.getItem(k);return raw?JSON.parse(raw):null},key);
   if(row?.owner==='guest'&&row?.data&&(!newer||row.time>newer))return {time:row.time,state:reduce(decode(row.data))};
   if(await p.evaluate(()=>window.qaLoss>0))throw Error('WebGL context lost');
   await p.waitForTimeout(2500)
  }
  throw Error('guest checkpoint not saved in time')
 }
 async function uiState(name){let l=await shot(name);return l.map(x=>x.text)}
 function goal(s){return Math.hypot(s.pos[0]-15,s.pos[1]-13.24)}
 function keysTo(s,target){
  let dx=target[0]-s.pos[0],dy=target[1]-s.pos[1],yaw=s.yaw;
  let x=dx*Math.cos(yaw)-dy*Math.sin(yaw),y=dx*Math.sin(yaw)+dy*Math.cos(yaw);
  let mx=Math.abs(x),my=Math.abs(y);
  let k=[];
  if(mx>=my*.45)k.push(x>0?'d':'a');
  if(my>=mx*.45)k.push(y>0?'s':'w');
  return k
 }
 function motionChoice(s,attempt){
  const direct=keysTo(s,[15,13.24]);
  if(attempt===0)return direct;
  const dirs=[['w'],['w','d'],['d'],['s','d'],['s'],['s','a'],['a'],['w','a']];
  let i=dirs.findIndex(d=>d.join()==direct.join()||[...d].reverse().join()==direct.join());
  if(i<0)i=0;
  let shift=[1,-1,2,-2,3,-3,4][(attempt-1)%7];
  return dirs[(i+shift+16)%8];
 }
 async function move(k,ms){
  await p.keyboard.down('Shift');
  for(let x of k)await p.keyboard.down(x);
  await p.waitForTimeout(ms);
  for(let x of k)await p.keyboard.up(x);
  await p.keyboard.up('Shift');
 }
 try{
  await p.goto(url,{timeout:60000});
  assert.equal(await p.locator('meta[name=bh-build]').getAttribute('content'),'571574df104b22da');
  assert.equal(await p.evaluate(k=>sessionStorage.getItem(k),key),null,'fresh guest control absent');
  await p.getByRole('button',{name:/jogar como convidado/i}).click();
  await clickPattern(/jogar solo/,'menu',210000);
  await clickPattern(/sobreviver/,'sobreviver',90000);
  await find(/coletar|fusivel|objetivos/,'hud',300000);
  let cp0=await checkpoint(90000);
  result.fresh=cp0;result.freshHUD=await uiState('fresh-HUD');
  console.log('FRESH_CHECKPOINT',JSON.stringify(cp0));
  assert(cp0.state.normal&&cp0.state.ativa&&cp0.state.passo===0&&cp0.state.indice===0&&cp0.state.mapa===0);
  result.stage='walk';
  let curr=cp0, stuck=0,last=false;
  // The test uses actual keyboard input and observes the engine's saved position. No game state writes.
  const walkUntil=Date.now()+5*60000;
  for(let i=0;i<15&&Date.now()<walkUntil;i++){
   if(curr.state.passo>0)break;
   const dist=goal(curr.state);
   if(dist<=2.15){
    await p.keyboard.press('m');await p.waitForTimeout(5000);
    const next=await checkpoint(35000,curr.time);result.steps.push({action:'mission key M',...next});
    console.log('ACTION',JSON.stringify(next));curr=next;
    if(curr.state.passo>0)break;
    stuck++;
   }
   const k=motionChoice(curr.state,stuck);const ms=Math.min(18000,Math.max(6000,goal(curr.state)*1800));
   const prev=curr;
   await move(k,ms);
   curr=await checkpoint(35000,prev.time);
   // Wait a checkpoint after release to include motion up to the release.
   curr=await checkpoint(35000,curr.time);
   let moved=Math.hypot(curr.state.pos[0]-prev.state.pos[0],curr.state.pos[1]-prev.state.pos[1]);
   if(goal(curr.state)>=goal(prev.state)-.15||moved<.15)stuck++;else stuck=0;
   result.steps.push({action:'walk',keys:k,ms,dist:goal(curr.state),...curr});
   console.log('WALK',i,JSON.stringify(result.steps.at(-1)));
   if(curr.state.hp<=0)break;
  }
  const before=curr;
  result.before=before;result.beforeHUD=await uiState('before-reload-HUD');
  result.advanced=before.state.indice===0&&before.state.passo>=1;
  result.stage='same-tab-reload';
  const beforeRaw=await p.evaluate(k=>({raw:sessionStorage.getItem(k),local:localStorage.getItem(k)}),key);
  assert(beforeRaw.raw&&beforeRaw.local===null,'guest only same-tab storage');
  await p.reload({waitUntil:'domcontentloaded',timeout:120000});
  await p.locator('#perfil').waitFor({state:'visible',timeout:60000});
  const afterRaw=await p.evaluate(k=>({raw:sessionStorage.getItem(k),local:localStorage.getItem(k),msg:document.querySelector('#msg')?.textContent}),key);
  result.reloadMessage=afterRaw.msg;
  result.sameRecord=beforeRaw.raw===afterRaw.raw;result.noLocal=afterRaw.local===null;
  assert(result.sameRecord&&result.noLocal,'same-tab record preserved');
  assert(/Partida de convidado salva nesta aba/i.test(afterRaw.msg||''),'resume notice present');
  await p.getByRole('button',{name:/jogar como convidado/i}).click();
  await clickPattern(/continuar partida/,'continuar',240000);
  const expect=before.state.passo===0?/coletar|fusivel/:/restaurar energia|restaurar/;
  await find(expect,'resume-objective',300000);
  const after=await checkpoint(90000,before.time);
  result.after=after;result.afterHUD=await uiState('after-resume-HUD');
  result.guest=await p.evaluate(()=>({owner:window.bhPerfil,auth:window.bhPerfilAutenticado,mode:window.bhModoVisita,loss:window.qaLoss||0}));
  assert(after.state.normal&&after.state.ativa&&after.state.indice===before.state.indice&&after.state.passo===before.state.passo,'restored exact mission state');
  assert(result.guest.owner==='guest'&&result.guest.mode===false&&!result.guest.loss);
  // Fresh isolated browser context: no prior session record or resume message.
  const fresh=await b.newContext({viewport:{width:896,height:414},deviceScaleFactor:2,hasTouch:true,isMobile:true,serviceWorkers:'allow'});
  const p2=await fresh.newPage();await p2.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
  const freshState=await p2.evaluate(k=>({session:sessionStorage.getItem(k),local:localStorage.getItem(k),msg:document.querySelector('#msg')?.textContent}),key);
  result.independentGuest={sessionAbsent:freshState.session===null,localAbsent:freshState.local===null,resumeNotice:/Partida de convidado salva nesta aba/i.test(freshState.msg||'')};
  await fresh.close();
  assert(result.independentGuest.sessionAbsent&&result.independentGuest.localAbsent&&!result.independentGuest.resumeNotice);
  result.stage='completed';
  assert(!errs.length,'no runtime errors');
  // Full requested case requires genuine input progression, not merely a valid step-zero checkpoint.
  if(!result.advanced)throw Error('INCONCLUSIVE: real movement did not advance fuse before reload; step-zero resume tested');
 }catch(e){result.failure=String(e);throw e}
 finally{fs.writeFileSync(dir+'/resume-result.json',JSON.stringify(result,null,2));console.log('RESUME_RESULT',JSON.stringify(result));await b.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
