/* King device enrollment v1 — opt-in only; private key never leaves IndexedDB.
   This module does not grant access. A verified owner public-key pin is a separate release. */
const bhKingDeviceEnrollment=(()=>{
 const ORIGIN='https://lucaseuim.github.io', PATH='/bh-a-ultima-noite-v22-site/', PERFIL='p:lucas'
 const DB='bh-king-dispositivo-v1', STORE='chaves', VERSION=1
 const NONCE=/^[0-9a-f]{64}$/
 const bytes=x=>new Uint8Array(x)
 const b64=x=>{let s='';for(const n of bytes(x))s+=String.fromCharCode(n);return btoa(s)}
 const hex=x=>[...bytes(x)].map(n=>n.toString(16).padStart(2,'0')).join('')
 const texto=new TextEncoder()
 const origemOk=()=>location.origin===ORIGIN&&(location.pathname===PATH||location.pathname===PATH+'index.html')
 const perfilOk=()=>window.bhPerfilAutenticado===PERFIL&&window.bhPerfil===PERFIL
 function challenge(){
  if(!location.hash.startsWith('#king-enroll='))return null
  const c=location.hash.slice('#king-enroll='.length)
  return NONCE.test(c)?c:''
 }
 function permitido(c,existente){
  return origemOk()&&perfilOk()&&existente===true&&NONCE.test(c)&&globalThis.isSecureContext===true&&!!globalThis.crypto?.subtle&&!!globalThis.indexedDB
 }
 function db(){
  return new Promise((resolve,reject)=>{
   let terminado=false
   const req=indexedDB.open(DB,VERSION)
   const timer=setTimeout(()=>{if(!terminado){terminado=true;reject(new Error('Armazenamento indisponível. Não apague seus dados.'))}},8000)
   const falhar=()=>{if(!terminado){terminado=true;clearTimeout(timer);reject(new Error('Armazenamento da King indisponível.'))}}
   req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE)}
   req.onblocked=()=>falhar()
   req.onerror=()=>falhar()
   req.onsuccess=()=>{if(terminado){req.result.close();return}terminado=true;clearTimeout(timer);req.result.onversionchange=()=>req.result.close();resolve(req.result)}
  })
 }
 function operar(banco,modo,operacao){
  return new Promise((resolve,reject)=>{
   let v,erro
   const tx=banco.transaction(STORE,modo)
   const req=operacao(tx.objectStore(STORE))
   req.onsuccess=()=>{v=req.result}
   req.onerror=()=>{erro=req.error}
   tx.oncomplete=()=>resolve(v)
   tx.onabort=()=>reject(erro||tx.error||new Error('Cadastro não concluído.'))
   tx.onerror=()=>{}
  })
 }
 function validaPar(par){
  const p=par?.privada,u=par?.publica
  return par?.perfil===PERFIL&&p?.type==='private'&&p.extractable===false&&p.algorithm?.name==='RSASSA-PKCS1-v1_5'&&p.algorithm?.modulusLength===2048&&p.algorithm?.hash?.name==='SHA-256'&&p.usages?.length===1&&p.usages[0]==='sign'&&u?.type==='public'&&u.extractable===true&&u.algorithm?.name==='RSASSA-PKCS1-v1_5'&&u.algorithm?.modulusLength===2048&&u.algorithm?.hash?.name==='SHA-256'&&u.usages?.length===1&&u.usages[0]==='verify'
 }
 async function obterPar(){
  const banco=await db()
  try{
   let par=await operar(banco,'readonly',s=>s.get(PERFIL))
   if(par===undefined){
    const chaves=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},false,['sign','verify'])
    const candidato={perfil:PERFIL,privada:chaves.privateKey,publica:chaves.publicKey}
    if(!validaPar(candidato))throw Error('O navegador não oferece chave privada não extraível.')
    try{await operar(banco,'readwrite',s=>s.add(candidato,PERFIL))}
    catch(e){if(e?.name!=='ConstraintError')throw e}
    par=await operar(banco,'readonly',s=>s.get(PERFIL))
   }
   if(!validaPar(par))throw Error('A chave local precisa de revisão. Não apague os dados nem crie outro perfil.')
   return par
  }finally{banco.close()}
 }
 async function prova(c,existente){
  if(!permitido(c,existente))throw Error('Abra o endereço oficial, entre no perfil existente Lucas e use o desafio válido.')
  const par=await obterPar()
  if(!permitido(c,existente))throw Error('Sessão não disponível.')
  const spki=bytes(await crypto.subtle.exportKey('spki',par.publica))
  const fingerprint=hex(await crypto.subtle.digest('SHA-256',spki))
  const mensagem='BH-KING-ENROLL-v1\n'+ORIGIN+'\n'+PERFIL+'\n'+c+'\n'+fingerprint
  const assinatura=bytes(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',par.privada,texto.encode(mensagem)))
  if(assinatura.length!==256||!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5',par.publica,assinatura,texto.encode(mensagem))))throw Error('O par local não passou na verificação. Não apague seus dados.')
  return {version:1,purpose:'king-device-enroll',origin:ORIGIN,profile:PERFIL,challenge:c,fingerprint,publicKeySpki:b64(spki),signature:b64(assinatura)}
 }
 function mostrar(f,msg,c,existente){
  // Chamada somente depois do login do perfil existente; remover senha da UI.
  f.reset()
  const box=document.createElement('section')
  box.id='king-enrollment';box.setAttribute('aria-label','Cadastro seguro de dispositivo King')
  box.style.cssText='max-width:560px;margin:16px auto;padding:18px;border:1px solid #688e9e;border-radius:15px;background:#15232e;color:#fff;font:15px system-ui;display:grid;gap:12px;'
  const titulo=document.createElement('h2');titulo.textContent='Cadastro seguro da King'
  const status=document.createElement('p');status.setAttribute('role','status')
  const info=document.createElement('p');info.textContent='A chave privada fica neste aparelho. Você compartilhará apenas a chave pública e uma prova assinada. Este cadastro não ativa a King nem altera seu perfil.'
  const gerar=document.createElement('button');gerar.type='button';gerar.textContent='Gerar prova neste aparelho'
  const saida=document.createElement('textarea');saida.rows=7;saida.readOnly=true;saida.hidden=true;saida.setAttribute('aria-label','Prova pública para copiar')
  const copiar=document.createElement('button');copiar.type='button';copiar.textContent='Copiar prova pública';copiar.hidden=true
  const voltar=document.createElement('button');voltar.type='button';voltar.textContent='Voltar ao jogo sem alterar perfil'
  box.append(titulo,info,status,gerar,saida,copiar,voltar)
  f.hidden=true;f.style.display='none';f.insertAdjacentElement('afterend',box)
  if(!permitido(c,existente)){
   gerar.disabled=true;status.textContent='Cadastro bloqueado: use o endereço oficial e o perfil Lucas que já existe neste aparelho. Não crie perfil nem apague dados.'
  }else status.textContent='Pronto para gerar ou reutilizar a chave deste aparelho.'
  gerar.onclick=async()=>{
   gerar.disabled=true;saida.value='';saida.hidden=true;copiar.hidden=true
   status.textContent='Preparando a prova local…'
   try{const p=await prova(c,existente);saida.value=JSON.stringify(p);saida.hidden=false;copiar.hidden=false;status.textContent='Fingerprint público: '+p.fingerprint+'. Copie a prova para a conversa privada autorizada; não envie sua senha.'}
   catch(e){status.textContent=e?.message||'Não foi possível criar a prova. Seus dados foram mantidos.';gerar.disabled=false}
  }
  copiar.onclick=async()=>{
   if(!saida.value)return
   try{await navigator.clipboard.writeText(saida.value);status.textContent='Prova pública copiada. Envie-a na conversa privada.'}
   catch{saida.focus();saida.select();status.textContent='Selecione e copie a prova pública acima.'}
  }
  voltar.onclick=()=>{history.replaceState(null,'',location.pathname+location.search);location.reload()}
  return true
 }
 // Future Godot bridge: never generates a new key, only signs a separated
 // challenge with a previously enrolled local key. Godot must verify a pin;
 // this routine itself grants no ownership.
 async function provaRuntime(ambito,nonce,esperado){
  if(!origemOk()||!perfilOk()||globalThis.isSecureContext!==true||!['local','sala'].includes(ambito)||!/^[0-9a-f]{32}$/.test(nonce)||!/^[0-9a-f]{64}$/.test(esperado))throw Error('Desafio inválido.')
  const banco=await db();let par
  try{par=await operar(banco,'readonly',s=>s.get(PERFIL))}finally{banco.close()}
  if(!validaPar(par))throw Error('Nenhuma chave deste dispositivo.')
  const spki=bytes(await crypto.subtle.exportKey('spki',par.publica))
  const fpr=hex(await crypto.subtle.digest('SHA-256',spki))
  if(fpr!==esperado||!perfilOk())throw Error('Dispositivo não corresponde à chave registrada.')
  const msg='BH-KING-'+ambito.toUpperCase()+'-v1\n'+nonce+'\n'+fpr
  const sig=bytes(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',par.privada,texto.encode(msg)))
  if(sig.length!==256||!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5',par.publica,sig,texto.encode(msg))))throw Error('Prova local inválida.')
  return b64(sig)
 }
 return Object.freeze({challenge,mostrar,prova,provaRuntime})
})()

const enc=new TextEncoder()
const bytes=n=>crypto.getRandomValues(new Uint8Array(n))
const AVISO_CRIPTO='Não foi possível verificar a senha neste navegador. Abra o jogo no endereço HTTPS oficial, feche outras abas e tente novamente. Não apague os dados do atalho.'
const AVISO_EXISTE='Esse nome já existe neste dispositivo.'
const AVISO_ILEGIVEL='Senha incorreta ou perfil danificado. Confira a senha no próprio jogo e tente no atalho/navegador original. Não apague os dados nem crie outro perfil com o mesmo nome.'
function exigirCripto(){
 if(globalThis.isSecureContext===false||typeof crypto==='undefined'||!crypto.subtle||typeof crypto.subtle.deriveKey!=='function'||typeof crypto.subtle.decrypt!=='function')throw Error(AVISO_CRIPTO)
}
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
const AVISO_CONFLITO_PERFIL='Cópias conflitantes deste perfil. O progresso não pode ser salvo neste aparelho até regularizar o perfil. Preserve as duas cópias e entre no aparelho original. Não apague os dados.'
function revisaoPerfil(conta){
 return Number.isSafeInteger(conta?.rev)&&conta.rev>=0?conta.rev:0
}
function lerRegistroPerfil(raw){
 if(!raw)return null
 try{
  const conta=JSON.parse(raw)
  const octetos=(a,n)=>Array.isArray(a)&&(n===undefined||a.length===n)&&a.every(v=>Number.isInteger(v)&&v>=0&&v<=255)
  return conta&&octetos(conta.sal,16)&&octetos(conta.iv,12)&&octetos(conta.dados)&&conta.dados.length>16?conta:null
 }catch{return null}
}
function salIgual(a,b){
 return a.length===b.length&&Array.from(a).every((v,i)=>v===b[i])
}
function comTravaPerfil(id,tarefa){
 const locks=typeof navigator!=='undefined'?navigator.locks:null
 if(!locks||typeof locks.request!=='function')return Promise.resolve().then(tarefa)
 const controle=new AbortController()
 const timer=setTimeout(()=>controle.abort(),10000)
 return Promise.resolve().then(()=>locks.request('bh:gravar:'+id,{signal:controle.signal},()=>{
  clearTimeout(timer)
  return tarefa()
 })).catch(err=>{
  if(controle.signal.aborted)throw Error('Outro acesso está usando este perfil. Tente novamente.')
  throw err
 }).finally(()=>clearTimeout(timer))
}
async function fontesPerfil(id){
 let local=null,backup=null,erroDB=null,erroLocal=null
 try{local=localStorage.getItem(id)}catch(err){erroLocal=err}
 try{backup=await copiaPerfil(id)}catch(err){erroDB=err}
 return {local,backup,erroDB,erroLocal,fontes:[{raw:local,conta:lerRegistroPerfil(local)},{raw:backup,conta:lerRegistroPerfil(backup)}]}
}
// Só considere reservas locais criadas pelo próprio reparo, do mesmo ID e sal.
// Nunca tente senhas alternativas e nunca consulte a rede.
async function reservasPerfil(id,sal=null){
 const prefixo='bh:perfil-reserva:'+id.slice('bh:perfil:'.length)+':'
 const chaves=new Map()
 const prefixoValido=k=>typeof k==='string'&&k.startsWith(prefixo)&&/^[a-f0-9]{64}$/.test(k.slice(prefixo.length))
 function incluir(k,raw){
  if(prefixoValido(k)&&typeof raw==='string'&&!chaves.has(k+'\0'+raw))chaves.set(k+'\0'+raw,{k,raw})
 }
 try{
  for(let i=0;i<localStorage.length;i++){
   const k=localStorage.key(i)
   if(prefixoValido(k))incluir(k,localStorage.getItem(k))
  }
 }catch{}
 try{
  const db=await perfilDB()
  try{
   const registros=await new Promise((resolve,reject)=>{
    const tx=db.transaction('perfis','readonly'),store=tx.objectStore('perfis')
    const req=store.getAllKeys()
    const valores=[]
    const timer=setTimeout(()=>{try{tx.abort()}catch{};reject(Error('Tempo esgotado ao consultar reservas.'))},3500)
    req.onsuccess=()=>{
     for(const k of req.result){
      if(!prefixoValido(k))continue
      const r=store.get(k)
      r.onsuccess=()=>{if(typeof r.result==='string')valores.push([k,r.result])}
     }
    }
    tx.oncomplete=()=>{clearTimeout(timer);resolve(valores)}
    tx.onerror=tx.onabort=()=>{clearTimeout(timer);reject(tx.error)}
   })
   for(const [k,raw] of registros)incluir(k,raw)
  }finally{db.close()}
 }catch{}
 const candidatos=[],vistos=new Set()
 for(const {k,raw} of chaves.values()){
  if(vistos.has(raw))continue
  const conta=lerRegistroPerfil(raw)
  if(!conta||(sal&&!salIgual(conta.sal,sal)))continue
  // Não aceite uma entrada renomeada nem uma reserva alterada.
  try{if(await chaveReservaPerfil(id,raw)!==k)continue}catch{continue}
  vistos.add(raw)
  candidatos.push({raw,conta})
 }
 return candidatos
}
// Arquive a cópia antiga antes de reparar. A reserva contém somente o
// registro criptografado já existente, nunca a senha, e não é um perfil.
async function chaveReservaPerfil(id,raw){
 const texto=typeof raw==='string'?raw:JSON.stringify(raw)
 const digest=await crypto.subtle.digest('SHA-256',enc.encode(texto))
 const hex=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')
 return 'bh:perfil-reserva:'+id.slice('bh:perfil:'.length)+':'+hex
}
async function repararLocalPerfil(id,esperado,registro,soArquivar=false){
 // Se faltar espaço para preservar a cópia danificada, não a sobrescreva.
 try{
  if(localStorage.getItem(id)!==esperado)return false
  if(esperado!==null){
   const reserva=await chaveReservaPerfil(id,esperado)
   if(localStorage.getItem(id)!==esperado)return false
   if(localStorage.getItem(reserva)===null)localStorage.setItem(reserva,esperado)
   if(localStorage.getItem(reserva)!==esperado)return false
  }
  if(localStorage.getItem(id)!==esperado)return false
  if(soArquivar)return true
  localStorage.setItem(id,registro)
  return localStorage.getItem(id)===registro
 }catch{return false}
}
async function repararBackupPerfil(id,esperado,registro,soArquivar=false){
 const reserva=esperado==null?null:await chaveReservaPerfil(id,esperado)
 const db=await perfilDB()
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction('perfis','readwrite'),store=tx.objectStore('perfis')
  const req=store.get(id)
  let reparou=false
  const timer=setTimeout(()=>{try{tx.abort()}catch{};reject(Error('Tempo esgotado ao reparar a cópia.'))},3500)
  req.onsuccess=()=>{
   // CAS dentro da mesma transação: não perder progresso concorrente.
   if((req.result??null)!==(esperado??null))return
   if(reserva)store.put(esperado,reserva)
   if(!soArquivar)store.put(registro,id)
   reparou=true
  }
  tx.oncomplete=()=>{clearTimeout(timer);resolve(reparou)}
  tx.onerror=tx.onabort=()=>{clearTimeout(timer);reject(tx.error||Error('Reparo local não concluído.'))}
 })}finally{db.close()}
}
function conferirSal(fontes,sal){
 if(fontes.some(f=>f.conta&&!salIgual(f.conta.sal,sal)))
  throw Error(AVISO_CONFLITO_PERFIL)
}
async function pontosRegistro(conta,key){
 const dados=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(conta.iv)},key,new Uint8Array(conta.dados))
 const xp=Number(new TextDecoder().decode(dados))
 if(!Number.isFinite(xp))throw Error('Pontos inválidos.')
 return xp
}
async function gravar(id,key,sal,xp,rev,permitirLocal=true,permitirDB=true){
 const iv=bytes(12)
 const dados=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(String(xp)))
 const registro=JSON.stringify({iv:[...iv],sal:[...sal],dados:[...new Uint8Array(dados)],rev})
 let ok=false
 if(permitirLocal)try{localStorage.setItem(id,registro);ok=true}catch{}
 if(permitirDB)try{await copiaPerfil(id,registro);ok=true}catch{}
 if(!ok)throw Error('Armazenamento indisponível neste navegador.')
}
async function gravarSemRegressao(id,key,sal,xp,rev,estrito=false){
 // O jogo só credita XP; uma aba antiga não pode reduzir pontos já ganhos.
 // Não acumule deltas de duas partidas: este protocolo envia XP absoluto.
 const {fontes,erroLocal,erroDB}=await fontesPerfil(id)
 if(estrito&&(erroLocal||erroDB||fontes.some(f=>f.raw&&!f.conta)))throw Error(AVISO_SESSAO_INDISPONIVEL)
 conferirSal(fontes,sal)
 const vistos=new Set()
 let autenticou=false
 for(const f of fontes){
  if(!f.conta||vistos.has(f.raw))continue
  vistos.add(f.raw)
  rev=Math.max(rev,revisaoPerfil(f.conta))
  try{xp=Math.max(xp,await pontosRegistro(f.conta,key));autenticou=true}catch{if(estrito)throw Error(AVISO_SESSAO_INDISPONIVEL)}
 }
 if(estrito&&!autenticou)throw Error(AVISO_SESSAO_INDISPONIVEL)
 rev=Math.max(Date.now(),rev+1)
 await gravar(id,key,sal,xp,rev,!erroLocal,!erroDB)
 return {xp,rev}
}
async function abrir(nome,senha,novo,opcional=false,inicial=0){
 exigirCripto()
 const id='bh:perfil:'+nome.toLowerCase()
 return comTravaPerfil(id,async()=>{
  try{return await abrirPerfil(id,senha,novo,opcional,inicial)}
  catch(err){
   // Safari pode retomar o atalho com a primeira leitura ou a primeira
   // operação WebCrypto indisponível. Repita uma única vez, usando a senha
   // exatamente como recebida e relendo as réplicas. Nunca tente outra senha.
   // Não repita criação, conflitos, restaurações parciais ou gravações.
   if(novo||(!err.leituraIncompleta&&err.message!==AVISO_ILEGIVEL&&err.message!==AVISO_CRIPTO))throw err
   await new Promise(resolve=>setTimeout(resolve,350))
   return abrirPerfil(id,senha,false,opcional,inicial)
  }
 })
}
async function abrirPerfil(id,senha,novo,opcional,inicial){
 // Uma gravação pode ter chegado apenas a uma das duas cópias.
 // Leia ambas antes de escolher; nunca copie dados de outro ID.
 const {local,backup,erroDB,erroLocal,fontes}=await fontesPerfil(id)
 if(!local&&erroDB){
  const falha=Error('Uma cópia do perfil está indisponível. Feche outras abas do jogo e tente novamente neste atalho. Seus dados foram mantidos.')
  falha.leituraIncompleta=true
  throw falha
 }
 let sal,key,xp=inicial,rev=0,fila=Promise.resolve(),conflitoIdentidade=false
 if(novo){
  if(fontes.some(f=>f.conta)||(await reservasPerfil(id)).length)throw Error(AVISO_EXISTE)
  if(local||backup)throw Error('Cópia local danificada. Preserve os dados do outro aparelho.')
  // Nunca cadastre novamente um nome se uma das áreas não pôde ser lida.
  // O perfil anterior pode estar justamente nessa área.
  if(erroLocal||erroDB)throw Error('Não foi possível confirmar se este nome já existe. Feche outras abas e tente novamente. Nenhum cadastro foi alterado.')
  sal=bytes(16)
  key=await chave(senha,sal)
  rev=Date.now()
  await gravar(id,key,sal,xp,rev,!erroLocal,!erroDB)
 }else{
  const candidatos=fontes.filter(f=>f.conta).sort((a,b)=>revisaoPerfil(b.conta)-revisaoPerfil(a.conta))
  // Sem réplicas legíveis, aceite somente reservas íntegras com uma única
  // identidade estrutural e autenticação pela senha fornecida.
  let apenasReservas=false
  if(!candidatos.length){
   const reservas=await reservasPerfil(id)
   if(reservas.length){
    if(reservas.some(f=>!salIgual(f.conta.sal,reservas[0].conta.sal)))throw Error(AVISO_CONFLITO_PERFIL)
    candidatos.push(...reservas)
    apenasReservas=true
   }else{
    if(erroLocal||erroDB){
     const falha=Error('Uma cópia do perfil está indisponível. Feche outras abas do jogo e tente novamente neste atalho. Seus dados foram mantidos.')
     falha.leituraIncompleta=true
     throw falha
    }
    if(local||backup)throw Error('Cópia local danificada. Preserve os dados do outro aparelho.')
    if(opcional)return null
    throw Error('Perfil local ausente. Confira o nome e abra o jogo no navegador onde criou o perfil. Não apague os dados do aparelho antigo.')
   }
  }
  // Uma cópia pode estar ilegível ou ter sido recriada com outra senha.
  // Autentique cada identidade separadamente; não misture os seus pontos.
  const grupos=[]
  for(const f of candidatos){
   let grupo=grupos.find(g=>salIgual(g.sal,f.conta.sal))
   if(!grupo){grupo={sal:f.conta.sal,candidatos:[]};grupos.push(grupo)}
   grupo.candidatos.push(f)
  }
  const autenticados=[]
  let chaveDerivada=false,erroCripto=false
  for(const grupo of grupos){
   let chaveGrupo
   try{chaveGrupo=await chave(senha,grupo.sal);chaveDerivada=true}catch{erroCripto=true;continue}
   let escolhido=null,valorGrupo=0,revGrupo=0,deReserva=apenasReservas
   const validos=new Set(),vistos=new Set(),comRevisao=grupo.candidatos.some(f=>revisaoPerfil(f.conta)>0)
   for(const f of grupo.candidatos){
    if(vistos.has(f.raw))continue
    vistos.add(f.raw)
    try{
     const valor=await pontosRegistro(f.conta,chaveGrupo)
     validos.add(f.raw)
     if(!escolhido||((comRevisao||apenasReservas)&&valor>valorGrupo)){
      escolhido=f;valorGrupo=valor;revGrupo=revisaoPerfil(f.conta)
     }
    }catch(err){if(err?.name&&err.name!=='OperationError'&&err.name!=='DataError'&&err.name!=='Error')erroCripto=true}
   }
   // Somente quando nenhuma réplica atual autentica e há uma única
   // identidade estrutural. Em conflito de sal não restaure nada.
   if(!escolhido&&grupos.length===1&&!erroCripto){
    const reservas=await reservasPerfil(id,grupo.sal)
    for(const f of reservas){
     if(vistos.has(f.raw))continue
     vistos.add(f.raw)
     try{
      const valor=await pontosRegistro(f.conta,chaveGrupo)
      validos.add(f.raw)
      const revisao=revisaoPerfil(f.conta)
      if(!escolhido||valor>valorGrupo||(valor===valorGrupo&&revisao>revGrupo)){
       escolhido=f;valorGrupo=valor;revGrupo=revisao;deReserva=true
      }
     }catch(err){if(err?.name&&err.name!=='OperationError'&&err.name!=='DataError'&&err.name!=='Error')erroCripto=true}
    }
   }
   if(escolhido)autenticados.push({grupo,chaveGrupo,escolhido,valorGrupo,revGrupo,validos,deReserva})
  }
  if(!autenticados.length&&(erroLocal||erroDB)){
   const indisponivel=Error('Uma cópia do perfil está indisponível. Feche outras abas do jogo e tente novamente neste atalho. Seus dados foram mantidos.')
   indisponivel.leituraIncompleta=true
   throw indisponivel
  }
  if(!autenticados.length)throw Error(!chaveDerivada||erroCripto?AVISO_CRIPTO:AVISO_ILEGIVEL)
  if(autenticados.length>1)throw Error('Duas cópias distintas autenticaram este nome. Preserve os dados e entre no aparelho original.')
  const autenticado=autenticados[0],escolhido=autenticado.escolhido
  const conflito=grupos.length>1
  conflitoIdentidade=conflito
  sal=autenticado.grupo.sal;key=autenticado.chaveGrupo;xp=autenticado.valorGrupo;rev=autenticado.revGrupo
  // Restaure ausências/corrupção e cópias comprovadamente antigas.
  // Registros legados divergentes sem revisão não têm uma ordem conhecida:
  // preserve ambas as cópias até a próxima gravação solicitada pelo jogo.
  const podeRestaurar=f=>f.raw!==escolhido.raw&&(!f.conta||!autenticado.validos.has(f.raw)||rev>revisaoPerfil(f.conta))
  if(autenticado.deReserva){
   // Restauração de reserva só inicia partida após preservar ambas as
   // réplicas originais na sua própria área de armazenamento. Não deixe
   // uma gravação de XP posterior sobrescrever cópia não arquivada.
   const falha=()=>Error('Reserva válida encontrada, mas não foi possível preservar todas as cópias atuais. Feche outras abas e tente novamente. Não apague os dados.')
   if(conflito||erroCripto||erroLocal||erroDB)throw falha()
   const atuais=await fontesPerfil(id)
   if(atuais.erroLocal||atuais.erroDB||atuais.local!==local||(atuais.backup??null)!==(backup??null))throw falha()
   conferirSal(atuais.fontes,sal)
   // Arquive as duas réplicas antes de alterar qualquer uma delas:
   // quota indisponível no IDB jamais deve restaurar apenas o local.
   if(!(await repararLocalPerfil(id,local,escolhido.raw,true)))throw falha()
   try{if(!(await repararBackupPerfil(id,backup,escolhido.raw,true)))throw falha()}catch{throw falha()}
   if(!(await repararLocalPerfil(id,local,escolhido.raw)))throw falha()
   try{if(!(await repararBackupPerfil(id,backup,escolhido.raw)))throw falha()}catch{throw falha()}
  }else{
  if(!conflito&&!erroCripto&&!erroLocal&&podeRestaurar(fontes[0]))await repararLocalPerfil(id,local,escolhido.raw)
  if(!conflito&&!erroCripto&&!erroDB&&podeRestaurar(fontes[1])){
   // Recheck after the login lock is released: do not overwrite a backup
   // updated by another tab while this asynchronous repair was waiting.
   fila=comTravaPerfil(id,async()=>{
    const atuais=await fontesPerfil(id)
    conferirSal(atuais.fontes,sal)
    if(!atuais.erroDB&&(atuais.backup??null)===(backup??null))await repararBackupPerfil(id,backup,escolhido.raw)
   }).catch(()=>{})
  }
  }
  rev=Math.max(rev,...autenticado.grupo.candidatos.map(f=>revisaoPerfil(f.conta)))
 }
 return contaPerfil(id,key,sal,xp,rev,fila,conflitoIdentidade,true)
}
// A chave de perfil já é AES-GCM não extraível. Só uma autenticação por
// senha pode obter uma nova autorização de sessão, nunca uma retomada.
const materialSessaoPerfil=new WeakMap()
const SESSAO_GRANT='bh:sessao-autorizada:v1'
const SESSAO_PRAZO=30*24*60*60*1000
const AVISO_SESSAO_INDISPONIVEL='Não foi possível validar a sessão local. Entre com a senha original. Seus dados foram mantidos.'
function contaPerfil(id,key,sal,xp,rev,fila=Promise.resolve(),conflitoIdentidade=false,porSenha=false,nonce=null){
 const material={id,key,sal,porSenha,nonce,aguardar:()=>fila}
 const conta={xp,conflitoIdentidade,salvar:v=>{
  if(conflitoIdentidade)return Promise.reject(Error(AVISO_CONFLITO_PERFIL))
  if(!Number.isFinite(v))return Promise.reject(Error('Pontos inválidos.'))
  const tarefa=fila.then(()=>comTravaPerfil(id,async()=>{
   // Revogação em outra aba não autoriza guardar novo progresso com uma
   // sessão lembrada que deixou de ser válida. Não altera cópias antigas.
   if(material.nonce)await conferirSessaoEmUso(material.nonce,id)
   const salvo=await gravarSemRegressao(id,key,sal,Math.max(xp,v),rev,!!material.nonce)
   xp=salvo.xp
   rev=salvo.rev
   return xp
  }))
  fila=tarefa.catch(()=>{})
  return tarefa
 }}
 materialSessaoPerfil.set(conta,material)
 return conta
}
// Banco SEPARADO: não atualizar bh-perfis-v1 nem impedir o rollback.
// Guarda apenas uma autorização opt-in local; nunca senha, hash de senha,
// chave exportável, dados de checkpoint ou cópia do ciphertext.
function dbSessaoPerfil(){
 return new Promise((resolve,reject)=>{
  let req,expirou=false
  const falhar=()=>{expirou=true;clearTimeout(timer);reject(Error(AVISO_SESSAO_INDISPONIVEL))}
  const timer=setTimeout(falhar,3500)
  try{req=indexedDB.open('bh-sessao-local-v1',1)}catch{falhar();return}
  req.onblocked=falhar;req.onerror=falhar
  req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('sessao'))req.result.createObjectStore('sessao')}
  req.onsuccess=()=>{clearTimeout(timer);if(expirou){req.result.close();return}req.result.onversionchange=()=>req.result.close();resolve(req.result)}
 })
}
async function ioSessaoPerfil(acao,valor=null,esperado=null){
 const db=await dbSessaoPerfil()
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction('sessao',acao==='ler'?'readonly':'readwrite'),store=tx.objectStore('sessao')
  let resultado=null
  const timer=setTimeout(()=>{try{tx.abort()}catch{};reject(Error(AVISO_SESSAO_INDISPONIVEL))},3500)
  tx.oncomplete=()=>{clearTimeout(timer);resolve(resultado)}
  tx.onerror=tx.onabort=()=>{clearTimeout(timer);reject(Error(AVISO_SESSAO_INDISPONIVEL))}
  if(acao==='guardar'){store.put(valor,'ativa');resultado=true;return}
  const req=store.get('ativa')
  req.onsuccess=()=>{
   resultado=req.result??null
   if(acao==='apagar'){
    if(!esperado||!resultado||resultado.nonce===esperado){store.delete('ativa');resultado=true}
    else resultado=false
   }
  }
 })}finally{db.close()}
}
function chaveSessaoValida(key){
 return !!key&&key.type==='secret'&&key.extractable===false&&key.algorithm?.name==='AES-GCM'&&key.algorithm.length===256&&key.usages?.includes('decrypt')&&key.usages.includes('encrypt')
}
function sessaoRegistroValido(s){
 return s&&s.v===1&&typeof s.nome==='string'&&s.nome.length>=3&&s.nome.length<=32&&s.id==='bh:perfil:'+s.nome.trim().toLowerCase()&&/^[a-f0-9]{32}$/.test(s.nonce)&&Array.isArray(s.sal)&&s.sal.length===16&&s.sal.every(n=>Number.isInteger(n)&&n>=0&&n<=255)&&Number.isSafeInteger(s.issued)&&Number.isSafeInteger(s.expira)&&s.expira-s.issued===SESSAO_PRAZO&&chaveSessaoValida(s.key)
}
async function lerSessaoPerfil(){
 // Uma chave no IDB sozinha não é autorização. O marcador separado só
 // existe após consentimento explícito e pode revogar mesmo sem IDB.
 const grant=localStorage.getItem(SESSAO_GRANT)
 if(!grant)return null
 const s=await ioSessaoPerfil('ler')
 if(!sessaoRegistroValido(s)||s.nonce!==grant||localStorage.getItem(SESSAO_GRANT)!==grant)return null
 const agora=Date.now()
 if(s.issued>agora+300000||s.expira<=agora){revogarSessaoPerfil(s.nonce).catch(()=>{});return null}
 return s
}
async function revogarSessaoPerfil(esperado=null){
 return comTravaPerfil('sessao-local-global',async()=>{
  let grantRemovido=false,chaveRemovida=false
  try{
   const atual=localStorage.getItem(SESSAO_GRANT)
   if(!esperado||atual===esperado)localStorage.removeItem(SESSAO_GRANT)
   grantRemovido=esperado?localStorage.getItem(SESSAO_GRANT)!==esperado:localStorage.getItem(SESSAO_GRANT)===null
  }catch{}
  try{chaveRemovida=await ioSessaoPerfil('apagar',null,esperado)}catch{}
  // Só confirme revogação efetiva se ao menos um dos dois mecanismos
  // obrigatórios deixou de autorizar a retomada.
  return {revogada:grantRemovido||chaveRemovida,limpa:grantRemovido&&chaveRemovida}
 })
}
async function guardarSessaoPerfil(conta,nome){
 const m=materialSessaoPerfil.get(conta)
 if(!m||!m.porSenha||conta.conflitoIdentidade||m.id!=='bh:perfil:'+nome.trim().toLowerCase()||!chaveSessaoValida(m.key))throw Error(AVISO_SESSAO_INDISPONIVEL)
 return comTravaPerfil('sessao-local-global',async()=>{
  const nonce=Array.from(bytes(16),n=>n.toString(16).padStart(2,'0')).join(''),issued=Date.now()
  const s={v:1,id:m.id,nome,sal:Array.from(m.sal),key:m.key,nonce,issued,expira:issued+SESSAO_PRAZO}
  try{
   // Uma nova escolha autenticada revoga a autorização anterior antes
   // de gravar. Se a gravação falhar, não deixe outra conta lembrada.
   try{localStorage.removeItem(SESSAO_GRANT)}catch{try{await ioSessaoPerfil('apagar')}catch{};throw Error(AVISO_SESSAO_INDISPONIVEL)}
   await ioSessaoPerfil('guardar',s)
   localStorage.setItem(SESSAO_GRANT,nonce)
   const lido=await ioSessaoPerfil('ler')
   if(localStorage.getItem(SESSAO_GRANT)!==nonce||!sessaoRegistroValido(lido)||lido.nonce!==nonce)throw Error(AVISO_SESSAO_INDISPONIVEL)
   m.nonce=nonce
  }catch{
   try{if(localStorage.getItem(SESSAO_GRANT)===nonce)localStorage.removeItem(SESSAO_GRANT)}catch{}
   try{await ioSessaoPerfil('apagar',null,nonce)}catch{}
   throw Error('Não foi possível manter conectado neste navegador.')
  }
 })
}
async function conferirSessaoEmUso(nonce,id){
 const s=await ioSessaoPerfil('ler')
 if(localStorage.getItem(SESSAO_GRANT)!==nonce||!sessaoRegistroValido(s)||s.nonce!==nonce||s.id!==id)throw Error('Sessão local encerrada em outra aba. Entre novamente com a senha original.')
}
async function continuarSessaoPerfil(nonce){
 return comTravaPerfil('sessao-local-global',()=>continuarSessaoPerfilSemTrava(nonce))
}
async function continuarSessaoPerfilSemTrava(nonce){
 const inicial=await lerSessaoPerfil()
 if(!inicial||inicial.nonce!==nonce)throw Error(AVISO_SESSAO_INDISPONIVEL)
 return comTravaPerfil(inicial.id,async()=>{
  const s=await lerSessaoPerfil()
  if(!s||s.nonce!==nonce)throw Error(AVISO_SESSAO_INDISPONIVEL)
  const {fontes,erroLocal,erroDB}=await fontesPerfil(s.id)
  // Jamais restaure por nome, nem use sessão lembrada para reparar cópias
  // conflitantes/corrompidas. O login com senha mantém a recuperação antiga.
  if(erroLocal||erroDB||fontes.some(f=>f.raw&&!f.conta))throw Error(AVISO_SESSAO_INDISPONIVEL)
  conferirSal(fontes,s.sal)
  let xp=-Infinity,rev=0,autenticou=false
  const vistos=new Set()
  for(const f of fontes){
   if(!f.conta||vistos.has(f.raw))continue
   vistos.add(f.raw)
   try{xp=Math.max(xp,await pontosRegistro(f.conta,s.key));rev=Math.max(rev,revisaoPerfil(f.conta));autenticou=true}catch{throw Error(AVISO_SESSAO_INDISPONIVEL)}
  }
  if(!autenticou)throw Error(AVISO_SESSAO_INDISPONIVEL)
  const depois=await lerSessaoPerfil()
  if(!depois||depois.nonce!==nonce)throw Error(AVISO_SESSAO_INDISPONIVEL)
  return contaPerfil(s.id,s.key,s.sal,xp,rev,Promise.resolve(),false,false,nonce)
 })
}
// Diagnóstico voluntário e somente leitura. Não usa abrir(), pois o login
// pode reparar cópias. Não registra/salva/manda dados nem tenta outra senha.
const LIMITE_RESERVAS_DIAG=24
function lerBancoDiagnosticoPerfil(id,prefixo){
 return new Promise(resolve=>{
  let db=null,req=null,tx=null,finalizado=false
  const terminar=r=>{if(finalizado)return;finalizado=true;clearTimeout(timer);try{db?.close()}catch{};resolve(r)}
  const indisponivel=()=>terminar({estado:'indisponível',raw:null,reservas:[],quantidade:0,reservasIndisponiveis:true})
  const timer=setTimeout(()=>{try{tx?.abort()}catch{};indisponivel()},3500)
  try{req=indexedDB.open('bh-perfis-v1')}catch{indisponivel();return}
  // Se o banco não existir, aborte a abertura: nem criar outra área de
  // perfil faz parte do diagnóstico.
  req.onupgradeneeded=()=>{try{req.transaction.abort()}catch{};terminar({estado:'ausente',raw:null,reservas:[],quantidade:0,reservasIndisponiveis:false})}
  req.onerror=indisponivel;req.onblocked=indisponivel
  req.onsuccess=()=>{
   db=req.result
   if(finalizado){db.close();return}
   if(!db.objectStoreNames.contains('perfis')){terminar({estado:'ausente',raw:null,reservas:[],quantidade:0,reservasIndisponiveis:false});return}
   let raw=null,reservas=[],quantidade=0,reservasIndisponiveis=false
   try{
    tx=db.transaction('perfis','readonly')
    const store=tx.objectStore('perfis'),r=store.get(id)
    let lido=false
    r.onsuccess=()=>{raw=r.result??null;lido=true}
    // Restringe chaves por prefixo; nunca abre valores de outro ID.
    const faixa=typeof IDBKeyRange!=='undefined'?IDBKeyRange.bound(prefixo,prefixo+'\uffff'):undefined
    try{
     const k=store.getAllKeys(faixa)
     k.onsuccess=()=>{
      const chaves=k.result.filter(x=>typeof x==='string'&&x.startsWith(prefixo)&&/^[a-f0-9]{64}$/.test(x.slice(prefixo.length)))
      quantidade=chaves.length
      for(const chave of chaves.slice(0,LIMITE_RESERVAS_DIAG)){
       const v=store.get(chave);v.onsuccess=()=>reservas.push({chave,raw:v.result??null})
      }
     }
    }catch{reservasIndisponiveis=true}
    tx.oncomplete=()=>terminar({estado:lido?'lido':'indisponível',raw,reservas,quantidade,reservasIndisponiveis})
    tx.onerror=tx.onabort=indisponivel
   }catch{indisponivel()}
  }
 })
}
function gruposDiagnosticoPerfil(candidatos){
 const grupos=[]
 for(const f of candidatos){
  let g=grupos.find(x=>salIgual(x.sal,f.conta.sal))
  if(!g){g={sal:f.conta.sal,candidatos:[]};grupos.push(g)}
  g.candidatos.push(f)
 }
 return grupos
}
async function diagnosticarPerfilLocal(nome,senha=null){
 const limpo=String(nome).trim()
 if(limpo.length<3||limpo.length>32)throw Error('Digite o nome do perfil no campo acima.')
 const id='bh:perfil:'+limpo.toLowerCase(),prefixo='bh:perfil-reserva:'+limpo.toLowerCase()+':'
 let localRaw=null,localEstado='lido',reservasLocais=[],quantidadeLocal=0,reservasLocalIndisponiveis=false
 try{localRaw=localStorage.getItem(id)}catch{localEstado='indisponível'}
 try{
  for(let i=0;i<localStorage.length;i++){
   const k=localStorage.key(i)
   if(typeof k!=='string'||!k.startsWith(prefixo)||!/^[a-f0-9]{64}$/.test(k.slice(prefixo.length)))continue
   quantidadeLocal++
   if(reservasLocais.length<LIMITE_RESERVAS_DIAG)reservasLocais.push({chave:k,raw:localStorage.getItem(k)})
  }
 }catch{reservasLocalIndisponiveis=true}
 const banco=await lerBancoDiagnosticoPerfil(id,prefixo)
 let webcrypto=true
 try{exigirCripto();if(typeof crypto.subtle.digest!=='function')webcrypto=false}catch{webcrypto=false}
 function estado(raw,estadoLeitura){
  if(estadoLeitura==='indisponível')return 'leitura indisponível'
  if(raw===null||raw===undefined)return 'ausente'
  return lerRegistroPerfil(raw)?'estrutura reconhecida':'estrutura ilegível'
 }
 const atuais=[{raw:localRaw,conta:lerRegistroPerfil(localRaw)},{raw:banco.raw,conta:lerRegistroPerfil(banco.raw)}].filter(f=>f.conta)
 const grupos=gruposDiagnosticoPerfil(atuais),reservas=[],vistos=new Set()
 let estrutural=0,integras=0,integridadeNaoConferida=0
 for(const f of [...reservasLocais,...banco.reservas]){
  if(typeof f.raw!=='string'||vistos.has(f.chave+'\0'+f.raw))continue
  vistos.add(f.chave+'\0'+f.raw)
  const conta=lerRegistroPerfil(f.raw)
  if(!conta)continue
  estrutural++
  if(!webcrypto){integridadeNaoConferida++;continue}
  try{if(await chaveReservaPerfil(id,f.raw)!==f.chave)continue}catch{integridadeNaoConferida++;continue}
  integras++;reservas.push({raw:f.raw,conta})
 }
 const gruposReservas=gruposDiagnosticoPerfil(reservas)
 const teste={realizado:typeof senha==='string'&&senha.length>0,derivacoes:0,atuaisAutenticadas:0,atuaisRejeitadas:0,reservasAutenticadas:0,reservasRejeitadas:0,conteudoInvalido:0,interrupcoes:0}
 if(teste.realizado&&webcrypto){
  const conferidos=new Set()
  async function derivar(g){teste.derivacoes++;try{return await chave(senha,g.sal)}catch{teste.interrupcoes++;return null}}
  async function conferir(candidatos,key,reserva){
   for(const f of candidatos){
    if(conferidos.has(f.raw))continue
    conferidos.add(f.raw)
    try{await pontosRegistro(f.conta,key);teste[reserva?'reservasAutenticadas':'atuaisAutenticadas']++}
    catch(err){
     if(err?.name==='OperationError'||err?.name==='DataError')teste[reserva?'reservasRejeitadas':'atuaisRejeitadas']++
     else if(err?.message==='Pontos inválidos.')teste.conteudoInvalido++
     else teste.interrupcoes++
    }
   }
  }
  // Exatamente a senha fornecida, uma derivação por identidade elegível;
  // nenhuma alternativa, repetição automática ou teste de reserva de outro sal.
  if(grupos.length){
   for(const g of grupos){
    const key=await derivar(g);if(!key)continue
    await conferir(g.candidatos,key,false)
    if(grupos.length===1&&!teste.atuaisAutenticadas&&!teste.interrupcoes)await conferir(reservas.filter(f=>salIgual(f.conta.sal,g.sal)),key,true)
   }
  }else if(gruposReservas.length===1&&localEstado!=='indisponível'&&banco.estado!=='indisponível'){const g=gruposReservas[0],key=await derivar(g);if(key)await conferir(g.candidatos,key,true)}
 }else if(teste.realizado&&!webcrypto)teste.interrupcoes++
 // Apenas categorias e contagens. Nunca devolver nome, ID, sal, IV,
 // ciphertext, XP, senha, chaves de reserva ou conteúdo dos registros.
 return {webcrypto,local:estado(localRaw,localEstado),backup:estado(banco.raw,banco.estado),identidadesAtuais:grupos.length,identidadesReservas:gruposReservas.length,reservas:{encontradas:quantidadeLocal+banco.quantidade,estrutura:estrutural,integras,integridadeNaoConferida,foraDaIdentidadeAtual:grupos.length===1?reservas.filter(f=>!salIgual(f.conta.sal,grupos[0].sal)).length:0,leituraIncompleta:reservasLocalIndisponiveis||banco.reservasIndisponiveis,limitePorArea:LIMITE_RESERVAS_DIAG},teste}
}
function textoDiagnosticoPerfil(d){
 const t=d.teste,r=d.reservas,linhas=[
  'Diagnóstico somente neste navegador. Nenhum perfil foi alterado.',
  'WebCrypto: '+(d.webcrypto?'disponível':'indisponível'),
  'Cópia principal: '+d.local,
  'Cópia de segurança: '+d.backup,
  'Identidades reconhecidas nas cópias atuais: '+d.identidadesAtuais,
  'Reservas locais: '+r.encontradas+' referenciadas; '+r.estrutura+' estruturas reconhecidas; '+r.integras+' íntegra(s) verificadas (até '+r.limitePorArea+' por área).',
  'Identidades em reservas verificadas: '+d.identidadesReservas
 ]
 if(r.foraDaIdentidadeAtual)linhas.push('Reservas de outra identidade: '+r.foraDaIdentidadeAtual+'; não testadas por segurança.')
 if(r.integridadeNaoConferida||r.leituraIncompleta)linhas.push('A leitura/integridade de algumas reservas ficou incompleta.')
 if(d.identidadesAtuais>1||(!d.identidadesAtuais&&d.identidadesReservas>1))linhas.push('Há identidades conflitantes. Não tente restaurar ou misturar essas cópias.')
 if(!t.realizado)linhas.push('Senha não testada.')
 else{
  linhas.push('Conteúdos atuais distintos autenticados: '+t.atuaisAutenticadas+'; rejeitadas: '+t.atuaisRejeitadas+'.')
  linhas.push('Conteúdos distintos de reservas elegíveis autenticados: '+t.reservasAutenticadas+'; rejeitadas: '+t.reservasRejeitadas+'.')
  if(t.conteudoInvalido||t.interrupcoes)linhas.push('Conteúdo inválido: '+t.conteudoInvalido+'; operações interrompidas: '+t.interrupcoes+'.')
  if(!t.atuaisAutenticadas&&!t.reservasAutenticadas)linhas.push('A verificação não comprovou acesso. Não é possível distinguir senha diferente de dados danificados apenas pela rejeição criptográfica.')
 }
 linhas.push('Não apague os dados, não crie outro perfil com o mesmo nome e não envie sua senha.')
 return linhas.join('\n')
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
 let perfilAutenticado=null
 Object.defineProperty(window,'bhPerfilAutenticado',{get:()=>perfilAutenticado,configurable:false})
 Object.defineProperty(window,'bhPerfil',{get:()=>perfilAutenticado||'guest',set:()=>{},configurable:false})
 const kingSolicitado=bhKingDeviceEnrollment.challenge()!==null
 const diagnosticoSolicitado=location.hash==='#diagnostico-perfil'
 if(kingSolicitado){
  f.troca.hidden=true;f.visita.hidden=true
  msg.textContent='Cadastro King: entre no perfil Lucas já existente. Não crie outro perfil.'
 }
 let anterior=''
 try{anterior=localStorage.getItem('bh:ultimo-perfil')||''}catch{}
 let editou=false,revisaoEntrada=0
 f.nome.addEventListener('input',()=>{++revisaoEntrada;editou=true;msg.textContent=""})
 f.senha.addEventListener?.('input',()=>{++revisaoEntrada;if(!ocupado)msg.textContent=''})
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
 const ver=document.querySelector('#conferir-senha')
 const painel=document.querySelector('#sessao-local'),lembrar=document.querySelector('#sessao-lembrar'),legenda=document.querySelector('#sessao-lembrar-label'),continuar=document.querySelector('#sessao-continuar'),sair=document.querySelector('#sessao-sair'),contato=document.querySelector('#sessao-local-nome')
 const secDiag=document.querySelector('#diagnostico-local'),verCopias=document.querySelector('#diagnostico-copias'),verSenhaDiag=document.querySelector('#diagnostico-senha'),resultadoDiag=document.querySelector('#diagnostico-resultado')
 if(secDiag){secDiag.hidden=!diagnosticoSolicitado;secDiag.open=diagnosticoSolicitado}
 async function executarDiagnostico(testarSenha){
  if(ocupado||!resultadoDiag||!diagnosticoSolicitado)return
  const nome=f.nome.value.trim(),senha=testarSenha?f.senha.value:null
  if(testarSenha&&!senha){resultadoDiag.textContent='Digite a senha original no campo acima antes de verificar.';return}
  ocupado=true;resultadoDiag.textContent='Verificando cópias locais, sem alterar dados…'
  try{const resultado=await diagnosticarPerfilLocal(nome,senha)
   resultadoDiag.textContent=f.nome.value.trim()===nome?textoDiagnosticoPerfil(resultado):'O nome mudou durante a verificação. Verifique novamente.'
  }catch(err){resultadoDiag.textContent=err?.message==='Digite o nome do perfil no campo acima.'?err.message:'Não foi possível concluir o diagnóstico local. Nenhum perfil foi alterado.'}finally{ocupado=false}
 }
 if(verCopias)verCopias.onclick=()=>executarDiagnostico(false)
 if(verSenhaDiag)verSenhaDiag.onclick=()=>executarDiagnostico(true)
 let sessaoVisivel=null,interagiuSessao=false,geracaoSessao=0
 for(const campo of [f.nome,f.senha])for(const evento of ['pointerdown','keydown','input'])campo.addEventListener?.(evento,()=>{interagiuSessao=true})
 function modoSessao(s,compacta=false){
  sessaoVisivel=s
  if(s&&compacta)f.senha.value=''
  for(const campo of [f.nome,f.senha,ver,f.acessar,legenda])if(campo)campo.hidden=!!s&&compacta
  f.troca.hidden=kingSolicitado||(!!s&&compacta)
  if(secDiag)secDiag.hidden=!diagnosticoSolicitado
  if(painel)painel.hidden=!s
  if(contato)contato.textContent=s?'Sessão autorizada neste navegador como '+s.nome+'.':'Sessão local indisponível.'
  if(continuar){continuar.hidden=!s;continuar.textContent=s?'Continuar como '+s.nome:'Continuar'}
 }
 async function descobrirSessao(permitirCompacta=false){
  if(!painel||!continuar||!sair||novo||perfilAutenticado)return
  const tentativa=++geracaoSessao
  try{
   const s=await lerSessaoPerfil()
   if(tentativa!==geracaoSessao||ocupado||novo||perfilAutenticado||!f.isConnected)return
   if(kingSolicitado&&s?.id!=='bh:perfil:lucas'){modoSessao(null);return}
   // O preenchimento ou toque não deve esconder uma autorização real já
   // existente. Preserve o formulário e ofereça continuação EXPLÍCITA;
   // continuarSessaoPerfil continuará verificando grant, chave e réplicas.
   // Alguns preenchimentos automáticos não emitem eventos de entrada.
   // Não compacte nem limpe o formulário que já contém credenciais ou
   // nome de outra conta; a sessão autorizada continua sendo opcional.
   const entradaPreenchida=!!f.senha.value||!!(s&&f.nome.value&&'bh:perfil:'+f.nome.value.trim().toLowerCase()!==s.id)
   modoSessao(s,permitirCompacta&&!interagiuSessao&&!diagnosticoSolicitado&&!entradaPreenchida)
  }catch{}
 }
 if(painel&&continuar&&sair){
  descobrirSessao(true)
  continuar.onclick=async()=>{
   if(ocupado||!sessaoVisivel)return
   ocupado=true;++geracaoSessao;msg.textContent='Validando a sessão local…'
   const s=sessaoVisivel
   try{const conta=await continuarSessaoPerfil(s.nonce);iniciar(conta,s.nome)}catch(err){
    ocupado=false;modoSessao(null);f.nome.value=s.nome;f.senha.value='';msg.textContent=err?.message||AVISO_SESSAO_INDISPONIVEL
   }
  }
  sair.onclick=async()=>{
   if(ocupado)return
   ocupado=true;++geracaoSessao
   let r
   try{r=await revogarSessaoPerfil()}catch{}
   ocupado=false
   if(r?.revogada){modoSessao(null);f.nome.value='';f.senha.value='';if(lembrar)lembrar.checked=false;msg.textContent=r.limpa?'Sessão encerrada neste navegador. Seu perfil e progresso foram mantidos.':'Sessão bloqueada. Feche outras abas para concluir a limpeza local. Seu perfil foi mantido.'}
   else{continuar.hidden=true;msg.textContent='Não foi possível encerrar a sessão local. Feche outras abas e tente sair novamente.'}
  }
 }
 function ocultar(){
  f.senha.type='password'
  if(ver)ver.textContent='Mostrar senha'
 }
 if(ver){
  ver.onclick=()=>{
   if(ocupado)return
   if(f.senha.type==='password'){f.senha.type='text';ver.textContent='Ocultar senha'}
   else ocultar()
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)ocultar()})
 }
 function alternarCadastro(preservarSenha=false){
  if(kingSolicitado){msg.textContent='Use o perfil Lucas já existente.';return}
  if(ocupado)return
  ocultar()
  novo=!novo
  ++geracaoSessao
  modoSessao(null)
  if(!novo)descobrirSessao(false)
  f.troca.textContent=novo?'Já tenho perfil':'Criar perfil'
  f.acessar.textContent=novo?'Cadastrar e jogar':'Entrar'
  f.senha.autocomplete=novo?'new-password':'current-password'
  // Ao escolher manualmente outro modo, limpe a senha. Ao retornar de
  // uma tentativa de cadastro duplicado, mantenha apenas o campo atual.
  if(!preservarSenha)f.senha.value=''
  msg.textContent=novo?'Use uma senha exclusiva de 8 ou mais caracteres.':''
 }
 f.troca.onclick=()=>alternarCadastro()
 function iniciar(conta,nome=''){
  // A autenticação de uma cópia não identifica o dono do checkpoint que
  // usa somente o nome. Não abra a partida enquanto essa identidade é ambígua.
  if(conta.conflitoIdentidade)throw Error(AVISO_CONFLITO_PERFIL+' A partida não foi iniciada para não misturar salvamentos.')
  perfilAutenticado=nome?'p:'+nome.trim().toLowerCase():'guest'
  const kingDesafio=bhKingDeviceEnrollment.challenge()
  if(kingDesafio!==null){
   bhKingDeviceEnrollment.mostrar(f,msg,kingDesafio,!novo&&!!nome)
   return
  }
  if(window.bhPerfil==='p:lucas'){
   try{if(localStorage.getItem('bh:modelo:p:lucas')===null)localStorage.setItem('bh:modelo:p:lucas','625')}catch{}
  }
  if(nome)try{localStorage.setItem('bh:ultimo-perfil',nome);navigator.storage?.persist?.().catch(()=>{})}catch{}
  // Revogar também no menu do jogo, sem sobrepor os controles em partida.
  if(nome&&painel){
   const botao=document.createElement('button');botao.type='button';botao.id='sessao-sair-jogo';botao.hidden=true;botao.textContent='Sair do perfil';botao.style.cssText='position:fixed;left:16px;bottom:16px;z-index:10002;border:0;border-radius:10px;padding:10px 14px;font:600 14px system-ui;color:#15120f;background:#ffbf80'
   document.body.append(botao)
   const menuAnterior=window.bhMenuAtualizacoes
   window.bhMenuAtualizacoes=noMenu=>{if(typeof menuAnterior==='function')menuAnterior(noMenu);else window.bhNoMenu=noMenu;botao.hidden=!noMenu}
   botao.onclick=async()=>{
    if(!window.bhNoMenu||!window.confirm('Encerrar a sessão deste perfil neste navegador? Seu perfil e progresso serão mantidos.'))return
    botao.disabled=true
    try{await materialSessaoPerfil.get(conta)?.aguardar();const r=await revogarSessaoPerfil();if(!r.revogada){alert('Não foi possível encerrar a sessão local. Tente novamente.');botao.disabled=false;return}location.reload()}catch{botao.disabled=false;alert('Não foi possível encerrar a sessão local. Tente novamente.')}
   }
  }
  window.bhXP=conta.xp
  window.bhSalvar=xp=>{
   window.bhXP=Math.max(window.bhXP||0,xp)
   conta.salvar(xp).then(gravado=>{
    if(Number.isFinite(gravado))window.bhXP=Math.max(window.bhXP||0,gravado)
   }).catch(err=>alert(err?.message||'Não foi possível salvar os pontos neste aparelho.'))
  }
  f.reset()
  document.querySelector('#entrada').remove()
  window.jogarBH()
 }
 f.visita.onclick=()=>{if(!ocupado)iniciar({xp:0,salvar:async()=>{}})}
 f.onsubmit=async e=>{
  e.preventDefault()
  if(kingSolicitado&&novo){msg.textContent='Não crie outro perfil; use o original.';return}
  if(ocupado)return
  ocupado=true;++geracaoSessao
  ocultar()
  msg.textContent='Aguarde…'
  const tentativa={nome:f.nome.value,senha:f.senha.value,novo,revisao:revisaoEntrada}
  try{
   const nome=f.nome.value.trim()
   if(nome.length<3)throw Error('Digite pelo menos 3 caracteres no nome.')
   const senha=f.senha.value
   if(novo&&senha.length<8)throw Error('Use uma senha de pelo menos 8 caracteres.')
   const conta=await abrir(nome,senha,novo)
   if(conta.conflitoIdentidade)throw Error(AVISO_CONFLITO_PERFIL+' A partida não foi iniciada para não misturar salvamentos.')
   if(lembrar&&!kingSolicitado){
    try{
     if(lembrar.checked)await guardarSessaoPerfil(conta,nome)
     else {const r=await revogarSessaoPerfil();if(!r.revogada)alert('Não foi possível encerrar uma sessão lembrada. Não use este navegador em aparelho compartilhado.')}
    }catch{alert('Não foi possível manter conectado neste navegador. Você pode jogar normalmente; na próxima entrada será necessário usar a senha original.')}
   }
   iniciar(conta,nome)
  }catch(err){
   ocupado=false
   if(novo&&err.message===AVISO_EXISTE){
    // Não há perfil novo nem autenticação aqui. Volte a Entrar sem aviso
    // redundante, preservando o campo já digitado até o clique explícito.
    if(f.nome.value!==tentativa.nome||f.senha.value!==tentativa.senha||novo!==tentativa.novo||revisaoEntrada!==tentativa.revisao){msg.textContent='';return}
    alternarCadastro(true)
    f.senha.focus()
   }else if(err.message===AVISO_ILEGIVEL){
    msg.textContent='Não foi possível entrar. Confira sua senha.'
   }else msg.textContent=err.message

  }
 }
}
if(typeof document!=='undefined')iniciarPerfil()
