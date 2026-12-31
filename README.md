# CODESONG 2.0

Turns pasted code or text into an orchestral film score in five stages, then lets you play, edit, mix and export it. Everything runs in the browser. No accounts, no paid services, nothing uploaded.

## Start it

**Quickest, on a computer:** double-click `dist/index.html`. It opens in Chrome or Edge and works, including the sample installer.

**With the local server:** install Node.js 18 or newer, open a terminal in this folder and run

    node tools/serve.mjs

then open http://localhost:5173. There is nothing to install with npm.

**As a website or on an Android phone:** upload everything inside `dist/website` to an https web host. That version also works without a connection after the first visit and can be added to the home screen. Finish `privacy.html` first: it is a draft with three blanks. Hosting only the single file `dist/index.html` works too, without the offline start.

Opening the file straight from the phone's Downloads also plays, but Chrome gives such files no storage, so samples would be lost when the tab closes.

## Sample libraries

| Library | Version used | Licence | Address the app downloads from |
|---|---|---|---|
| VSCO 2 Community Edition | 1.1.0, SFZ branch, commit 6dd651d | CC0 1.0 | raw.githubusercontent.com/sgossner/VSCO-2-CE |
| VCSL | VCSL 1, commit 7f9e4b5 | CC0 1.0 | raw.githubusercontent.com/sgossner/VCSL |
| FluidR3_GM | 3.1, Debian fluid-soundfont 3.1-6, commit 7a2bbeb | MIT | salsa.debian.org/debian/fluid-soundfont |

Every address contains a fixed commit, so the files cannot change without notice. Full licence texts: `THIRD_PARTY_LICENSES.md`, and the Licences page in the app.

Library shows a card for each library with its version, licence, size, status and storage, and buttons to install, pause, resume, cancel, retry, repair, reinstall and remove. "Install instruments" picks the best source for each instrument.

| Quality (VSCO 2 and VCSL) | What is stored | 23 orchestral instruments, estimate |
|---|---|---|
| Light | one or two dynamics, every 6th semitone, first 5 s | about 230 MB |
| Standard | two dynamics, every 4th semitone, first 8 s | about 650 MB |
| Full | every note, dynamic and alternate take, untrimmed | about 1 GB or more |

FluidR3_GM is always installed complete, 1 to 15 MB per instrument. "Choose a preset" gives any instrument any of its 189 presets.

If a download is blocked, use Import files with a library ZIP (do not unzip it), `FluidR3_GM.sf2`, or Debian's `fluid-soundfont_3.1.orig.tar.gz`. Your own WAV, FLAC, OGG, MP3, SFZ and SF2 files work too. Notes, dynamics and alternate takes are read from names such as `Cello_G2_v1_rr2.wav`.

### Your own copy of the libraries (optional)

GitHub and Debian may limit heavy traffic. All three licences allow you to host the files. If an official address fails, the app looks next to its own page in `libraries/vsco/`, `libraries/vcsl/` (same folder layout as the repositories) and `libraries/fluid/FluidR3_GM.sf2`. The FluidR3 copy must be the exact file: every block is checked. Host `THIRD_PARTY_LICENSES.md` with them. The web host must support byte ranges.

### How FluidR3_GM fits in

There is no second playback engine. `sf2Parser.js` reads the SoundFont's own preset tables and converts each preset into the regions and WAV files the sampler already used. The file is fetched in 1 MiB blocks, only those an instrument needs, and each block is compared with a stored SHA-256 fingerprint before use.

## Which instruments are real recordings

A filled dot means sounds from an installed library, a hollow dot a generated stand-in. Honest limits:

- **Taiko:** the default "Taiko-style low drums" is a muted concert bass drum from VCSL, retuned. FluidR3_GM has a preset named Taiko Drum; choose it as the source if you prefer.
- **Atmospheric pad** is always a synth texture of this app.
- **FluidR3_GM** has one to nine levels per note made mostly from one recording, so it is less detailed than VSCO 2. Its vibrato, filter sweeps and other modulation settings are not reproduced.
- **MIDI:** the app plays its own score and exports MIDI. It does not open MIDI files.

## Test the music

1. Compose, paste code, Generate soundtrack.
2. Generate again without changing anything: the score is identical. "New variation" changes it. "Seed" pins it.
3. Score: tap a stage to change its length or intensity, tap an instrument name to open its notes.
4. Export: Render WAV, listen, Save. MIDI and project files are on the same page.

Automatic tests: `node tests/run.mjs`. Browser tests (`tests/e2e*.mjs`) need Playwright and use stand-in sounds in place of the real libraries.

## Structure

    index.html            page used during development
    dist/index.html       the whole app in one file
    dist/website/         the same app for a web host: offline support, icons, privacy draft, licences
    web/                  source of those extra website files
    src/music/            code analysis, harmony, melody, rhythm, arrangement, MIDI
    src/audio/            libraries, installer, SFZ and SF2 readers, ZIP, WAV, mapping, sampler, mixer, export
    src/licences.js       public identity, notice, licence facts and texts; LICENSE and THIRD_PARTY_LICENSES.md are made from it
    CHANGES.md            what changed in this version
    src/editor/           timeline, piano roll, mixer page
    src/components/       pages, install wizard, manual mapper
    src/storage/          IndexedDB and projects
    tools/ tests/         server, build, tests

Installed samples live in the browser's IndexedDB with this key layout, which "Back up" also uses inside its ZIP:

    codesong-pack.json                      instrument maps
    CREDITS.txt, LICENCES.txt
    samples/<library>/<quality>/<original path>.wav

After changing files in `src`, rebuild the single file with `npm install --save-dev esbuild` and `node tools/build.mjs`.

## Differences from the original brief

- **Tone.js is not used.** Notes are scheduled directly on the Web Audio clock. That is what Tone.js does underneath, and it removes a download.
- **AudioWorklet is not used.** Nothing here needs it, and native audio nodes are lighter on phones.
- **MP3 is not offered.** There is no encoder built in, and the app does not relabel WAV files.
- **The reverb** is a generated hall, not a recording of one.

## Copyright and licences

**CODESONG 2.0**
Created and maintained under the public identity Tarnequill.

All Rights Reserved for original project code and design, subject to applicable law.

Tarnequill is a pseudonym used by the author, not a registered company or a separate legal entity. This names a public identity; it does not identify the legal copyright owner. The full notice is in `LICENSE`.

Third-party libraries, sound samples and assets are NOT covered by this notice. They keep their own licences and owners: VSCO 2 Community Edition and VCSL (CC0 1.0), FluidR3_GM (MIT, copyright Frank Wen), and the two interface fonts (SIL Open Font License 1.1). Details: `THIRD_PARTY_LICENSES.md`. Unchanged original licence files: `licenses/`. Keep both with every copy you distribute.
