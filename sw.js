// Офлайн для установленного сайта: сначала сеть (всегда свежая версия), без сети — из кеша.
// Видео YouTube и шрифты не кешируем — только свои файлы.
const CACHE = 'padel-v63';
const KEEP = 'padel-voices';   // скачанные голоса Piper (piper.js) — не чистить
const CORE = ['./', 'index.html', 'rules.html', 'score.html', 'ref.html', 'academy.html', 'training.html', 'tournament.html', 'protocol.html',
  'comic.html', 'settings.html', 'players.html', 'app.css', 'menu.css', 'player.css', 'menu.js', 'player.js', 'pwa.js', 'voice.js', 'piper.js',
  'reader.js', 'tests.js', 'zoom.js', 'zip.js', 'icons/icon_192.png', 'icons/logo.svg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== KEEP).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  // no-cache: сверяемся с сайтом каждый раз — иначе браузер до 10 минут показывает старую версию из своего кеша
  e.respondWith(fetch(r, { cache:'no-cache' }).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); }
    return res;
  }).catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || caches.match('index.html'))));
});
