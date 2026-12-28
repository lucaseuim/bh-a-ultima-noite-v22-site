// Rádio do jatinho — BH A Última Noite (YouTube, sem baixar áudio).
// Pesquisar/selecionar toca pelo embed oficial do YouTube (youtube-nocookie).
// Todos a bordo: mesma faixa/posição pelo relógio compartilhado (início
// registrado e propagado entre abas; o jogo pode informar o epoch da partida
// via bhRadioJatinho.estado({aBordo, distancia, inicioEpoch})).
// No chão — inclusive o assassino — volume conforme a distância do avião
// (audível até ~300 m, vindo do céu).
(() => {
  const FAIXAS = [
    '7 rings Ariana Grande', 'Save Your Tears Remix Ariana Grande',
    'thank u, next Ariana Grande', 'One Last Time Ariana Grande',
    'Into You Ariana Grande',
    'Summertime Sadness Lana Del Rey', 'Young And Beautiful Lana Del Rey',
    'Stargirl Interlude Lana Del Rey', 'Video Games Lana Del Rey',
    'Cinnamon Girl Lana Del Rey',
    'Vem Me Pegar slowed', 'Addiction lonown',
    'Eyes Without a Face', 'World Hold On',
  ];
  let estado = { aBordo: true, distancia: 0, inicioEpoch: null };
  let atual = null; // {consulta, videoId, inicio}
  try { atual = JSON.parse(localStorage.getItem('bh-radio-jatinho') || 'null'); } catch (e) {}
  const canal = ('BroadcastChannel' in window) ? new BroadcastChannel('bh-radio-jatinho') : null;

  const btn = document.createElement('button');
  btn.textContent = '📻 Rádio jatinho';
  btn.style.cssText = 'position:fixed;z-index:1001;right:12px;bottom:12px;border:0;border-radius:999px;padding:10px 14px;font:600 14px system-ui;color:#fff;background:#344859;touch-action:manipulation';
  const panel = document.createElement('dialog');
  panel.style.cssText = 'color:#fff;background:#101924;border:1px solid #637487;border-radius:16px;width:min(520px,92vw);max-height:85dvh;font:15px system-ui;padding:16px;overflow:auto';
  panel.innerHTML = `<strong>Rádio do jatinho — YouTube</strong>
    <p style="color:#dae4ef;margin:8px 0">Pesquise e toque: todos a bordo ouvem sincronizado; no chão, o volume cai com a distância do avião.</p>
    <form id="bh-yt-form" style="display:flex;gap:6px">
      <input id="bh-yt-q" type="search" placeholder="Pesquisar música no YouTube ou colar link" style="flex:1;box-sizing:border-box;font-size:16px;background:#202e3e;color:#fff;border:1px solid #78899a;border-radius:9px;padding:10px">
      <button type="submit" style="border:0;border-radius:9px;padding:10px 14px;font:600 15px system-ui;color:#fff;background:#99422e">Tocar</button>
    </form>
    <div id="bh-yt-lista" style="display:flex;flex-wrap:wrap;gap:6px;margin:10px 0"></div>
    <div id="bh-yt-player" style="aspect-ratio:16/9;background:#000;border-radius:10px;overflow:hidden"></div>
    <p id="bh-yt-status" role="status" style="color:#dae4ef;margin:8px 0"></p>
    <button id="bh-yt-fechar" style="border:0;border-radius:9px;padding:10px 14px;font:600 15px system-ui;color:#fff;background:#344859">Voltar ao jogo</button>`;
  document.body.append(btn, panel);
  const $ = id => panel.querySelector('#' + id);
  const lista = $('bh-yt-lista');
  for (const f of FAIXAS) {
    const b = document.createElement('button');
    b.textContent = f;
    b.style.cssText = 'border:0;border-radius:999px;padding:7px 11px;font:600 13px system-ui;color:#fff;background:#344859';
    b.onclick = () => selecionar(f);
    lista.append(b);
  }
  btn.onclick = () => { if (!panel.open) panel.showModal(); };
  $('bh-yt-fechar').onclick = () => panel.close();
  $('bh-yt-form').onsubmit = e => {
    e.preventDefault();
    const q = $('bh-yt-q').value.trim();
    if (q) selecionar(q);
  };

  function videoIdDe(texto) {
    const m = String(texto).match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/) || String(texto).match(/^([\w-]{11})$/);
    return m ? m[1] : null;
  }
  function volume() {
    if (estado.aBordo) return 1;
    const d = Math.max(0, Number(estado.distancia) || 0);
    return Math.max(0, 1 - d / 300) ** 2;
  }
  let iframe = null;
  function comando(func, args) {
    if (iframe && iframe.contentWindow)
      iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args: args || [] }), '*');
  }
  function aplicarVolume() { comando('setVolume', [Math.round(volume() * 100)]); }
  function tocar() {
    if (!atual) return;
    const inicio = estado.inicioEpoch || atual.inicio || Date.now();
    const pos = Math.max(0, Math.floor((Date.now() - inicio) / 1000));
    const base = 'https://www.youtube-nocookie.com/embed';
    const src = atual.videoId
      ? `${base}/${atual.videoId}?autoplay=1&enablejsapi=1&start=${pos}&rel=0`
      : `${base}?listType=search&list=${encodeURIComponent(atual.consulta)}&autoplay=1&enablejsapi=1&rel=0`;
    iframe = document.createElement('iframe');
    iframe.src = src;
    iframe.allow = 'autoplay; encrypted-media; picture-in-picture';
    iframe.allowFullscreen = true;
    iframe.style.cssText = 'width:100%;height:100%;border:0';
    $('bh-yt-player').replaceChildren(iframe);
    iframe.onload = () => setTimeout(aplicarVolume, 800);
    $('bh-yt-status').textContent = 'Tocando no rádio do jatinho: ' + atual.consulta;
  }
  function selecionar(consulta, remoto) {
    atual = { consulta, videoId: videoIdDe(consulta), inicio: Date.now() };
    try { localStorage.setItem('bh-radio-jatinho', JSON.stringify(atual)); } catch (e) {}
    if (!remoto && canal) canal.postMessage(atual);
    tocar();
  }
  if (canal) canal.onmessage = e => { if (e.data && e.data.consulta) { atual = e.data; tocar(); } };

  window.bhRadioJatinho = {
    faixas: FAIXAS,
    selecionar,
    estado(novo) {
      const antes = volume();
      estado = { ...estado, ...novo };
      if (volume() !== antes) aplicarVolume();
      return { volume: volume(), atual };
    },
    volume,
    agora: () => ({ volume: volume(), atual }),
  };
})();
