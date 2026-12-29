const {chromium}=require("playwright");
const fs=require("fs");
(async()=>{
 const variant=process.argv[2], candidate=variant==="candidate";
 let errors=[];
 const b=await chromium.launch({executablePath:process.env.CHROME,args:["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-dev-shm-usage"]});
 const ctx=await b.newContext({viewport:{width:896,height:414},deviceScaleFactor:2,hasTouch:true,isMobile:true,userAgent:"Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",serviceWorkers:"block"});
 const p=await ctx.newPage();
 p.on("console",m=>{const v=m.text();if(/BH_FLIGHT_WEB|BH_INICIO_ETAPA/.test(v))console.log(v);if(/SCRIPT ERROR|Parse Error|WebGL context lost|Shader.*[Ee]rror|[Ee]rror.*[Ss]hader/.test(v)){errors.push(v);console.log("RUNTIME",v.slice(0,800))}});
 p.on("pageerror",e=>{errors.push(e.message);console.log("PAGEERROR",e.message)});
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 async function check(label,predicate,timeout){
  const now=Date.now();let state={};
  while(Date.now()-now<timeout){
   state=await p.evaluate(()=>({...window.qa,loss:window.qaLoss||0}));
   if(state.loss||state.lost||state.erro)throw Error(label+" "+JSON.stringify(state));
   if(predicate(state)){console.log("PASS",label,Date.now()-now);return state}
   await sleep(1000);
  }
  throw Error("timeout "+label+" "+JSON.stringify(state));
 }
 async function cmd(c){await p.evaluate(s=>window.cmd=s,c)}
 try{
  await p.addInitScript(v=>{window.qaCandidate=v;window.qaLoss=0;document.addEventListener("webglcontextlost",()=>window.qaLoss++,true)},candidate);
  await p.goto("http://127.0.0.1:8778/",{timeout:60000});
  await p.evaluate(()=>window.jogarBH());
  await check("boot",v=>v.status==="boot",150000);
  await cmd("visit");
  await check("visit",v=>v.status==="ready"&&v.active,360000);
  await cmd("fixture");
  await check("jet",v=>v.status==="voo"&&v.skin===652,120000);
  await check("flight photo",v=>v.status==="foto",420000);
  await p.screenshot({path:variant+"-150.png",timeout:60000});
  await cmd("resume");
  const v=await check("route done",v=>v.status==="done"&&v.frame===450&&v.fase===2&&v.alt>0,700000);
  await p.screenshot({path:variant+"-450.png",timeout:60000});
  if(v.samples.length!==6||v.samples.some(x=>x.draw_calls<=0||x.video<=0||x.p95_ms<=0))throw Error("invalid frame evidence");
  if(candidate&&v.urgent_frames!==0)throw Error("urgent materials remain");
  if(candidate&&v.samples.at(-1).lotes<=0)throw Error("residence not called");
  if(errors.length)throw Error("runtime errors "+errors.length);
  fs.writeFileSync(variant+"-result.json",JSON.stringify(v,null,2));
  console.log("WEBGL2_FLIGHT_PASS",variant,JSON.stringify(v));
 }finally{await b.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
