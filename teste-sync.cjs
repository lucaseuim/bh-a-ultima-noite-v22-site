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
 assert.equal((await a.abrir('lucas',p,false)).xp,500)
 await assert.rejects(a.abrir(n,'incorreta123',false))
 await assert.rejects(b.abrir(n,p,false))
 a.localStorage.setItem('bh:perfil:lucas','{')
 assert.equal((await a.abrir(n,p,false)).xp,500)
 assert(!fs.existsSync('dist/recuperar.js'))
 assert(!/type=['"]file|recuperar\.js|copiaLocal/.test(fs.readFileSync('dist/index.html','utf8')))
 console.log('PASS perfil local, senha, isolamento, recuperação interna e remoção de arquivos')
}
test().catch(e=>{console.error(e);process.exitCode=1})
const page=fs.readFileSync('dist/index.html','utf8').split('<script id="atualizar-atalho">')[1].split('</script>')[0]
const url='https://lucaseuim.github.io/bh-a-ultima-noite-v22-site/'
for(const end of ['index.html','?v=20','index.html?versao=21','?sala=ABC123','']){
 let current=url+end
 const button={addEventListener(){}}
 const document={getElementById:()=>button,querySelector:()=>null,addEventListener(){},hidden:false}
 vm.runInNewContext(page,{navigator:{},URL,location:{href:current},history:{replaceState:(s,t,next)=>current=next},document,window:{addEventListener(){}},setInterval(){},setTimeout(){}})
 assert.equal(current,end.startsWith('?sala')?url+end:url)
}
console.log('PASS endereço único e preservação do convite')

assert(!fs.readFileSync('dist/index.html','utf8').includes('Sincronizar'))
