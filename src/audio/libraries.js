// The three supported libraries: official addresses, fixed versions, licence facts and one recipe per instrument.
// VSCO 2 recipes use the SFZ maps published by its authors. VCSL ships no SFZ in its repository, so its recipes list files.
// FluidR3_GM recipes name real presets of the SoundFont as "bank:program".
import { PIN } from './fluidr3.js';
const R = 'https://raw.githubusercontent.com/', G = 'https://github.com/', VSCO = '6dd651d55dde97fd4028699be9d4481f26917891', VCSL = '7f9e4b50cf48d03092cbcb8091c77bc67cd81409', CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/';
export const LIBS = {
  vsco: { name: 'VSCO 2 Community Edition', short: 'VSCO 2', by: 'Versilian Studios (Sam Gossner), Ivy Audio (Simon Dalzell)', about: 'A chamber orchestra recorded note by note: strings, brass, woodwinds, percussion, harp and upright piano.', version: '1.1.0, SFZ branch, commit ' + VSCO.slice(0, 7), commit: VSCO,
    base: `${R}sgossner/VSCO-2-CE/${VSCO}/`, page: G + 'sgossner/VSCO-2-CE/tree/' + VSCO, host: 'GitHub', zip: `${G}sgossner/VSCO-2-CE/archive/${VSCO}.zip`, zipSize: 'about 2 to 3 GB', file: 'ZIP', licence: 'CC0 1.0 (public domain)', licenceUrl: CC0, probe: 'ViolinEnsSusVib.sfz',
    terms: 'Any use, including commercial music. Redistribution is allowed. The authors ask that the samples are not sold on their own and that credit is given.', credit: 'Samples: VSCO 2 Community Edition by Versilian Studios and Ivy Audio (CC0).' },
  vcsl: { name: 'Versilian Community Sample Library', short: 'VCSL', by: 'Versilian Studios and contributors', about: 'A general collection. CODESONG 2.0 uses its bass drums and concert harp.', version: 'VCSL 1, commit ' + VCSL.slice(0, 7), commit: VCSL,
    base: `${R}sgossner/VCSL/${VCSL}/`, page: G + 'sgossner/VCSL/tree/' + VCSL, host: 'GitHub', zip: `${G}sgossner/VCSL/archive/${VCSL}.zip`, zipSize: 'about 4 GB', file: 'ZIP', licence: 'CC0 1.0 (public domain)', licenceUrl: CC0, probe: 'Membranophones/Struck Membranophones/Bass Drum 1/BDrumNew_hit_v2_rr1_Sum.wav',
    terms: 'Any use, including commercial music. Redistribution is allowed. No credit is required.', credit: 'Samples: Versilian Community Sample Library (CC0).' },
  fluid: { name: 'FluidR3_GM', short: 'FluidR3', by: 'Frank Wen', about: 'A complete General MIDI SoundFont with 189 presets: pianos, organs, guitars, basses, orchestra, choir, synths and drum kits.', version: PIN.version, commit: PIN.commit,
    base: PIN.url, page: 'https://sources.debian.org/src/fluid-soundfont/3.1-6/', host: 'Debian', zip: 'https://sources.debian.org/data/main/f/fluid-soundfont/3.1-6/FluidR3_GM.sf2', zipSize: '148 MB', file: 'SF2 file', licence: 'MIT', licenceUrl: 'https://sources.debian.org/src/fluid-soundfont/3.1-6/COPYING/',
    terms: 'Any use, including commercial music. Redistribution is allowed if the copyright and permission notice goes with it.', credit: 'Samples: FluidR3_GM SoundFont, copyright (c) 2000-2002, 2008 Frank Wen, MIT licence.' },
};
const sfz = (inst, label, sus, stac, x) => ({ inst, label, parts: [{ art: 'sus', sfz: sus, ...x }, ...(stac ? [{ art: 'stac', sfz: stac }] : [])] });
const gm = (inst, preset, label, mb, x) => ({ inst, preset, label, mb, ...x });
const MB = 'Membranophones/Struck Membranophones/', HP = 'Chordophones/Composite Chordophones/Concert Harp/KSHarp_';
export const RECIPES = {
  vsco: [
    sfz('violin', 'Violin section', 'ViolinEnsSusVib.sfz', 'ViolinEnsSpic.sfz'), sfz('solo', 'Solo violin', 'SViolinVib.sfz', 'SViolinSpic.sfz'), sfz('viola', 'Viola section', 'ViolaEnsSusVib.sfz', 'ViolaEnsSpic.sfz'),
    sfz('cello', 'Cello section', 'CelloEnsSusVib.sfz', 'CelloEnsSpic.sfz'), sfz('bass', 'Solo contrabass', 'ContrabassSusVB.sfz', 'ContrabassSpic.sfz'),
    { inst: 'strings', label: 'Full string section', parts: [{ art: 'sus', sfz: 'ContrabassSusVB.sfz', lo: 0, hi: 43 }, { art: 'sus', sfz: 'CelloEnsSusVib.sfz', lo: 44, hi: 56 }, { art: 'sus', sfz: 'ViolaEnsSusVib.sfz', lo: 57, hi: 66 }, { art: 'sus', sfz: 'ViolinEnsSusVib.sfz', lo: 67, hi: 127 }] },
    sfz('horn', 'French horn', 'FHornSus.sfz', 'FHornStac.sfz'), sfz('trumpet', 'Trumpet', 'TrumpetSus.sfz', 'TrumpetStac.sfz'), sfz('trombone', 'Trombone', 'TromboneSus.sfz', 'TromboneStac.sfz'), sfz('tuba', 'Tuba', 'TubaSus.sfz', 'TubaStac.sfz'),
    sfz('flute', 'Flute', 'FluteSusVib.sfz', 'FluteStac.sfz'), sfz('clarinet', 'Clarinet', 'ClarinetSus.sfz', 'ClarinetStac.sfz'), sfz('oboe', 'Oboe', 'OboeSusVib.sfz', 'OboeStac.sfz'), sfz('bassoon', 'Bassoon', 'BassoonSus.sfz', 'BassoonStac.sfz'),
    sfz('timpani', 'Timpani', 'Timpani.sfz'), sfz('drums', 'Concert bass drum', 'GM-StylePerc.sfz', null, { keys: { 36: 36 } }), sfz('snare', 'Orchestral snare', 'GM-StylePerc.sfz', null, { keys: { 38: 38, 39: 39 } }),
    sfz('cymbals', 'Crash and suspended cymbals', 'GM-StylePerc.sfz', null, { keys: { 48: 48, 49: 49, 51: 51 } }), sfz('impacts', 'Bass drum and gong', 'GM-StylePerc.sfz', null, { keys: { 36: 36, 46: 46 } }),
    sfz('piano', 'Upright piano', 'UprightPiano.sfz'), sfz('harp', 'Concert harp', 'Harp.sfz'),
  ],
  vcsl: [
    { inst: 'harp', label: 'Concert harp, two dynamics', parts: [{ art: 'sus', files: 'A2_f1 A2_mf1 A4_f1 A4_mf1 A6_f1 A6_mf1 B1_f1 B1_mf1 B3_f1 B3_mf1 B5_f1 B5_mf1 C3_f2 C3_mf3 C5_f1 C5_mf1 D2_f1 D2_mf1 D4_f1 D4_mf1 D6_f1 D6_mf1 E3_f1 E3_mf1 E5_f1 E5_mf1 F2_f1 F2_mf1 F4_f1 F4_mf1 F6_f1 F6_mf1 G3_f1 G3_mf1 G5_f1 G5_mf1 E1_f1'.split(' ').map(n => HP + n + '.wav') }] },
    { inst: 'taiko', label: 'Muted bass drum, retuned', parts: [{ art: 'sus', stretch: { root: 41, lo: 24, hi: 60 }, files: ['ppp_rr1', 'ppp_rr2', 'pp_rr1', 'pp_rr2', 'mp_rr1', 'mp_rr2', 'mf_rr1', 'ff_rr1', 'fff_rr1', 'fff_rr2'].map(n => MB + 'Bass Drum 3 - Legacy/bdrum_muted_' + n + '.wav') }] },
    { inst: 'drums', label: 'Concert bass drum', parts: [{ art: 'sus', files: [2, 3, 5, 7].flatMap(v => [1, 2].map(r => `${MB}Bass Drum 1/BDrumNew_hit_v${v}_rr${r}_Sum.wav`)) }] },
    { inst: 'impacts', label: 'Large bass drum', parts: [{ art: 'sus', stretch: { root: 40, lo: 30, hi: 50 }, files: ['pp1', 'pp2', 'mp1', 'mp2', 'mf1', 'mf2', 'f', 'ff'].map(n => MB + 'Bass Drum 2/bassdrum_hit_' + n + '.wav') }] },
  ],
  fluid: [
    gm('violin', '0:48', 'Strings', 7), gm('solo', '0:40', 'Violin', 4), gm('viola', '0:41', 'Viola', 4), gm('cello', '0:42', 'Cello', 6), gm('bass', '0:43', 'Contrabass', 3), gm('strings', '0:49', 'Slow Strings', 7),
    gm('horn', '0:60', 'French Horns', 4), gm('trumpet', '0:56', 'Trumpet', 2), gm('trombone', '0:57', 'Trombone', 1), gm('tuba', '0:58', 'Tuba', 1),
    gm('flute', '0:73', 'Flute', 2), gm('clarinet', '0:71', 'Clarinet', 2), gm('oboe', '0:68', 'Oboe', 2), gm('bassoon', '0:70', 'Bassoon', 3),
    gm('timpani', '0:47', 'Timpani', 2), gm('drums', '8:116', 'Concert Bass Drum', 1, { hits: [[36, 36]] }), gm('taiko', '0:116', 'Taiko Drum', 1, { hits: [[60, 36, -4], [60, 41, 0], [60, 48, 5]] }), gm('snare', '128:48', 'Orchestra Kit snare', 1, { hits: [[38, 38], [40, 39]] }),
    { inst: 'cymbals', label: 'Orchestra Kit cymbals, Reverse Cymbal swell', mb: 2, presets: [{ preset: '0:119', hits: [[60, 48]] }, { preset: '128:48', hits: [[57, 49], [59, 51]] }] },
    gm('piano', '0:0', 'Yamaha Grand Piano', 8), gm('harp', '0:46', 'Harp', 3), gm('choir', '0:52', 'Ahh Choir', 5),
    gm('epiano', '0:4', 'Rhodes EP', 4), gm('organ', '0:19', 'Church Organ', 4), gm('drawbar', '0:16', 'DrawbarOrgan', 1), gm('celesta', '0:8', 'Celesta', 2), gm('vibes', '0:11', 'Vibraphone', 1), gm('bells', '0:14', 'Tubular Bells', 1),
    gm('nylon', '0:24', 'Nylon String Guitar', 4), gm('eguitar', '0:27', 'Clean Guitar', 2), gm('ebass', '0:33', 'Fingered Bass', 2), gm('sax', '0:65', 'Alto Sax', 3), gm('recorder', '0:74', 'Recorder', 1), gm('brass', '0:61', 'Brass Section', 4),
    gm('lead', '0:81', 'Saw Wave', 1), gm('sbass', '0:38', 'Synth Bass 1', 1), gm('kit', '128:0', 'Standard', 15),
  ],
};
// Recommended source for each instrument: orchestral recordings first, FluidR3_GM where it is the only or clearly better one.
export const RECOMMENDED = { violin: 'vsco', solo: 'vsco', viola: 'vsco', cello: 'vsco', bass: 'vsco', strings: 'vsco', horn: 'vsco', trumpet: 'vsco', trombone: 'vsco', tuba: 'vsco', flute: 'vsco', clarinet: 'vsco', oboe: 'vsco', bassoon: 'vsco', timpani: 'vsco', drums: 'vcsl', taiko: 'vcsl', snare: 'vsco', cymbals: 'vsco', impacts: 'vsco', piano: 'fluid', harp: 'vsco', choir: 'fluid',
  ...Object.fromEntries(['epiano', 'organ', 'drawbar', 'celesta', 'vibes', 'bells', 'nylon', 'eguitar', 'ebass', 'sax', 'recorder', 'brass', 'lead', 'sbass', 'kit'].map(i => [i, 'fluid'])) };
export const STARTER = ['violin', 'viola', 'cello', 'bass', 'horn', 'trombone', 'timpani', 'taiko', 'cymbals', 'piano'];
export const QUALITY = {
  light: { name: 'Light', note: 'Best for phones. One or two dynamics, first 5 seconds of each recording.', layers: 1, percLayers: 3, rr: 2, step: 6, sec: 5, est: { sus: 12, decay: 8, hit: 4 } },
  standard: { name: 'Standard', note: 'Two dynamics, more recorded notes, 8 seconds each.', layers: 2, percLayers: 4, rr: 2, step: 4, sec: 8, est: { sus: 34, decay: 26, hit: 9 } },
  full: { name: 'Full', note: 'Every recorded note, dynamic and alternate take, untrimmed. For computers.', layers: 9, percLayers: 9, rr: 9, step: 1, sec: 0, est: { sus: 55, decay: 70, hit: 16 } },
};
