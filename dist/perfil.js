const enc=new TextEncoder()
const bytes=n=>crypto.getRandomValues(new Uint8Array(n))
async function chave(senha,sal){
 const base=await crypto.subtle.importKey('raw',enc.encode(senha),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:new Uint8Array(sal)},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
function perfilDB(){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('bh-perfis-v1',1)
  let expirou=false
  const falhar=()=>{
   expirou=true
   clearTimeout(timer)
   reject(Error('Banco local ocupado. Feche outras abas do jogo e tente novamente.'))
  }
  const timer=setTimeout(falhar,3500)
  req.onblocked=falhar
  req.onupgradeneeded=()=>req.result.createObjectStore('perfis')
  req.onsuccess=()=>{
   clearTimeout(timer)
   if(expirou){req.result.close();return}
   req.result.onversionchange=()=>req.result.close()
   resolve(req.result)
  }
  req.onerror=falhar
 })
}
async function copiaPerfil(id,valor){
 const db=await perfilDB()
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction('perfis',valor===undefined?'readonly':'readwrite')
  const store=tx.objectStore('perfis')
  const req=valor===undefined?store.get(id):store.put(valor,id)
  const timer=setTimeout(()=>{
   try{tx.abort()}catch{}
   reject(Error('Tempo esgotado ao acessar o perfil.'))
  },3500)
  tx.oncomplete=()=>{clearTimeout(timer);resolve(req.result)}
  tx.onerror=tx.onabort=()=>{clearTimeout(timer);reject(tx.error)}
 })}finally{db.close()}
}
// A revisão é metadado opcional: registros antigos sem revisão continuam válidos.
function revisaoPerfil(conta){
 return Number.isSafeInteger(conta?.rev)&&conta.rev>=0?conta.rev:0
}
async function gravar(id,key,sal,xp,rev){
 const iv=bytes(12)
 const dados=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(String(xp)))
 const registro=JSON.stringify({iv:[...iv],sal:[...sal],dados:[...new Uint8Array(dados)],rev})
 let ok=false
 try{localStorage.setItem(id,registro);ok=true}catch{}
 try{await copiaPerfil(id,registro);ok=true}catch{}
 if(!ok)throw Error('Armazenamento indisponível neste navegador.')
}
async function abrir(nome,senha,novo,opcional=false,inicial=0){
 const id='bh:perfil:'+nome.toLowerCase()
 // Uma gravação pode ter chegado apenas a uma das duas cópias.
 // Leia ambas antes de escolher; nunca copie dados de outro ID.
 let local=null,backup=null,erroDB=null
 try{local=localStorage.getItem(id)}catch{}
 try{backup=await copiaPerfil(id)}catch(err){erroDB=err}
 if(!local&&erroDB){
  if(erroDB?.message?.includes('ocupado')||erroDB?.message?.includes('Tempo esgotado'))throw erroDB
  if(!novo)throw Error('Não foi possível consultar os perfis neste navegador. Tente novamente.')
 }
 const ler=raw=>{
  if(!raw)return null
  try{
   const conta=JSON.parse(raw)
   return conta&&Array.isArray(conta.sal)&&Array.isArray(conta.iv)&&Array.isArray(conta.dados)?conta:null
  }catch{return null}
 }
 const fontes=[{raw:local,conta:ler(local)},{raw:backup,conta:ler(backup)}]
 let sal,key,xp=inicial,rev=0,fila=Promise.resolve()
 if(novo){
  if(fontes.some(f=>f.conta))throw Error('Esse nome já existe neste dispositivo.')
  if(local||backup)throw Error('Cópia local danificada. Preserve os dados do outro aparelho.')
  sal=bytes(16)
  key=await chave(senha,sal)
  rev=Date.now()
  await gravar(id,key,sal,xp,rev)
 }else{
  const candidatos=fontes.filter(f=>f.conta).sort((a,b)=>revisaoPerfil(b.conta)-revisaoPerfil(a.conta))
  if(!candidatos.length){
   if(local||backup)throw Error('Cópia local danificada. Preserve os dados do outro aparelho.')
   if(opcional)return null
   throw Error('Perfil local ausente. Confira o nome e abra o jogo no navegador onde criou o perfil. Não apague os dados do aparelho antigo.')
  }
  let escolhido=null
  const vistos=new Set()
  for(const f of candidatos){
   if(vistos.has(f.raw))continue
   vistos.add(f.raw)
   try{
    const k=await chave(senha,f.conta.sal)
    const dados=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(f.conta.iv)},k,new Uint8Array(f.conta.dados))
    const valor=Number(new TextDecoder().decode(dados))
    if(!Number.isFinite(valor))continue
    escolhido=f;key=k;sal=f.conta.sal;xp=valor;rev=revisaoPerfil(f.conta)
    break
   }catch{}
  }
  if(!escolhido)throw Error('Senha incorreta ou perfil danificado.')
  // Restaure ausências/corrupção e cópias comprovadamente antigas.
  // Registros legados divergentes sem revisão não têm uma ordem conhecida:
  // preserve ambas as cópias até a próxima gravação solicitada pelo jogo.
  const podeRestaurar=f=>f.raw!==escolhido.raw&&(!f.conta||rev>revisaoPerfil(f.conta))
  if(podeRestaurar(fontes[0]))try{localStorage.setItem(id,escolhido.raw)}catch{}
  if(!erroDB&&podeRestaurar(fontes[1]))fila=copiaPerfil(id,escolhido.raw).catch(()=>{})
  rev=Math.max(rev,...candidatos.map(f=>revisaoPerfil(f.conta)))
 }
 return {xp,salvar:v=>{
  const tarefa=fila.then(()=>{
   rev=Math.max(Date.now(),rev+1)
   return gravar(id,key,sal,v,rev)
  })
  fila=tarefa.catch(()=>{})
  return tarefa
 }}
}
async function nomesLocais(){
 const prefixo='bh:perfil:', nomes=new Set()
 function incluir(k){
  if(typeof k==='string'&&k.startsWith(prefixo)){
   const nome=k.slice(prefixo.length)
   if(nome.length>=3&&nome.length<=32)nomes.add(nome)
  }
 }
 try{for(let i=0;i<localStorage.length;i++)incluir(localStorage.key(i))}catch{}
 try{
  const db=await perfilDB()
  try{
   const keys=await new Promise((resolve,reject)=>{
    const req=db.transaction('perfis','readonly').objectStore('perfis').getAllKeys()
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
   })
   keys.forEach(incluir)
  }finally{db.close()}
 }catch{}
 return [...nomes]
}
function iniciarPerfil(){
 const f=document.querySelector('#perfil'),msg=document.querySelector('#msg')
 let novo=false,ocupado=false
 let anterior=''
 try{anterior=localStorage.getItem('bh:ultimo-perfil')||''}catch{}
 let editou=false
 f.nome.addEventListener('input',()=>{editou=true;msg.textContent=""})
 nomesLocais().then(nomes=>{
  const lista=document.querySelector('#perfis-salvos')
  if(!lista)return
  for(const nome of nomes){
   const item=document.createElement('option')
   item.value=nome===anterior.toLowerCase()?anterior:nome
   lista.append(item)
  }
  if(editou||novo||ocupado||f.nome.value)return
  if(nomes.includes(anterior.toLowerCase()))f.nome.value=anterior
  else if(nomes.length===1)f.nome.value=nomes[0]
 })
 f.troca.onclick=()=>{
  if(ocupado)return
  novo=!novo
  f.troca.textContent=novo?'Já tenho perfil':'Criar perfil'
  f.acessar.textContent=novo?'Cadastrar e jogar':'Entrar'
  f.senha.autocomplete=novo?'new-password':'current-password'
  f.senha.value=''
  msg.textContent=novo?'Use uma senha exclusiva de 8 ou mais caracteres.':''
 }
 function iniciar(conta,nome=''){
  window.bhPerfil=nome?'p:'+nome.trim().toLowerCase():'guest'
  if(window.bhPerfil==='p:lucas'){
   try{if(localStorage.getItem('bh:modelo:p:lucas')===null)localStorage.setItem('bh:modelo:p:lucas','625')}catch{}
  }
  if(nome)try{localStorage.setItem('bh:ultimo-perfil',nome);navigator.storage?.persist?.().catch(()=>{})}catch{}
  window.bhXP=conta.xp
  window.bhSalvar=xp=>{
   window.bhXP=xp
   conta.salvar(xp).catch(()=>alert('Não foi possível salvar os pontos neste aparelho.'))
  }
  f.reset()
  document.querySelector('#entrada').remove()
  window.jogarBH()
 }
 f.visita.onclick=()=>{if(!ocupado)iniciar({xp:0,salvar:async()=>{}})}
 f.onsubmit=async e=>{
  e.preventDefault()
  if(ocupado)return
  ocupado=true
  msg.textContent='Aguarde…'
  try{
   const nome=f.nome.value.trim()
   if(nome.length<3)throw Error('Digite pelo menos 3 caracteres no nome.')
   iniciar(await abrir(nome,f.senha.value,novo),nome)
  }catch(err){
   msg.textContent=err.message
   ocupado=false

  }
 }
}
if(typeof document!=='undefined')iniciarPerfil()
