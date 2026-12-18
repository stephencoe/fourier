# Recorded instruments and format interoperability

Open Sampler 01 from Instruments. Pick a recorded instrument and load it.
The recordings are fetched from the app only when requested. Play the keyboard,
change zones, save locally or move the patch into Score, MIDI or Rack. Use
**Compare on the same score** with the sampled piano selected. The Score menu
can switch between felt physical piano, FM keys and the recorded piano on
exactly the same notes, timing and velocities. The local recordings you add
can be voices, everyday sounds or individual instrument notes.

| Instrument | Source | Fourier edition |
| --- | --- | --- |
| Salamander piano | Alexander Holm's CC BY 3.0 Salamander Grand Piano v3 | Eight roots and two velocity layers. Covers MIDI 43–88. |
| FreePats electric guitar | CC0 Electric Guitar FSBS (direct), recorded from the bridge pickup | Eight roots. Three roots have alternate picks. Covers MIDI 36–85. |
| FreePats electric bass | CC0 Finger Bass YR, Andrea Biasior's Yamaha RBX with FreePats edits | Five fingered roots. Covers MIDI 26–46. |

The recordings are authentic excerpts, downmixed to mono and shortened
with a fade before MP3 encoding. The 32 clips total under 800 KiB in the
app and retain the original attacks. The piano's full register, long decay,
stereo image, pedal, hammer-release and resonance layers were omitted.
The DI guitar preserves a clean source for controlled processing. No acoustic
percussion was bundled. Local recorded hits can already be mapped by key in
Sampler or assigned to pads in Factory. File-level credits, original hashes,
source revisions, changes and license copies ship alongside the recordings.
The piano archive host was inaccessible through the Cloud shell. The same
licensed samples were available through the source repository connection.

See [recording attribution](../public/recordings/ATTRIBUTION.txt).

## SFZ and SoundFont evaluation

| Approach | What it provides | Fit for Fourier |
| --- | --- | --- |
| [sfizz](https://github.com/sfztools/sfizz) | BSD-2-Clause native SFZ library with broad opcode coverage. C++17/CMake, dr_libs or libsndfile, Abseil, KISS FFT and other native dependencies. | Closest to desktop SFZ behavior. A browser build would need a maintained WASM target and file bridge. Audio nodes and editable maps would still need integration. |
| [JAMRACK](https://github.com/benasterisk/jamrack) | MIT browser-native SFZ implementation, zero runtime dependencies, header inheritance, loops, groups, round robins and keyswitches. | Confirms native Web Audio feasibility. Its standalone rack and URL-fetch model would need wrapping, and full SFZ behavior extends beyond the mapping editor. |
| [smplr](https://github.com/danigb/smplr) | MIT Web Audio players, multi-layer sample formats and General MIDI SoundFont-derived delivery, no runtime dependency listed in its npm manifest. | Useful browser playback reference. Its SoundFont-derived packs do not provide arbitrary native SF2 import with editable regions. Asset licenses remain separate from its code license. |
| [SpessaSynth](https://github.com/spessasus/spessasynth_lib) | Apache-2.0 browser AudioWorklet/Worker wrapper over spessasynth_core. Reads SF2/SF3/DLS with a Vorbis dependency in the core for compressed banks. | Strong candidate for future broad SF2/SF3 import. Its bank/program, modulator and synthesis state would need explicit translation or a separate managed worklet, with limits measured on mobile. |

#128 implements a local SFZ subset as an adapter to the existing native
sampler patch. It introduces no exchange format and no runtime package.
SF2/SF3 compatibility was evaluated from upstream documentation. Those
files require a separate importer or engine and are currently unsupported.

## Local SFZ subset

Choose exactly one .sfz plus its WAV files, or a folder with one definition.
The parser accepts `<control>` with `default_path`, then `<global>`, `<group>`
and `<region>` inheritance. It handles numeric or named keys, root and key
ranges, velocity ranges, sample offsets and inclusive end/loop endpoints,
`no_loop` and `loop_continuous`, one common ADSR, tune, volume and complete
`seq_length`/`seq_position` cycles sharing key and velocity bounds. The
first matching normal region plays. Round-robin variants use sequence order.
A region plays one source, so simultaneous layers need separate instruments.
If folder input is unavailable, choose files together with unique basenames.

The importer reads 16- or 24-bit PCM WAV at 8–48 kHz, mono or stereo downmixed
to mono, preserving frame positions. It accepts up to 128 KiB of SFZ,
128 mapped recordings and 6 MiB of decoded PCM. Unsupported opcodes, missing
samples, unsafe paths and incomplete sequences are reported. Preprocessor
directives, switches, modulators, per-region envelopes, one-shot or release
triggers, embedded loop metadata and compressed SFZ samples are outside the
subset. Individual WAV, MP3 and other browser-readable audio can still be
mapped by hand. Keep each instrument's recording license when exchanging it.

## Breathe diagnostic

In the existing Breathe study from #126, load candidate D (recorded electric
guitar) in Timbre. The three original candidates and D render the same
five-event neutral phrase. Dry takes hold performance and the audition
mixer constant. The Production checkbox applies the same Rack saturation
to all four sources. Switch it off to revisit the original three processing
chains. Performance compares equal velocity and the written performance.
Compare pick transients and decay dry, listen for what becomes more alike
with common saturation, then hear whether altered force and gate explain
the remaining differences. Send a take to Microscope for measurements.
The test explores source, processing and performance rather than identifying
the recording used in the song. Human listening remains in #83.

Chromium offline renders of the first three attacks gave these power-weighted
spectral centroids. The measurement used sixteen overlapping 4,096-sample
windows from 35 ms into the 48 kHz render, plus the same Rack monitor chain
on every take. Values are rounded to the nearest hertz.

| Source | Dry, written velocity | Shared saturation | Dry, uniform velocity |
| --- | ---: | ---: | ---: |
| Picked wire | 382 | 381 | 377 |
| Resampled scrape | 428 | 425 | 428 |
| Inharmonic FM | 369 | 369 | 369 |
| Recorded guitar | 1,432 | 1,600 | 1,432 |

For this passage and setting, selecting the recorded source moved the
centroid farther than changing the saturation or velocity. The measured
centroid is especially sensitive to the higher partials and pick noise.
It does not measure identity or perceived similarity. The velocity control
also changes level and may alter the amplitude contour even when the centroid
hardly moves. The comparison uses the original study phrase, without a
licensed reference recording loaded during validation.
