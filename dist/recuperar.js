'use strict';
(()=>{
const $=id=>document.getElementById(id), f=$('perfil')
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
  if(typeof raw!=="string"||raw.length>500000)throw Error()
  const obj=JSON.parse(raw),decode=x=>Uint8Array.from(atob(x),c=>c.charCodeAt(0))
  const iv=decode(obj.iv),salt=decode(obj.salt)
  if(obj.bh!==1||iv.length!==12||salt.length!==16)throw Error()
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv},await chave(password+suffix,salt),decode(obj.data))
  data=JSON.parse(new TextDecoder().decode(plain))
 }catch{throw Error('Confira a senha ou o arquivo.')}
 const id=owner(name)
 if(data?.id!==id||!Number.isSafeInteger(data.xp)||data.xp<0)throw Error('Confira o nome do perfil e a cópia.')
 const current=await abrir(name,password,false,true)
 const xp=Math.max(current?.xp||0,data.xp)
 const prefs=settings(id,k=>data.prefs?.[k])
 if(!active()||!confirm('Restaurar '+name+' com '+xp+' XP? As preferências recebidas vão substituir as locais. A partida mais recente será mantida.'))return false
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
const input=$('copiaLocal'),save=$('salvarArquivo'),read=$('lerArquivo'),status=$('resultado')
async function processFile(file){
 if(!f.reportValidity())return
 const name=f.nome.value.trim(),password=f.senha.value
 if(name.length<3){status.textContent='Confira o nome.';return}
 const locked=[...f.querySelectorAll('button,input')]
 locked.forEach(el=>el.disabled=true)
 status.textContent='Aguarde…'
 try{
  if(file){
   if(file.size>500000)throw Error('Arquivo inválido.')
   if(await restore(name,password,await file.text())){
    if(!f.isConnected)return
    if(f.senha.autocomplete==='new-password'){
     f.troca.disabled=false;f.troca.click();f.senha.value=password
    }
    $('recuperacao').open=false
    $('msg').textContent='Perfil recuperado. Toque em Entrar.'
    status.textContent=''
    queueMicrotask(()=>{if(f.isConnected)f.requestSubmit()})
   }else status.textContent='Recuperação cancelada.'
  }else{
   const raw=await pack(name,password)
   const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}))
   const a=document.createElement('a')
   a.href=url;a.download='BH-perfil.json';a.click()
   setTimeout(()=>URL.revokeObjectURL(url),60000)
   status.textContent='Confira BH-perfil.json em Downloads. Mantenha o arquivo e a senha em segurança.'
  }
 }catch(e){status.textContent=e.message}
 finally{locked.forEach(el=>el.disabled=false);input.value=''}
}
save.onclick=()=>processFile()
read.onclick=()=>{if(f.reportValidity())input.click()}
input.onchange=()=>{if(input.files[0])processFile(input.files[0])}
})()
