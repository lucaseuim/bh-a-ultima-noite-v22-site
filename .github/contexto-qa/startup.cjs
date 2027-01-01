const {chromium}=require('playwright'),fs=require('fs'),cp=require('child_process'),assert=require('assert/strict'),crypto=require('crypto');
const dims={width:720,height:500},build='571574df104b22da',ua='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/ +/g,' ').trim();
function inspect(buf){
 const t=cp.execFileSync('tesseract',['stdin','stdout','--psm','11','tsv'],{input:buf,encoding:'utf8',stdio:['pipe','pipe','ignore']});
 let groups=new Map();for(let s of t.trim().split('\n').slice(1)){let a=s.split('\t');if(a[0]!=='5'||a.length<12||!a[11].trim())continue;let key=a.slice(1,5).join('-');let l=groups.get(key)||[];l.push({text:a[11],x:+a[6],y:+a[7],w:+a[8],h:+a[9]});groups.set(key,l)}
 return [...groups.values()].map(l=>({text:l.map(w=>w.text).join(' '),x:Math.min(...l.map(w=>w.x)),y:Math.min(...l.map(w=>w.y)),r:Math.max(...l.map(w=>w.x+w.w)),b:Math.max(...l.map(w=>w.y+w.h))}));
}
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
async function qa(label,induce=false){
 const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--mute-audio']});
 const ctx=await b.newContext({viewport:dims,deviceScaleFactor:2,hasTouch:true,isMobile:true,userAgent:ua,serviceWorkers:'allow'});
 // Explicitly forbid all external traffic from the QA pages; we test only the local assets, never radio services.
 await ctx.route(/^https?:\/\/(?!127\.0\.0\.1:8779\/)/,r=>r.abort());
 const p=await ctx.newPage();const errs=[];
 p.on('pageerror',e=>{errs.push(e.message);console.log('PAGEERROR',label,e.message.slice(0,200))});
 p.on('console',m=>{const s=m.text();if(/SCRIPT ERROR|Parse Error|Shader.*[Ee]rror/i.test(s)){errs.push(s);console.log('RUNTIME',label,s.slice(0,300))}});
 await p.addInitScript(({induce})=>{
  window.qaLoss=0;window.qaInduced=false;
  document.addEventListener('webglcontextlost',()=>window.qaLoss++,true);
  if(!induce)return;
  // Test fixture only: induce the supported WebGL context-lost event when the real game first creates its context.
  const g=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(...args){
   const ctx=g.apply(this,args);
   if(ctx&&this.id==='canvas'&&args[0]==='webgl2'&&!window.qaInduced){
    const ext=ctx.getExtension('WEBGL_lose_context');
    if(ext){window.qaInduced=true;setTimeout(()=>ext.loseContext(),0)}
   }
   return ctx;
  };
 },{induce});
 const result={label,induced:induce,dimensions:null,elapsed:null,samples:[]};
 try{
  await p.goto('http://127.0.0.1:8779/'+(label==='baseline'?'base':'candidate')+'/',{waitUntil:'domcontentloaded',timeout:60000});
  assert.equal(await p.locator('meta[name=bh-build]').getAttribute('content'),build);
  const start=Date.now();
  await p.getByRole('button',{name:/jogar como convidado/i}).click();
  if(induce){
   await p.waitForFunction(()=>window.qaInduced&&window.qaLoss>0&&window.bhContextLost===true,{},{timeout:240000});
   const loss=await p.evaluate(()=>JSON.parse(sessionStorage.getItem('bh:diag-render:last-loss:v1')||'null'));
   assert(loss,'diagnóstico local');
   assert.equal(loss.samples.length,0);
   assert.equal(loss.build,build);
   assert(loss.carga&&['baixando-motor-pck','iniciando-motor','motor-iniciado','preparando-cidade','primeiros-quadros'].includes(loss.carga.fase),'fase local inicial');
   await p.getByRole('button',{name:'Copiar diagnóstico'}).waitFor({state:'visible',timeout:10000});
   assert.equal(await p.locator('#status').count(),0,'overlay antigo removido');
   await p.waitForTimeout(5000);
   assert.equal(await p.locator('#status').count(),0,'overlay não volta');
   result.loss=loss;result.dimensions=loss.canvas_realloc.dim;result.elapsed=Date.now()-start;
   console.log('STARTUP_CONTEXT_INDUCED_PASS',JSON.stringify(result));
   return result;
  }
  async function find(text,timeout){
   const begin=Date.now();
   while(Date.now()-begin<timeout){
    assert(!await p.evaluate(()=>window.qaLoss>0),'context lost before target');
    const buf=await p.screenshot({timeout:60000});
    const rows=inspect(buf);let match=rows.find(r=>text.test(norm(r.text)));
    if(match){console.log('VISIBLE',label,match.text,'sha',digest(buf));return match}
    await p.waitForTimeout(3000);
   }throw Error('UI não encontrada '+text);
  }
  const menu=await find(/jogar solo/,240000);
  result.menuMs=Date.now()-start;
  result.dimensions=await p.evaluate(()=>{let c=document.querySelector('#canvas');return [c.width,c.height,devicePixelRatio]});
  assert.deepEqual(result.dimensions,[974,677,2]);
  await p.touchscreen.tap((menu.x+menu.r)/4,(menu.y+menu.b)/4);
  const sobreviver=await find(/sobreviver/,120000);
  await p.touchscreen.tap((sobreviver.x+sobreviver.r)/4,(sobreviver.y+sobreviver.b)/4);
  const objective=await find(/coletar|fusivel|objetivos/,300000);
  result.hud=objective.text;
  await p.waitForFunction(()=>{try{return JSON.parse(sessionStorage.getItem('bh:diag-render:v1')).samples.length>0}catch{return false}},{},{timeout:120000});
  result.samples=await p.evaluate(()=>JSON.parse(sessionStorage.getItem('bh:diag-render:v1')).samples);
  assert(result.samples.length>0&&result.samples.every(s=>s.fps>0));
  assert.equal(await p.evaluate(()=>window.qaLoss),0);
  assert(!errs.length,'no script/runtime errors');
  const frame=await p.screenshot({timeout:60000});result.screenshotSHA=digest(frame);result.elapsed=Date.now()-start;
  console.log('STARTUP_WEBGL_PASS',JSON.stringify(result));
  return result;
 }catch(e){console.log('STARTUP_WEBGL_FAIL',JSON.stringify({label,induced:induce,error:String(e),...result,errors:errs}));throw e}
 finally{await b.close()}
}
(async()=>{
 let a=await qa('baseline'),c=await qa('candidate');
 assert.deepEqual(a.dimensions,c.dimensions,'same framebuffer');
 console.log('STARTUP_EQUAL_FRAMEBUFFER_PASS',JSON.stringify({baseline:a.dimensions,candidate:c.dimensions,baseMenuMs:a.menuMs,candidateMenuMs:c.menuMs}));
 await qa('candidate',true);
})().catch(e=>{console.error(e.stack);process.exitCode=1});
