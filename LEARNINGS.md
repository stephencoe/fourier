# Lab notebook

A sample is a pressure proxy at t = n / sampleRate. Plotting these values before playback separates synthesis from device volume and resampling. Browser hardware can change what we hear. How could we compare two devices objectively?

## Connected paths · #106
A step bookmark cannot reconstruct an unsaved sound. Try entering from the middle and check that a missing patch is explained before moving on.

## 001
A harmonic is a sine at k times the fundamental. L1 normalization bounds the peak by the triangle inequality but changes perceived loudness. Integer Hz closes the two-second loop. Compare a band-limited saw against the naive ramp in a future experiment.

## 002
For the chirp sin(2π(110t + 330t²)), differentiating phase gives 110 + 660t Hz. Frame peaks represent the middle of the window. At 48 kHz, 4096 samples span 85.3 ms. Finer bin spacing costs timing precision. Short selections mostly show padding. The map subsamples long recordings and can miss transients.

Files stay local. Metadata and size checks precede decoding. The browser still allocates full decoded channels before the final sample guard, so misleading metadata can cause transient memory spikes. Mono averaging can cancel opposite phases. Could a mid/side display reveal this?

## 003
Grains decouple hop time from read speed. For a periodic Hann, w(t) + w(t + ½) = 1. Here we use symmetric endpoints and arbitrary read positions, so exact reconstruction is not expected. Linear interpolation is cheap but does not suppress pitch-up aliasing. Dense textures can cancel or reinforce. Freeze locks the scan, not the random offsets. The render restarts on edits and tapers its final 10 ms. Compare cubic interpolation and low-pass filtering in a future experiment.

## 004 · The Sound Factory

A single clap can have long quiet margins. Gate at 12% of its peak, split the active interval into quarters and begin each hit 3 ms before a local peak. Reverse after shaping so a short transient survives. A one-pole low-pass follows y += (1 − exp(−2πf / rate)) × (x − y). Subtract y for a high-pass. Peak scaling can emphasize room noise. Try comparing onset detection with peak slicing in a future experiment.

One bar lasts 240 / BPM seconds. Round each onset from the bar origin to avoid accumulating timing error. Wrap tails into the first beat and reuse the bar for playback and WAV export. Edits restart the bar. Audio runs on the Web Audio clock while the playhead updates only on step changes. The optional waveform plots stay idle when collapsed.

Headless Chromium with touch emulation at 320 and 390 px showed no horizontal overflow and about 17 ms between frames at the 95th percentile over 30 frames during playback. This short desktop simulation cannot predict phone thermal throttling or Safari codec support. Test real devices next.

Recording stops after six seconds or on leaving the page. A pending browser permission prompt can outlive Cancel, so discard late grants and stop their tracks. The browser controls whether it remembers permission. No persistent stream is required.

## 005 · Anatomy of a song

At 120 BPM, eight four-beat bars take 16 seconds. The same D Dorian palette (D E F G A B C) connects the parts. Compare the break with the finale. Removing kick and bass changes the apparent weight of the same high textures.

The kick has instantaneous frequency f(t) = 48 + 112 exp(−t/0.032) Hz. Integrating frequency gives phase 2π[48t + 112 × 0.032(1 − exp(−t/0.032))]. Simply multiplying f(t) by t would add an unwanted t f′(t) term to the pitch.

The seven mono tracks at 24 kHz occupy about 10.3 MiB before mixing. Pre-rendering keeps onset timing independent of browser animation. Playback edits rebuild the mix and resume near the same musical position with a short fade. The plots sample the part before mute and solo, once per sixteenth, so they may miss short transients. A 2048-point Hann FFT spans 85 ms. Its 11.7 Hz bins cannot distinguish the string detuning. Try comparing longer windows in a future experiment.

Humanise uses deterministic sine and cosine offsets for timing and velocity. Try listening for changes in kick and bass alignment. A future comparison could separate shared groove timing from independent player variation.

## 006 · The Genre Machine

Keep the D Dorian roots D, G, C, A and the hook’s interval contour fixed. Moving a snare one sixteenth shifts it 15 / BPM seconds. Swing instead delays the second unit in each pair by (2 × swing fraction − 1) × unit duration. Garage uses a sixteenth as the unit here, jazz an eighth. Compare both at 132 BPM. The grid shows nominal positions and the playhead follows swing, omitting small human timing offsets.

The bass in the liquid example pairs f with 1.014f. At 100 Hz the beating is 1.4 Hz. The techno filter moves between 90 and 710 Hz with a coefficient of 1 − exp(−2π cutoff / sample rate). Saturation uses tanh with gain compensation, so increasing drive also changes loudness.

These five arrangements illustrate selected traits of broad traditions. The jazz ride and bass are synthesized approximations. Crossbreed swaps rhythms and timbres while global controls still shape the mix. The tour joins rendered loops with short edge fades and discrete tempo changes. It does not time-stretch a recording. Future experiment: compare these transitions against a gradual tempo ramp with loudness matching.

## Design review · #23

A fixed 18 ms oscillator window makes the 220-to-440 Hz change visible: about four cycles become eight. The earlier oscillator view shows three cycles at both frequencies, which is better for comparing shape. Match the plot window to the question under investigation.

The instrument and exhibit prototypes share the oscillator and transport. Instrument puts Play before the trace on phones, while Exhibit asks viewers to inspect the trace first. The comparison changes both hierarchy and styling, so a preference alone cannot isolate which matters. Observe time to first sound and ask people what they predicted.

Review decisions remain open. Can beginners find the voice and beat entrances on a phone? Should reset preserve a source clip across every experiment? Is one explicit source-to-Microscope handoff enough for #26? What device and browser limits should guide supported recording and playback? The prototype routes voice and beat into the same existing Sound Factory screen and provides no shared sound state.


### Instrument studies

A layout can invite a different action before any text is read. Field Scope places measurement and adjustment on a single faceplate. Wave Press makes comparisons between waveform families the largest touch targets. Wave Sheet surfaces one-period measurement so pitch can be read in milliseconds as well as heard in hertz. They share the same oscillator and output settings. The sweep gives playback feedback and has no phase meaning.

Open for review: whether Field Scope's equipment cues feel approachable, whether Press's four keys encourage meaningful comparisons, and whether Sheet's readouts make the pitch–period relationship clearer. The review route is the place to compare them. No shared application visual language has been selected.

### Chosen finishes

The visual comparison converged on Wave Press’s physical keys and Wave Sheet’s measured trace and editorial type. The two finishes assign colour by role. The light panel can carry bright coral because its labels use near-black. The dark scope can keep the signal legible in mint without glow. Repainting a canvas after a theme change should leave the audio clock and sample buffer alone.

The drum machine preview uses Sound Factory’s kit and sixteen-step renderer. The review tests whether the single-track editor is clear enough on a phone and whether the full mixed trace helps people notice what one step changed.

### Shared experience rollout · #24

A theme switch is a style change. Keeping the transport, canvases and selected sound mounted lets users change finishes mid-play. The main experiments use mint signal traces and coral comparison marks on a dark display in both finishes, so switching preserves existing selection overlays. The theme key also covers the review prototype to carry forward saved preferences.

The rollout preserves the separate rhythm, arrangement and source inspection layouts. The Playground uses the same original plucks and quiet player as the experiments for a first sound without preparation.

## Recording and local import

Capture and playback have separate lifecycles. The recorder tries explicit Opus/WebM, Opus/Ogg and MP4 configurations before the browser default. It releases microphone tracks on Stop or Cancel and discards late permission grants. Empty captures, quiet input and codec decoding failures need different recovery messages. Recording is capped at six seconds and 4 MiB. WAV and MP3 imports are capped at 8 MiB and 30 seconds, with a metadata timeout and post-decode channel limit. Decode uses an offline 48 kHz context so it does not depend on activating an output device. Browser decoding can still allocate transient memory before the channel limit is checked.

A source audit found that recorder startup used only the browser default and merged empty, silent and unsupported captures into one message. Neither finding establishes the cause of the reported physical Android or deployed Pages failures. Those environments still need a real microphone, permission checks, and the same six-second and manual-stop journeys.

## Sound Factory · #25 and #26

Hash navigation keeps the shared sound alive. Keep instrument settings in this tab and release playing nodes on exit. Factory retains the rhythm and effects independently of the source. Local recordings still require an explicit sound handoff or export before leaving.

The workspace holds one explicit handoff and its original in memory. Hash navigation disposes outgoing audio playback, pending microphone capture and animation frames while keeping the workspace in the same document. A reload releases the workspace. Captured and imported sources use mono PCM internally. Six seconds of recorded 48 kHz audio uses about 1.1 MiB, while a 30-second source uses about 5.5 MiB. Derived assets carry an origin ID and up to sixteen processing steps. The source is preserved separately when a selection, granular render or loop is shared.

Sample Pads uses Sound Factory’s transient slicing, one-pole filtering, envelopes and voice transforms, plus the existing granular renderer. Loop Machine uses the same sixteenth-note scheduler and mono WAV writer. Robot banana uses synthesized formants. Try comparing its vowel bands in the Microscope with a personal recording.

The current workspace supports a single shared sound and original, with routing to the Sound Factory, Microscope and Granular experiments. A shared transfer can be deleted or exported from any route. Input decoding is browser-dependent and playback validation with a physical Android handset and iOS Safari is still needed. The built-in voice is synthetic, and time to first discovery has not been measured with children.

### Android Recorder imports

A WAV/MP3-only file picker can hide Android recorder exports before decoding starts. The picker now lets the user browse locally without a MIME or filename filter. Chrome still determines whether the selected container and codec can be decoded. A recorder that keeps clips inside its own app may require Share or Export to Files first.

## Hybrid instrument architecture · #54

A passive RC low-pass provides a first comparison with known cutoff and phase. With 10 kΩ and 10 nF, the ideal cutoff is about 1.59 kHz. The one-pole DSP approximation depends on sample rate, while a physical measurement also reflects source and input impedances, component tolerance and the calibrated interface response. A reference loopback gives the measurement chain's contribution. The [hybrid instrument decision](docs/HYBRID-INSTRUMENTS.md) records the experiment and keeps Circuit Lab and Workshop deferred.

## Synth 01

A few cents of difference between oscillators are audible as beating. With A4 at 440 Hz and oscillator B 12 cents sharp, the beat is approximately 3.06 Hz. Inspect the Mixer and Filter taps while sweeping cutoff to see which upper harmonics survive. The Amplifier and Output taps expose how the master level and ceiling affect the final signal.

The same ADSR can open a filter and fade amplitude, but the destinations use different units. Gain scales sample amplitude while cutoff depth uses cents. Linear digital ramps and a native biquad offer repeatable settings. Physical envelope circuits can curve as capacitors charge, and voltage-controlled filters can become nonlinear at high resonance.

The fixed voice graph bounds allocations and avoids note-on node churn. The short steal fade trades eight milliseconds for a quieter transition. Offline handoff renders the current patch at the last played pitch using the live graph. It captures the patch’s shape and decay with a repeatable gate and LFO phase. See [Synth 01 architecture](docs/SYNTH.md).

A next listening study could compare the same low-pass sweep through Synth 01 and a simple digital RC approximation. Match cutoff and playback level, then use the scope to compare their response around cutoff before introducing physical electronics. Physical Android microphone and recorder import validation remain open.

## Coral identity · #45

Keep transport at the instrument edge and place tabular values in their own column. A compact checkbox retains a full 44 px label target. Check sticky controls with long status text and landscape keyboards.

The Experimental palette now applies on both entry points regardless of system appearance. Coral panels and ivory reading surfaces keep near-black ink, with mint and coral traces on the recessed display. The legacy preference is removed when storage is available.

## Acid Laboratory · #17

Resonance makes the envelope sweep audible as changing emphasis near cutoff. Listen for the accented step’s higher, shorter pulse and the connected pitch movement when a slide crosses into an unaccented step. The displayed cutoff is an estimate of the programmed envelope and does not measure the biquad’s instantaneous response. The digital stage has no analogue component variation, accent charge accumulation or circuit-modelled clipping.

## Rack · #46

An entire rendered Loop Machine bar can share an onset with the step-clock acid voice. Latching tempo at step one keeps the drum buffer and acid sequence aligned across a live tempo change. Mix gain, a soft saturation stage and a final ceiling serve different roles. Try toggling master saturation with percussion audible and listen for its effect on the tails.

## Reconstruction 001 · #47

Compare the stationary resonance with the same filter under envelope control. Stage changes retain tempo, cutoff and resonance. The live spectrum taps the acid voice before the mixer. Rack maps master saturation to an insert, so use the offline WAV for exact output comparisons.

The same sequence exposes different parts of the sound when played as a dry oscillator, filtered voice, accented and sliding line, then through drive and master saturation. The preset keeps percussion and delay off for that comparison. The reference link identifies a specific mix. The exact production chain remains unverified. Offline renders support the listening checkpoint, which still requires a human reviewer.

## Listening handoff · #83

In a four-bar 24 kHz offline render, the initial Night glass kick
peaked at .06794 versus .00303 for the lead. After adjusting the
backing these were .00764 and .00844. Full mixes peaked at .01821
for Night glass and .02343 for Canopy. Peak balance cannot establish
perceived loudness, musical likeness or small-speaker performance.

A unit impulse caught an important Web Audio detail. A convolver
acquires PCM when its buffer is assigned. Populating the buffer
afterward gave no reflections. With PCM populated first, Chromium
measured the default 12 ms reflection at .136 and silence after
disconnect. A .5 sidechain key reduced a steady .2 input to .00976,
recovering to .2 after the key stopped.

## Canopy · #90

At 168 BPM a sixteenth lasts 89 ms. Rack gates a synth note for
about 63 ms, too short for the stock pad to reach its 700 ms attack.
Mist shortens the attack to 45 ms and relies on a long release.
The guide regenerates the two break samples when tempo changes.
After transfer these are fixed-rate sample patches. Compare the
original and chopped lanes in isolation before changing the mix.

## Night glass · #89

Synth 01 already supports the short bright attack. Its native reader
requires at least 8 ms of attack and accepts filter depth up to 3600
cents. A Rack round trip caught both limits. At 96 BPM a 70% gate lasts
109 ms while the three-step echo arrives after 469 ms. Try the same
phrase at 126 BPM and check whether the delayed notes still read clearly.
Listening and physical touch checks remain in #83.

## Rack instances · #52

Overview marks occupied beats. Patterns show pitch and triggers. Bar adds rests and articulation. Select a mixer strip and choose Track for note names and gate percentages. Enable Automation on the evolving demo to compare steps with ramps. Peak meters sample channel outputs before the master ceiling.

Synth 01's voice pool belongs to its audio graph. A sequenced note schedules both gate edges against the shared audio clock, including a release that can fall beyond the lookahead window. Acid keeps its own pitch and filter envelope, while percussion reuses the existing kick and hat synthesis and the local sample library. Gain and solo act on the channel output so they also affect notes already in flight.

An arrangement lane can repeat every bar even when a neighbouring lane uses a two-bar phrase. The shared transport counts arrangement steps and each lane maps them into its local pattern. At a loop boundary all lanes return to their first bar. The display advances when the Web Audio clock reaches the scheduled onset, within the browser's display refresh interval.

## Rack automation and routing · #53

A three-sixteenth echo answers a straight kick between beats. In the four-bar acid demo, a slowly rising cutoff changes the repeating phrase without changing its notes. Resonance can step at a bar boundary while the cutoff and envelope depth ramp continuously. Compare their timing with the exact same source sequence and gain.

Insert tails follow channel gain. A shared return mixes several sources, so a post-fader mute prevents new input while prior repeats decay. Both echo paths damp the feedback and use a fixed 0.27 loop gain. The master safety ceiling is 0.22 before a 0.75 output gain. The standalone Delay Laboratory studies in #18 remain open.

## Instrument library · #66

A Float32 mono sample needs four bytes per frame. Structured cloning in IndexedDB gives local PCM storage without converting each frame to text. A portable JSON export is larger and contains the original audio, so sharing that file also shares the recording. Closing a draft releases its patch reference. Local library deletion leaves independently exported files available.

## Breakbeat slicing · #20

An eight-way grid splits our 120 BPM bar into 250 ms slices. The
peak detector finds eleven starts including frame 18000, a snare
between grid lines. It can miss attacks over sustained sound. At 168
BPM a shuffled bar is still 68571 frames at 48 kHz. Saving prints a
single playable sample with its untouched source. Reopening a rendered
patch does not restore edit handles or follow tempo changes.

## Sound to instrument · #67

A sample played twelve semitones higher runs at twice the rate and lasts half
as long. Compare the original with the sample at unity before auditioning a
melody. Trim history gives time bounds and granular history keeps the selected
range and renderer settings. The patch keeps the original and final PCM, with
up to sixteen recent operations. Intermediate audio is reconstructed in the
original tool when its settings and input are available.

## User patches in Rack · #68

Pitch transposition belongs to the instance, while the original recording
and transformed PCM can be shared by multiple instances. A second instance
can play a different rhythm and sweep its filter without changing the first.
An arrangement download bundles original audio for inspection and can be
restored independently of browser storage. Large PCM exports take longer
to generate because the portable format uses JSON.

## Firefly beat · #69

The finished Rack and the Firefly grains preset use the same renderer and
settings. That makes a listening comparison reproducible even when the learner
starts in Rack. Short grains expose the pulse created by the windows. Pitching
the rendered sound up moves the internal pulse as well as the fundamental.
Headless Chromium exercised the handoffs, local recall after reload, keyboard
audition, independent Rack instances and arrangement restore. The journey,
Grains, library and Rack had no document overflow at 320, 390 and 1440 px.
A listening session with children, physical phones and Safari remains open.

## Shared sound workspace · #75

A waveform region belongs to the sound being inspected. The shared selector
switches the source, stops its audition and invalidates pending loads.
Recording and import stay in tab memory until the user saves a sound or a
patch containing it. Saving a variation with its original makes reverse
inspection independent of the recent-sound cache. Separate PCM budgets
bound the saved and recent collections.

## Instrument Workbench · #76

Saving synthesis parameters keeps a patch playable at new pitches without
resampling a rendered note. Native patches have no PCM charge against the
sample storage budget. Rack takes an independent snapshot, so changes in
the library or in another channel can leave the arrangement intact.

## Rack interaction · #77

The 16-step grid can keep touch targets large by scrolling the bar within
its own container. A pitch selector alongside the piano roll reaches notes
outside the visible octave and exposes exact pitch and articulation. Both
the grid and the existing text editor update the same validated pattern.

## Learning through instrument controls · #78

Using a fixed source and repeatable key-up makes the comparisons easier to
hear. A static frequency response describes the base biquad and differs
from the moving response during an Acid pulse or Synth 01 modulation.
The opening-door comparison makes that difference audible and gives the
listener a reason to try Rack cutoff automation.

Chromium with a simulated microphone exercised capture, denial, cancellation
and track release. The end-to-end check saved a recording, reopened it after
reload, trimmed it in Microscope, transformed it with grains, and followed
the original from its sample patch. Synth 01 and Acid were saved and
recalled separately with edited cutoff settings. All three patch types
entered Rack and the sample pattern was edited on the piano roll. Local
sound count and PCM budgets rejected excess entries. Desktop, mobile portrait
and mobile landscape captures measured no document overflow at 1440 × 900,
390 × 844 and 844 × 390. Physical microphone and listening checks, Safari
and real touch interaction still need human review.

## Bass Laboratory · #19

Reese at A1 has upper oscillators at 110 and about 112.05 Hz.
Chromium offline renders of 18 combinations (three sounds, three layer
choices, two channel modes) peaked between .004 and .129. Sub-only
peaks were .044 in both modes. The stereo comparison delays the right
upper layer by 6 ms. Rack receives the two centred layers with drive.
Check small-speaker audibility and perceived level by ear in #83.

### Bass Lab on a phone · #19

A phone listener reported very low volume even at maximum. Raising
the lab monitor gain from 3.6 to 12 before the same soft ceiling
raised the three mono riff renders by 9.3–9.8 dB RMS. Two cascaded
200 Hz high-pass biquads simulated low-frequency loss. With that
filter the garage riff measured −62.0 dBFS RMS originally, −50.3
after the gain adjustment and −29.5 with Small speaker enabled.
That option raises the upper oscillators an octave, strengthens the
garage layer and removes the stereo delay when monitoring in mono.
The sub, stored patches and Rack are unchanged. This simple filter
cannot predict a specific phone's response. Check by ear in #83.

## Synth 02 · Frequency modulation · #14

At a constant modulation index, doubling both oscillator frequencies
preserves the frequency ratio and doubles the sideband spacing. Fixed
modulator tuning keeps vibrato speed independent of the key. With two sine
waves and depth zero, the rendered output contains the carrier alone.
For a 512 Hz carrier and a 128 Hz modulator, the first sidebands are
384 Hz and 640 Hz. A short plot can show the waveform changing while the
longer FFT window resolves individual sidebands. Non-sine modulators,
high indexes and high pitches can introduce audible aliases.

Each note snapshots its two envelopes at onset. Rack voice pools belong to
individual instances. The preview uses the same graph at 48 kHz and passes
a rendered A/B-ready asset to the shared workspace, while native patches
store parameters and remain editable at different pitches. Ring modulation,
pulse-width modulation and the broader destination comparisons in #14
remain open.

## Drum Workbench · #16

A pitch sweep and a loudness envelope answer different questions. Raising
the kick's tuning moves the whole pitch curve upward, while shortening
decay leaves that curve in place and cuts off the audible portion. Set the
snare's noise balance to 1 and compare its filter with the oscillator-only
version. Copy a voice to another pad to hear how much identity can change
without changing the source.

The percussion renderer integrates the same pitch curve it plots. The
noise seed belongs to the pad. Each Rack instance caches its own eight
short mono buffers and schedules them on the shared audio clock. Odd
sixteenths can move later by a bounded fraction of one step, so the
next bar starts on time. Each step can contain any subset of the eight
voices and an accent. Per-step parameter locks remain open in #16.

## Dynamics · #15

Rack uses a feed-forward key from Kick lanes before inserts and mute,
so a muted kick can still duck another lane. The detector averages
rectified signal and a second pole smooths attenuation. Attack and
recovery therefore depend on both time constants. Chromium measured
5.8 dB peak reduction on the clap and 13.8 dB for the kick key in
the bass example. Gating, transient shaping, a limiter study, a dB
transfer plot and independent attack/recovery calibration remain open.

## Room insert · #18

Three reflections precede a deterministic diffuse tail starting at
22 ms. Over the second half of that diffuse interval the energy is
below .002 for the tested 0.2, 1 and 3 second responses. The finite
response cannot recirculate. Compare a clap with a sustained source.

## Effects Workbench · #18 and #15

At 120 BPM, three sixteenths is 375 ms. An offline Chromium impulse
measurement found peaks near 0.224, 0.0120 and 0.0024 for the first
three repeats of a 0.7 impulse with the default insert. Damping
changes the shape and peak of the repeats, so these values are not
simply successive powers of the feedback control. Disconnecting
the old graph before restarting cleared the scheduled repeats.
A/B compares the same source window using bounded RMS compensation.
The comparison does not estimate perceived loudness.

## Circuit 01 · #27

At 10 kΩ and 10 nF, RC is 100 μs and the cutoff is about 1.59 kHz.
At that frequency the ideal response is −3.01 dB and −45°. The
digital coefficient matches charging sampled once per sample.
Its discrete-time response increasingly differs from the ideal
frequency response near Nyquist. Comparing both with the same-cutoff
biquad shows how filter order also changes the roll-off.
The comparison uses ideal component assumptions. Physical bench
measurements, interface calibration and component variation remain open.

## Arrangement library · #105
Compare Canopy bars one and two at stage three. Both break lanes are enabled but their rests determine when each actually sounds.

## Listening candidates · #104
Hold phrase and tempo fixed when changing patch. Compare attacks solo before adding echoes. Stage and patch round trips say nothing about resemblance.

## MIDI · #107
A note can cross a tempo change. Integrate time at both edges before computing duration. Compare a chord in practice against its grid approximation in Rack.

## Physical Modelling · #21

Compare Nylon pluck at the middle and near the end, then switch to
Bright wire and change the force. The fractional delay compensates for
smoothing phase at the fundamental. Smoothing adds frequency-dependent
loss beyond the nominal loop decay; the Web Audio voice renders at
24 kHz to make the experiment independent of the output device rate.
The delay plot shows the actual initial state and the RMS plot follows
the rendered note. Muting two strings on Felt piano isolates beating
from the short soundboard response.

The pipe assumes lossless harmonic frequencies with independently
damped modes. The wood, plate and bell use independent modes and a
simple strike-position weighting. The piano's stiff-string partial
spacing, hammer and soundboard are adjustable approximations. Capture
of a preview is a fixed mono note; save the native patch to retain
the editable instrument and live stereo. Eight voices and twelve cached
notes per instance cap live work; note buffers are at most 3.5 seconds.

## Virtual Circuit Lab · #27

Compare the same RC values with the output across C and then across R.
A discrete high-pass uses the difference between the input and the
sampled low-pass; the ideal slope and discrete response part company
toward Nyquist. The diode model deliberately exposes two linear slopes.
The amplifier example can drive the same signal against adjustable,
symmetric rails. The two envelope resistors set independent exponential
charging and discharging time constants. The 555 plots capacitor voltage
and auditions a band-limited approximation of the pulse.

The fixed chain accepts a 555 pulse or up to six seconds of a shared sound,
then RC, diode and amplifier stages. It exposes the actual adjacent audio
buffers and bypasses each stage independently. A normalized sample is a
virtual volt and each audio connection is bounded to ±1. The workspace
handoff records applied settings and keeps the original; intermediate
signals are recomputed while the chain is open. Circuit 01 places the
schematic and predicted response above secondary sound management.

## Spectral Surgery · #22

Tapering each frame with a sine window before and after the FFT makes
the squared windows add to one at half overlap. Explicit weights and
edge padding retain partial first and last frames. The no-edit numerical
tolerance is 2 × 10⁻⁷ per Float32 sample, including boundary impulses.
A 4,096-point window removes the 440 Hz test tone from an overlapping
1 kHz tone without changing the measured 1 kHz amplitude by 0.001.
At 24 kHz, the resolution is 5.86 Hz and the window is about 171 ms.

Try the chord at 2 kHz map height, then chirp freeze and shift. The
two-corner gesture works with touch, and numeric fields give precise
boundaries. FFTs and reconstruction run in one worker. Rapid changes
cancel the current render between chunks and retain one newest pending
request. The existing 30-second source limit and eight-region cap apply.
Each render stores two Float32 accumulation arrays, a transferred input
snapshot, two fixed-size maps and per-frame arrays, with no full-time
complex spectrogram in memory. A 30-second input at 48 kHz takes at
most about 17 MiB across those three full-length buffers.

A comparison can display edited magnitude bins before the overlap-add,
or audition the final waveform. Spectral magnitude edits and capture
settings travel with the resulting sound. A playable sample keeps the
original and operation history. The history describes how to repeat the
edit; it does not restore a saved multi-stage editor session.

## Reconstruction 004 · #113

Start at Body and stereo with the backing off. Hammer and strings
synthesizes a short impact and independently detuned, damped strings.
Glass FM piano starts with a bright modulation pulse, then keeps a
simpler tail. A notebook audition should compare soft and firm strikes,
stereo spread and the gap left by the last note of each bar. Open the
dry patch to change the instrument, then add the room and dotted-eighth
echo. The source recording is linked for listening only. Spotify
identifies the Dream Version as 7:07 and estimates 137.08 BPM.

After the Rain is an original four-bar loop in the shared Rack
catalogue. The full arrangement builds piano → overlapping pads →
offbeat bass → kick, hats and clap → effects. Printed timing and
velocity in a local MIDI file are heard in practice. Rack quantises
the file to its existing sixteenth-note grid and two accent levels.

## From physics to instrument

The Playground path follows a native physical patch, explicit mono
note render, circuit stage output, spectral edit, sample patch and
Rack lane. The original capture and bounded operation history travel
with a saved sample. Keep the native patch to edit the excitation,
strings or modes. The circuit and spectral controls remain adjustable
on their own routes while mounted. Reopening a sample restores PCM,
root pitch and instrument shaping, without reconstructing the earlier
experiment settings. The single-slot workspace and descriptive
history are the current boundary. A future tightening can evaluate
typed, versioned process settings and selective recipe restoration
using the existing asset contracts.

In 24 kHz Chromium offline renders of the complete four-bar study,
the lead-only candidates were within 0.16 dB RMS across the same phrase.
The full arrangement peaked at 0.0292 of full scale. Those results
check programmed level and headroom. Human comparison with the
reference and physical-device playback remain in #83.

## Music as data · #104

At 480 ticks per quarter, with a change from 120 to 60 BPM at tick
480, a key pressed at tick 120 and released at tick 960 lasts
1.375 seconds. Sustain can extend the gate further. Rack now schedules
these edges through the same graph as its grid lanes. MIDI CC64 and
CC11 survive a single-part round trip. Dense scores still encounter the
instrument's bounded voice pool. A physical note can occupy a slot
through its release, so scheduled onsets skip full pools before rendering
new PCM. See the [score decision](docs/MUSIC-SCORE.md).

On the upstream DSP baseline all 33 test files passed. Headless
Chromium exercised physical modelling, Circuit Lab, Microscope and the
original Children study at 1280 × 900, 390 × 844 and 844 × 390.
Physical-device and listening review are tracked in #83.

The score roll separates time placement from patch selection. A short
phrase fits comfortably in a scrollable roll with touch placement and
precise fields. An event picker reaches coincident notes whose markers
cover one another. Saving by title stores the score independently of
the audition instrument and effect. The Rack inspector reopens the same
score for editing or guided practice.

## Shared reconstruction checkpoints · #104

Fixed-score dry comparisons remove a change of notes when comparing
patches. The app renders a bounded six-second stereo window using the
Rack graph and attenuates candidates toward the quietest RMS. Timbre,
performance, production and arrangement are independently selectable.
The arrangement keeps the original backing and can take an edited or
imported lead. That pairing is a listening tool and still calls for
review of rhythmic and harmonic fit in #83.

## Reference audit · #47, #89, #90 and #113

The linked catalogue estimates help identify a mix and starting tempo.
They leave the melodic contour, tonic, articulation and studio settings
open. After the Rain's original D-minor-like backing stays available.
The original touch-and-pedal exercise brings out the difference between
key-up and pedal-up on the same opening notes. Use the licensed Dream
Version and a local practice transcription to compare the melody and
register before reviewing the arrangement. The owner's F minor /
A-flat major hypothesis remains open.

The dry algorithm now measures stereo RMS and peak before matching the
audition through Rack's bounded monitor. Six candidates have raw RMS
below .002 on the bundled phrases. The shared target is at most .009 RMS
with a .105 peak budget in the measured window. The peak bound and an
unequal input level are covered by tests. Confirm the perceived attack
and level by ear. Matching the reference recording remains a separate
listening decision under #83.

GitHub Pages moves runtime assets into a commit-specific directory after
the test build. JavaScript imports score JSON relative to the importing
module, so the score directory must move with it. Import the study module
from the packaged directory before uploading the artifact to check those
paths against the deployed layout.

## Rack playback interruptions · #83

A 105 ms Chromium main-thread stall made Rack jump from step five to
step one with the 75 ms scheduling window. A 150 ms Rack window kept the
same clock positions during the same test. A longer interruption can
still miss unscheduled events. The clock now skips only elapsed steps
and keeps the next audible event at its original time.

A short scheduled piano note often needs only a half-second of PCM.
Render its gate and release with enough margin for the model's final
taper. On this desktop, warm half-second renders took about 3–5 ms
versus 21–28 ms for 3.5 seconds at 24 kHz. A sample comparison verifies
the same PCM through the release. Held keyboard notes retain the full
buffer. On score loops ending partway through a sixteenth, delay now
takes the tempo from the score map so the clipped window's duration
no longer retimes the repeats.

## The Lighter reference · #90

The owner identified the exposed piano riff as Francis Lai’s Love Story
theme. The supplied simplified practice guide suggests A minor with G♯.
Compare the theme with the exact DJ SS passage to establish its register,
rhythm and edits before evaluating patches. The score editor can audition
a local practice phrase through both dry pianos. The precise recording
source and whether it was sampled or replayed remain open.

### Breathe riff experiment · #125

The earlier studies often share steady oscillators, short gain ramps, low-pass shaping and similar filter sweeps. Synth 01 starts with one sine, a 12 ms attack, no pitch motion and a bypassed 1.8 kHz low-pass. Its two oscillator banks and shared per-voice VCA/filter architecture encourage the same kind of onset across presets. Acid uses a saw or square into a resonant low-pass and accent pulses. Its saturation curve also powers the standard Rack saturation insert. Both use a symmetric transfer and the Rack master adds a hard ceiling, so driving the same chain harder has limited value as a diversity experiment. FM has separate amplitude and modulation envelopes, but its default zero index and smooth envelope supply little attack-specific inharmonic energy.

The physical string's pick and brightness already alter the excitation and loop loss, but its body control applies to the piano branch. The riff patch adds a fixed body peak downstream of a plucked string. The generated one-shot uses the shared playback-rate pitch relationship with an editable start and an onset bend. The synthetic candidate reuses FM's velocity-sensitive index. This moves the experiments upstream of the common mixer so the differences persist in dry. The drive curve now accepts optional asymmetry, preserving its original symmetric response at zero bias. The riff patch uses the new curve with oversampling, post-drive DC blocking and a separate output filter. It stays compatible with the additive native patch, Score, Rack and sound workspace contracts.

The preview uses a bounded, finite batch of one offline phrase at a time. Repeated note-on and release are bounded by voice counts and the string cache has twelve entries. For fidelity, assess the dry transients and pitch behaviour before attributing similarities to saturation. Compare equally matched processed takes on both speakers and headphones. The reference source and processing chain remain unconfirmed. See [the reconstruction notes](docs/RECONSTRUCTION.md#005--breathe) and [listening review #83](https://github.com/stephencoe/fourier/issues/83).

## Sampler 01 · #127

A pitch zone transposes an actual attack and its tails together. The same
voice engine receives note velocity from Score and MIDI and a velocity control
from the shared keyboard. The physical and FM pianos can play the same phrase
for a dry source comparison. Round-robin position belongs to the voice engine
instance, while saved patches store mapping order. This permits predictable
repeats and independent Rack audition. Human listening should check where
pitch stretching, velocity boundaries and loop joins become audible.

## Recorded instruments · #128

Two velocities in a small acoustic piano cover meaningful changes in the
recorded attack without loading a full piano archive. Two electric guitar
takes on selected roots vary repeated picks without adding random changes
to the score. The Breathe diagnostic can fix its score and Rack saturation
while changing source, or fix the source and saturation while changing
written velocity. A waveform or RMS match cannot establish the guitar,
fret, performance or effects used on the commercial reference. Start with
the dry attack and note ending before judging the effect.

## Local reference comparison · #129

RMS, envelope and periodicity answer different questions when comparing a
voice, struck object or instrument. A/B uses the same onset clock, with a
gap when a selection ends early. Preserve and hear the unprocessed source
before interpreting measurements from a mixed recording. The same workspace
handoff supports an editable instrument render and a processed local clip.
The reference-comparison notes describe storage and lineage work for future
mathematical models and found-sound arrangements.

### Connected instrument builder (#135)

The builder stores eight fixed pad addresses in the existing sampler note map. Pad and keyboard views use the same sampler and Rack lane. A trim stores frame offsets into the original PCM. Replacing a pad keeps its earlier recording in the patch and counts it towards the existing 6 MiB limit. Audition octave is optional patch metadata. Trigger notes, recorded pitch references and committed tuning remain separate.

Make a beat seeds a one-bar Rack pattern with named rows for the populated pads. The first release inherited the sampler lane's single trigger per step. The first slice keeps exploration return state in memory and uses the existing workspace source handoff. #106 can carry the return affordance through longer navigation paths, #131 can use the same capture workflow for a found-sound song, and #83 covers Android touch, microphone permissions and listening.

## Instrument surfaces (#138)

The Rack Patch disclosure was present even for Kick and Hi-hat, which have no editable inline parameters or dedicated patch workbench. A Sound view can still make those voices discoverable through explicit audition. Choosing the pattern grid by playable mapping makes Kick, an eight-voice kit, a pad sampler and Acid recognisable before editing. The same pattern text and native patch contracts support these views.

The 16-step editor needs horizontal scrolling on a narrow phone to preserve usable targets. Keep labels and beat markers in the scrolling grid so scrolling never separates a note from its context. Owner review and physical touch and listening checks remain in #83.

## Contextual audition and assignment (#138)

The original builder audition kept the assignment intact, but selecting a preview stopped browsing and committed the user to a temporary take workflow. Independent preview controls let the player compare sounds and leave the pad untouched until they choose Add. Recording and loading a file still benefit from a review step because they create a new take. Both journeys now stay with the destination pad and use the same audio preview.

## Found Sounds in Instruments and Rack (#131)

Sampled kit rows can share a step using the existing Rack pattern string.
A token such as `60+61` schedules both source buffers at the same time.
Old single-note patterns still open. Rack's Add voice action uses the same
picker as the builder. A voice plays as a sample track, with its first hit
at the start of the loop. The arrangement download embeds the audio and
its source so it can be reopened on another device. This export is an
editable arrangement file. Rack has no general mixdown export.

Browser checks can use a generated microphone fixture to cover review,
cancellation, audition, shaping, sequencing and arrangement recall.
Physical input level, touch interaction and the five-minute journey still
need testing under #83. The source-draft and Rack-instance identity
questions are tracked in #147.

## Capture a played sample note (#149)

Capture snapshots the source PCM, root, played MIDI note and sample shape from
the last keyboard audition. Changing octave moves the viewport. Changing the
sound, root or shape requires replay. A released key supplies the measured
audio-clock gate. Capture with a key still held uses the natural sample
length. The shared sample voice renders the source at the resulting playback
rate with its filter, envelope and release. A clip longer than 12 seconds
requires a shorter note or source. Capture is 48 kHz mono. The output removes
the fixed audition headroom so the clip can be reused at the destination's
playback level. Rack effects and mix are outside the sample voice.

The rendered PCM has a new sound identity. Its parent identifies the input
sound, its origin identifies the original recording, and its history records
the notes, speed, gate, source frames and shape. A pad assignment embeds the
original once per kit and maps the rendered PCM at unity speed. Captured pad
hits play to their natural end even when a Rack step is shorter. Further
sample capture remains ordinary PCM playback. Draft and shared asset
management across workbenches stays tracked in #147.

Chromium verification used a deterministic audio fixture. A3 to E6, A3 to A3
and A3 to A2 were checked against the frequency implied by the playback rate
within 2.5% and against the shared audition graph within 0.000002 amplitude
at 48 kHz. A short note and the render bound were also checked. Real-phone
listening should compare the transient, envelope and release against the
captured preview and check equal playback pitch on different pads.

## Sampler draft identity (#147)

A trigger note is stable within a builder kit, while a recording index is
only a lookup into its audio. Moving the display name to the zone allows
two assignments to share PCM and still read independently in Rack.
Keeping lane drafts scoped to the live Rack instance also prevents imports
that reuse track numbers from reviving a draft from a different session.

## Contextual sample shaping (#152)

Rack schedules ahead of the playhead. Swapping the sampler's zone lookup
changes future scheduling without allocating another channel or interrupting
queued hits. The same trim, tuning and gain controls can preview an
unassigned candidate with the destination kit's mapping and sampler
settings. Compare the first hit after a draft change by ear on a device
to check whether the scheduling delay is noticeable in practice (#83).

## Clank variations (#153)

Duplicating a pad keeps the original pitch interval by moving the root and
trigger together. Per-pad history can retain mapping objects and refer to
the existing recording indices, including replaced takes. Undo leaves the
old takes inside the sampler's existing bounds and never rewrites a source
recording.

## Rack pattern workflow (#154)

Pattern actions can move existing step objects and retain simultaneous
hits and their independent flags. Clearing a single row removes its hits
while keeping the other hits at that onset. An audition loop can remap
the transport step to one arrangement bar at the scheduling boundary
without changing either the pattern length or portable arrangement.

Keys now uses the selected pad as a chromatic audition voice. Matching C4
to the pad's current pitch retains captured tuning and leaves the fixed
drum triggers used by Pads and Rack intact.

## Full-word samples (#161)

At 138 BPM a legacy Gate hit releases after about 89 ms, followed by the
envelope release. Chromium rendered the end of a 0.78 s three-event
fixture at +4 semitones only with One-shot. At the highest keyboard note
the same resampled fixture rendered about 6 ms of signal. Hardware
listening is still needed to distinguish that short sound from silence
on the owner's device. Typing-key controls also now work while the
builder's octave or sound selector retains focus.

## From a spoken pad to a melody (#162)

A pitched voice can reuse one recording and its optional retained
original with a single chromatic zone. Mapping a pad's heard sound to
a keyboard reference must carry any existing trigger-to-root offset
as well as its fine tuning. Rack keeps using its MIDI pattern and
simultaneous-hit representation.

## Pitch with the word length held fixed (#163)

The existing seeded grain and slicing tools rearrange the source for
texture or rhythm. For speech, short overlap-aligned grains kept the word
in order and preserved exact frame count. A 440 Hz tone tracked the
target frequency within 4 Hz from half to double pitch. The 0.805 s
synthetic banana held 38,640 frames at +4, +7 and +11 semitones, with
energy in every third. The final third lost some energy as the shift
grew. These measurements establish timing and signal presence. Human
intelligibility and consonants remain listening checks in #83.

A six-second 48 kHz tone rendered in 11–34 ms in the Cloud Node probe.
The sampler bounds trim length and pitch ratio, reuses processed notes
through a bounded cache, and reports unsupported notes. The first
render and several simultaneous cold notes still need CPU and latency
checks on a physical phone. Separate time stretching would require
advancing the output clock independently, evaluating transient timing,
and choosing duration bounds. The current mode holds the original clock.
