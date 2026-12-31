const {chromium}=require('playwright');
const fs=require('fs'),cp=require('child_process'),assert=require('assert');
const route=process.argv[2]||'small';
const mobile=route==='small'?{width:667,height:375}:route==='pampulha'?{width:932,height:430}:{width:390,height:844};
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
 const ctx=await b.newContext({viewport:mobile,deviceScaleFactor:2,hasTouch:true,isMobile:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',serviceWorkers:'allow'});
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
   if(!m&&['small','pampulha'].includes(route)&&['menu','solo-menu','sobreviver'].includes(name)){
    let file=dir+'/'+route+'-'+name+'-'+ordinal+'.png';
    let box=name==='menu'?(route==='pampulha'?[270,600,490,668]:[190,515,420,605]):(route==='pampulha'?[100,220,420,290]:[90,195,350,245]);
    let crop=cp.execFileSync('python3',['-c','from PIL import Image,ImageOps;import sys;im=ImageOps.autocontrast(Image.open(sys.argv[1]).convert("L").crop(tuple(map(int,sys.argv[2:6]))));im.resize((im.width*2,im.height*2)).save(sys.stdout.buffer,format="PNG")',file,...box.map(String)]);
    let seen=cp.execFileSync('tesseract',['stdin','stdout','--psm','7'],{input:crop,encoding:'utf8',stdio:['pipe','pipe','ignore']});
    if(pattern.test(norm(seen)))m={text:seen.trim(),x:box[0],y:box[1],r:box[2],b:box[3]};
   }
   if(m)return [m,l];if(await p.evaluate(()=>window.qaLoss>0))throw Error('WebGL context lost');await p.waitForTimeout(3000)
  }throw Error('target UI not found '+name);
 }
 async function clickPattern(pattern,name,limit){
  let [m]=await find(pattern,name,limit);await p.touchscreen.tap((m.x+m.r)/4,(m.y+m.b)/4);console.log('TAPPED',name,m.text);
 }
 try{
  await p.goto('http://127.0.0.1:8778/dist/'+(route==='small'?'?teste-grafico=leve':''),{timeout:60000});
  assert.equal(await p.locator('meta[name=bh-build]').getAttribute('content'),'d418a1464a81eead');
  await p.getByRole('button',{name:/jogar como convidado/i}).click();
 if(route==='rotate'){await p.setViewportSize({width:844,height:390});}
  await clickPattern(/jogar solo/,'menu',210000);
  // Keep the game's real default for default/visit route; explicitly choose the full campaign for circuit.
  let [m,menu]=await find(/sobreviver/,'solo-menu',90000);
  if(route==='pampulha'||route==='rotate'){
   await clickPattern(/praca sete.*treino|treino rapido|praca sete/,'mapa',45000);
   await clickPattern(route==='pampulha'?/pampulha.*treino|pampulha.*rapido/:/circuito completo|operacao ultimo sinal/,route==='pampulha'?'pampulha':'circuito',45000);
  }
  await p.evaluate(()=>{const f=window.bhRegistrarPerf;window.qaSamples=[];if(typeof f==='function')window.bhRegistrarPerf=s=>{if(s&&s.modo)window.qaSamples.push({modo:s.modo,cenario:s.cenario,online:s.online,frame:s.frame,fps:s.fps,reduced:s.efeitos_reduzidos,pressure:s.pressao_gpu,scale:s.escala3d,viewport:s.viewport});return f(s)}});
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
  if(route==='rotate'){
   await p.setViewportSize({width:390,height:844});await shot('portrait-overlay');
   await p.setViewportSize({width:844,height:390});
   await find(/objetivos/,'rotation-return',120000);
   l=await shot('after-rotation');
  }
  let st=await p.evaluate(()=>({mode:window.bhModoVisita,owner:window.bhPerfilAuthenticated??window.bhPerfilAutenticado,guest:window.bhPerfil==='guest',loss:window.qaLoss||0,canvas:!!document.querySelector('canvas#canvas'),samples:window.qaSamples||[],graphics:window.bhProtecao?.(),worker:!!navigator.serviceWorker.controller,swUrl:navigator.serviceWorker.controller?.scriptURL||null}));
  // Open the objective list via its actual visible canvas button. Important for distinguishing guide from list layout.
  await clickPattern(/objetivos/,'objective-button',60000);
  const panel=await shot('objective-panel');
  let gui=panel.find(x=>/guiar.*(resgate|fuga)/.test(norm(x.text)));
  if(!gui)throw Error("route button not visible in fixed panel");
  const session=await ctx.newCDPSession(p);
  const sx=route==='small'?145:180, sy=(gui.y/2)-18, ey=108;
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:sx,y:sy}]});
  for(let i=1;i<=10;i++){await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:sx,y:sy+(ey-sy)*i/10}]});await p.waitForTimeout(65)}
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await p.waitForTimeout(1800);
  const scrolled=await shot('objective-scroll');
  assert(scrolled.some(x=>/guiar.*(resgate|fuga)/.test(norm(x.text))));
  assert(panel.slice(0,10).map(x=>x.text).join()!=scrolled.slice(0,10).map(x=>x.text).join(),"scroll did not change OCR");
  let result={route,st,scrolled:scrolled.map(x=>x.text),menu:menu.map(x=>x.text),hud:l.map(x=>x.text),panel:panel.map(x=>x.text),errs};
  console.log('GUEST_RESULT',JSON.stringify(result));fs.writeFileSync(dir+'/'+route+'.json',JSON.stringify(result,null,2));assert(st.guest&&st.owner==='guest');
  assert.strictEqual(st.mode,false);
  assert(st.samples.length>=2&&st.samples.every(x=>x.modo==='sobreviver'&&x.online===false));
  assert(!st.loss&&!errs.length);
  // UI evidence is independent of the raw telemetry mode; OCR must detect the visible normal mission menu.
  assert(result.hud.some(t=>/\bobjetivos\b/.test(norm(t))));
  if(route==='small')assert(st.graphics===true);
  assert(st.worker);
  assert(st.samples.some(x=>route==='pampulha'?/pampulha/i.test(x.cenario):/pra.a sete/i.test(x.cenario)));
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
