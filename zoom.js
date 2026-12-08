// Фото игрока крупно: над любой фото-аватаркой — лупа, нажатие — фото на весь экран с именем; ещё нажатие или Esc — закрыть.
// Имя берётся из alt у картинки. Инициалы без фото не увеличиваются.
(() => {
  const css = document.createElement('style');
  css.textContent = `.ava img { cursor:zoom-in; }
.pzoom { position:fixed; inset:0; z-index:80; background:rgba(3,8,16,.92); display:flex; flex-direction:column; align-items:center; justify-content:center; gap:14px; cursor:zoom-out; }
.pzoom[hidden] { display:none; }
.pzoom img { max-width:92vw; max-height:78vh; border-radius:20px; box-shadow:0 10px 40px rgba(0,0,0,.6); }
.pzoom b { font-size:20px; color:#fff; }`;
  document.head.append(css);
  const box = document.createElement('div');
  box.className = 'pzoom';
  box.hidden = true;
  box.innerHTML = '<img alt=""><b></b>';
  document.body.append(box);
  // ловим раньше страницы: нажатие по фото не открывает карточку, не выделяет игрока и не меняет фото
  document.addEventListener('click', (e) => {
    const img = e.target.closest('.ava img');
    if (!img || box.contains(img) || img.closest('.meava')) return;   // своя аватарка у заголовка — ссылка в карточку
    e.preventDefault();
    e.stopPropagation();
    box.querySelector('img').src = img.src;
    box.querySelector('b').textContent = img.alt;
    box.hidden = false;
  }, true);
  box.addEventListener('click', () => { box.hidden = true; });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') box.hidden = true; });
})();
