(() => {
  const FAIXAS = [
    ['7 rings', 'Ariana Grande'], ['Save Your Tears (Remix)', 'Ariana Grande'],
    ['thank u, next', 'Ariana Grande'], ['One Last Time', 'Ariana Grande'],
    ['Into You', 'Ariana Grande'],
    ['Summertime Sadness', 'Lana Del Rey'], ['Young And Beautiful', 'Lana Del Rey'],
    ['Stargirl Interlude', 'Lana Del Rey'], ['Video Games', 'Lana Del Rey'],
    ['Cinnamon Girl', 'Lana Del Rey'],
    ['Vem Me Pegar (slowed)', ''], ['Addiction', 'lonown'],
    ['Eyes Without a Face', ''], ['World, Hold On', ''],
  ].map(([titulo, artista]) => ({ titulo, artista, arquivo: null, duracao: 210 }));

  FAIXAS.push({titulo:'Meu áudio',artista:'Arquivo local'}, {titulo:'Teste de sinal',artista:'LJ • pulso a cada segundo'});
  let s={distancia:Infinity,faixa:0}, pending=-1, ctx, gain, stream, key='', last=0, muted=false;
  const arquivos=new Map();
  const volume=({aBordo,distancia})=>aBordo?1:Math.max(0,1-Math.max(0,distancia)/300)**2;
  const el=document.createElement('dialog');
  el.id='lj-player';
  el.innerHTML=`<style>
  #lj-player{background:#0c1826;color:#effaff;border:1px solid #49889b;border-radius:18px;padding:14px;width:min(540px,82vw);max-height:82dvh;overflow:auto;font:15px system-ui;touch-action:pan-y;box-shadow:0 12px 50px #0009}
  #lj-player::backdrop{background:#020a13a8}
  #lj-player *{box-sizing:border-box;touch-action:pan-y}
  #lj-player header,#lj-player footer{display:flex;align-items:center;justify-content:space-between;gap:8px}
  #lj-player button,#lj-player input{min-height:44px;border:1px solid #466177;color:inherit;border-radius:10px;background:#142a40;padding:8px 12px;font:600 15px system-ui}
  #lj-player button:active,#lj-player button[aria-current=true]{background:#165761;border-color:#5bdfd9}
  #lj-player button:disabled{opacity:.55}
  #lj-player small{display:block;color:#a2c6d8;font-weight:400}
  #lj-player input[type=search]{width:100%;font-size:16px;background:#09131f;margin:6px 0;touch-action:auto;user-select:text;-webkit-user-select:text}
  #lj-player section{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;overflow:auto;max-height:32dvh;overscroll-behavior:contain}
  #lj-player section button{text-align:left;overflow-wrap:anywhere}
  #lj-player output{display:block;color:#85e3e1;padding:6px 0}
  #lj-player footer{margin-top:8px}
  </style>
  <header><strong>LJ　 /　 Rádio de bordo</strong><button id="lj-close">Fechar ×</button></header>
  <output aria-live="polite"></output>
  <footer><button id="lj-test">Testar sinal</button><button id="lj-mute">Ouvir</button><button id="lj-off">Desligar</button></footer>
  <input type="search" placeholder="Buscar título ou artista" aria-label="Buscar título ou artista">
  <section></section>
  <small style="margin-top:8px">Escolha o mesmo arquivo no mesmo atalho em cada aparelho. O áudio fica no aparelho. Apenas o canal e o horário são compartilhados.</small>
  <input type="file" accept="audio/*" hidden>`;
  document.body.append(el);
  const $=q=>el.querySelector(q), out=$('output'), input=$('[type=file]'), search=$('[type=search]');
  const stop=()=>{if(stream){stream.stop();stream.disconnect();stream=null}key=''};
  const unlock=()=>{
    if(!ctx){ctx=new (window.AudioContext||window.webkitAudioContext)();gain=ctx.createGain();gain.gain.value=0;gain.connect(ctx.destination)}
    ctx.resume().then(sync).catch(()=>out.textContent='Toque em Ouvir para ativar o som.');
  };
  function sync(){
    const v=volume(s), id=s.faixa, f=FAIXAS[id-1];
    const t=Number.isFinite(s.posicao)?s.posicao:Math.max(0,Date.now()/1000-s.inicioEpoch);
    if(el.open){
      $('#lj-test').disabled=$('#lj-off').disabled=!s.controle;
      $('#lj-mute').textContent=muted||ctx?.state!=='running'?'Ouvir':'Silenciar';
      out.textContent=!id?'Rádio desligado':(f?.titulo||'LJ')+' · '+(id!==16&&!arquivos.has(id)?'Selecione o arquivo':Math.round(100*v)+'%');
      for(const b of $('section').children)b.setAttribute('aria-current',String(+b.dataset.id===id));
    }
    if(!ctx||!id||muted||!v||document.hidden){stop();return}
    gain.gain.setTargetAtTime(v,ctx.currentTime,.04);
    if(id===16&&!arquivos.has(id)){
      const b=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate), d=b.getChannelData(0);
      for(let i=0;i<ctx.sampleRate*.12;i++)d[i]=.1*Math.sin(2*Math.PI*660*i/ctx.sampleRate)*Math.sin(Math.PI*i/(ctx.sampleRate*.12));
      arquivos.set(16,b);
    }
    const buffer=arquivos.get(id);
    if(!buffer){stop();return}
    const k=id+'-'+s.inicioEpoch;
    if(k===key&&Math.abs(ctx.currentTime-last-t)<.75)return;
    stop();stream=ctx.createBufferSource();stream.buffer=buffer;stream.loop=true;stream.connect(gain);
    stream.start(0,t%buffer.duration);last=ctx.currentTime-t;key=k;
  }
  let selected=0;
  function listar(){
    $('section').replaceChildren();
    const q=search.value.trim().toLowerCase();
    FAIXAS.slice(0,15).forEach((f,i)=>{
      if(!(f.titulo+' '+f.artista).toLowerCase().includes(q))return;
      const b=document.createElement('button');b.dataset.id=i+1;b.textContent=f.titulo;
      const a=document.createElement('small');a.textContent=arquivos.has(i+1)?'Reproduzir':(f.artista||'LJ')+' · escolher arquivo';b.append(a);
      b.onclick=()=>{unlock();muted=false;selected=i+1;if(arquivos.has(selected)){if(s.controle)pending=selected;sync()}else{input.value='';input.click()}};
      $('section').append(b);
    });
  }
  input.onchange=async()=>{
    const file=input.files[0], id=selected;
    if(!file)return;
    if(file.size>36000000){out.textContent='Use um arquivo de até 36 MB.';return}
    try{
      const buffer=await ctx.decodeAudioData(await file.arrayBuffer());
      for(const k of arquivos.keys())if(k!==16)arquivos.delete(k);
      arquivos.set(id,buffer);stop();listar();if(s.controle&&s.faixa!==id)pending=id;sync();
    }catch{out.textContent='Áudio incompatível neste navegador.'}
  };
  search.oninput=listar;
  $('#lj-test').onclick=()=>{muted=false;unlock();pending=16};
  $('#lj-off').onclick=()=>{pending=0;stop()};
  $('#lj-close').onclick=()=>el.close();
  $('#lj-mute').onclick=()=>{muted=!muted&&ctx?.state==='running';unlock();sync()};
  for(const event of ['touchstart','touchmove','touchend','pointerdown','pointerup','keydown','keyup','click'])el.addEventListener(event,e=>e.stopPropagation());
  const sair=()=>{s={distancia:Infinity,faixa:0};pending=-1;stop();if(el.open)el.close()};
  setInterval(()=>{if(performance.now()-updated>2500&&(stream||el.open))sair()},600);
  let updated=0;
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  window.addEventListener('pagehide',sair);
  window.bhRadioJatinho={volume,faixas:FAIXAS,abrir(){listar();if(!el.open)el.showModal();sync()},sair,
    estado(d){s=d;updated=performance.now();sync();return volume(s)},
    receber(json){this.estado(JSON.parse(json));const op=pending;pending=-1;return op}
  };
})();
