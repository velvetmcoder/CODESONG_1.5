# CODESONG 2.0: what changed

## Public identity and privacy, 30 December 2026

**CODESONG 2.0 is now created and maintained under the public identity Tarnequill.** Tarnequill is a pseudonym, not a registered company or a separate legal entity. The notice names a public identity, not the legal copyright owner.

| Place | Change |
|---|---|
| `src/licences.js` | The one source of the notice: new wording and the pseudonym |
| `LICENSE`, README, Home, Settings, Licences page | Show the new notice |
| `index.html` | Notice in the page source; author and copyright metadata |
| `web/privacy.html` | Names the public identity. Three blanks stay open and are marked for private completion |
| `package.json` | Author: Tarnequill |
| Messages in `main`, `libraryView`, `installer`, `libraries`, `sf2Source`, `projectStorage`, and the short name in `manifest.webmanifest` | "CODESONG" is now "CODESONG 2.0" |
| `tests/run.mjs`, `tests/e2e-manager.mjs` | Check the new notice |
| `CHANGES.md` | Now part of the package |

Not changed: music, sound, sample libraries, design, features, `THIRD_PARTY_LICENSES.md`, `licenses/`. Project files still carry the internal mark "CODESONG", so projects saved earlier keep opening.

## Licence change, 30 December 2026

**The original project code: from MIT to All Rights Reserved.** The wording of the notice was updated again the same day, see above.

| Place | Change |
|---|---|
| `LICENSE` | New file with the notice |
| `package.json` | "MIT" replaced by "SEE LICENSE IN LICENSE" |
| `README.md` | New section on copyright and licences |
| `THIRD_PARTY_LICENSES.md` | Two introductory sentences only: they point to `LICENSE` and `licenses/`, and say the project claims no ownership of the sounds. No licence term changed |
| `licenses/` | New folder with four original files, unchanged: VSCO 2 LICENSE, VCSL LICENSE, FluidR3_GM COPYING and README |
| App | Notice at the top of the Licences page, short line on Home and in Settings |
| `index.html` and website | Notice in the page source, on the privacy page, and as `LICENSE.txt` with the `licenses` folder |
| Code | `src/licences.js`, `licencesView`, `settingsView`, `dashboard`, `libraryView`, `index.html`, `web/privacy.html`, `web/sw.js`, `tools/build.mjs`, three test files |

**Third-party material: nothing changed**

| Material | Licence | Commercial app allowed? | What you must do |
|---|---|---|---|
| VSCO 2 CE | CC0 1.0 | Yes | Nothing required. The authors ask for credit and ask that the samples are not sold on their own |
| VCSL | CC0 1.0 | Yes | Nothing required |
| FluidR3_GM | MIT | Yes | Keep Frank Wen's copyright and permission notice with the samples. The app does this |
| Newsreader, Instrument Sans | SIL OFL 1.1 | Yes | Do not sell the fonts on their own |

**Result:** Nothing was found in these licences that prevents commercial distribution. One point to know:

- The notice does not say what users may do with the app or the music they make. Short terms of use would settle this before launch.

This is not legal advice.

## In short

- **Sonatina is gone** from code, addresses, mappings, texts and tests. Its piano and choir are replaced by FluidR3_GM. If a browser still holds its recordings, they are deleted at the next start; projects stay.
- **VSCO 2 and VCSL are kept** at the same versions, with the same mappings.
- **FluidR3_GM is added:** 22 orchestral sounds and 15 new instruments (electric piano, two organs, celesta, vibraphone, tubular bells, two guitars, bass guitar, saxophone, recorder, brass section, synth lead, synth bass, drum kit). Any of its 189 presets can be used for any instrument.
- **Old settings give the same music.** New instruments are off until you choose them.

## Licence check for FluidR3_GM: passed

- Used: `FluidR3_GM.sf2` 3.1 from Debian's package fluid-soundfont 3.1-6. The author's README there says "I hereby release Fluid under the MIT license". The same licence is written inside the file.
- **Not used: the KeyMusician page.** The readable part of its text allows sharing only if it is complete and free of charge. That does not fit a commercial app.
- **Not used: the Meowchestra repository.** It is a copy of MuseScore's modified font "MS Basic", and calls itself unofficial.
- What remains open: the author says parts came from public domain samples, without listing which. No sign of a problem was found, but nobody can prove the origin of every sample. This is not legal advice.

## Repaired

1. A damaged project can no longer stop the app from starting.
2. Two open tabs no longer overwrite each other; the second is saved as a copy.
3. Notes changed during playback are no longer silent.
4. Stopped installs leave no hidden files. "Delete all recordings" really deletes all.
5. The Back button closes an open window first.
6. A warning appears when a score needs more memory than allowed.
7. Undo is kept for each instrument.
8. Buttons are larger on touch screens.
9. Repeated notes no longer overlap in MIDI files.

## Also new

- One card per library with status, size, version, licence, storage and all actions.
- Downloads can be paused, survive a closed page, and keep the phone's screen on.
- FluidR3_GM downloads are verified piece by piece. VSCO 2 and VCSL publish no fingerprints, so there the app checks the fixed version, https and file length.
- Licences page, and a website version that works offline.

## Download addresses

| Library | Address | Version |
|---|---|---|
| VSCO 2 CE | `https://raw.githubusercontent.com/sgossner/VSCO-2-CE/6dd651d55dde97fd4028699be9d4481f26917891/` | 1.1.0, SFZ branch |
| VCSL | `https://raw.githubusercontent.com/sgossner/VCSL/7f9e4b50cf48d03092cbcb8091c77bc67cd81409/` | VCSL 1 |
| FluidR3_GM | `https://salsa.debian.org/api/v4/projects/debian%2Ffluid-soundfont/repository/files/FluidR3_GM.sf2/raw?ref=7a2bbeb4db62c332f5e4a401c7ebc23d04d4248c` | 3.1, SHA-256 `74594e8f4250680adf590507a306655a299935343583256f3b722c48a1bc1cb0` |

## Files

**Deleted:** `LICENSES.md` (replaced by `THIRD_PARTY_LICENSES.md`)

**New**

- `LICENSE`, `licenses/` with four files
- `THIRD_PARTY_LICENSES.md`, `src/licences.js`, `src/components/licencesView.js`
- `src/audio/`: `fluidr3.js`, `sf2Parser.js`, `sf2Source.js`, `installer.js`
- `web/`: `sw.js`, `manifest.webmanifest`, `privacy.html`, three icons
- `dist/website/` (made by the build)
- `tests/`: `e2e-manager.mjs`, `e2e-web.mjs`

**Modified**

- `README.md`, `package.json`, `index.html`, `dist/index.html`, `src/app.js`, `src/instruments.js`, `src/styles/main.css`
- `src/audio/`: `audioEngine`, `autoMapper`, `fallbackSynth`, `instrumentEngine`, `libraries`, `mixer`, `sampleManager`
- `src/components/`: `composeView`, `dashboard`, `exportPanel`, `icons`, `libraryView`, `settingsView`, `ui`
- `src/editor/`: `canvasBase`, `pianoRoll`
- `src/music/`: `compositionEngine`, `midiExporter`
- `src/storage/`: `db`, `projectStorage`
- `tests/`: `e2e`, `e2e-import`, `fixture`, `run`; `tools/`: `build`, `serve`

## Known limits

- FluidR3_GM is less detailed than VSCO 2, and its vibrato and filter sweeps are not reproduced.
- GitHub and Debian are free servers without a promise of capacity. For many users, host your own copy; the app is prepared for it (see README).
- The page still loads two fonts from Google. The privacy draft says so.
- Browser storage is never guaranteed. Clearing site data deletes everything; "Back up" protects the sounds.
