const {chromium}=require("playwright");
const fs=require("fs"),path=require("path");
const route=Number(process.env.ROUTE||1), output="out";
fs.mkdirSync(output,{recursive:true});
const pad=n=>String(n).padStart(2,"0");
const SELECT={7:[1,5],8:[4],9:[3]};const selected=SELECT[route];if(!selected)throw Error("unselected smoke route");
const ids=p=>selected.map(i=>"R"+pad(route)+"-A"+pad(i)+"-"+(p===652?"KING":"DAVI"));
async function session(variant,profile){
 const expected=ids(profile), sequence=Array.from({length:Math.max(...selected)},(_,i)=>"R"+pad(route)+"-A"+pad(i+1)+"-"+(profile===652?"KING":"DAVI")), dir=path.join(output,variant,profile===652?"KING":"DAVI");
 fs.mkdirSync(dir,{recursive:true});
 const b=await chromium.launch({executablePath:process.env.CHROME,args:["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-dev-shm-usage"]});
 const ctx=await b.newContext({viewport:{width:896,height:414},deviceScaleFactor:2,hasTouch:true,isMobile:true,userAgent:"Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",serviceWorkers:"block"});
 const p=await ctx.newPage();p.setDefaultTimeout(60000);
 let current=expected[0], errors=[], results={}, done=null, failure=null;
 p.on("console",m=>{
  const v=m.text();
  if(/SCRIPT ERROR|Parse Error|WebGL context lost|CONTEXT_LOST_WEBGL|Shader.*[Ee]rror|^ERROR:/i.test(v)){
   errors.push({case:current,text:v.slice(0,1000)});console.log("RUNTIME",variant,profile,current,v.slice(0,350));
  }
 });
 p.on("pageerror",e=>{errors.push({case:current,text:e.message});console.log("PAGEERROR",variant,current,e.message)});
 async function getState(){return await p.evaluate(()=>({...window.qa,loss:window.qaLoss||0}))}
 async function check(status,id,limit,n){
  let t=Date.now();
  while(Date.now()-t<limit){
   const v=await getState();
   if(v.loss||v.status==="error")throw Error(JSON.stringify(v));
   if(v.status===status&&(!id||v.id===id||v.case?.id===id)&&(!n||v.n===n))return v;
   if(v.status==="done"&&status!=="done")throw Error("case omitted "+id);
   await new Promise(r=>setTimeout(r,400));
  }
  throw Error("timeout "+status+" "+id);
 }
 async function renderCheckpoint(id,stage){
  const v=await getState();const e=errors.filter(x=>x.case===id);
  if(v.loss||v.status==="error"||e.length)throw Error("render checkpoint "+stage+" "+id+" "+JSON.stringify({loss:v.loss,status:v.status,errors:e}));
  return {stage,qaLoss:v.loss||0,consoleErrors:e.length,status:v.status};
 }
 async function cmd(s){await p.evaluate(s=>window.qaCmd=s,s)}
 async function shot(id,num){
  const proof=await p.evaluate(()=>{
   const c=document.querySelector("canvas#canvas");if(!c)return {ok:false,reason:"canvas absent"};
   const r=c.getBoundingClientRect(), elem=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
   return {ok:elem===c&&r.width>=500&&r.height>=250,w:r.width,h:r.height,center:elem?.tagName,backing:[c.width,c.height]}
  });
  const file=path.join(dir,id+"-"+num+".png");await p.screenshot({path:file,timeout:60000});
  return {...proof,file};
 }
 try{
  await p.addInitScript(({route,profile,variant})=>{
   window.qaRoute=route;window.qaProfile=profile;window.qaVariant=variant;window.qaLoss=0;
   document.addEventListener("webglcontextlost",()=>window.qaLoss++,true);
  },{route,profile,variant});
  await p.goto("http://127.0.0.1:8778/site-"+variant+"/",{timeout:60000});
  await p.getByRole("button",{name:/jogar como convidado/i}).click();
  await check("boot",null,180000);await cmd("visit");
  for(const id of sequence){
   current=id;
   const v=await check("case",id,300000);
   const x=v.case;
   if(!expected.includes(id)){
    if(x.status!=="PASS"||x.profile!==profile||x.route!==route||x.variant!==variant||errors.some(e=>e.case===id))throw Error("prerequisite failed "+id+" "+x.reason);
    await cmd(id+"-capture-2");await check("shot",id,60000,2);
    await cmd(id+"-capture-3");await check("shot",id,60000,3);await renderCheckpoint(id,"setup-only");await cmd(id+"-next");console.log("SETUP_ONLY",variant,id,x.status);continue;
   }
   results[id]={...x,shots:[],frame_states:[]};
   if(x.profile!==profile||x.route!==route||x.variant!==variant)throw Error("identity mismatch "+id);
   results[id].shots.push(await shot(id,1));
   await cmd(id+"-capture-2");let s=await check("shot",id,60000,2);results[id].frame_states.push(s.state);results[id].shots.push(await shot(id,2));
   await cmd(id+"-capture-3");s=await check("shot",id,60000,3);results[id].frame_states.push(s.state);results[id].shots.push(await shot(id,3));
   results[id].post_capture_checkpoint=await renderCheckpoint(id,"after-third-photo");
   console.log("CASE",variant,id,x.status,JSON.stringify(x.metrics),results[id].shots.every(q=>q.ok)?"VISIBLE":"OBSCURED");
   fs.writeFileSync(path.join(dir,"partial.json"),JSON.stringify({results,errors},null,2));
   if(id!==sequence[sequence.length-1]||Math.max(...selected)===5)await cmd(id+"-next");
  }
  if(Math.max(...selected)<5){results[current].terminal_checkpoint=await renderCheckpoint(current,"before-final-result");return;}
  done=await check("done",null,120000);
  results[current].terminal_checkpoint=await renderCheckpoint(current,"before-final-result");
  const final=Object.fromEntries(done.results.map(x=>[x.id,x]));
  for(const id of expected){
   if(!final[id])throw Error("missing final "+id);
   results[id]={...results[id],...final[id],shots:results[id].shots,frame_states:results[id].frame_states};
  }
 } catch(e){
  failure=e.message;console.log("SESSION_FAILED",variant,profile,current,failure.slice(0,600));
  try{const v=await getState();if(v.loss)errors.push({case:current,text:"contextlost "+v.loss});}catch(_){}
 } finally{
  if(!failure){try{const checkpoint=await renderCheckpoint(current,"before-writing-result");if(results[current])results[current].write_checkpoint=checkpoint;}catch(e){failure=e.message;console.log("TERMINAL_CHECKPOINT_FAILED",variant,profile,current,failure.slice(0,600));}}
  for(const id of expected){
   if(!results[id])results[id]={id,profile,variant,route,status:id===current&&failure?"FAIL":"NOT_TESTED",reason:id===current?failure||"case missing":"session unavailable",shots:[],frame_states:[]};
   const relevant=errors.filter(x=>x.case===id);
   if(relevant.length){results[id].runtime_errors=relevant;results[id].status="FAIL";}
   if(results[id].status==="PASS"&&(!results[id].shots||results[id].shots.length!==3||!results[id].shots.every(q=>q.ok)))results[id].status="FAIL",results[id].reason="canvas screenshot not visible";
   if(results[id].status==="PASS"&&(!results[id].post_capture_checkpoint||results[id].post_capture_checkpoint.qaLoss!==0||results[id].post_capture_checkpoint.consoleErrors!==0))results[id].status="FAIL",results[id].reason="post-photo qaLoss/console checkpoint missing or failed";
   if(results[id].status==="PASS"&&id===expected[expected.length-1]&&(!results[id].terminal_checkpoint||!results[id].write_checkpoint))results[id].status="FAIL",results[id].reason="terminal qaLoss/console checkpoint failed";
   if(results[id].status==="PASS"&&(!results[id].metrics||results[id].metrics.frames<8||results[id].metrics.draw_p95<=0||results[id].metrics.video_peak<=0||results[id].metrics.texture_peak<=0))results[id].status="FAIL",results[id].reason="invalid render metrics";
   if(failure&&id===current&&results[id].status==="PASS")results[id].status="FAIL",results[id].reason=failure;
  }
  fs.writeFileSync(path.join(dir,"result.json"),JSON.stringify({route,variant,profile,failure,errors,results:Object.values(results)},null,2));
  await b.close();
 }
}
(async()=>{
 const order=route%2?[["base",0],["candidate",0],["candidate",652],["base",652]]:[["candidate",0],["base",0],["base",652],["candidate",652]];
 for(const [v,p] of order)await session(v,p);
})().catch(e=>{console.error(e.stack);process.exitCode=1});
