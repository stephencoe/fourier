# Rack

Rack uses the same AudioContext time for both tracks. A 20 ms interval fills 75 ms of lookahead. At step one, Rack schedules the Loop Machine bar and its first acid step at the same timestamp. The remaining steps use a fixed sixteenth duration for the bar. A tempo edit takes effect at the next bar. The percussion buffer uses the existing Loop Machine renderer with a synthetic kick, clap and hat. It is cached until tempo or pattern changes.

Acid and percussion have individual smoothed gain and mute. The acid channel sends optionally to a dotted-eighth delay with 27% feedback and a 30% return. Parallel dry and saturated master branches feed an absolute signal ceiling of 0.28 and a 0.75 output gain. Stop fades the master and releases the percussion sources, voice, and feedback graph. Navigation and hidden pages also stop playback. Reset restores the preset and leaves transport stopped.

Rack settings export as versioned JSON with numeric tempo, acid patch, a sixteen-step string and mixer settings including three sixteen-character percussion rows. Apply the same settings through the instrument controls or supply the data to the player. The UI exports settings and has no file import. Generated audio continues to use the single-slot local sound workspace contract.

This implements the percussion and delay needed by #46 using the Loop Machine grid and native Web Audio. #16 retains its instrument synthesis and swing work, #18 retains its delay studies and visualisations, and #26 retains the broader workspace and handoff work.

## Instrument instances

The Rack route uses the version 2 session in `src/rack-session.ts`. The version 1 graph still drives the Reconstruction's timbre comparisons and finite WAV render. A version 2 Rack can save and load its complete patch, pattern and mixer settings as local JSON. Opening a Reconstruction patch seeds Rack's acid and percussion settings.

Definitions describe parameter domains and the default pattern. Every track has a numeric identity, instrument type, its own parameter values, pattern and mixer state. The session owns the shared clock and channel graph. Each live instance owns a source graph with one audio output and receives timestamped note or trigger events. The current sources require no audio inputs. Track removal fades its channel before disposing sources and connections. Reset touches only the selected track. Rack supports eight tracks including at most three eight-voice Synth 01 instances. The sample instrument selects from the built-in, bounded library. Each sample channel limits overlapping sources to 32.

## Arrangement and build-up

The arrangement loops one to four bars. Pattern text uses sixteen events per bar and a vertical bar between pattern bars. Shorter patterns repeat from the arrangement's first step, and the loop boundary restarts every lane. The clock latches tempo at each bar. The view holds scheduled steps until their audio timestamp arrives, with display precision limited by the animation frame. The highlighted lane indicates a scheduled note or trigger onset. The enabled label follows stage, gain, mute and solo.

The Rack editor fills 150 ms of lookahead on a 20 ms timer. If a
browser stall exceeds the available scheduling headroom, Rack advances
past elapsed steps and keeps the remaining events on the musical clock.
The score loop can end partway through a sixteenth. Delay follows the
tempo at that position, so a short final window leaves the echo rate
steady through the loop boundary.

Reconstruction 001 can open its edited acid patch in a staged arrangement. Start with kick, then bring in percussion, acid and a Synth 01 layer. The original Reconstruction comparison and WAV export use their own controls. Use the stage selector to revisit a layer, or solo a single enabled track.

## Automation and routing

Acid and Synth 01 each expose cutoff, resonance and a modulation depth. An automation lane contains up to sixteen ordered beat points and a Step or Linear mode. Beats 1, 5, 9 and 13 are downbeats. The patch value is the starting value until the first step point, or the initial anchor for a linear ramp. The final point holds to the loop boundary. Points beyond the current loop length take effect when the loop is extended. Edits enter the shared lookahead on subsequent scheduled steps. Linear segments use native audio-parameter ramps across sixteenths, including when a tempo edit changes the following bar's duration.

A channel can use a saturation or delay insert. Bypass returns the insert to its dry path. Dry channel gain feeds the mix and its post-fader send feeds one shared delay. An insert tail follows the channel's mute and solo. Material already sent to the shared delay can finish its tail. The shared delay switch fades the return and feedback down together. Both delays use dotted-eighth spacing, damping and fixed 27% feedback. Insert selection, bypass, send and automation points travel with the local JSON settings. Rack can also translate version 1 acid and percussion settings. Legacy master saturation translates to an acid insert in the instance graph. The original Reconstruction render keeps its version 1 routing.

The Rack demo and an imported file become the reset baseline for their session. A reset reloads the saved values and leaves the transport stopped. Instrument reset recreates that instrument's source and insert only. Audio configuration stays in memory unless downloaded and explicitly loaded again.

## Sample patches and portable arrangements

Add a patch from the Instrument library or its open editor. Each addition owns
its own pattern, root pitch, low-pass cutoff, cutoff automation, gain, solo,
insert and send. The Patch inspector can open the original and sample for
comparison and analysis. The same tab keeps the arrangement and selected track
on return. Route changes stop playback.

Audio-bearing downloads use version 3 with an embedded patch table. Multiple
instances of a patch snapshot can share its immutable PCM. Library deletion
has no effect on an open arrangement or a downloaded file. The download
includes original audio. Loading validates all references before replacing
the arrangement. Legacy versions 1 and 2 still load. Rack permits up to
12 MiB of embedded PCM and eight concurrent one-shots per user sample track.

### Editing a pattern and its instrument

Open a lane's Pattern inspector and choose the bar to edit. Percussion uses
trigger steps, while pitched instruments use a piano roll with an octave
selector. The Note selector addresses the full pitch range and includes a
rest. Acid steps also expose accent and slide. Arrow keys move between grid
cells, and Enter or Space toggles a cell. The precise text disclosure
continues to accept the portable sequence representation.

Open a patch in Instruments from its Rack inspector for the full playable
surface. Apply returns the edited settings to the selected instance while
preserving its pattern, automation and mixer settings. Add to Rack creates
another instance.

### Drum kits

A native `drums` patch contains eight independent synthesis voices and
a swing fraction. The arrangement owns the pattern and tempo. The
pattern editor shares the Rack grid and supports simultaneous pad hits.
Portable pattern text has sixteen two-digit hexadecimal masks per bar
(`01` is kick, `02` is snare and `03` plays both). Append `!` to
accent all hits on that step. An odd step is delayed by swing × step
duration, leaving the bar length unchanged. Maximum per-hit buffer
duration is one second. Each instance caps active sources and bounds
the summed output with a soft ceiling.

### Effects Workbench inserts

An insert can carry optional validated `effect` parameters alongside
its existing `insert` selector and `bypass` flag. Existing Rack files
without parameters receive the default delay or saturation. Rack copies
parameters into each track, runs the same Web Audio graphs as the
Workbench and supplies its own sixteenth-note timing. The Workbench
can apply its current effect to a chosen track. Open the track's
Effects section to edit its snapshot.

The delay uses at most a one-second DelayNode, including modulation.
Feedback is capped at 0.6 and reduced further for longer repeats so the
nominal loop gain falls below −60 dB in four seconds. Damping uses a
low-pass biquad in the feedback path. The insert and the shared delay
return use the same delay primitive. Bypass disconnects the active
buffer and reenabling starts a fresh graph. The Workbench renders no
more than six seconds of source plus four seconds of tail and shares
the rendered PCM with Microscope. Reverb, dynamics and external
sidechain routing remain tracked by #18 and #15.

## Dance arrangements

Night glass and Canopy use the normal Rack configuration and clock.
The keyboard guide mutes the lead for play-along. The learner can
open any build stage as an independent arrangement. In Canopy each
stage constructs its own track list so older five-stage Rack saves and
their layer rules are unchanged. Solo a loop for four bars to catch
its entry. The printed breaks use MIDI 57 at unity speed. MIDI 69
doubles speed, fitting a second pass into the last half-bar.

Slicing preserves the source and prints one bar as a version 1 sample
patch. This keeps older sample readers usable. Pad settings are local
to the slicer, and changing Rack tempo after transfer leaves sample
duration fixed. Regenerate at the desired tempo for a bar-length loop.

Delay, saturation, finite room convolution and dynamics are mutually
exclusive per-lane inserts. The shared delay send remains available.
A feed-forward mono key bus sums Kick instruments before their inserts
and faders. A muted kick can drive sidechain. A printed break or a
Drum Workbench lane is not a separate kick source. Without a key the
sidechain gain stays at unity. Bypass replaces the insert graph.

## Arrangement library
arrangements.ts owns factories and maps lane order to four cumulative groups.
Stage five enables processing. The optional arrangement key restores display
labels only. Imported patterns and layer numbers remain authoritative.
Blank starts with zero lanes. Export before replacing your session.
Canopy and Firefly samples play at fixed rates after transfer.

## Physical voices and After the Rain

Physical Modelling lanes retain the full native model and its component
settings. Rack supports up to three physical lanes with eight voice
slots each. Pitched accents change excitation strength and brightness.
The After the Rain library entry shares its four-bar phrase, instrument
patches and layer stages with Reconstruction 004. MIDI practice retains
file velocities and note durations. Rack playback uses its usual
sixteenth-note grid and accent flags.

## Score lanes

[Music scores](MUSIC-SCORE.md) add timestamped note lanes for supported
pitched instruments. Score-led sessions use their tempo and time signature
map. Version 4 files embed the score snapshots and retain native patches,
effects and any embedded samples. Versions 1–3 remain readable.

### Edit a sample row in place

Use the pencil next to a sampler pad row to adjust its trim, pitch and
gain. Use Before and Draft to compare the sound. Hear draft in beat
applies the preview to newly scheduled hits while transport plays.
Apply to sound commits that row in the lane. Close or Escape cancels the
draft and restores the committed sound for new hits. The instrument's
envelope and filter are shared by its pads, so they stay in the instrument
editor.

### Arrange and audition patterns

Sampler row headings stay visible when the pattern scrolls. The play
button auditions just that pad and the pencil opens its editor. The
short label uses the pad name and the editor gives the full source
details. Rename the lane in Sound and use the pressed Mute and Solo
buttons in Mix to control what is heard.

Use the bar selector or its previous and next buttons to choose a pattern
bar. Fit, Steps and Wide keep the same horizontal position when changing
zoom. Bar actions can copy or paste between patterns of the same
instrument type, duplicate within the four-bar limit, rotate one step
either way, or clear the selected row or bar. Undo pattern edit reverses
up to 24 edits in the current session. Simultaneous hits, accents and
slides move with the steps.

Loop bar repeats the selected bar of a multi-bar arrangement. When
transport is running it takes effect at the next unscheduled bar boundary.
The full arrangement remains available and exports with its original
loop length. Score-clock playback follows the score instead.
