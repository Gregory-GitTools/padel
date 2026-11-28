// Сайт как приложение: манифест и иконка на каждой странице, офлайн-кеш (sw.js),
// а событие «можно установить» запоминаем — кнопка «Установить» в Настройках вызовет его позже.
(() => {
  const head = document.head;
  const add = (rel, href, extra = {}) => {
    if (head.querySelector(`link[rel="${rel}"]`)) return;
    const l = document.createElement('link');
    Object.assign(l, { rel, href }, extra);
    head.append(l);
  };
  add('manifest', 'manifest.webmanifest');
  add('icon', 'icons/icon_192.png', { type: 'image/png' });
  add('apple-touch-icon', 'icons/icon_180.png');

  const app = window.PadelApp = {
    prompt: null,
    get installed() { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; },
    get ios() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); },
  };
  const changed = () => dispatchEvent(new Event('padel-install'));
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); app.prompt = e; changed(); });
  addEventListener('appinstalled', () => { app.prompt = null; changed(); });

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
