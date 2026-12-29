const {chromium}=require("playwright");
const fs=require("fs");
(async()=>{
 const variant=process.argv[2], leg=process.argv[3], candidate=variant==="candidate";
 let errors=[];
 const b=await chromium.launch({executablePath:process.env.CHROME,args:["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-dev-shm-usage"]});
 const ctx=await b.newContext({viewport:{width:896,height:414},deviceScaleFactor:2,hasTouch:true,isMobile:true,userAgent:"Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",serviceWorkers:"block"});
 const p=await ctx.newPage();p.setDefaultTimeout(60000);
 p.on("console",m=>{const v=m.text();if(/BH_FLIGHT_WEB|BH_INICIO_ETAPA/.test(v))console.log(v);if(/SCRIPT ERROR|Parse Error|WebGL context lost|Shader.*[Ee]rror|[Ee]rror.*[Ss]hader/.test(v)){errors.push(v);console.log("RUNTIME",v.slice(0,800))}});
 p.on("pageerror",e=>{errors.push(e.message);console.log("PAGEERROR",e.message)});
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 async function check(label,predicate,timeout){
  const now=Date.now();let state={};
  while(Date.now()-now<timeout){
   state=await p.evaluate(()=>({...window.qa,loss:window.qaLoss||0}));
   if(state.loss||state.lost||state.erro)throw Error(label+" "+JSON.stringify(state));
   if(predicate(state)){console.log("PASS",label,Date.now()-now);return {state,elapsed:Date.now()-now}}
   await sleep(600);
  }
  throw Error("timeout "+label+" "+JSON.stringify(state));
 }
 async function cmd(c){await p.evaluate(s=>window.cmd=s,c)}
 async function canvasProof(){
  return p.evaluate(()=>{
   const c=document.querySelector("canvas#canvas");if(!c)return {ok:false,reason:"canvas missing"};
   const r=c.getBoundingClientRect(),s=getComputedStyle(c);
   const e=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
   return {ok:(e===c||c.contains(e))&&s.visibility==="visible"&&s.display!=="none"&&r.width>=500&&r.height>=250,center:e?.tagName,centerId:e?.id,w:r.width,h:r.height};
  })
 }
 try{
  await p.addInitScript(v=>{window.qaCandidate=v;window.qaLoss=0;document.addEventListener("webglcontextlost",()=>window.qaLoss++,true)},candidate);
  await p.goto("http://127.0.0.1:8778/site-"+variant+"/",{timeout:60000});
  await p.getByRole("button",{name:/jogar como convidado/i}).click();
  const boot=await check("boot",v=>v.status==="boot",150000);
  await cmd("visit");
  const visit=await check("visit",v=>v.status==="ready"&&v.active,360000);
  await cmd("fixture");
  await check("jet",v=>v.status==="voo"&&v.skin===652,120000);
  const route=await check("flight 150",v=>v.status==="foto"&&v.frame===150&&v.fase===2&&v.alt>0,420000);
  const v=route.state;
  const visual=await canvasProof();console.log("CANVAS_PROOF",JSON.stringify(visual));
  if(!visual.ok)throw Error("canvas obscured "+JSON.stringify(visual));
  await p.screenshot({path:"flight-"+leg+"-"+variant+".png",timeout:60000});
  if(v.samples.length!==2||v.samples.some(x=>x.draw_calls<=0||x.video<=0||x.p95_ms<=0)||errors.length)throw Error("invalid renderer evidence");
  if(candidate&&(v.urgent_frames!==0||v.samples.at(-1).lotes<=0))throw Error("residence gate");
  const result={leg,variant,boot_ms:boot.elapsed,visit_ms:visit.elapsed,flight_ms:route.elapsed,visual,state:v};
  fs.writeFileSync("result-"+leg+"-"+variant+".json",JSON.stringify(result,null,2));
  console.log("PAIRED_RESULT",JSON.stringify(result));
 }finally{await b.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
