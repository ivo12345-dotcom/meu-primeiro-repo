// Guarda a app no iPhone para abrir sem internet.
const VERSAO = 'carteira-v1';
const FICHEIROS = [
  './', './index.html', './estilo.css', './manifest.webmanifest',
  './app.js', './core.js', './loja.js', './rotulos.js', './acoes.js', './ui.js', './cruzamento.js',
  './ecra-painel.js', './ecra-clientes.js', './ecra-imoveis.js', './ecra-mais.js',
  './vendor/preact-htm.js', './icones/apple-touch-icon.png', './icones/icone-192.png', './icones/icone-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSAO).then(c => c.addAll(FICHEIROS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Rede primeiro (para receber atualizações); sem rede, usa a cópia guardada.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then(r => {
        if (r.ok) { const copia = r.clone(); caches.open(VERSAO).then(c => c.put(e.request, copia)); }
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
  );
});
