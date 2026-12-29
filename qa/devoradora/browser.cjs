const {chromium}=require("playwright");const fs=require("fs");
(async()=>{const errors=[];const b=await chromium.launch({executablePath:process.env.CHROME,args:["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-dev-shm-usage"]});
const ctx=await b.newContext({viewport:{width:896,height:414},deviceScaleFactor:2,hasTouch:true,isMobile:true,userAgent:"Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",serviceWorkers:"block"});
const p=await ctx.newPage();p.setDefaultTimeout(60000);await p.route("**/*",r=>r.request().url().startsWith("http://127.0.0.1:8778/")?r.continue():r.abort());
p.on("console",m=>{const v=m.text();if(/BH_INICIO_ETAPA/.test(v))console.log(v);if(/SCRIPT ERROR|Parse Error|Shader.*[Ee]rror|[Ee]rror.*[Ss]hader/.test(v))errors.push(v)});
p.on("pageerror",e=>errors.push(e.message));
await p.addInitScript(()=>{window.qaLoss=0;document.addEventListener("webglcontextlost",()=>window.qaLoss++,true)});
async function check(label,phase,ms){const start=Date.now();for(;Date.now()-start<ms;){let s=await p.evaluate(()=>({v:window.qaDev,loss:window.qaLoss}));if(s.loss||s.v?.phase==="fail")throw Error(JSON.stringify(s));if(s.v?.phase===phase){if(!s.v.ok)throw Error("not ok "+JSON.stringify(s));console.log("PASS",label,JSON.stringify(s));return s.v;}await new Promise(r=>setTimeout(r,500));}throw Error("timeout "+label)};
async function shot(name){const v=await p.evaluate(()=>{const c=document.getElementById("canvas");if(!c)return false;const r=c.getBoundingClientRect(),s=getComputedStyle(c);return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===c&&s.visibility==="visible"&&s.display!=="none"&&r.width>=500});if(!v)throw Error("canvas not visible");await p.screenshot({path:name})}
try{await p.goto("http://127.0.0.1:8778/site/",{timeout:60000});await p.getByRole("button",{name:/jogar como convidado/i}).click();
const menu=await check("guest menu Devoradora","menu",180000);if(menu.owner||!menu.guest)throw Error("owner gate regression");await shot("menu.png");await p.evaluate(()=>{window.qaDevCommand="start"});
const game=await check("partida solo Devoradora e transformação","game",360000);if(game.owner||game.visit||!game.transform||!game.active||game.draw<=0||errors.length)throw Error(JSON.stringify({game,errors}));await shot("game.png");fs.writeFileSync("result.json",JSON.stringify({menu,game,errors},null,2));console.log("DEVORADORA_WEBGL_PASS");
}finally{await b.close()}})().catch(e=>{console.error(e.stack);process.exitCode=1});
