(()=>{
const panel=document.createElement('dialog')
panel.style.cssText='color:#fff;background:#101924;border:1px solid #637487;border-radius:16px;width:min(470px,85vw);max-height:80dvh;font:16px system-ui;padding:18px;overflow:auto'
panel.innerHTML=`<style>dialog::backdrop{background:#04080cbf}#dupla button,#ptt{border:0;border-radius:9px;padding:12px;font:600 15px system-ui;color:white;background:#344859;margin:3px;touch-action:manipulation}#dupla button.principal{background:#99422e}#dupla textarea{box-sizing:border-box;width:100%;font-size:16px;background:#202e3e;color:white;border:1px solid #78899a;margin:5px 0}#dupla p{margin:8px 0;color:#dae4ef}</style>
<strong>BH · Sala experimental para dois</strong>
<p id="st" role="status">Troque os códigos em conversa privada. Eles incluem dados de conexão. Redes restritas podem bloquear a partida.</p>
<div id="roles"><button class="principal" id="host">Criar sala</button><button id="guest">Entrar com convite</button></div>
<div id="out" hidden><textarea id="codigo" readonly rows="2" aria-label="Seu código"></textarea><button id="copy">Copiar código</button></div>
<div id="in" hidden><textarea id="colar" rows="2" maxlength="16000" placeholder="Cole o código recebido"></textarea><button class="principal" id="apply">Confirmar</button></div>
<button id="start" class="principal" hidden>Iniciar partida</button><button id="voz" hidden>Ativar rádio</button><button id="escutar" hidden>Ouvir amigo</button>
<button id="close">Voltar ao jogo</button><button id="exit" hidden>Sair da sala</button>
<p id="info"></p><audio autoplay playsinline></audio>`
panel.id='dupla'
const talk=document.createElement('button')
talk.id='ptt';talk.hidden=true;talk.textContent='Segure para falar'
talk.style.cssText='position:fixed;z-index:1000;left:22%;top:env(safe-area-inset-top,0px);touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none'
document.body.append(panel,talk)
const $=id=>panel.querySelector('#'+id),say=t=>$('st').textContent=t,audio=panel.querySelector('audio')
let pc,host,sender,mic,playing=false,rtc
window.abrirSala=()=>{if(!panel.open)panel.showModal()}
window.abrirRadio=()=>{
 soltar()
 if(!playing){say('Para usar o rádio, entre em Jogar com amigo no menu antes de começar a partida.');$('roles').hidden=true}
 window.abrirSala()
}
window.jogandoBH=()=>{playing=true;panel.close();$('start').hidden=true;say('Rádio da dupla · O áudio não é gravado.');talk.hidden=!mic}
window.erroBH=()=>say('Conexão indisponível. Saia da sala e tente em outra rede.')
$('exit').onclick=()=>location.reload()
$('close').onclick=()=>panel.close()
panel.onclose=()=>{if(!window.pedidoBH)window.pedidoBH='close';talk.hidden=!mic||!playing}
for(const role of ['host','guest'])$(role).onclick=()=>{
 host=role==='host';$('roles').hidden=true;$('exit').hidden=false
 say('Preparando a sala…');window.pedidoBH=role
}
// Capture only the connection created synchronously by Godot for this room.
window.capturarBH=()=>{
 rtc=window.RTCPeerConnection
 window.RTCPeerConnection=class extends rtc{constructor(config){super(config);pc=this}}
}
window.restaurarBH=()=>{window.RTCPeerConnection=rtc}
async function gerar(desc){
 await pc.setLocalDescription(desc)
 if(pc.iceGatheringState!=='complete')await new Promise(resolve=>{
  const pronto=()=>{if(pc.iceGatheringState==='complete')resolve()}
  pc.addEventListener('icegatheringstatechange',pronto);pronto();setTimeout(resolve,6000)
 })
 if(pc.connectionState==='connected')return
 if(!pc.localDescription.sdp.includes('a=candidate:')){
  say('A rede não permitiu conexão direta. Saia da sala e tente outra rede Wi-Fi ou dados móveis.')
  return
 }
 $('codigo').value='BH20-'+btoa(pc.localDescription.sdp)
 $('out').hidden=false;$('in').hidden=!host
 say(host?'Envie seu código ao amigo. Cole a resposta abaixo e confirme.':'Envie este código de resposta a quem criou a sala. Volte ao jogo após enviar a resposta.')
}
window.conectarBH=async()=>{
 try{
  pc.ontrack=e=>{audio.srcObject=new MediaStream([e.track]);audio.play().catch(()=>{$('escutar').hidden=false})}
  pc.addEventListener('connectionstatechange',()=>{
   if(pc.connectionState==='connected'){
    $('in').hidden=$('out').hidden=true;$('voz').hidden=false;$('start').hidden=!host||playing
    say(host?'Amigo conectado. Inicie quando os dois estiverem prontos.':'Conectado. Aguarde o anfitrião iniciar.')
   }else if(pc.connectionState==='failed')window.erroBH()
  })
  if(host){
   sender=pc.addTransceiver('audio',{direction:'sendrecv'}).sender
   await gerar(await pc.createOffer())
  }else{$('in').hidden=false;say('Cole o convite do anfitrião e confirme.')}
 }catch(e){window.erroBH()}
}
$('apply').onclick=async()=>{
 try{
  const code=$('colar').value.replace(/\s/g,'')
  if(!code.startsWith('BH20-'))throw Error()
  const sdp=atob(code.slice(5))
  if(!sdp.includes('a=candidate:')||!sdp.startsWith('v=0')||!sdp.includes('m=application')||!sdp.includes('m=audio'))throw Error()
  await pc.setRemoteDescription({type:host?'answer':'offer',sdp})
  $('in').hidden=true;say('Conectando…')
  if(host)setTimeout(()=>{if(pc.connectionState!=='connected')window.erroBH()},25000)
  if(!host){
   const tr=pc.getTransceivers().find(t=>t.receiver.track.kind==='audio')
   tr.direction='sendrecv';sender=tr.sender
   await gerar(await pc.createAnswer())
  }
 }catch(e){say('Código inválido ou expirado. Confira a mensagem completa.')}
}
$('copy').onclick=async()=>{
 $('codigo').focus();$('codigo').select();$('codigo').setSelectionRange(0,$('codigo').value.length)
 try{await navigator.clipboard.writeText($('codigo').value);$('copy').textContent='Copiado'}catch{$('copy').textContent='Selecione e copie'}
}
$('start').onclick=()=>{window.pedidoBH='start';say('Aguardando os dois perfis. Se necessário, toque novamente em Iniciar.')}
$('escutar').onclick=()=>audio.play().then(()=>{$('escutar').hidden=true})
$('voz').onclick=async()=>{
 if(mic){soltar();mic.stop();mic=null;talk.hidden=true;$('voz').textContent='Ativar rádio';return}
 try{
  const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false})
  mic=stream.getAudioTracks()[0];mic.enabled=false
  await sender.replaceTrack(mic);$('voz').textContent='Desligar rádio'
  $('info').textContent='Na partida, segure para falar e solte para silenciar.'
  audio.play().catch(()=>{$('escutar').hidden=false})
 }catch{mic?.stop();mic=null;$('info').textContent='Microfone indisponível. Verifique a permissão do navegador.'}
}
function soltar(){if(mic)mic.enabled=false;talk.style.background='';talk.textContent='Segure para falar'}
talk.onpointerdown=e=>{if(!mic||!playing||panel.open)return;e.preventDefault();talk.setPointerCapture(e.pointerId);mic.enabled=true;talk.style.background='#ad4228';talk.textContent='Transmitindo'}
talk.onpointerup=talk.onpointercancel=talk.onlostpointercapture=soltar
talk.oncontextmenu=e=>e.preventDefault()
window.addEventListener('blur',soltar)
document.addEventListener('visibilitychange',soltar)
window.addEventListener('pagehide',()=>{soltar();mic?.stop();pc?.close()})
})()
