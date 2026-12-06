// Zip без сжатия и без библиотек: таблица XLSX на «Результатах турниров», пакет фото на «Игроках».
// files — [[имя, текст или Uint8Array]]; возвращает Blob.
(() => {
  const crcT = [...Array(256)].map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc32 = (b) => { let c = -1; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  window.makeZip = (files) => {
    const enc = new TextEncoder(), parts = [], dir = []; let off = 0;
    const u16 = (v) => [v & 255, v >> 8 & 255], u32 = (v) => [v & 255, v >> 8 & 255, v >> 16 & 255, v >>> 24];
    for (const [name, body] of files) {
      const n = enc.encode(name), d = typeof body === 'string' ? enc.encode(body) : body, c = crc32(d);
      const meta = [...u16(20), ...u16(0x800), ...u16(0), ...u16(0), ...u16(0), ...u32(c), ...u32(d.length), ...u32(d.length), ...u16(n.length), ...u16(0)];
      const head = new Uint8Array([...u32(0x04034b50), ...meta]);
      parts.push(head, n, d);
      dir.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...meta, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), n);
      off += head.length + n.length + d.length;
    }
    const size = dir.reduce((a, x) => a + x.length, 0);
    return new Blob([...parts, ...dir, new Uint8Array([...u32(0x06054b50), 0, 0, 0, 0, ...u16(files.length), ...u16(files.length), ...u32(size), ...u32(off), 0, 0])]);
  };
})();
