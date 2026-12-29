const {chromium}=require("playwright");
const fs=require("fs");
(async()=>{
 const variant=process.argv[2], detached=variant==="candidate";
 const b=await chromium.launch({executablePath:process.env.CHROME,args:["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-dev-shm-usage"]});
 const ctx=await b.newContext({viewport:{width:896,height:414},deviceScaleFactor:2,hasTouch:true,isMobile:true,userAgent:"Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",serviceWorkers:"block"});
 const p=await ctx.newPage();p.setDefaultTimeout(60000);
 let errors=[];
 p.on("console",m=>{let v=m.text();if(/BH_CAR|KING_PNG_RG8_DECODE/.test(v))console.log(v);if(/SCRIPT ERROR|Parse Error|WebGL context lost|Shader.*[Ee]rror/.test(v)){errors.push(v);console.log("RUNTIME",v.slice(0,500))}});
 p.on("pageerror",e=>{errors.push(e.message);console.log("PAGEERROR",e.message)});
 async function check(status,limit){let now=Date.now();while(Date.now()-now<limit){let v=await p.evaluate(()=>({...window.qa,loss:window.qaLoss||0}));if(v.loss||v.status==="error")throw Error(JSON.stringify(v));if(v.status===status)return {v,ms:Date.now()-now};await new Promise(r=>setTimeout(r,500))}throw Error("timeout "+status);}
 async function cmd(v){await p.evaluate(v=>window.qaCmd=v,v)}
 async function photo(name){let pr=await p.evaluate(()=>{let c=document.querySelector("canvas#canvas");if(!c)return{ok:false};let r=c.getBoundingClientRect(),e=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return{ok:e===c&&r.width>=500&&r.height>=250,w:r.width,h:r.height,center:e?.tagName}});console.log("CANVAS_PROOF",JSON.stringify(pr));if(!pr.ok)throw Error("canvas obscured");await p.screenshot({path:name,timeout:60000});return pr}
 try{
 await p.addInitScript(d=>{window.qaDetach=d;window.qaLoss=0;document.addEventListener("webglcontextlost",()=>window.qaLoss++,true)},detached);
 await p.goto("http://127.0.0.1:8778/site-"+variant+"/",{timeout:60000});
 await p.getByRole("button",{name:/jogar como convidado/i}).click();
 await check("boot",150000);await cmd("visit");
 const ready=await check("ready",420000);await cmd("go");
 const mid=await check("photo",420000);let pr=await photo("drive-"+variant+".png");await cmd("resume");
 let prep=null;if(detached){prep=await check("prep",420000);if(!prep.v.label.startsWith("Preparando para desembarcar") || !prep.v.frame_rendered_before_decode)throw Error("feedback");const png=await p.evaluate(()=>window.qaPrepImage);if(typeof png!=="string"||png.length<1000)throw Error("missing rendered feedback capture");fs.writeFileSync("prep-rendered-"+variant+".png",Buffer.from(png,"base64"));await photo("prep-"+variant+".png");}
 const done=await check("done",600000);let pr2=await photo("exit-"+variant+".png");
 if(done.v.drive!==0||done.v.body_visible!==true||done.v.surface_count!==8||done.v.samples.some(x=>x.video<=0||x.textures<=0||x.draws<=0)||(detached&&!done.v.restore.frame_rendered_before_decode)||errors.length)throw Error("gate "+JSON.stringify({done:done.v,errors}));
 const result={variant,ready,mid,prep,done,pr,pr2};fs.writeFileSync("result-"+variant+".json",JSON.stringify(result,null,2));console.log("CAR_RESULT",JSON.stringify(result));
 }finally{await b.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
