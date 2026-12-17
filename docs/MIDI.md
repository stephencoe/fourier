# Local MIDI
Open Instruments → Import local MIDI. Select a track, channel and Synth 01 or Synth 02
preset. Listen follows tempo events across tracks, including mid-note changes.
Speed scales both start and release. Stop and use the highlighted keyboard
for untimed practice. Wait advances on a correct pitch. Chords are practised
serially while timed playback cues the last simultaneous pitch.

readMidi accepts Standard MIDI 0/1 with PPQN timing and explicit end markers.
Limits are 1 MiB, 32 tracks, 50,000 events, 4096 notes and ten minutes.
Overlapping instances of a pitch close oldest first. Unsupported messages
include control changes (including pedal), programs, pressure, pitch bend,
meter, SysEx and drum mapping. No device input or uploads. Playback uses
eight Synth 01 or six FM voices including release tails. Dense passages can drop notes.

Rack receives a separate editable approximation. The first 16 quarter
notes map to four bars at the rounded initial tempo clamped to 60–180.
Onsets round to sixteenths. Up to three simultaneous pitches from 24–84
become independent lanes. Out-of-grid notes count as omissions. Velocity
96 and above sets the pattern accent flag. Synth 01 in Rack uses a fixed
gate and level. Use practice for original dynamics and durations.
