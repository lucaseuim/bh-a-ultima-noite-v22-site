
(() => {
  try {
    const atual = new URL(location.href);
    if (/\/(index[.]html)?$/.test(atual.pathname) &&
        [...atual.searchParams.keys()].every(k => /^(v|versao|version|build|atalho|cache|rev)$/i.test(k)) &&
        (atual.search || atual.pathname.endsWith('/index.html'))) {
      history.replaceState(history.state, '', new URL('./', atual).href + atual.hash);
    }
  } catch (_) {}
  const sw = navigator.serviceWorker;
  const botao = document.getElementById('nova-versao');
  const emJogo = () => document.body.classList.contains('em-jogo');
  let ultimaConsulta = 0;
  // Mesma origem, mesmo escopo do atalho e mesma área de perfil. O parâmetro
  // transitório evita repetir uma navegação antiga em workers cache-first;
  // a normalização de URL acima o remove na entrada da próxima página.
  function recarregarAtualizacao() {
    const destino = new URL('index.html', escopo);
    destino.searchParams.set('rev', String(Date.now()));
    try { location.replace(destino.href); } catch (_) { location.reload(); }
  }
  botao.addEventListener('click', () => {
    if (!emJogo() || (pendente && window.bhNoMenu)) recarregarAtualizacao();
  });
  window.bhMenuAtualizacoes = noMenu => {
    window.bhNoMenu = noMenu;
    botao.hidden = !(noMenu && pendente);
    if (noMenu) verificar();
  };
  let registro, pendente = false, verificando = false, ultima = 0, autoAtualizacao = true;
  function comPrazoAtualizacao(ms,tarefa) {
    const controle = new AbortController();
    let timer;
    return Promise.race([
      Promise.resolve().then(() => tarefa(controle.signal)),
      new Promise((_,reject) => {
        timer = setTimeout(() => {
          reject(new Error('Consulta de atualização sem resposta'));
          controle.abort();
        },ms);
      })
    ]).finally(() => clearTimeout(timer));
  }
  const escopo = new URL('./', location.href);
  let digitando = false;
  document.querySelector("#perfil")?.addEventListener("input", () => { digitando = true; });
  function aplicar() {
    if (!pendente || document.hidden) return;
    if (emJogo()) {
      botao.hidden = !window.bhNoMenu;
      return;
    }
    botao.hidden = false; // Oferecer atualização mesmo com autofill ou digitação no login.
    if (!autoAtualizacao) return; // Sem armazenamento de controle, só atualização manual.
    const form = document.querySelector('#perfil');
    if (digitando || !form || form.senha.value || form.contains(document.activeElement)) return;
    pendente = false;
    recarregarAtualizacao();
  }
  async function verificar(forcar=false) {
    if (verificando || document.hidden || navigator.onLine === false || (emJogo() && !window.bhNoMenu)) return;
    if (!forcar && Date.now()-ultimaConsulta < 15000) return;
    ultimaConsulta = Date.now();
    verificando = true;
    try {
      if (registro && Date.now() - ultima > 60000) {
        ultima = Date.now();
        try { await comPrazoAtualizacao(8000,() => registro.update()); } catch (_) {}
      }
      // A consulta não altera campos nem recarrega enquanto o usuário digita.
      const html = await comPrazoAtualizacao(12000,async signal => {
        const resposta = await fetch(new URL('index.html', escopo), {cache:'no-store', signal});
        return resposta.ok ? await resposta.text() : null;
      });
      if (html===null) return;
      const pacote = /"mainPack"\s*:\s*"([^"]+\.pck)"/.exec(html)?.[1];
      if (!pacote || typeof window.jogarBH !== 'function') return;
      const atual = /"mainPack"\s*:\s*"([^"]+\.pck)"/.exec(window.jogarBH.toString())?.[1];
      const versao = /<meta name="bh-interface" content="([^"]+)"/.exec(html)?.[1];
      const perfil = /<script src="(perfil[.]js[^"]*)"/.exec(html)?.[1];
      const build = /<meta name="bh-build" content="([^"]+)"/.exec(html)?.[1];
      const mudouBuild = build && build !== document.querySelector('meta[name="bh-build"]')?.content;
      const mudou = versao && versao !== document.querySelector('meta[name="bh-interface"]')?.content;
      const mudouPerfil = perfil && perfil !== document.querySelector('script[src^="perfil.js"]')?.getAttribute('src');
      if (atual && (pacote !== atual || mudou || mudouPerfil || mudouBuild)) {
        const chave = 'bh:atualizacao:' + pacote + versao + perfil + build;
        autoAtualizacao = true;
        // O limite evita recargas AUTOMÁTICAS em ciclo. Não esconda uma
        // atualização confirmada por ter havido uma tentativa recente.
        // A atualização manual permanece disponível no mesmo atalho.
        try {
          if (Date.now() - Number(sessionStorage.getItem(chave) || 0) < 60000) {
            autoAtualizacao = false;
          } else {
            sessionStorage.setItem(chave, String(Date.now()));
          }
        } catch (_) {
          // Em Safari restrito, ainda ofereça atualização no menu, mas sem
          // recarregar sozinho antes do login (não há como limitar o loop).
          autoAtualizacao = false;
        }
        pendente = true;
        aplicar();
      }
    } catch (_) {
      // Sem rede, manter a sessão e os recursos disponíveis.
    } finally { verificando = false; }
  }
  sw?.register(new URL('index.service.worker.js', escopo), {scope:escopo.href, updateViaCache:'none'})
    .then(r => { registro = r; ultima = Date.now(); }).catch(() => {});
  sw?.addEventListener('controllerchange', () => verificar(true));
  window.addEventListener('pageshow', e => verificar(e.persisted));
  window.addEventListener('focus', () => verificar());
  document.querySelector('#perfil')?.addEventListener('submit', () => { setTimeout(() => verificar(true), 0); });
  setInterval(() => verificar(), 240000);
  window.addEventListener('online', () => verificar(true));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { aplicar(); verificar(true); } });
  document.addEventListener('focusout', () => setTimeout(aplicar, 0));
})();
