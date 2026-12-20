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
 vm.runInContext(source('recuperar').replace('const $=','Object.assign(window,{pack,restore});const $='),c)
 return c
}
async function test(){
 const a=device(),b=device(),p='senha-de-teste',n='Lucas',k='bh:modelo:p:lucas',game='bh:retomar:3:p:lucas'
 await a.abrir(n,p,true,false,500)
 a.localStorage.setItem(k,'625')
 a.localStorage.setItem(game,JSON.stringify({time:Date.now()-10000,data:'YQ==',online:false,owner:'p:lucas'}))
 a.localStorage.length=1
 a.localStorage.key=()=> 'bh:perfil:lucas'
 assert.deepEqual(Array.from(await a.nomesLocais()),['lucas'])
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
const page=fs.readFileSync('dist/index.html','utf8').split('<script id="atualizar-atalho">')[1].split('</script>')[0]
const url='https://lucaseuim.github.io/bh-a-ultima-noite-v22-site/'
for(const end of ['index.html','?v=20','index.html?versao=21','?sala=ABC123','']){
 let current=url+end
 vm.runInNewContext(page,{navigator:{},URL,location:{href:current},history:{replaceState:(s,t,next)=>current=next}})
 assert.equal(current,end.startsWith('?sala')?url+end:url)
}
console.log('PASS endereço único e preservação do convite')

assert(!fs.readFileSync('dist/index.html','utf8').includes('Sincronizar'))
