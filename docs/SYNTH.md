# Synth 01 architecture

Open Synth 01 from Playground or Laboratory. Touch a key, play A W S E D F T G Y H U J K on a computer keyboard, or focus a key and hold Space or Enter. The octave selector changes subsequent note-ons. All notes off, window blur, page visibility loss and audio context interruption clear the keyboard and fade the voices. Press a key again to resume after an interruption. Route exit stops and disconnects the synth nodes and leaves Fourier’s shared AudioContext available to other experiments.

## Audio graph

```text
Per voice
  A + B → Mixer → Filter → Amplifier
          │         │          │
         tap       tap        sum → Master gain → Output ceiling → Output tap

  Keyboard gate → ADSR → amp gain and filter cutoff
  Shared LFO → oscillator detune, filter detune and tremolo gain
```

The graph has eight reusable slots. First use an idle slot, then steal the oldest release tail, then the oldest held voice. A steal fades the old voice for eight milliseconds before retuning and starting the new note. Mono uses the most recently pressed key and retriggers the previous held key when the newest key is released. Switching voice modes reallocates held notes with the same short fade. Chords beyond eight voices steal older notes. Releasing a stolen note has no effect on the voice that replaced it.

Each oscillator bank uses four native waveforms driven by one frequency control. Short crossfades preserve note playback across waveform changes. The fixed graph trades more idle nodes for bounded allocation and rapid note-on without node creation. Pitch and cutoff controls use cents. Detune offsets oscillator B. Filter routing blends among three native BiquadFilterNodes and a dry path. Resonance follows the native Q parameter, whose interpretation varies by mode. Mixer and Filter taps apply the note window for inspection. Amplitude ADSR bypass keeps the filter ADSR assignment available. Modulation bypass sets all three LFO depths to zero.

ADSR uses linear segments and starts release from the computed current level. Attack, decay and sustain can update held notes. Release time applies at note-off. The LFO is shared and free-running across notes. Timbre follows the browser’s oscillator and filter implementations. The fixed master headroom and soft-faded note edges reduce surprises, and a final waveshaper caps absolute samples at 0.32 even with resonant chords. This ceiling is a protection stage. There is no user-controlled drive stage in this milestone.

The workspace action renders the last played pitch, or C4 before the first key, with the current patch and a fixed 0.8-second hold. It uses an offline 48 kHz mono context and the same synth graph, with inspection taps disabled. It transfers a bounded PCM SoundAsset through the existing workspace, including provenance and render history. The LFO starts at the offline graph’s initial phase. Live performance capture, MIDI, stereo modulation and circuit models remain future work.

## Validation scope

Unit tests cover chromatic tuning, allocator ordering, envelope interpolation and starting patch defaults. Browser validation covers real Web Audio rendering in Chromium and emulated touch input. Physical Android recording validation remains outstanding, including permission outcomes and manual or timed stop on the deployed Pages site. Safari compatibility, physical handset performance and timing to first discovery with children require separate confirmation.

The integration ran all 11 test files. Headless Chromium with its default autoplay policy exercised pointer playback, keyboard chords and repeated notes, three simultaneous emulated touches and cancellation, preset changes during a chord, cutoff edits, filter bypass, stage selection, context suspension and recovery, and route exit. Layouts fit at 320, 390, 768 and 1440 pixels in both finishes. Static subpath loading and rendered-note handoffs to Microscope, Granular and Sound Factory passed, along with smoke checks of the original routes.

Offline Chromium renders verified 440 Hz for A4, audible output and silent tails for all ten presets, attenuation for low-pass and high-pass test cases, a band-pass centred at 440 Hz, and the ±0.32 ceiling with 22 note-ons and maximum resonance.

## Acid Laboratory

The sequenced mono voice shares Synth 01’s MIDI-to-frequency conversion, native saw and square oscillators, short parameter smoothing and low-pass biquad approach. Its single voice accepts absolute audio timestamps so scheduling a future note cannot steal an interactive voice or overwrite unrelated automation. A fixed output ceiling also bounds dry playback at maximum resonance. The clock looks ahead 75 ms. An underrun restarts from step one instead of submitting a batch of late notes.

A constant source controls filter detune in cents. Accents increase amplitude and send a larger, faster-decaying filter pulse. A slide belongs to the outgoing step and ties the gate only to a following pitched step within the bar. The destination pitch ramps exponentially in Hz. The incoming step preserves the existing cutoff envelope unless it has an accent. These rules approximate an acid articulation, with explicit independent controls where an analogue circuit may couple or accumulate changes.

### Listening comparisons

The envelope disclosure compares piano-like, organ-like, bowed and current
gain shapes with a triangle oscillator. Its graph shows the configured
linear segments and an example key-up at 0.8 seconds. The filter disclosure
uses the browser biquad's static frequency response. Filter A/B compares the
same local phrase with the filter bypassed and at its base settings.
The opening-door example sweeps a low-pass cutoff over that phrase. Rack
cutoff automation can apply the same idea to a track in an arrangement.

## Synth 02 · FM

Synth 02 uses two Web Audio oscillators per note. The modulator feeds a
gain node connected to the carrier's frequency input in Hz. Peak deviation
is modulation index multiplied by modulator frequency. Ratio mode derives
the modulator frequency from the played carrier frequency. Fixed mode
keeps the modulator rate constant while the carrier tracks the keyboard.
Amplitude and modulation each have ADSR automation.

The version 2 native patch union gains the `fm` discriminant. Rack retains
a validated snapshot per lane, schedules note onsets against its existing
clock and exposes the shared graphical pattern editor. FM parameter edits
use Open in Instruments and Apply to Rack instance. Six voice slots per
instance bound polyphony. Sequencing uses free slots, while the keyboard can
steal a release tail or the oldest held note with a short fade. The
Microscope handoff carries rendered mono PCM separately from patch settings.
