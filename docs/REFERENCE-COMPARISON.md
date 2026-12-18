# Reference comparison

Open Laboratory → Audio microscope → Compare local audio. Use a voice,
whistle, clap or struck object as A and a second take or processed sound as B.
Trim each waveform to its event. Switch A and B while the loop runs, then
turn off level matching to hear how much difference comes from signal level.
To audition the shipped example, choose Rising chirp in Microscope, attenuate
a band and use **Compare processed sound**, then choose **Use candidate’s
original as reference**. A workspace candidate with a retained original
offers the same shortcut for a local voice or found sound.

Microscope can hand over a source selection or processed result. Score can
render its selected instrument, phrase, loop, speed and effect into B through
Rack's normal playback graph. A candidate can also be the rendered note from
an instrument workbench. A comparison selection can return to Microscope
for closer inspection. The workbench keeps the imported reference and its
region in memory for the current visit. An explicit Inspect handoff uses
the local workspace and preserves the region's parent and origin. Nothing
in the comparison path saves or uploads reference audio.

## Measurements

- A and B start on the same clock. A short silence pads the shorter selection
  to the longer one. Five-millisecond edge fades and a short gain transition
  make loop and A/B boundaries easier to hear.
- Level match uses linear RMS with peak headroom and at most 4× gain. Silence
  falls back to quiet fixed-gain audition. RMS cannot match perceived loudness
  across transients, different spectra or long gaps.
- The waveform shows min and max per bin and the envelope shows RMS. Both
  use a shared time and amplitude scale. The displayed measurements use the
  original selected PCM.
- The spectrum averages power from up to 16 Hann-windowed FFTs across each
  region. It shows harmonics, noise and other partials on a shared Hz scale.
- The pitch estimate uses a cumulative mean-normalised difference with a
  periodicity threshold. The contour covers 55–1,000 Hz where periodicity
  and signal level support an estimate. Confidence is a measurement of
  local periodicity. Chords, consonants, drum hits, low bass and dense mixes
  can produce gaps, octave errors or estimates from another source.

File import uses Fourier's existing 8 MiB and 30-second decode guards and
mono workspace format. Score renders one selection at a time, up to 20
seconds plus two seconds of release and effect tail. Align onsets by trimming.
This experiment has no automatic optimisation, source separation or
time alignment.

## Listening cases

Compare a short, exposed passage of **Children** with a rendered phrase from
After the Rain. Compare attack shape and decay before adding room. For
**Breathe**, use the existing diagnostic study's rendered handoff to
Microscope, then compare the same local reference region with each take.
Use level matching with the same performance and compare dry takes before
enabling processing. Interpret measurements as clues, especially when an
audible reference contains multiple instruments. Fidelity acceptance stays
with human listening in #83.

## Shared contracts for the next cycle

The local workspace carries immutable PCM, stable asset and origin IDs,
a parent and a short derivation history. An editable sampler patch describes
how to play its recordings, a Score describes performance, and a Rack lane
adds routing and effects. The rendered result returns as a workspace sound.
These boundaries suit whistles, voices, household recordings and musical
references alike.

For #130, an editable mathematical model will need its own versioned storage
and source link, plus representations for its analysis window and fitted
parameters. Comparison traces are lossy measurements for audition. Keep the
original and model separately, and publish resynthesis as derived audio
that the standard sampler and Factory can consume. The current workspace has
a single-parent chain, so multi-input models and mixed renders will need a
way to record multiple contributing sources. Recordings referenced by ID
can expire from the transient workspace and need explicit persistence when
saving a portable model.

For #131, Factory can receive an original or selected sound for pads.
Microscope and Granular can produce new samples, and Sampler 01 can pitch
a voice or recording for a Score or Rack lane. A creative journey can link
these workbenches. Additional work remains for portable multi-source lineage,
sequenced individual vocal clips, and a single explicit save/export flow
for the combined song. Microphone and reference recordings should continue
to remain transient by default.
