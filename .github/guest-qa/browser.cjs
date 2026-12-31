const {chromium}=require('playwright');
const fs=require('fs'),cp=require('child_process'),assert=require('assert');
const route=process.argv[2]||'default';
const dir='qa-results';
fs.mkdirSync(dir,{recursive:true});
function norm(s){return s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/ +/g,' ').trim();}
function inspect(file){
 let t=cp.execFileSync('tesseract',[file,'stdout','--psm','11','tsv'],{encoding:'utf8',stdio:['ignore','pipe','ignore']});
 let groups=new Map();for(let s of t.trim().split('\n').slice(1)){let a=s.split('\t');if(a[0]!=='5'||a.length<12||!a[11].trim())continue;let key=a.slice(1,5).join('-');let l=groups.get(key)||[];
 l.push({text:a[11],x:+a[6],y:+a[7],w:+a[8],h:+a[9]});groups.set(key,l)}
 return [...groups.values()].map(l=>({text:l.map(w=>w.text).join(' '),x:Math.min(...l.map(w=>w.x)),y:Math.min(...l.map(w=>w.y)),r:Math.max(...l.map(w=>w.x+w.w)),b:Math.max(...l.map(w=>w.y+w.h))}));
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 const ctx=await b.newContext({viewport:{width:896,height:414},deviceScaleFactor:2,hasTouch:true,isMobile:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',serviceWorkers:'block'});
 const p=await ctx.newPage();let errs=[];p.on('pageerror',e=>{errs.push(e.message);console.log('PAGEERROR',e.message)});
 p.on('console',m=>{let s=m.text();if(/SCRIPT ERROR|Parse Error|WebGL context lost|Shader.*[Ee]rror/.test(s)){errs.push(s);console.log('RUNTIME',s.slice(0,450))}})
 await p.addInitScript(()=>{window.qaLoss=0;document.addEventListener('webglcontextlost',()=>window.qaLoss++,true)});
 let ordinal=0;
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
 try{
  await p.goto('http://127.0.0.1:8778/dist/',{timeout:60000});
  assert.equal(await p.locator('meta[name=bh-build]').getAttribute('content'),'2f6d730468721790');
  await p.getByRole('button',{name:/jogar como convidado/i}).click();
  await clickPattern(/jogar solo/,'menu',210000);
  // Keep the game's real default for default/visit route; explicitly choose the full campaign for circuit.
  let [m,menu]=await find(/sobreviver/,'solo-menu',90000);
  if(route==='circuit'){
   await clickPattern(/praca sete.*treino|treino rapido|praca sete/,'mapa',45000);
   await clickPattern(/circuito completo|operacao ultimo sinal/,'circuito',45000);
  }
  await p.evaluate(()=>{const f=window.bhRegistrarPerf;window.qaSamples=[];if(typeof f==='function')window.bhRegistrarPerf=s=>{if(s&&s.modo)window.qaSamples.push({modo:s.modo,cenario:s.cenario,online:s.online,frame:s.frame,fps:s.fps});return f(s)}});
  if(route==='visit')await clickPattern(/explorar sem perseguicao/,'visita',60000);
  else await clickPattern(/sobreviver/,'sobreviver',60000);
  // The loading and pre-game stage can be slow in software rendering. Require visible HUD
  // and telemetry with real mode, not merely a canvas or a click.
  let [hud,game]=await find(route==='visit'?/visita|exploracao|bolsa|radar/:/miss|fusivel|sinal|objetivo|sobreviva/,'hud',300000);
  // Require game state samples rather than confusing loading teaser with gameplay HUD.
  const t=Date.now();let samples=[];
  while(Date.now()-t<180000){
    samples=await p.evaluate(()=>window.qaSamples||[]);
    if(samples.length>=2)break;if(await p.evaluate(()=>window.qaLoss>0))throw Error('WebGL context lost');await p.waitForTimeout(3000)
  }
  let l=await shot('game-evidence');
  let st=await p.evaluate(()=>({mode:window.bhModoVisita,owner:window.bhPerfilAuthenticated??window.bhPerfilAutenticado,guest:window.bhPerfil==='guest',loss:window.qaLoss||0,canvas:!!document.querySelector('canvas#canvas'),samples:window.qaSamples||[]}));
  let result={route,st,menu:menu.map(x=>x.text),hud:l.map(x=>x.text),errs};
  console.log('GUEST_RESULT',JSON.stringify(result));fs.writeFileSync(dir+'/'+route+'.json',JSON.stringify(result,null,2));assert(st.guest&&st.owner==='guest');
  assert.strictEqual(st.mode,route==='visit');
  assert(st.samples.length>=2&&st.samples.every(x=>x.modo===(route==='visit'?'visita':'sobreviver')&&x.online===false));
  assert(!st.loss&&!errs.length);
  // UI evidence is independent of the raw telemetry mode; OCR must detect the visible normal mission menu.
  assert.strictEqual(result.hud.some(t=>/\bobjetivos\b/.test(norm(t))),route!=='visit');
  assert.strictEqual(result.hud.some(t=>/\bcoletar\b/.test(norm(t))),route!=='visit');
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
