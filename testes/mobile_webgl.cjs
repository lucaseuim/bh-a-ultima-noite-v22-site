const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const path=require('node:path'),root=process.argv[2]||path.join(__dirname,'../dist');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),worker=fs.readFileSync(path.join(root,'index.service.worker.js'),'utf8');
const rec=html.match(/<script id="bh-recovery">([\s\S]*?)<\/script>/)[1];
const store=new Map([['bh:rtc-sala:p:qa','ABC234']]),sessionStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
const ev={},nodes=[];let reloads=0;
const window={bhPerfil:'p:qa',bhLer:()=>'',alert(){},sessionStorage};
const document={getElementById:()=>({addEventListener:(k,f)=>ev[k]=f}),addEventListener(){},createElement:()=>({style:{},children:[],append(...n){this.children.push(...n)},setAttribute(){}}),body:{append:n=>nodes.push(n)}};
vm.runInNewContext(rec,{window,document,sessionStorage,Date,console:{info(){}},location:{reload:()=>reloads++},setTimeout,clearTimeout});
ev.webglcontextlost({preventDefault(){}});assert.match(nodes[0].children[0].textContent,/convite foi preservado/);assert.equal(reloads,0);
nodes[0].children[1].onclick();assert.equal(reloads,1);assert.equal(window.bhConsumirRetomada(),true);assert.equal(store.get('bh:rtc-sala:p:qa'),'ABC234');
const raw=html.match(/window.bhProtecao=\(\)=>[^;]+;/)[0];let location={search:''};vm.runInNewContext(raw,{window,location,URLSearchParams});assert.equal(window.bhProtecao(),false);location.search='?teste-grafico=leve';assert.equal(window.bhProtecao(),true);
const code=html.slice(html.indexOf('  let ultimaMedidaBH'),html.indexOf('\n  ajustarCanvas();'));
let width=896,height=414,writes=0,hidden=false,focus=false;const cv={getBoundingClientRect:()=>({width,height}),get width(){return this.w||0},set width(v){this.w=v;writes++},get height(){return this.h||0},set height(v){this.h=v;writes++}};
const c={canvasBH:cv,iosBH:true,testeGrafico:'nitido',window:{devicePixelRatio:2},document:{get hidden(){return hidden},get activeElement(){return {matches:()=>focus}}}};
vm.createContext(c);vm.runInContext(code+'\nthis.resize=ajustarCanvas;',c);c.resize();assert.equal(writes,2);assert.ok(cv.width>=896);height=402;c.resize();assert.equal(writes,2);hidden=true;width=1000;c.resize();assert.equal(writes,2);hidden=false;focus=true;c.resize();assert.equal(writes,2);focus=false;c.resize();assert.equal(writes,4);
async function checkUA(ua,expected){const events={},base='https://example.com/bh/';let puts=0;const fetch=async()=>new Response('data');const self={navigator:{userAgent:ua},registration:{scope:base},addEventListener:(k,f)=>events[k]=f,fetch};const cache={match:async()=>undefined,put:async()=>{puts++}};vm.runInNewContext(worker,{self,caches:{open:async()=>cache},fetch,URL,Request,Response,Headers});let promise;const pack=JSON.parse(html.match(/const GODOT_CONFIG = (.*?);/)[1]).mainPack;events.fetch({request:{url:base+pack,method:'GET',mode:'cors'},respondWith:p=>promise=p});assert.equal(await (await promise).text(),'data');assert.equal(puts,expected);}
(async()=>{await checkUA('iPhone',0);await checkUA('Android',0);await checkUA('Desktop',1);console.log('BH: convite recuperável, modo nítido preservado, resize estável e cache móvel sem clone.');})().catch(e=>{console.error(e);process.exitCode=1});