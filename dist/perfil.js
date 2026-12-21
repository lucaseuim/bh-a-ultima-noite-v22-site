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
async function gravar(id,key,sal,xp){
 const iv=bytes(12)
 const dados=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(String(xp)))
 const registro=JSON.stringify({iv:[...iv],sal:[...sal],dados:[...new Uint8Array(dados)]})
 let ok=false
 try{localStorage.setItem(id,registro);ok=true}catch{}
 try{await copiaPerfil(id,registro);ok=true}catch{}
 if(!ok)throw Error('Armazenamento indisponível neste navegador.')
}
async function abrir(nome,senha,novo,opcional=false,inicial=0){
 const id='bh:perfil:'+nome.toLowerCase()
 let raw=null
 try{raw=localStorage.getItem(id)}catch{}
 if(!raw)try{raw=await copiaPerfil(id)}catch(err){
  if(err?.message?.includes('ocupado')||err?.message?.includes('Tempo esgotado'))throw err
  if(!novo)throw Error('Não foi possível consultar os perfis neste navegador. Tente novamente.')
 }
 let conta
 try{conta=JSON.parse(raw||'null')}catch{
  try{conta=JSON.parse(await copiaPerfil(id)||'null')}catch{}
  if(!conta)throw Error('Cópia local danificada. Use a ajuda para entrar.')
  raw=JSON.stringify(conta)
 }
 if(novo&&conta)throw Error('Esse nome já existe neste dispositivo.')
 if(!novo&&!conta){if(opcional)return null;throw Object.assign(Error('Perfil ausente aqui. Confira o nome ou transfira a cópia do aparelho antigo. Não crie outro perfil para recuperar seu progresso.'),{ausente:true})}
 const sal=conta?.sal||bytes(16),key=await chave(senha,sal)
 let xp=inicial
 if(novo) await gravar(id,key,sal,xp)
 else {
  try{
   const dados=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(conta.iv)},key,new Uint8Array(conta.dados))
   xp=Number(new TextDecoder().decode(dados))
  }catch{throw Error('Senha incorreta ou perfil danificado.')}
 }
 // A cópia de segurança não deve bloquear a entrada de um perfil autenticado.
 let fila=Promise.resolve()
 if(!novo){
  try{localStorage.setItem(id,raw)}catch{}
  fila=copiaPerfil(id,raw).catch(()=>{})
 }
 return {xp,salvar:v=>{
  const tarefa=fila.then(()=>gravar(id,key,sal,v))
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
 f.nome.addEventListener('input',()=>{editou=true;document.getElementById("salvarArquivo").hidden=false;msg.textContent=""})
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
   if(err.ausente){
    const ajuda=document.getElementById('recuperacao')
    ajuda.open=true
    document.getElementById('salvarArquivo').hidden=true
    document.getElementById('lerArquivo').focus()
   }
  }
 }
}
if(typeof document!=='undefined')iniciarPerfil()
