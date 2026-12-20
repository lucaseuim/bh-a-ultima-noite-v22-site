'use strict';
(()=>{
const $=id=>document.getElementById(id), f=$('perfil'), dialog=$('transferir')
const ranges={skin:[0,624],modelo:[0,625],camera:[1,3],mochila:[0,4],caca:[0,1]}
const owner=name=>'p:'+name.toLowerCase()
const slot=id=>'bh:retomar:3:'+id
function valid(s,id){
 return s?.owner===id && Number.isSafeInteger(s.time) && s.time<=Date.now()+60000 &&
 Date.now()-s.time<86400000 && typeof s.data==='string' && s.data.length<=350000 &&
 /^[A-Za-z0-9+/]+=*$/.test(s.data) && typeof s.online==='boolean'
}
function recent(id){
 let best=null
 for(const store of ['localStorage','sessionStorage'])try{
  const db=window[store],s=JSON.parse(db.getItem(slot(id))||db.getItem('bh:retomar:3'))
  if(valid(s,id)&&(!best||best.time<s.time))best=s
 }catch{}
 return best && {owner:id,data:best.data,time:best.time,online:best.online}
}
function settings(id,get){
 const result={}
 for(const [k,[min,max]] of Object.entries(ranges)){
  const v=get(k)
  if(typeof v==='string' && /^\d{1,3}$/.test(v) && +v>=min && +v<=max && (+v!==625||id==='p:lucas'))result[k]=v
 }
 return result
}
function encode(data){
 let str=''
 for(let i=0;i<data.length;i+=8192)str+=String.fromCharCode(...data.subarray(i,i+8192))
 return btoa(str)
}
async function pack(name,password,suffix=''){
 const account=await abrir(name,password,false),id=owner(name)
 const prefs=settings(id,k=>localStorage.getItem('bh:'+k+':'+id))
 const plain=enc.encode(JSON.stringify({id,xp:account.xp,prefs,game:recent(id)}))
 const salt=bytes(16),iv=bytes(12),key=await chave(password+suffix,salt)
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,plain)
 return JSON.stringify({bh:1,salt:encode(salt),iv:encode(iv),data:encode(new Uint8Array(cipher))})
}
async function restore(name,password,raw,suffix='',active=()=>true){
 let data
 try{
  if(raw.length>500000)throw Error()
  const obj=JSON.parse(raw),decode=x=>Uint8Array.from(atob(x),c=>c.charCodeAt(0))
  const iv=decode(obj.iv),salt=decode(obj.salt)
  if(obj.bh!==1||iv.length!==12||salt.length!==16)throw Error()
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv},await chave(password+suffix,salt),decode(obj.data))
  data=JSON.parse(new TextDecoder().decode(plain))
 }catch{throw Error('Confira a senha, o código ou a cópia protegida.')}
 const id=owner(name)
 if(data?.id!==id||!Number.isSafeInteger(data.xp)||data.xp<0)throw Error('Confira o nome do perfil e a cópia.')
 const current=await abrir(name,password,false,true)
 const xp=Math.max(current?.xp||0,data.xp)
 const prefs=settings(id,k=>data.prefs?.[k])
 if(!active()||!confirm('Sincronizar '+name+' com '+xp+' XP? As preferências recebidas vão substituir as locais. A partida mais recente será mantida.'))return false
 if(current){if(xp>current.xp)await current.salvar(xp)}
 else await abrir(name,password,true,false,xp)
 try{
  for(const [k,v] of Object.entries(prefs))localStorage.setItem('bh:'+k+':'+id,v)
  const s=data.game
  if(valid(s,id)&&s.time>(recent(id)?.time||0)){
   const value=JSON.stringify({owner:id,time:s.time,data:s.data,online:s.online})
   localStorage.setItem(slot(id),value)
   sessionStorage.setItem(slot(id),value)
  }
 }catch{throw Error('XP salvo. Espaço insuficiente para concluir a cópia das preferências ou partida.')}
 return true
}
let cancel=()=>{},file,run=0
const say=t=>$('aviso').textContent=t
function stop(){
 run++;cancel();cancel=()=>{};file=null
 $('partilhar').hidden=$('baixar').hidden=true
 $('opcoes').hidden=false
 $('codigo').value=$('arquivo').value=''
}
function close(){stop();dialog.close()}
$('voltar').onclick=close
dialog.oncancel=e=>{e.preventDefault();close()}
window.addEventListener('pagehide',close)
$('sync').onclick=()=>{
 if(!f.reportValidity())return
 if(f.nome.value.trim().length<3){$('msg').textContent='Confira o nome.';return}
 if(f.senha.autocomplete==='new-password'){
  const password=f.senha.value
  f.troca.click();f.senha.value=password
 }
 say('Use o mesmo nome e senha nos dois aparelhos. Envie do que tem o progresso mais recente. Se a conexão falhar, compartilhe uma cópia protegida.')
 dialog.showModal()
}
function task(fn){
 return async()=>{
  if($('opcoes').hidden)return
  const seq=++run,active=()=>seq===run
  $('opcoes').hidden=true
  say('Aguarde…')
  try{await fn(f.nome.value.trim(),f.senha.value,active)}
  catch(e){if(active()){stop();say(e.message||'Falha ao sincronizar.')}}
 }
}
function done(ok){
 if(ok){close();$('msg').textContent='Perfil sincronizado. Toque em Entrar.'}
 else{stop();say('Transferência cancelada.')}
}
$('backup').onclick=task(async(n,p,active)=>{
 const raw=await pack(n,p)
 if(!active())return
 file=new File([raw],'BH-perfil.json',{type:'application/json'})
 $('baixar').hidden=false
 $('partilhar').hidden=!navigator.canShare?.({files:[file]})
 say('Envie o arquivo ao outro aparelho. Nele, escolha Sincronizar → Abrir cópia protegida.')
})
$('partilhar').onclick=()=>navigator.share({files:[file]}).catch(()=>say('Você também pode baixar a cópia.'))
$('baixar').onclick=()=>{
 const a=document.createElement('a'),url=URL.createObjectURL(file)
 a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)
}
$('importar').onclick=()=>$('arquivo').click()
$('arquivo').onchange=task(async(n,p,active)=>{
 const input=$('arquivo').files[0]
 if(!input||input.size>500000)throw Error('Arquivo inválido.')
 const ok=await restore(n,p,await input.text(),'',active)
 if(active())done(ok)
})
// Apenas a sinalização WebRTC usa a sala temporária. A segunda parte do código fica nos aparelhos.
const alphabet='ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const randomCode=len=>Array.from(bytes(len),x=>alphabet[x%alphabet.length]).join('')
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function connect(host,n,p,active){
 const code=host?randomCode(16):$('codigo').value.toUpperCase().replace(/[\s-]/g,'')
 if(code.length!==16||[...code].some(x=>!alphabet.includes(x)))throw Error('Digite o código completo do outro aparelho.')
 const secret=':BH:'+code.slice(6)
 const payload=host?await pack(n,p,secret):null
 if(!active())return
 if(!window.RTCPeerConnection)throw Error('Use a cópia protegida neste navegador.')
 const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]})
 const controller=new AbortController(),signal=controller.signal
 let token,uid,joined=false,channel,buffer='',timer
 const base='https://bh-a-ultima-noite-ba155-default-rtdb.firebaseio.com/bh-ultima-noite/salas/'+code.slice(0,6)
 const url=path=>base+path+'.json?auth='+encodeURIComponent(token)
 const slotPath='/convidados/2'
 cancel=()=>{
  clearTimeout(timer);controller.abort();pc.close()
  if(joined)fetch(url(host?'':slotPath),{method:'DELETE',keepalive:true}).catch(()=>{})
 }
 const fail=()=>{
  if(active()){stop();say('Conexão encerrada. Confira o código ou use uma cópia protegida.')}
 }
 timer=setTimeout(fail,120000)
 async function room(path='',value,claim=false){
  const r=await fetch(url(path),{signal,cache:'no-store',method:value?'PUT':'GET',
   headers:claim?{'if-match':'null_etag'}:{},body:JSON.stringify(value)})
  if(!r.ok)throw Error()
  return r.json()
 }
 async function poll(field){
  while(active()){
   const root=await room()
   if(!root)throw Error()
   const value=root[field]?.[2]
   if(value)return value
   await wait(1700)
  }
  throw Error()
 }
 function listen(ch){
  if(channel||ch.label!=='bh-sync'){ch.close();return}
  channel=ch
  ch.onopen=()=>{
   if(!active())return
   say(host?'Aguardando confirmação no outro aparelho…':'Recebendo…')
   if(host)try{
    for(let i=0;i<payload.length;i+=12000)ch.send(payload.slice(i,i+12000))
    ch.send('END')
   }catch{fail()}
  }
  ch.onmessage=async({data})=>{
   if(!active())return
   if(host){
    if(data==='OK'){stop();say('O outro aparelho confirmou a sincronização.')}
    else fail()
    return
   }
   if(typeof data!=='string'||buffer.length+data.length>500010)return fail()
   if(data!=='END'){buffer+=data;return}
   ch.onmessage=null
   try{
    const ok=await restore(n,p,buffer,secret,active)
    if(!active())return
    clearTimeout(timer)
    try{ch.send(ok?'OK':'CANCEL')}catch{}
    await wait(400)
    if(active())done(ok)
   }catch(e){if(active()){stop();say(e.message)}}
  }
 }
 async function publish(type,path){
  await pc.setLocalDescription(type==='offer'?await pc.createOffer():await pc.createAnswer())
  if(pc.iceGatheringState!=='complete')await Promise.race([wait(4500),new Promise(resolve=>{
   pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete')resolve()}
  })])
  await room(path,{uid,sdp:pc.localDescription.sdp})
 }
 try{
  const auth=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key='+encodeURIComponent(window.bhFirebaseApiKey),
   {method:'POST',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({returnSecureToken:true})})
  const user=await auth.json()
  if(!user.idToken||!user.localId)throw Error()
  token=user.idToken;uid=user.localId
  const now=Math.floor(Date.now()/1000)
  if(host){
   await room('',{anfitriaoUid:uid,criada:now},true)
   joined=true
   say('Código por 2 minutos\n'+code.slice(0,6)+'-'+code.slice(6,11)+'-'+code.slice(11)+'\nMantenha a tela aberta. No outro aparelho, digite o código e toque em Receber aqui.')
   await poll('convidados')
   listen(pc.createDataChannel('bh-sync'))
   await publish('offer','/ofertas/2')
   const answer=await poll('respostas')
   await pc.setRemoteDescription({type:'answer',sdp:answer.sdp})
  }else{
   const root=await room()
   if(!root?.anfitriaoUid||Math.abs(now-root.criada)>180||root.convidados?.[2])throw Error()
   await room(slotPath,{uid,presente:true,em:now,heartbeat:now},true)
   joined=true
   pc.ondatachannel=e=>listen(e.channel)
   const offer=await poll('ofertas')
   await pc.setRemoteDescription({type:'offer',sdp:offer.sdp})
   await publish('answer','/respostas/2')
  }
 }catch{fail()}
}
$('enviar').onclick=task((...args)=>connect(true,...args))
$('receber').onclick=task((...args)=>connect(false,...args))
})()

