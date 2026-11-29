// Озвучка: голос браузера (speechSynthesis, на телефоне работает без интернета) или свой голос Piper
// (piper.js, как в Atlas) — выбор в Настройках. Свой голос читает по предложениям: следующее считается,
// пока звучит текущее; не загрузился или сломался — читает голос браузера.
const Voice = (() => {
  const synth = window.speechSynthesis;
  let ru = null, piper = null, run = 0, audio = null, done = null;
  const KEY = 'padel-voice';
  const st = Object.assign({ on: true, rate: 1.05, piper: null }, JSON.parse(localStorage.getItem(KEY) || '{}'));
  const keep = () => localStorage.setItem(KEY, JSON.stringify(st));
  function pick() {
    const vs = synth ? synth.getVoices() : [];
    ru = vs.find(v => /^ru/i.test(v.lang) && /google|milena|yandex|natural/i.test(v.name)) || vs.find(v => /^ru/i.test(v.lang)) || null;
  }
  if (synth) { pick(); synth.onvoiceschanged = pick; }
  const load = () => piper || (piper = import('./piper.js'));

  function browserSay(text, opts) {
    if (!synth) { opts.onend && opts.onend(); return; }
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ru-RU'; if (ru) u.voice = ru; u.rate = st.rate;
    if (opts.onend) u.onend = u.onerror = opts.onend;   // onerror — когда речь прервали
    synth.speak(u);
  }
  function stopPiper() {
    run++;
    if (audio) { audio.pause(); URL.revokeObjectURL(audio.src); audio = null; }
    const d = done; done = null; d && d();
  }
  // свой голос; ошибка до первого звука — читает голос браузера
  async function piperSay(text, opts, id) {
    const my = run;
    let P;
    try { P = await load(); } catch (e) { if (my === run) browserSay(text, opts); return; }
    const parts = text.match(/[^.!?…]+[.!?…]*\s*/g)?.map(x => x.trim()).filter(Boolean) || [text];
    const make = i => i < parts.length ? P.synth(parts[i], id) : null;
    let next = make(0), blob;
    try { blob = await next; } catch (e) { if (my === run) browserSay(text, opts); return; }
    if (my !== run) return;
    done = opts.onend || (() => {});
    for (let i = 0; blob && my === run; i++) {
      next = make(i + 1); next && next.catch(() => {});
      await new Promise(res => {
        audio = new Audio(URL.createObjectURL(blob)); audio.playbackRate = st.rate;
        const end = () => { if (audio) URL.revokeObjectURL(audio.src); audio = null; res(); };
        audio.onended = audio.onerror = end;
        audio.play().catch(end);
      });
      blob = my === run && next ? await next.catch(() => null) : null;
    }
    if (my === run) { const d = done; done = null; d && d(); }
  }
  function say(text, opts = {}) {
    if (!st.on && !opts.force) return;
    stopPiper();
    if (st.piper) { synth && synth.cancel(); piperSay(text, opts, st.piper); return; }
    browserSay(text, opts);
  }
  return {
    say,
    stop: () => { stopPiper(); synth && synth.cancel(); },
    get speaking() { return !!audio || !!done || (!!synth && (synth.speaking || synth.pending)); },
    get on() { return st.on; },
    set on(v) { st.on = v; keep(); if (!v) { stopPiper(); synth && synth.cancel(); } },
    get rate() { return st.rate; },
    set rate(v) { st.rate = v; keep(); if (audio) audio.playbackRate = v; },
    // свой голос: id из piper.js VOICES или null — голос браузера
    get piper() { return st.piper; },
    set piper(id) { st.piper = id || null; keep(); },
    lib: load,
    // послушать голос; onProgress(доля, что качается) — пока скачивается; промис — когда дочитано
    try(id, onProgress) {
      stopPiper(); synth && synth.cancel();
      const text = 'Привет! Так звучит мой голос. Счёт: пятнадцать — ноль.';
      if (!id) return new Promise(r => browserSay(text, { onend: r }));
      return load().then(P => P.synth('Да.', id, onProgress)).then(() => new Promise(r => {
        piperSay(text, { onend: r }, id);
      }));
    },
    supported: !!synth || 'Audio' in window,
  };
})();
