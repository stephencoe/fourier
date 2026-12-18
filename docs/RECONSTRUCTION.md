# Reconstruction checkpoints

Open any study and select **Reference**, **Score**, **Timbre**,
**Performance**, **Production** or **Arrangement**. Each checkpoint is
available on its own. A direct link such as `#Dream/Timbre` opens it.
The existing Acid, Night Glass, Canopy and After the Rain compositions
are original production studies. Their catalogue arrangements remain
available under **Original study and connected tools**.

- **Reference** identifies the licensed recording, listening passage and
  evidence status.
- **Score** opens the shared piano roll and neutral audition. Enter a
  phrase locally or import practice MIDI. Changes follow the phrase to
  the remaining checkpoints during the tab session. Save the score
  explicitly to recall it later.
- **Timbre** auditions isolated dry candidates on one score. Rack renders
  up to six seconds from the first note at 24 kHz to estimate stereo RMS and peak. The
  audition applies per-candidate gain toward one quiet target with peak
  headroom. Perceived loudness still needs listening review. Open the parameter disclosure or edit the
  candidate in its native instrument and apply it back to the study.
- **Performance** compares score expression with equal velocity, pedal
  up and articulation flags cleared. The keyboard guide uses the same
  timed score and instrument.
- **Production** compares the dry candidate with one selected insert.
  Parameters are visible and the Effects Workbench provides further
  inspection.
- **Arrangement** brings layers in progressively, supports live mute
  and solo, and shows attacks and the playhead against the score meter.
  The original backing patterns follow the quarter-note grid. Their
  musical accents and fixed-rate samples can still reflect their
  original 4/4 tempo. Open the result in Rack to edit routing and save it.

Authored lead phrases are readable JSON in `src/music/`. After the Rain's
backing patterns live separately. The legacy catalogue keeps its original
patches and gate behavior. See [the score decision](MUSIC-SCORE.md).

See the [reference audit](REFERENCE-AUDIT.md) for recording details, hypotheses and comparisons.

## Earlier technical and listening notes

### Reconstruction 001 · Acid Bass

The reference is Josh Wink’s [Higher State of Consciousness (Tweekin Acid Funk)](https://open.spotify.com/track/6cJ3yBgG1VzRpf4xrKsfB8), verified in Spotify’s catalogue. Listen for pitch changes that remain connected while the tone sweeps through a narrow, bright band and some steps push through more strongly. The reference is an external link. Fourier plays its own sequence and synthesis.

## Techniques and interpretation

The TB-303 family combines saw and square waveforms, resonant low-pass filtering, envelope modulation with decay, and step accents and slides. Roland’s TB-03 material documents its recreation of the original controls and sequencer. A plain saw supplies both even and odd harmonics. Square emphasises odd harmonics. Filtering removes upper partials and resonance emphasises the band near cutoff, so the filter envelope can make a fixed note sound as if it is opening and closing. [Roland TB-03](https://www.roland.com/global/products/tb-03/)

Fourier approximates this with a native biquad, exponential pitch ramps, a stronger, faster envelope pulse for accented notes and soft clipping after the amplifier. These choices model audible behaviours and are independent of the exact oscillator setting, equipment, effect order or knob gestures used on the record. The analogue accent and filter circuits interact and can carry state from previous notes. Fourier uses separate gain and cutoff controls, with a new pulse on a sliding step only when that incoming step is accented. The saturation and optional delay are reconstruction choices. The production chain and settings for the reference remain unverified.

## Configuration and sound handoff

The version 1 configuration in `src/reconstruction.ts` contains reference metadata, tempo, patch, step text, mixer and effects, and learning notes. The corresponding interfaces use the same Acid Laboratory and Rack settings as live playback. The preset starts at 138 BPM with saw, 370 Hz cutoff, 15 dB resonance, 3200 cents filter depth, 115 ms decay, 62% gate and 67 ms glide. Drive is 3.7. The provided sixteen-step phrase is original. Percussion and echo start off.

Open the edited patch and sequence in Acid Laboratory or Rack. Download JSON for inspection and reuse. The WAV export and Microscope handoff render two bars with the same voice and rack graph in a mono 24 kHz OfflineAudioContext, with room for the effect tail. The Microscope receives a synthesized asset through the existing local workspace.

## Listening checkpoint

1. At low listening volume, compare Oscillator, Filtered, Accents and slides, and Processed. Use the same sequence in each. Allow for accent and drive loudness changes when comparing.
2. Listen for the squelch to follow cutoff without pitch drift. Check that a rest breaks a slide and an unaccented slide does not reopen the envelope. Toggle the square waveform, then try changing decay with resonance high.
3. Compare the processed version with the reference for character. Sweep cutoff and resonance live, then try the mix with percussion and delay.
4. Record whether the voice reads as classic acid dance bass, whether the articulations remain distinct, and whether any settings create harsh peaks or unhelpful level changes. Human musical sign-off is pending. The development checks use offline renders and muted headless Chromium.

Browser emulation does not replace phone or microphone review. Physical Android microphone and recorder import checks, iOS Safari playback, and touch/assistive-technology review remain outstanding.

## Layered acid arrangement in Rack

Choose **Build up the arrangement in Rack** to take the current reconstruction patch into a staged arrangement. **Library → Acid → Load arrangement** in Rack gives a fixed four-bar example with an original two-bar bass phrase, kick, hats, clap and sparse Synth 01 responses. Compare kick → percussion → acid → synth → effects. Stages gate the layer and effects contributions while playback continues on the same grid. The acid cutoff and envelope depth rise across the arrangement, with a resonance change at bar three. The final bar brings the cutoff back toward the initial setting.

### Musical review checkpoint

1. At low output level, loop the example from the Kick stage. Add hats and clap and assess whether the kick pulse remains easy to follow.
2. Add Acid bass and compare its first and third bars. Listen for the low end to stay distinct from the kick as cutoff opens. Check the return to bar one for an abrupt timbral or level change.
3. Add Synth 01. Listen for its replies in bars two and four, then toggle its delay bypass and the shared delay. Compare the rhythmic clarity with and without the tails.
4. Solo Acid and compare Step and Linear cutoff automation, then reload the demo to restore the reference configuration. Record observations on groove, balance, cutoff movement, tail length and any unpleasant peaks.

The digital checkpoint checks reproducible offline output, scheduled events, automation, bypass and tail decay. Human listening is pending.

## Acid technical audit · #17

A 120 BPM scheduling test checks the glide from MIDI 45 to MIDI 57
(110 Hz to 220 Hz), including both ramp endpoints. An accent raises the
scheduled gate target from 0.38 to 0.68 and the filter pulse from 1 to 1.33.
It also shortens that pulse's decay time constant. The estimated cutoff
display uses the same accent-dependent time constant as the audio graph.

Chromium offline rendering measured 0.0924 RMS with accent enabled and
0.0537 with accent disabled for the same note over the same 62.5 ms
window. An accented pattern alternating MIDI 24 and 84 at maximum
resonance and drive stayed finite for sawtooth and square at 44.1, 48
and 96 kHz. The highest peak among those six cases was 0.192 and
each render returned exact silence after disposal cleared the graph.
These measurements cover the programmed response. Human listening,
reference comparison and physical-device checks remain in #83.

## Three listening studies · #104

studies.ts separates the licensed listening links, independently programmed
patches and original phrases. study-ui.ts uses the same performance guide,
native patch editor and arrangement factories as Instruments and Rack.
The original Acid spectrum view is at #AcidStudy. The library keeps its
evolving bass automation. The comparison uses a fixed patch and phrase
to avoid changing cutoff under the listener.

Compare A and B solo at matched listening volume, then with layers.
For Tweekin Acid Funk, follow the rising line and rate the bite on tied
steps. Roland's linked TB-03 guide describes the control family only.
For the linked Insomnia recording, compare the exposed post-vocal riff:
does the unison square produce the right hollow centre or obscure the attack?
For The Lighter compare the piano before the drums: does the saw transient
read as a hammer or a buzzy oscillator? Try reducing envelope depth before
switching back to triangle. Record player mix, passage time, headphones,
preferred candidate and remaining differences in #83.

Spotify catalogue lookup verified all three linked track IDs. Use Higher
State of Consciousness (Tweekin Acid Funk), 6m18s, Insomnia, 3m34s and
The Lighter, 4m23s. The latter two have no further mix suffix in the
catalogue. The practice defaults round catalogue tempo estimates to
126, 127 and 170 BPM respectively. The original studies retain their own
tempos. No session settings, sample origins or specific hardware are
confirmed here. External production sources were unavailable during this
pass. The piano lacks separate hammer noise and coupled string resonances.
All settings are hypotheses pending owner listening.

## 004 · After the Rain

The reference is Robert Miles’s [Children – Dream Version](https://open.spotify.com/track/7cEkyAXkwXCxTR3IKE0XHu). Spotify identifies this version as 7:07 and estimates 137.08 BPM. The 7:33 Full Length version on Dance Vault Mixes is a different catalogue entry. The retrieved catalogue metadata identifies the track and artist. Published session equipment and settings could not be verified in this environment. The hammer model, FM parameters and processing order are reconstruction hypotheses. Fourier includes an independently composed four-bar phrase and no reference audio or MIDI.

On the shared reconstruction page, listen to A (Hammer and strings) and B (Glass FM piano) through Body and stereo before enabling the effects. On A, compare the centre string with all three, and compare the low and high register. Turn up Playing force for a brighter transient. On B, the same force control raises the peak modulation index, creating stronger sidebands that fall away quickly. Observe whether A’s detuning or B’s stable, centred tail leaves more room for the gaps between notes. Adjust each candidate in its own instrument editor and save the native patch.

On the linked mix, find the exposed piano near the opening and listen for attack, the way individual notes ring, and how soft and accented notes differ. When kick and bass enter, note whether the piano stays distinct. Use the same listening level for both Fourier candidates, then compare the four-bar phrase with the room and echo stage on. Record the passage, listening conditions and differences in #83. Fidelity is a human listening decision.

After the Rain starts with the piano and adds two overlapping atmospheric pad voices, offbeat bass and a straight dance rhythm. The final stage brings in the piano and pad room inserts and a shared dotted-eighth delay. The original lead accents are shared by the Rack and reconstruction phrase. Guided performance can play the phrase, cue keys at a selected tempo, or wait for correct keys while stopped. The local MIDI link opens the existing Standard MIDI File importer with both candidate voices. The original MIDI file is retained on the learner’s device.

## 005 · Breathe

Open **Reconstructions → 005 · Breathe**. Follow the short guitar-like sound in the opening of the 5:36 album recording on *The Fat of the Land*, then listen for the same attack and decay inside the groove. Spotify identifies this specific version and reports about 130 BPM. The study deliberately uses a 120 BPM test phrase with two pick strengths, a longer gate and a register change. [Album recording](https://open.spotify.com/track/0Ja4hLKiUSw01E01pJ1yGr)

### Production evidence and hypotheses

The released mix is the reference for the scratch at onset, the pitched rasp that follows it, and how the note ends. A guitar-like attack can come from the excitation, from a transient printed into a sample, or from the spectrum opening briefly at onset. A comb-like or metallic quality can come from a string and body, from stiff partials moved together in a sampler, or from inharmonic oscillator sidebands. These are experimental interpretations of the audible target. The mix alone cannot establish the guitar or sample source, performer, take, sampler settings, pitch edits, amplifier, or effect order.

The catalogue provides recording identity and duration. It does not provide a riff-specific production credit or isolated stem. The Cloud network excludes the external production sources needed to corroborate those details. Treat the often-discussed sample attributions for nearby metallic effects and percussion as separate questions from the source of the pitched riff. A useful next evidence checkpoint is a contemporary producer or performer account that explicitly identifies the riff and distinguishes studio recording from live reproduction. [Album recording](https://open.spotify.com/track/0Ja4hLKiUSw01E01pJ1yGr) · [Community sample-index lead](https://www.whosampled.com/The-Prodigy/Breathe/)

| Candidate | Dry source | Variation to listen for |
| --- | --- | --- |
| A · Picked wire | Pick excitation into the existing fractional-delay string with loop damping, elastic attack pitch and a fixed body resonance | Change pick position to move harmonic nulls, then change body frequency without retuning the note. Pick brightness responds to velocity. |
| B · Resampled scrape | A deterministic original one-shot with stretched string partials and a seeded pick scrape, printed at A3 and 24 kHz. Key tracking and pitch offset change playback rate. | Raise the start offset to lose the scrape. Play up an octave to hear the transient and decay get shorter as the whole sound moves up. The attack bend runs separately in cents. |
| C · Inharmonic FM | Sine modulator driving a triangle carrier at audio rate with a 1.73 ratio and velocity-dependent modulation depth | Reduce index toward zero to hear the carrier. Compare ratios near an integer and the default for sideband spacing, then change the FM decay to concentrate the roughness toward the attack. |

Each patch has an independently editable input high-pass, biased saturator, DC blocker and output low-pass. The waveshaper uses 4× oversampling. Dry bypasses that processing and retains the source architecture, including A's body resonance. The phrase has no ambience or accompanying parts.

### Audition and handoffs

In **Timbre**, play A, B or C dry. In **Production**, select a candidate and compare its dry and processed takes. **Score** shows the shared phrase, and **Performance** compares written and uniform velocity with guided practice. The six mono takes use identical note pitches, onsets, velocities and durations from the shared Score and Rack scheduler. The comparison renders at 48 kHz, measures RMS and peak over the same fixed window including rests, then applies one scalar per take toward a shared quiet target of at most 0.009 RMS and 0.105 peak. RMS controls a level bias. Perceived loudness may still differ with bandwidth and transients.

Open **Edit lead patch** for the keyboard and editable components. Save a native patch or apply the changes to the listening candidate. In **Arrangement**, **Open in Rack** carries the score and current patch, including bypass, into one editable lane. In **Timbre** or **Production**, **Inspect in Microscope** hands off the rendered take. A processed handoff also carries its matched dry render as the source in the workspace history.

### Listening acceptance

1. Compare dry A/B/C for attack length, pitch centre, and the contrast between the soft and hard strikes.
2. Repeat processed at the same monitor level. Compare the bite and metallic ring against the record's opening, then check whether the ringing tail masks the next attack.
3. Listen again with the groove in the reference. Record which candidate best matches the perceived register, transient, sustained grit and note cutoff. Log the recording version, passage, device and settings in [#83](https://github.com/stephencoe/fourier/issues/83).

A fixed recording cannot recover a cleaner attack than the one printed into it. The physical model uses one string and a single body peak, with a finite pre-render and simplified damping. The FM path can alias at extreme ratios and high keys. Waveshaper oversampling reduces aliasing from clipping downstream of the carrier. Perceived resemblance and the best candidate remain open for human review.
