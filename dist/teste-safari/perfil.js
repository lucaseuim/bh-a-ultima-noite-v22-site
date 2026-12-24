(() => {
  const target = new URL('/bh-a-ultima-noite-v22-site/', location.origin);
  const mode = new URLSearchParams(location.search).get('teste-grafico');
  // The old test default was nitido; only carry the documented test modes.
  if (mode === 'leve' || mode === 'nitido') target.searchParams.set('teste-grafico', mode);
  target.hash = '';
  location.replace(target.href);
})();