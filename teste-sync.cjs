const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const source=name=>fs.readFileSync('dist/'+name+'.js','utf8')
function device(){
 const db=new Map(),store=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)}}
 const c=vm.createContext({crypto,TextEncoder,TextDecoder,Uint8Array,btoa,atob,db,localStorage:store(),sessionStorage:store(),confirm:()=>true,addEventListener(){}})
 c.window=c
 vm.runInContext(source('perfil')+'\ncopiaPerfil=async(k,v)=>v===undefined?db.get(k):db.set(k,v)',c)
 c.el={}
 c.document={getElementById:id=>c.el[id]??={value:'',hidden:false,close(){}}}
 c.el.perfil={nome:{value:'Lucas'},senha:{value:'senha-de-teste'}}
 c.el.msg={}
 Object.assign(c,{setTimeout,clearTimeout,AbortController})
 vm.runInContext(source('sincronizar').replace('const $=','Object.assign(window,{pack,restore});const $='),c)
 return c
}
async function test(){
 const a=device(),b=device(),p='senha-de-teste',n='Lucas',k='bh:modelo:p:lucas',game='bh:retomar:3:p:lucas'
 await a.abrir(n,p,true,false,500)
 a.localStorage.setItem(k,'625')
 a.localStorage.setItem(game,JSON.stringify({time:Date.now()-10000,data:'YQ==',online:false,owner:'p:lucas'}))
 const raw=await a.pack(n,p)
 assert(!raw.includes('lucas'))
 await assert.rejects(b.restore(n,'errada123',raw))
 await assert.rejects(b.restore('Outro',p,raw))
 await assert.rejects(b.restore(n,p,raw.slice(0,-5)))
 assert.equal(b.db.size,0)
 await b.restore('lucas',p,raw)
 assert.equal((await b.abrir(n,p,false)).xp,500)
 assert.equal(b.localStorage.getItem(k),'625')
 assert.equal(JSON.parse(b.localStorage.getItem(game)).data,'YQ==')
 await (await b.abrir(n,p,false)).salvar(800)
 b.localStorage.setItem(game,JSON.stringify({time:Date.now(),data:'Yg==',owner:'p:lucas',online:false}))
 const direct=await a.pack(n,p,':BH:ABCD')
 await assert.rejects(b.restore(n,p,direct,':BH:WXYZ'))
 await b.restore(n,p,direct,':BH:ABCD')
 assert.equal((await b.abrir(n,p,false)).xp,800)
 assert.equal(JSON.parse(b.localStorage.getItem(game)).data,'Yg==')
 const c=device()
 await c.abrir(n,'diferente',true,false,26)
 await assert.rejects(c.restore(n,p,raw))
 assert.equal((await c.abrir(n,'diferente',false)).xp,26)
 console.log('PASS transferência, senha, perfil, conflito, código, XP, modelo, partida')
}
test().catch(e=>{console.error(e);process.exitCode=1})
async function rtc(){
 let root,host,guest
 const a=device(),b=device()
 const fakeFetch=async(url,options)=>{
  const path=url.split('/salas/')[1]?.split('.json')[0].split('/').slice(1)
  const value=options.body&&JSON.parse(options.body)
  if(!path)return Response.json({localId:'player',idToken:'test'})
  if(options.method==='DELETE')return Response.json(null)
  if(options.method==='PUT'){
   if(!path.length)root=value
   else (root[path[0]]??={})[2]=value
  }
  return Response.json(root)
 }
 class Peer{
  iceGatheringState='complete'
  createDataChannel(label){
   host={label,send:data=>setImmediate(()=>guest.onmessage?.({data}))}
   guest={label,send:data=>setImmediate(()=>host.onmessage?.({data}))}
   return host
  }
  createOffer(){return {sdp:'offer'}}
  createAnswer(){return {sdp:'answer'}}
  setLocalDescription(s){this.localDescription=s}
  setRemoteDescription(s){
   if(s.type==='offer')this.ondatachannel({channel:guest})
   else host.onopen()
  }
  close(){}
 }
 for(const d of [a,b])Object.assign(d,{fetch:fakeFetch,RTCPeerConnection:Peer})
 await a.abrir('Lucas','senha-de-teste',true,false,123)
 a.localStorage.setItem('bh:retomar:3:p:lucas',JSON.stringify({time:Date.now(),data:'Z'.repeat(350000),owner:'p:lucas',online:false}))
 const sending=a.el.enviar.onclick()
 const until=async fn=>{for(let i=0;i<200;i++){if(fn())return;await new Promise(r=>setTimeout(r,60))}throw Error('timeout')}
 await until(()=>a.el.aviso.textContent.includes('Código'))
 b.document.getElementById('codigo').value=a.el.aviso.textContent.split('\n')[1]
 await Promise.all([sending,b.el.receber.onclick()])
 await until(()=>b.el.msg.textContent?.includes('sincronizado'))
 assert.equal((await b.abrir('Lucas','senha-de-teste',false)).xp,123)
 assert.equal(JSON.parse(b.localStorage.getItem('bh:retomar:3:p:lucas')).data.length,350000)
 assert(!JSON.stringify(root).includes('Lucas'))
 console.log('PASS RTC simulado, fragmentação e confirmação')
}
rtc().catch(e=>{console.error(e);process.exit(1)})
const page=fs.readFileSync('dist/index.html','utf8').split('<script id="atualizar-atalho">')[1].split('</script>')[0]
const url='https://lucaseuim.github.io/bh-a-ultima-noite-v22-site/'
for(const end of ['index.html','?v=20','index.html?versao=21','?sala=ABC123','']){
 let current=url+end
 vm.runInNewContext(page,{navigator:{},URL,location:{href:current},history:{replaceState:(s,t,next)=>current=next}})
 assert.equal(current,end.startsWith('?sala')?url+end:url)
}
console.log('PASS endereço único e preservação do convite')
