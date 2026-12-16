# Built-in sound library

The library renders ten original mono sounds locally at 24 kHz. All are released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). No field recordings, speech recordings, third-party samples or services are used. Robot banana is a formant-based voice approximation. Clap, spoon on glass, rubber band, bird call, water droplet and fan hum are synthetic approximations of their namesakes.

Use the Playground selector to compare transients, sustained harmonics, sweeps, resonances, modulation and broadband noise. The sound descriptions suggest something specific to listen for.

## User instrument library

The sample instrument definition describes playback. A version 1 sample patch owns its name, root note, sample and original with workspace provenance. Rack instance values belong to the arrangement. The library uses IndexedDB structured cloning for PCM, with a 24-patch and 32 MiB PCM budget checked inside the write transaction. The same version can travel as JSON with both assets. Browser storage can be cleared or evicted. Only Save locally and Duplicate and save write to the library.

Playground, the Oscillator bench, Synth 01 note rendering, Audio Microscope,
Granular resampling and Sound Factory can open a sample patch directly.
Patch audition uses Web Audio playback rate; the original pitch selector
sets which MIDI note plays at unity. Compare auditions at the original rate.
Inspect opens the existing Microscope and Shape uses Granular resampling.
Audio and recent operations remain available after changing routes. Creating
another sample from a processing tool replaces the open draft. A rendered
instrument note is an audio snapshot, and the history records source settings
where available.

## Firefly beat

Open **Firefly beat** from Playground or Laboratory.
The source is the library's 220 Hz held tone with its second and third
harmonics. The Firefly tone preset uses the native granular renderer with
90 ms Hann grains at 11 grains/s, a frozen scan and seeded scatter. It makes
the same PCM as the sample used in the example arrangement. Play the grain
output as an instrument, save it, then add it to a Rack. The prebuilt
arrangement pairs a two-bar sample melody with kick, hi-hat and Synth 01 bass.

Reverse from Rack by soloing Firefly tone and opening the Patch inspector.
The sample and its original can be auditioned or inspected in the Microscope.
For a grain render whose input is the saved original, Reopen grain settings
restores the selection and renderer settings. A multi-stage chain preserves
the recent operation descriptions and endpoint audio. It does not cache
intermediate PCM.

## Sound workspace

The source selector shares generation, microphone capture, built-in sounds,
local import, quiet audition and local storage across the sound tools and
sample Workbench. Recent sounds stay in tab memory, capped at 16 sounds
and 24 MiB of PCM. The explicitly saved collection has its own 16-sound
and 24 MiB budget in IndexedDB. Saving a variation includes its original
when available. Deleting an entry releases it from the selector and leaves
copies owned by patches and other saved variations intact. Derived sounds
carry their own ID, their immediate parent ID, original ID and bounded
operation history.

Microscope and Granular use the same waveform region controls. Pointer
handles and seconds fields update sample-frame bounds. Arrow keys move a
field by 10 ms, or 100 ms with Shift. Older grain histories still replay
their normalized bounds.

## Native instrument patches

The Instruments destination opens the same Synth 01 and Acid surfaces as the
Laboratory. Version 2 native patches contain the complete engine settings
and no rendered audio. Version 1 sample patches remain readable and can
include an optional filter and amplitude shape. Native Rack tracks keep a
snapshot of the patch, with independently editable track parameters,
patterns and routing. Synth 01's Rack inspector overlays its available
track parameters on the full native settings. Rack arrangement exports
retain both the snapshot and the current track parameter values.
