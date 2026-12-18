# Decision · A versioned musical score in Rack

A score is validated JSON. Version 1 stores ticks per quarter note (PPQN), a tempo map in integer microseconds per quarter note, and a time signature map. Each phrase has a stable ID, display name, exact length, notes, optional sustain pedal changes and expression changes. A note uses a MIDI pitch from 0 to 127 (60 is C4), a tick onset, a duration in ticks and velocity from 1 to 127. Articulation can be staccato or legato. Accent and glide are optional. Sections reference phrase IDs and repeat whole phrases.

Use integer ticks for authored timing and Standard MIDI interchange. A bar and beat ruler follows the time signature. A meter change starts a new bar, even when it interrupts a partial bar. Tempo and meter apply from the start of the selected phrase or the assembled section sequence. A tempo change inside a note changes the elapsed time between its two edges. Instrument settings, patch automation, mixer, effects, and learning instructions live outside the score. Scores have bounded length, event counts and repeat expansion.

## Playback and interpretation

Rack owns the audio graph and lookahead. Score lanes replace a lane's step input with scheduled pitches, velocities and exact timestamped gates. Rack handles dry and wet routing, stage, mute, solo and cleanup as usual. The same planner supplies listening and guided performance. Time is integrated across tempo boundaries before windows are passed to Rack. Each window is up to a sixteenth, with note events anywhere inside it.

The score's duration is the intended key-down time. Staccato halves the key-down time. Legato is available for inspection and can be represented with overlapping durations. At key-up a held sustain pedal extends the gate to the next pedal-up or phrase boundary. Overlapping notes are independent, including repeated pitches on polyphonic patches. When a loop starts inside a held note, it retriggers with the remaining duration. A loop clips gates at the end and resets score expression. Instrument release and effect tails can ring across the boundary. An expression point steps the score lane's gain and can carry MIDI CC11.

Synth 01, FM and Physical Modelling support multiple scheduled pitches and velocity. Their existing voice limits apply, including release tails. Physical voice force uses bounded quantisation for its PCM cache. Acid plays a monophonic reduction, with later attacks taking ownership of the gate. Accent uses its patch controls. An outgoing glide flag connects to the next onset when the current note reaches it and the patch enables slides. Drum and sample lanes continue to use their existing trigger or pitch grids.

## Compatibility

Rack exports score-bearing sessions as version 4, including every score snapshot and any sample patches. Existing v1, v2 and v3 files continue through their earlier readers and playback paths. Untouched step sessions retain their existing formats. A score-led session carries the full score tempo and meter and disables the legacy loop and tempo fields in Rack. A score in an existing grid arrangement shares the arrangement's clock and loop. Notes beyond that loop remain in the score file. Shorter score lanes play once per arrangement loop. A portable score can be stored or copied separately from a Rack file.

Step patterns still provide direct editing for grid-based tracks. The old MIDI quantisation helper can still derive a grid when explicitly needed, while the normal import and Rack handoff preserve full timing. Anatomy and Genre Machine use self-contained generative lesson data with their own fixed offline renders. The score schema serves authored phrases shared among instruments, Rack, reconstruction and practice.

See [MIDI I/O](MIDI.md) for what Standard MIDI preserves.

## Editing and handoff

Open **Instruments → Edit a musical score**. Tap Add note, then tap a time
and pitch in the roll. Select a note to change its octave, onset, duration,
velocity or articulation. Move note places its onset and pitch at the
next tapped position. The precise fields support pitches and timings
outside the visible roll. Optional snap affects placing and moving notes.
Use the event selector to inspect separate notes at the same pitch and time.

Open Loop, grid and timing to set a loop by quarter-note position or
quantise onsets. Play the same score on neutral sine, physical piano or FM.
The audition effect is separate from the score. Save locally or download
the score as JSON. Open MIDI within the editor for an all-track import, or
choose a part on Local MIDI and then open Edit score to keep that part's
controllers. Use Download MIDI to exchange the selected phrase.

Add to Rack makes a score lane and carries the current instrument and
optional insert. If an arrangement already exists in this tab, the new
lane follows its clock and loop. Edit or practise score on the Rack lane
opens its score in the same editor. Apply score to Rack updates the musical
content while the lane keeps its patch, routing and layer.
