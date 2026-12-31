// ZIP reading without loading the archive into memory: only the directory and the entries actually needed are read.
const u16 = (d, o) => d.getUint16(o, true), u32 = (d, o) => d.getUint32(o, true), u64 = (d, o) => Number(d.getBigUint64(o, true));
export class ZipArchive {
  static async open(blob) {
    const n = blob.size, tailLen = Math.min(n, 65557 + 20), tail = new DataView(await blob.slice(n - tailLen).arrayBuffer());
    let e = -1; for (let i = tailLen - 22; i >= 0; i--) if (u32(tail, i) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('This is not a complete ZIP file. If it was downloaded, the download may have been cut off.');
    let count = u16(tail, e + 10), size = u32(tail, e + 12), off = u32(tail, e + 16);
    if ((count === 0xffff || size === 0xffffffff || off === 0xffffffff) && e >= 20 && u32(tail, e - 20) === 0x07064b50) {
      const at = u64(tail, e - 20 + 8), z = new DataView(await blob.slice(at, at + 56).arrayBuffer()); count = u64(z, 32); size = u64(z, 40); off = u64(z, 48);
    }
    const cd = new DataView(await blob.slice(off, off + size).arrayBuffer()), z = new ZipArchive(); z.blob = blob; z.entries = [];
    for (let o = 0, i = 0; i < count && o + 46 <= cd.byteLength && u32(cd, o) === 0x02014b50; i++) {
      const fl = u16(cd, o + 8), nl = u16(cd, o + 28), xl = u16(cd, o + 30), cl = u16(cd, o + 32);
      let c = u32(cd, o + 20), s = u32(cd, o + 24), lo = u32(cd, o + 42);
      const path = new TextDecoder(fl & 0x800 ? 'utf-8' : 'utf-8').decode(new Uint8Array(cd.buffer, cd.byteOffset + o + 46, nl)).replace(/\\/g, '/');
      for (let x = o + 46 + nl, end = x + xl; x + 4 <= end;) { const id = u16(cd, x), l = u16(cd, x + 2); if (id === 1) { let q = x + 4; if (s === 0xffffffff) { s = u64(cd, q); q += 8; } if (c === 0xffffffff) { c = u64(cd, q); q += 8; } if (lo === 0xffffffff) lo = u64(cd, q); } x += 4 + l; }
      if (!path.endsWith('/') && !/(^|\/)(__MACOSX|\._)/.test(path)) z.entries.push({ path, size: s, csize: c, method: u16(cd, o + 10), enc: fl & 1, off: lo });
      o += 46 + nl + xl + cl;
    }
    return z;
  }
  async read(e, max = Infinity) {
    if (e.enc) throw new Error('Password-protected ZIP files are not supported');
    const lh = new DataView(await this.blob.slice(e.off, e.off + 30).arrayBuffer()); if (u32(lh, 0) !== 0x04034b50) throw new Error('Damaged ZIP entry: ' + e.path);
    const st = e.off + 30 + u16(lh, 26) + u16(lh, 28), raw = this.blob.slice(st, st + e.csize);
    if (e.method === 0) return raw.slice(0, Math.min(e.size, max)).arrayBuffer();
    if (e.method !== 8) throw new Error('ZIP method ' + e.method + ' is not supported: ' + e.path);
    if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot unpack ZIP files. Update Chrome, or unzip the library first and import the files.');
    return readStream(raw.stream().pipeThrough(new DecompressionStream('deflate-raw')), max);
  }
}
export async function readStream(stream, max = Infinity, onBytes) {
  const r = stream.getReader(), parts = []; let n = 0;
  while (n < max) { const x = await r.read(); if (x.done) break; parts.push(x.value); n += x.value.length; onBytes?.(x.value.length); }
  if (n >= max) r.cancel().catch(() => {});
  const out = new Uint8Array(Math.min(n, max)); let o = 0; for (const p of parts) { const k = Math.min(p.length, out.length - o); out.set(p.subarray(0, k), o); o += k; } return out.buffer;
}
let T; const crc = b => { T ||= Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; }); let c = ~0; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ c >>> 8; return ~c >>> 0; };
// Store-only ZIP, built from blobs so large backups do not need large memory. files: async iterable of {path, data}
export async function writeZip(files) {
  const parts = [], dir = []; let off = 0, n = 0;
  for await (const f of files) {
    const u = f.data instanceof Uint8Array ? f.data : new Uint8Array(f.data), nm = new TextEncoder().encode(f.path), c = crc(u);
    const mk = (sig, len) => { const d = new DataView(new ArrayBuffer(len)); d.setUint32(0, sig, true); return d; };
    const l = mk(0x04034b50, 30); l.setUint16(4, 20, true); l.setUint16(6, 0x800, true); l.setUint32(14, c, true); l.setUint32(18, u.length, true); l.setUint32(22, u.length, true); l.setUint16(26, nm.length, true);
    const h = mk(0x02014b50, 46); h.setUint16(4, 20, true); h.setUint16(6, 20, true); h.setUint16(8, 0x800, true); h.setUint32(16, c, true); h.setUint32(20, u.length, true); h.setUint32(24, u.length, true); h.setUint16(28, nm.length, true); h.setUint32(42, off, true);
    parts.push(l.buffer, nm, new Blob([u])); dir.push(h.buffer, nm); off += 30 + nm.length + u.length; n++;
    if (off > 4e9 || n > 65000) throw new Error('Backup is too large for one ZIP file');
  }
  const cd = new Blob(dir), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, n, true); e.setUint16(10, n, true); e.setUint32(12, cd.size, true); e.setUint32(16, off, true);
  return new Blob([...parts, cd, e.buffer], { type: 'application/zip' });
}
