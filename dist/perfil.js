const enc=new TextEncoder()
const bytes=n=>crypto.getRandomValues(new Uint8Array(n))
async function chave(senha,sal){
 const base=await crypto.subtle.importKey('raw',enc.encode(senha),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:new Uint8Array(sal)},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function gravar(id,key,sal,xp){
 const iv=bytes(12)
 const dados=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(String(xp)))
 localStorage.setItem(id,JSON.stringify({iv:[...iv],sal:[...sal],dados:[...new Uint8Array(dados)]}))
}
async function abrir(nome,senha,novo){
 const id='bh:perfil:'+nome.toLowerCase()
 const conta=JSON.parse(localStorage.getItem(id))
 if(novo&&conta)throw Error('Esse nome já existe neste dispositivo.')
 if(!novo&&!conta)throw Error('Perfil não encontrado aqui. Use Criar perfil.')
 const sal=conta?.sal||bytes(16),key=await chave(senha,sal)
 let xp=0
 if(novo) await gravar(id,key,sal,xp)
 else {
  try{
   const dados=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(conta.iv)},key,new Uint8Array(conta.dados))
   xp=Number(new TextDecoder().decode(dados))
  }catch{throw Error('Senha incorreta ou perfil danificado.')}
 }
 return {xp,salvar:v=>gravar(id,key,sal,v)}
}
function iniciarPerfil(){
 const f=document.querySelector('#perfil'),msg=document.querySelector('#msg')
 let novo=false,ocupado=false
 f.troca.onclick=()=>{
  if(ocupado)return
  novo=!novo
  f.troca.textContent=novo?'Já tenho perfil':'Criar perfil'
  f.acessar.textContent=novo?'Cadastrar e jogar':'Entrar'
  f.senha.autocomplete=novo?'new-password':'current-password'
  f.senha.value=''
  msg.textContent=novo?'Use uma senha exclusiva de 8 ou mais caracteres.':''
 }
 function iniciar(conta){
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
   iniciar(await abrir(nome,f.senha.value,novo))
  }catch(err){msg.textContent=err.message;ocupado=false}
 }
}
if(typeof document!=='undefined')iniciarPerfil()
