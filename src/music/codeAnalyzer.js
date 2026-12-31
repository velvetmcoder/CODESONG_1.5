// Turns any pasted text into measurements, then into musical suggestions. Every suggestion carries its reason.
import { hashStr, clamp, NOTE } from '../util.js';
const KEYWORDS = /\b(function|return|const|let|var|if|else|for|while|class|import|export|from|def|async|await|try|catch|except|raise|throw|new|this|self|lambda|yield|switch|case|break|continue|public|private|static|void|int|float|string|bool|true|false|null|None|True|False|print|with|in|of|do)\b/g;
const TENSION = /\b(error|fail\w*|catch|except\w*|throw|raise|kill|abort|danger|warn\w*|break|delete|null|undefined|panic|dark|die|lost|fear|night|storm|war|death|alone|broken)\b/gi;
const BRIGHT = /\b(success|return|true|hello|welcome|love|light|hope|new|create|start|open|bright|sun|win|happy|smile|home|free|dream|joy|peace|gold)\b/gi;

export function detectLanguage(t) {
  if (/<!doctype html|<\/?(html|div|body|head|span|p|a|section)\b/i.test(t)) return 'HTML';
  if (/(^|\n)\s*(def |import \w+|from \w+ import|class \w+.*:\s*$|print\()/m.test(t) && !/[{};]\s*\n/.test(t)) return 'Python';
  if (/[.#]?[\w-]+\s*\{[^}]*[\w-]+\s*:\s*[^;]+;/.test(t) && !/\b(function|const|let|var|=>)\b/.test(t)) return 'CSS';
  if (/\b(function|const|let|var|=>|console\.|document\.)/.test(t)) return 'JavaScript';
  if (/[{};]\s*(\n|$)/.test(t) && /[()=]/.test(t)) return 'Code';
  return 'Text';
}

export function analyzeCode(text) {
  const src = (text || '').replace(/\r\n?/g, '\n');
  const raw = src.split('\n'), lines = raw.filter(l => l.trim());
  const n = src.length || 1, count = re => (src.match(re) || []).length;
  const upper = count(/[A-Z]/g), digits = count(/\d/g), symbols = count(/[^\w\s]/g), letters = count(/[a-zA-Z]/g);
  let depth = 0, maxDepth = 0; const curve = [];
  for (const l of raw) {
    const ind = Math.floor((l.match(/^\s*/)[0].replace(/\t/g, '  ').length) / 2);
    for (const c of l) { if ('{(['.includes(c)) depth++; else if ('})]'.includes(c)) depth = Math.max(0, depth - 1); }
    const d = Math.max(ind, depth); maxDepth = Math.max(maxDepth, d);
    if (l.trim()) curve.push(d + Math.min(1, l.length / 90));
  }
  const uniq = new Set(lines.map(l => l.trim())).size, words = src.match(/[A-Za-z_]\w+/g) || [];
  const uniqW = new Set(words.map(w => w.toLowerCase())).size;
  const repetition = lines.length ? clamp(1 - (uniq / lines.length) * .5 - (words.length ? uniqW / words.length : 1) * .5, 0, 1) : 0;
  const freq = {}; for (const c of src) freq[c] = (freq[c] || 0) + 1;
  let entropy = 0; for (const k in freq) { const p = freq[k] / n; entropy -= p * Math.log2(p); }
  const keywords = count(KEYWORDS), branches = count(/\b(if|for|while|case|catch|elif|except)\b|\?|&&|\|\|/g);
  const tension = count(TENSION), bright = count(BRIGHT);
  const complexity = clamp(.12 * Math.log2(1 + lines.length) / 1.2 + .1 * maxDepth + 1.1 * branches / (lines.length + 4) + .5 * symbols / n, 0, 1);
  const symRatio = symbols / n, avgLine = lines.length ? n / lines.length : 0;
  // Token fingerprint: the numbers the melody motif is grown from.
  const toks = words.length ? words : [src || 'silence'];
  const motifSeed = Array.from({ length: 12 }, (_, i) => hashStr(toks[Math.floor(i * toks.length / 12)] + i) % 997);

  const letterSum = [...src].reduce((a, c) => (a + c.charCodeAt(0) * 31) >>> 0, 7);
  const root = letterSum % 12;
  let mood;
  if (tension > bright * 1.4 && tension > 2) mood = complexity > .5 ? 'Suspenseful' : 'Dark';
  else if (bright > tension * 2 && bright > 2) mood = complexity > .45 ? 'Triumphant' : 'Hopeful';
  else if (complexity > .62) mood = 'Epic';
  else if (complexity < .22) mood = repetition > .35 ? 'Peaceful' : 'Emotional';
  else if (symRatio > .24) mood = 'Mysterious';
  else mood = ['Emotional', 'Epic', 'Hopeful', 'Mysterious'][hashStr(src) % 4];
  const bpm = Math.round(clamp(62 + 60 * complexity + 40 * clamp(symRatio - .1, 0, .3) - avgLine / 12, 56, 150));
  return {
    chars: src.length, lines: raw.length, words: words.length, language: detectLanguage(src), upper, digits, symbols, letters, maxDepth, repetition, entropy, keywords, branches, tension, bright, complexity,
    hash: hashStr(src), curve, motifSeed,
    suggest: { root, mood, bpm, intensity: clamp(.45 + complexity * .5, .3, .95), density: clamp(.45 + maxDepth * .07, .4, .95) },
    reasons: [
      ['Key', NOTE[root], 'from the distribution of characters'],
      ['Mood', mood, tension + bright > 4 ? `${tension} tense and ${bright} bright words` : `complexity ${Math.round(complexity * 100)}% and symbol density ${Math.round(symRatio * 100)}%`],
      ['Tempo', bpm + ' BPM', `${branches} branches, ${Math.round(symRatio * 100)}% symbols, ${Math.round(avgLine)} characters a line`],
      ['Layers', Math.round(clamp(.45 + maxDepth * .07, .4, .95) * 100) + '%', `nesting ${maxDepth} levels deep`],
      ['Motif', repetition > .4 ? 'Repeating' : 'Developing', `${Math.round(repetition * 100)}% of the text repeats`],
    ],
  };
}
