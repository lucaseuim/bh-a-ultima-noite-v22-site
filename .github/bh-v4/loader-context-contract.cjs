const vm=require('node:vm'),assert=require('node:assert/strict'),fs=require('node:fs');
function deferred(){let resolve,reject;let p=new Promise((a,b)=>{resolve=a;reject=b});return {p,resolve,reject}}
const tick=async()=>{for(let i=0;i<12;i++)await Promise.resolve()};
function runHarness(html){
 const build=html.match(/meta name="bh-build" content="([a-f0-9]{16})"/)?.[1];assert(build);
 let time=10000, id=0, log=[],nodes={}, timers=new Map(), stores=new Map(), go=deferred(), identity=deferred(), onProgress, startCalls=0;
 function elem(name){return {name,classList:{add(){}},children:[],style:{setProperty(k,v){this[k]=v}},listeners:{},width:300,height:150,clientWidth:974,clientHeight:677,value:0,remove(){this.removed=true;},append(...children){this.children.push(...children)},setAttribute(){},addEventListener(k,f){this.listeners[k]=f},getBoundingClientRect(){return {width:974,height:677}},matches(){return false}}}
 const doc={hidden:false,body:elem('body'),createElement:name=>elem(name),getElementById(name){return nodes[name]??=elem(name)},querySelector(q){if(q.includes('bh-build'))return {content:build};return null},addEventListener(){},activeElement:null};
 const ss={setItem(k,v){stores.set(k,v)},getItem(k){return stores.get(k)??null},removeItem(k){stores.delete(k)}};
 class Engine {static isFetchAvailable(){return true} static isSecureContext(){return true} startGame(o){startCalls++;onProgress=o.onProgress;return go.p}}
 const win={Engine,bhIdentidadePronta:identity.p,bhPerfil:'guest',bhLer:()=>null,bhCongelar:()=>{win.froze=(win.froze||0)+1},navigator:{userAgent:'iPhone',platform:'iPhone',maxTouchPoints:5},alert(){},addEventListener(){},devicePixelRatio:2,visualViewport:{addEventListener(){}},location:{search:'',href:'https://example.test/',reload(){win.reloaded=true},assign(){win.reloaded=true}},Date:{now:()=>time},URLSearchParams,DecompressionStream:class{},WebAssembly:{},MutationObserver:class{observe(){}},sessionStorage:ss,localStorage:ss,console:{info(...a){log.push(a)},error(...a){log.push(a)}},document:doc,setTimeout(fn,delay){let key=++id;timers.set(key,{fn,delay});return key},clearTimeout(key){timers.delete(key)},window:null};
 win.window=win;
 const ctx=vm.createContext(win);
 const recover=html.match(/<script id="bh-recovery">([\s\S]+?)<\/script>/)[1];
 const engine=html.match(/<script>\s*(window\.jogarBH=function\(\)\{[\s\S]+?)<\/script>/)[1];
 vm.runInContext(recover,ctx);vm.runInContext(engine,ctx);
 const canvas=doc.getElementById('canvas');let event={preventDefault(){win.defaultPrevented=true}};
 return {win,nodes,doc,go,identity,timers,stores,start:()=>win.jogarBH(),progress:(n,total)=>onProgress(n,total),startCalls:()=>startCalls,loss:()=>canvas.listeners.webglcontextlost(event),advance:ms=>{time+=ms},phase:()=>JSON.parse(stores.get('bh:diag-render:last-loss:v1')),flight:()=>win.bhRegistrarPerf({cenario:'Praça da Estação',modo:'visita',cam_jato:true,video:381728276,fps:26.57}),fireTimers:()=>{for(let [k,v] of [...timers]){timers.delete(k);v.fn()}}};
}
async function test(html,candidate){
 let checks=[];
 const ok=(name,f)=>{try{f();checks.push([name,true])}catch(e){checks.push([name,false,e.message])}};
 let h=runHarness(html);h.start();await tick();h.identity.resolve();await tick();h.progress(100,200);h.advance(33929);h.loss();let d=h.phase();
 ok('freeze once and event prevented',()=>{assert.equal(h.win.froze,1);assert.equal(h.win.defaultPrevented,true)});
 ok('empty sample and current build',()=>{assert.equal(d.samples.length,0);assert.equal(d.build,html.match(/meta name="bh-build" content="([a-f0-9]{16})"/)[1])});
 ok('early loss removes loader',()=>assert.equal(h.nodes.status.removed,true));
 ok('no loader watchdog after loss',()=>assert.equal(h.timers.size,0));
 if(candidate)ok('stage and progress on early loss',()=>{assert.equal(d.carga.fase,'baixando-motor-pck');assert.equal(d.carga.percentual,50);assert.equal(d.carga.decorrido_ms,33929)});
 h.progress(199,200);h.fireTimers();h.go.reject(Error('GPU lost'));await tick();
 ok('late progress or rejection cannot reactivate loader',()=>assert.equal(h.nodes.status.removed,true));
 ok('single dialog/freeze',()=>{h.loss();assert.equal(h.win.froze,1);assert.equal(h.doc.body.children.length,1)});
 ok('no automatic reload',()=>assert.equal(h.win.reloaded,undefined));
 h=runHarness(html);h.start();h.loss();h.identity.resolve();await tick();ok('no start if already lost waiting identity',()=>assert.equal(h.startCalls(),0));
 h=runHarness(html);h.start();h.identity.resolve();await tick();h.progress(200,200);h.go.resolve();await tick();ok('normal engine starts and removes overlay',()=>{assert.equal(h.startCalls(),1);assert.equal(h.nodes.status.removed,true)});
 h.win.bhInicioPreparacao();h.advance(500);h.win.bhFimPreparacao();h.loss();d=h.phase();if(candidate)ok('before first gameplay sample phase is distinct',()=>{assert.equal(d.carga.fase,'primeiros-quadros');assert.equal(d.samples.length,0)});
 h=runHarness(html);h.start();h.identity.resolve();await tick();h.go.resolve();await tick();h.flight();h.flight();h.flight();h.flight();h.loss();d=h.phase();
 ok('flight telemetry stays three records',()=>{assert.equal(d.samples.length,3);assert.equal(d.samples[0].cenario,'Praça da Estação');assert.equal(d.samples[0].video,381728276);assert.equal(d.samples[0].cam_jato,true)});
 if(candidate)ok('flight phase preserved',()=>assert.equal(d.carga.fase,'partida'));
 ok('diagnostic retains no profile or credentials',()=>{assert(!JSON.stringify(d).includes('bhPerfil'));assert(!JSON.stringify(d).includes('senha'));assert(!JSON.stringify(d).includes('guest'))});
 console.log(candidate?'BH_LOADER_CONTEXT_CONTRACT':'BASELINE',checks.filter(c=>c[1]).length+'/'+checks.length,JSON.stringify(checks));
 if(candidate&&checks.some(c=>!c[1]))process.exitCode=1;
}
(async()=>{if(process.argv[2])await test(fs.readFileSync(process.argv[2],'utf8'),false);await test(fs.readFileSync('dist/index.html','utf8'),true)})().catch(e=>{console.error(e);process.exitCode=1});
