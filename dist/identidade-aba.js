// Identidade multiplayer por aba (shell, sem recompilar o PCK).
// localStorage é compartilhado entre abas: a segunda aba herdava a
// credencial anônima do anfitrião e recebia "Você já é o anfitrião
// desta sala". A primeira aba reivindica a identidade persistida via
// Web Lock; aba viva adicional usa identidade própria em sessionStorage
// e nunca sobrescreve a do anfitrião. Reload reconecta igual; fechar e
// reabrir recupera a identidade persistida. Perfil/dados não são tocados.
(() => {
  let dona = null; // null=decidindo, true=dona do localStorage, false=convidada
  const ehAuth = k => typeof k === 'string' && k.startsWith('bh:rtc-auth:');
  const abaKey = k => 'bh:rtc-auth-aba:' + k.slice('bh:rtc-auth:'.length);
  const proto = Storage.prototype;
  const get = proto.getItem, set = proto.setItem, remove = proto.removeItem;
  proto.getItem = function (k) {
    if (this === localStorage && ehAuth(k) && dona === false) {
      const propria = get.call(sessionStorage, abaKey(k));
      if (propria) return propria;
      // Aba duplicada herda sessionStorage: se a identidade da sessão é a
      // persistida, ela pertence a outra aba viva; descartar.
      return null;
    }
    return get.call(this, k);
  };
  proto.setItem = function (k, v) {
    if (this === localStorage && ehAuth(k)) {
      set.call(sessionStorage, abaKey(k), v);
      if (dona === false) return; // convidada nunca sobrescreve o anfitrião
    }
    return set.call(this, k, v);
  };
  proto.removeItem = function (k) {
    if (this === localStorage && ehAuth(k)) {
      remove.call(sessionStorage, abaKey(k));
      if (dona === false) return;
    }
    return remove.call(this, k);
  };
  const decidir = v => { if (dona === null) dona = v; window.bhIdentidadeDona = dona; };
  if (navigator.locks && navigator.locks.request) {
    navigator.locks.request('bh:rtc-identidade-aba', { ifAvailable: true }, async lock => {
      decidir(!!lock);
      if (lock) await new Promise(() => {}); // segura até fechar/recarregar
    }).catch(() => decidir(false));
  } else {
    decidir(false);
  }
})();
