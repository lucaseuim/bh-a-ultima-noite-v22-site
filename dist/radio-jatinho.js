// Rádio do jatinho — BH A Última Noite.
// Regra: todos a bordo ouvem a mesma faixa em sincronia (relógio
// compartilhado da partida); quem está no chão — inclusive o assassino —
// ouve vindo do céu, com volume conforme a distância do avião.
// Sem arquivos de música fornecidos/autorizados por Lucas, nenhuma faixa
// comercial é baixada/embutida: a lista fica pronta e o rádio permanece
// silencioso até os arquivos entrarem em `arquivo` na playlist.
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
  const TOTAL = FAIXAS.reduce((s, f) => s + f.duracao, 0);
  // Posição sincronizada: mesma faixa/segundo para todos, pelo relógio
  // compartilhado (epoch da partida quando o jogo informar; senão relógio
  // universal, igual em todos os aparelhos).
  function faixaAtual(agoraSeg) {
    let t = ((agoraSeg % TOTAL) + TOTAL) % TOTAL;
    for (const f of FAIXAS) { if (t < f.duracao) return { faixa: f, posicao: t }; t -= f.duracao; }
    return { faixa: FAIXAS[0], posicao: 0 };
  }
  // Volume: a bordo cheio e igual; no chão cai com a distância do avião
  // (audível até ~300 m, vindo do céu — o jogo posiciona a fonte no avião).
  function volume({ aBordo, distancia }) {
    if (aBordo) return 1;
    const d = Math.max(0, Number(distancia) || 0);
    return Math.max(0, 1 - d / 300) ** 2;
  }
  const audio = new Audio(); audio.loop = false; audio.preload = 'auto';
  let estado = { aBordo: false, distancia: Infinity };
  function aplicar(agoraSeg = Date.now() / 1000) {
    const { faixa, posicao } = faixaAtual(agoraSeg);
    const v = volume(estado);
    if (!faixa.arquivo || v <= 0) { audio.pause(); return { faixa: faixa.titulo, posicao, volume: v, tocando: false }; }
    if (!audio.src.endsWith(faixa.arquivo)) audio.src = faixa.arquivo;
    if (Math.abs(audio.currentTime - posicao) > 1.5) audio.currentTime = posicao;
    audio.volume = v;
    audio.play().catch(() => {});
    return { faixa: faixa.titulo, posicao, volume: v, tocando: true };
  }
  // O jogo chama a cada mudança: bhRadioJatinho.estado({aBordo, distancia})
  window.bhRadioJatinho = {
    faixas: FAIXAS,
    estado(novo) { estado = { ...estado, ...novo }; return aplicar(); },
    agora: aplicar,
    volume,
    faixaAtual,
  };
})();
