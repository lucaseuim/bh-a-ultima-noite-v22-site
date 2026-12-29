const {chromium}=require("playwright");
const fs=require("fs");
(async()=>{
 const errors=[];
 const b=await chromium.launch({executablePath:process.env.CHROME,args:["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-dev-shm-usage"]});
 const ctx=await b.newContext({viewport:{width:896,height:414},deviceScaleFactor:2,hasTouch:true,isMobile:true,userAgent:"Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",serviceWorkers:"block"});
 const p=await ctx.newPage();p.setDefaultTimeout(60000);
 await ctx.grantPermissions(["clipboard-read","clipboard-write"],{origin:"http://127.0.0.1:8778"});
 await p.route("**/*",r=>r.request().url().startsWith("http://127.0.0.1:8778/")?r.continue():r.abort());
 p.on("console",m=>{const v=m.text();if(/BH_FLIGHT_WEB|BH_INICIO_ETAPA|BH_CONTEXT_LOST/.test(v))console.log(v);if(/SCRIPT ERROR|Parse Error|Shader.*[Ee]rror|[Ee]rror.*[Ss]hader/.test(v)){errors.push(v);console.log("RUNTIME",v.slice(0,800))}});
 p.on("pageerror",e=>{errors.push(e.message);console.log("PAGEERROR",e.message)});
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 async function check(label,predicate,timeout){
  const now=Date.now();let state={};
  while(Date.now()-now<timeout){
   state=await p.evaluate(()=>({...window.qa,loss:window.qaLoss||0}));
   if(state.loss||state.lost||state.erro)throw Error(label+" "+JSON.stringify(state));
   if(predicate(state)){console.log("PASS",label,Date.now()-now);return {state,elapsed:Date.now()-now}}
   await sleep(500);
  }
  throw Error("timeout "+label+" "+JSON.stringify(state));
 }
 const getDiag=()=>p.evaluate(()=>JSON.parse(sessionStorage.getItem("bh:diag-render:v1")||"{}"));
 const assert=(v,m)=>{if(!v)throw Error(m);console.log("PASS",m)};
 try{
  await p.addInitScript(()=>{window.qaLoss=0;document.addEventListener("webglcontextlost",()=>window.qaLoss++,true)});
  await p.goto("http://127.0.0.1:8778/site/",{timeout:60000});
  await p.getByRole("button",{name:/jogar como convidado/i}).click();
  const boot=await check("boot",v=>v.status==="boot",150000);
  await p.evaluate(()=>window.cmd="visit");
  const visit=await check("visit",v=>v.status==="ready"&&v.active,240000);
  await p.evaluate(()=>window.cmd="fixture");
  await check("jet",v=>v.status==="voo"&&v.skin===652,120000);
  const route=await check("flight 150",v=>v.status==="foto"&&v.frame===150&&v.fase===2&&v.alt>0,420000);
  const visual=await p.evaluate(()=>{const c=document.querySelector("canvas#canvas");const r=c.getBoundingClientRect(),s=getComputedStyle(c);const e=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {ok:e===c&&s.visibility==="visible"&&s.display!=="none"&&r.width>=500&&r.height>=250,center:e?.tagName,w:r.width,h:r.height}});
  assert(visual.ok,"canvas visivel");await p.screenshot({path:"flight.png"});
  const diag=await getDiag();
  const flightRows=diag.samples?.filter(x=>x.cam_jato===true)||[];
  assert(flightRows.length>0,"amostra real Godot voo");
  assert(flightRows.every(x=>[x.cam_pos,x.cam_rot,x.jato_pos].every(v=>Array.isArray(v)&&v.length===3&&v.every(n=>Number.isFinite(n)&&n%5===0))&&Number.isFinite(x.cam_far)&&Number.isFinite(x.cam_fov)&&Number.isFinite(x.frame)&&x.video>0&&x.draw_calls>0&&x.jato_fase===2),"cam/voo/VRAM/frame");
  assert(diag.samples.length<=3,"ring tres");
  const before=flightRows.at(-1).canvas_realloc.n;
  await p.evaluate(()=>{sessionStorage.setItem("bh:qa-sentinel","KEEP");localStorage.setItem("bh:qa-sentinel","KEEP");});
  await p.setViewportSize({width:904,height:466});
  await p.waitForTimeout(1100);
  const resize=await p.evaluate(()=>{const c=document.getElementById("canvas");return [c.width,c.height]});
  // Induce actual context loss through the browser's standard extension; not a physical crash.
  const extension=await p.evaluate(()=>{const c=document.getElementById("canvas");const gl=c.getContext("webgl2");const ext=gl?.getExtension("WEBGL_lose_context");if(!ext)return false;ext.loseContext();return true});
  assert(extension,"WEBGL_lose_context disponivel");
  await p.getByRole("button",{name:"Copiar diagnóstico"}).waitFor({timeout:30000});
  const loss=await p.evaluate(()=>JSON.parse(sessionStorage.getItem("bh:diag-render:last-loss:v1")));
  assert(loss.canvas_realloc.n>before&&JSON.stringify(loss.canvas_realloc.dim)===JSON.stringify(resize),"resize real contabilizado");
  assert(loss.canvas_realloc.ultima.t>0&&loss.canvas_realloc.ultima.de.length===2&&loss.canvas_realloc.ultima.para.length===2,"resize anterior/novo/timestamp");
  assert(loss.saved===false&&loss.convite===false&&["webglcontextlost","engine-alert"].includes(loss.cause),"perda visita sem salvamento");
  assert(await p.evaluate(()=>sessionStorage.getItem("bh:qa-sentinel")==="KEEP"&&localStorage.getItem("bh:qa-sentinel")==="KEEP"),"dados originais preservados");
  await p.getByRole("button",{name:"Copiar diagnóstico"}).click();
  await p.waitForTimeout(500);
  const copied=await p.evaluate(async()=>{try{return await navigator.clipboard.readText()}catch{return document.querySelector("textarea[aria-label='Diagnóstico técnico local']")?.value||""}});
  const parsed=JSON.parse(copied);
  assert(JSON.stringify(parsed)===JSON.stringify(loss),"copia manual coincide");
  assert(JSON.stringify(loss).length<=4096&&!JSON.stringify(loss).includes("KEEP"),"limite e privacidade");
  assert(loss.samples.every(x=>!["nick","uid","senha","room","chat","audio","checkpoint","perfil"].some(k=>Object.hasOwn(x,k))),"whitelist sem dados pessoais");
  assert(errors.length===0,"sem erros runtime anteriores");
  const result={boot_ms:boot.elapsed,visit_ms:visit.elapsed,flight_ms:route.elapsed,visual,flight:route.state,diag,loss,copy:true,induced:true,errors};
  fs.writeFileSync("result.json",JSON.stringify(result,null,2));console.log("DIAG_RESULT",JSON.stringify(result));
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
