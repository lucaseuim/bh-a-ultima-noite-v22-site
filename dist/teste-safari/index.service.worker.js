// The obsolete test cannot authenticate or write profiles from this scope.
const TEST_SCOPE = new URL(self.registration.scope);
const REDIRECT_HTML = "<!doctype html>\n<html lang=\"pt-BR\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<title>Teste Safari • BH — A Última Noite</title>\n<style>body{max-width:36rem;margin:10vh auto;padding:1rem;background:#111b29;color:#fff;font:1.1rem system-ui}a{color:#8feee0;display:block;padding:.8rem}</style>\n</head>\n<body>\n<h1>Teste Safari atualizado</h1>\n<p>O teste agora usa a edição oficial, com as correções mais recentes. Se não abrir automaticamente, escolha o modo.</p>\n<a href=\"/bh-a-ultima-noite-v22-site/?teste-grafico=nitido\">Abrir teste nítido</a>\n<a href=\"/bh-a-ultima-noite-v22-site/?teste-grafico=leve\">Abrir teste leve</a>\n<script>\n(() => {\n  const target = new URL('/bh-a-ultima-noite-v22-site/', location.origin);\n  const mode = new URLSearchParams(location.search).get('teste-grafico');\n  // The old test default was nitido; only carry the documented test modes.\n  if (mode === 'leve' || mode === 'nitido') target.searchParams.set('teste-grafico', mode);\n  target.hash = '';\n  location.replace(target.href);\n})();\n</script>\n</body>\n</html>\n";
const PROFILE_GUARD = "(() => {\n  const target = new URL('/bh-a-ultima-noite-v22-site/', location.origin);\n  const mode = new URLSearchParams(location.search).get('teste-grafico');\n  // The old test default was nitido; only carry the documented test modes.\n  if (mode === 'leve' || mode === 'nitido') target.searchParams.set('teste-grafico', mode);\n  target.hash = '';\n  location.replace(target.href);\n})();";
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== TEST_SCOPE.origin) return;
  const route = TEST_SCOPE.pathname;
  if (event.request.mode === 'navigate' && (url.pathname === route || url.pathname === route + 'index.html')) {
    event.respondWith(new Response(REDIRECT_HTML, {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}}));
  } else if (url.pathname === route + 'perfil.js') {
    event.respondWith(new Response(PROFILE_GUARD, {headers:{'Content-Type':'application/javascript; charset=utf-8','Cache-Control':'no-store'}}));
  }
});
