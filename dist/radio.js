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
window.abrirRadio=()=>{window.encerrarRadioBH();say('A voz é controlada pelo ícone de microfone dentro da partida.');if(!playing)window.abrirSala()}
window.jogandoBH=()=>{playing=true;panel.close();$('start').hidden=true;window.encerrarRadioBH();say('Voz local e rádio pelo microfone do jogo.')}
window.erroBH=()=>say('Conexão indisponível. Saia da sala e tente em outra rede.')
$('exit').onclick=()=>location.reload()
$('close').onclick=()=>panel.close()
panel.onclose=()=>{if(!window.pedidoBH)window.pedidoBH='close';talk.hidden=true}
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
  pc.ontrack=e=>{e.track.enabled=false;audio.srcObject=null;audio.muted=true}
  pc.addEventListener('connectionstatechange',()=>{
   if(pc.connectionState==='connected'){
    $('in').hidden=$('out').hidden=true;$('voz').hidden=true;$('escutar').hidden=true;$('start').hidden=!host||playing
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
// O canal de áudio direto antigo não pode contornar a regra do host.
// O transceiver SDP permanece para compatibilidade do convite BH20. Não
// alteramos pc, data channels ou sinalização. Nenhuma faixa de mic é aberta.
window.encerrarRadioBH=()=>{
 if(mic){mic.enabled=false;mic.stop();mic=null}
 if(sender?.track)sender.replaceTrack(null).catch(()=>{})
 audio.pause();audio.srcObject=null;audio.muted=true;talk.hidden=true;
 $('voz').hidden=true;$('escutar').hidden=true
}
$('voz').onclick=()=>{window.encerrarRadioBH();say('Use o microfone dentro da partida.')}
$('escutar').onclick=()=>window.encerrarRadioBH()
function soltar(){window.encerrarRadioBH()}
talk.onpointerdown=e=>e.preventDefault()
talk.oncontextmenu=e=>e.preventDefault()
window.addEventListener('blur',soltar)
document.addEventListener('visibilitychange',soltar)
window.addEventListener('pagehide',()=>{soltar();mic?.stop();pc?.close()})
})()
