// WAV reading and writing. The reader accepts files that were cut short on purpose (partial downloads).
export function parseWav(buf) {
  const d = new DataView(buf), n = buf.byteLength, id = o => String.fromCharCode(d.getUint8(o), d.getUint8(o + 1), d.getUint8(o + 2), d.getUint8(o + 3));
  if (n < 44 || id(0) !== 'RIFF' || id(8) !== 'WAVE') throw new Error('Not a WAV file');
  let q = 12, fmt = null, data = null, smpl = null;
  while (q + 8 <= n) {
    const c = id(q), size = d.getUint32(q + 4, true), o = q + 8;
    if (c === 'fmt ') { fmt = { tag: d.getUint16(o, true), ch: d.getUint16(o + 2, true), sr: d.getUint32(o + 4, true), align: d.getUint16(o + 12, true), bits: d.getUint16(o + 14, true) }; if (fmt.tag === 0xfffe && size >= 26) fmt.tag = d.getUint16(o + 24, true); }
    else if (c === 'data') { data = { o, size: Math.min(size, n - o), full: size }; if (o + size > n) break; }
    else if (c === 'smpl' && size >= 36 && o + size <= n) { smpl = { root: d.getUint32(o + 12, true), loop: d.getUint32(o + 28, true) > 0 && size >= 60 ? [d.getUint32(o + 44, true), d.getUint32(o + 48, true)] : null }; }
    q = o + size + (size & 1);
  }
  if (!fmt || !data) throw new Error('WAV has no audio data');
  if (![1, 3].includes(fmt.tag) || !fmt.align || !fmt.ch) throw new Error('Unsupported WAV encoding ' + fmt.tag);
  return { ...fmt, dataOffset: data.o, dataSize: data.size - data.size % fmt.align, fullSize: data.full, smpl };
}
export function decodeWav(buf, { mono = false } = {}) {
  const w = parseWav(buf), frames = w.dataSize / w.align, d = new DataView(buf, w.dataOffset, w.dataSize), by = w.bits >> 3;
  const rd = w.tag === 3 ? (by === 8 ? o => d.getFloat64(o, true) : o => d.getFloat32(o, true))
    : by === 1 ? o => (d.getUint8(o) - 128) / 128 : by === 2 ? o => d.getInt16(o, true) / 32768
      : by === 3 ? o => (d.getUint8(o) | d.getUint8(o + 1) << 8 | d.getInt8(o + 2) << 16) / 8388608 : o => d.getInt32(o, true) / 2147483648;
  const nch = Math.min(2, w.ch), ch = Array.from({ length: nch }, () => new Float32Array(frames));
  if (w.tag === 1 && by === 2 && w.dataOffset % 2 === 0) { const s = new Int16Array(buf, w.dataOffset, frames * w.ch); for (let c = 0; c < nch; c++) for (let i = 0, k = c, o = ch[c]; i < frames; i++, k += w.ch) o[i] = s[k] / 32768; }
  else for (let c = 0; c < nch; c++) for (let i = 0, o = ch[c]; i < frames; i++) o[i] = rd(i * w.align + c * by);
  return { sr: w.sr, frames, ch: mono && nch === 2 ? [mix(ch)] : ch, smpl: w.smpl };
}
export const mix = ch => { const o = new Float32Array(ch[0].length); for (let i = 0; i < o.length; i++) o[i] = (ch[0][i] + ch[1][i]) * .5; return o; };
export function wavHeader(dataBytes, sr, ch, bits, tag = 1) {
  const b = new ArrayBuffer(44), d = new DataView(b), s = (o, t) => [...t].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); d.setUint32(4, 36 + dataBytes, true); s(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, tag, true); d.setUint16(22, ch, true); d.setUint32(24, sr, true);
  d.setUint32(28, sr * ch * bits / 8, true); d.setUint16(32, ch * bits / 8, true); d.setUint16(34, bits, true); s(36, 'data'); d.setUint32(40, dataBytes, true); return b;
}
// Re-wrap a cut download as a valid, self-consistent WAV of at most maxSec seconds.
export function trimWav(buf, maxSec, to16 = false) {
  const w = parseWav(buf), bytes = Math.min(w.dataSize, Math.floor((maxSec || 1e9) * w.sr) * w.align);
  if (to16 && w.tag === 1 && w.bits === 24) { // keep the top 16 bits: a third less storage, noise floor still below -90 dB
    const n = bytes / 3, s = new Uint8Array(buf, w.dataOffset, bytes), o = new Uint8Array(44 + n * 2); o.set(new Uint8Array(wavHeader(n * 2, w.sr, w.ch, 16))); for (let i = 0; i < n; i++) { o[44 + i * 2] = s[i * 3 + 1]; o[45 + i * 2] = s[i * 3 + 2]; } return { buf: o.buffer, trimmed: bytes < w.fullSize };
  }
  const out = new Uint8Array(44 + bytes);
  out.set(new Uint8Array(wavHeader(bytes, w.sr, w.ch, w.bits, w.tag))); out.set(new Uint8Array(buf, w.dataOffset, bytes), 44);
  return { buf: out.buffer, trimmed: bytes < w.fullSize };
}
export function encodePcm(L, R, bits) { // interleaved PCM block, 16-bit gets TPDF dither
  const n = L.length, by = bits / 8, out = new Uint8Array(n * 2 * by), d = new DataView(out.buffer);
  for (let i = 0, o = 0; i < n; i++) for (const c of [L, R]) {
    const x = Math.max(-1, Math.min(1, c[i]));
    if (bits === 16) d.setInt16(o, Math.max(-32768, Math.min(32767, Math.round(x * 32766 + Math.random() - Math.random()))), true);
    else { const v = Math.round(x * 8388607); d.setUint8(o, v & 255); d.setUint8(o + 1, v >> 8 & 255); d.setInt8(o + 2, v >> 16); }
    o += by;
  }
  return out;
}
