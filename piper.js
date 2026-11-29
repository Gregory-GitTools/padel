// Свой голос — Piper в браузере (перенос из Atlas, core/piper.js): одинаковый голос на любом телефоне и без
// сети после одной загрузки. Голос — модель ONNX (rhasspy/piper-voices на Hugging Face, ~63 МБ), считает её
// onnxruntime-web (WebAssembly); буквы в звуки переводит espeak-ng (piper-wasm). Всё скачанное лежит в кеше
// 'padel-voices' (sw.js его не трогает). Голоса Piper 1.5 (Денис, Дмитрий) считают звуки по своему словарю
// со слитными гласными — поэтому номера звуков считаются здесь, по словарю голоса. Подключается из voice.js.
const HF = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/';
const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
const PHON = 'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize';
// та же программа piper-wasm, собранная модулем ES
const PHON_JS = 'https://cdn.jsdelivr.net/npm/@mintplex-labs/piper-tts-web@1.0.5/dist/piper-o91UDS6e.js';
const STORE = 'padel-voices';

// русские голоса; лицензии — из карточек моделей (сайт некоммерческий — CC BY-NC можно)
export const VOICES = [
  { id:'ru_RU-irina-medium', name:'Ирина', male:false, license:'набор RHVoice, лицензия не указана' },
  { id:'ru_RU-denis-medium', name:'Денис', male:true, license:'CC0' },
  { id:'ru_RU-dmitri-medium', name:'Дмитрий', male:true, license:'CC0' },
  { id:'ru_RU-ruslan-medium', name:'Руслан', male:true, license:'CC BY-NC-SA 4.0 — некоммерческое' },
];
export const VOICE_MB = 63, ENGINE_MB = 30;
const pathOf = id => { const [lang, name, q] = id.split('-'); return `${HF}${lang.split('_')[0]}/${lang}/${name}/${q}/${id}.onnx`; };
const ENGINE = [`${ORT}ort-wasm-simd-threaded.wasm`, `${PHON}.wasm`, `${PHON}.data`];

// файл — с устройства, а нет — скачать и положить; onProgress(доля 0…1)
async function file(url, onProgress) {
  const c = await caches.open(STORE), hit = await c.match(url);
  if (hit) return hit.blob();
  navigator.storage?.persist?.().catch(() => {});
  const res = await fetch(url);
  if (!res.ok) throw new Error(`не скачалось (${res.status})`);
  const total = Number(res.headers.get('content-length')) || 0, reader = res.body.getReader(), parts = [];
  for (let got = 0; ;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length;
    if (total) onProgress?.(got / total);
  }
  const blob = new Blob(parts);
  await c.put(url, new Response(blob));
  return blob;
}

// скачан ли голос целиком (вместе с общей частью)
export async function has(id) {
  if (!(await caches.has(STORE))) return false;   // проверка не должна заводить пустой кеш
  const c = await caches.open(STORE);
  return (await Promise.all([pathOf(id), `${pathOf(id)}.json`, ...ENGINE].map(u => c.match(u)))).every(Boolean);
}
export async function engineHas() {
  if (!(await caches.has(STORE))) return false;
  const c = await caches.open(STORE);
  return (await Promise.all(ENGINE.map(u => c.match(u)))).every(Boolean);
}
// сколько занято и удалить всё
export async function size() {
  if (!(await caches.has(STORE))) return 0;
  const c = await caches.open(STORE);
  let n = 0;
  for (const k of await c.keys()) n += (await (await c.match(k)).blob()).size;
  return n;
}
export async function clear() { voices.clear(); await caches.delete(STORE); }

let ort = null, loading = null, phon = null;
const voices = new Map(); // id → { session, config }

// движок и произношение — один раз на страницу
function engine(onProgress) {
  loading ??= (async () => {
    const [mod, ortWasm, phWasm, phData, phJs] = await Promise.all([
      import(`${ORT}ort.wasm.bundle.min.mjs`),
      file(ENGINE[0], f => onProgress?.(f, 'движок')),
      file(ENGINE[1]),
      file(ENGINE[2], f => onProgress?.(f, 'словари произношения')),
      import(PHON_JS),
    ]);
    ort = mod.default || mod;
    ort.env.wasm.wasmBinary = await ortWasm.arrayBuffer();
    ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
    phon = { create: phJs.createPiperPhonemize, wasm: await phWasm.arrayBuffer(), data: await phData.arrayBuffer() };
  })().catch(e => { loading = null; throw e; });
  return loading;
}

async function voice(id, onProgress) {
  if (voices.has(id)) return voices.get(id);
  const config = JSON.parse(await (await file(`${pathOf(id)}.json`)).text());
  await engine(onProgress);
  const name = VOICES.find(v => v.id === id)?.name || id;
  const blob = await file(pathOf(id), f => onProgress?.(f, `голос «${name}»`));
  const session = await ort.InferenceSession.create(new Uint8Array(await blob.arrayBuffer()), { executionProviders:['wasm'] });
  const v = { session, config };
  voices.set(id, v);
  return v;
}

// текст → звуки espeak-ng
function phonemes(text, lang) {
  return new Promise((resolve, reject) => {
    let out = null;
    phon.create({
      wasmBinary: phon.wasm,
      getPreloadedPackage: () => phon.data.slice(0),
      print: line => { try { out = JSON.parse(line); } catch (e) { /* не строка ответа */ } },
      printErr: () => {},
      locateFile: f => f,
    }).then(m => {
      m.callMain(['-l', lang, '--input', JSON.stringify([{ text }]), '--espeak_data', '/espeak-ng-data']);
      out ? resolve(out) : reject(new Error('произношение не посчиталось'));
    }, reject);
  });
}

// звуки → номера по словарю голоса: ^ _ звук _ звук _ … $; слитные гласные — одним звуком
function ids(list, config) {
  const map = config.phoneme_id_map, clusters = (config.vowel_clusters || []).map(c => c.join(''));
  const ph = list.join('').normalize('NFD'), out = [...map['^'], ...map['_']];
  for (let i = 0; i < ph.length;) {
    const p = clusters.find(k => ph.startsWith(k, i)) || ph[i];
    i += p.length;
    if (map[p]) out.push(...map[p], ...map['_']);
  }
  out.push(...map['$']);
  return out;
}

// предложение → WAV; громкость выровнена
export async function synth(text, id, onProgress) {
  const { session, config } = await voice(id, onProgress);
  const r = await phonemes(text, config.espeak?.voice || 'ru');
  const list = Array.isArray(r.phonemes) ? r.phonemes.flat() : [];
  const seq = list.length ? ids(list, config) : r.phoneme_ids;
  const inf = config.inference || {};
  const feeds = {
    input: new ort.Tensor('int64', BigInt64Array.from(seq.map(BigInt)), [1, seq.length]),
    input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(seq.length)]), [1]),
    scales: new ort.Tensor('float32', Float32Array.from([inf.noise_scale ?? 0.667, inf.length_scale ?? 1, inf.noise_w ?? 0.8]), [3]),
  };
  if (session.inputNames.includes('sid')) feeds.sid = new ort.Tensor('int64', BigInt64Array.from([0n]), [1]);
  const res = await session.run(feeds);
  const pcm = Float32Array.from(res[session.outputNames[0]].data);
  let max = 0;
  for (const x of pcm) max = Math.max(max, Math.abs(x));
  if (max > 1e-8) for (let i = 0; i < pcm.length; i++) pcm[i] /= max;
  return wav(pcm, config.audio?.sample_rate || 22050);
}

function wav(pcm, rate) {
  const v = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 32767, true);
  return new Blob([v.buffer], { type:'audio/wav' });
}
