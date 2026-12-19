# Sampler 01

Open Instruments → Sampler 01 and choose local recordings, or map a workspace
sound. Start with one note you know, set its MIDI root, and play the keyboard.
For a velocity experiment, duplicate the zone, choose a second recording and
split the zones into velocities 1–63 and 64–127. The map shows key and velocity
ranges. Its vertical marks show root notes. Select a zone on the map or in the
Zone menu. The numeric controls give exact mappings and start, end and loop
positions. A selected recording can be inspected in Microscope.

Sampler 01 uses the normal native patch, Score, MIDI and Rack paths. Save a
patch to make it selectable when opening a local MIDI file or editing a score.
Use **Compare on the same score** to hear a neutral phrase with written
velocities through the sampler, felt physical piano and FM keys. Change the
Score effect or open the phrase in Rack to apply independent lane effects.
Exporting a patch or Rack includes its mapped recordings. Browser storage
contains recordings only after an explicit save.

## Playback and limits

The sampler chooses the first matching zone for each key and MIDI velocity.
When that zone has a nonzero round-robin group, the matching zones in the group
take turns in mapping order. An unmapped note is silent. Web Audio
AudioBufferSource playback transposes relative to the recording root. Source
position is stored in integer frames with an inclusive start and exclusive
end. Loops continue through the amplitude release. Choose compatible loop
boundaries by ear to avoid clicks. Playback uses a linear ADSR and fades short
one-shots at their natural end. Overloaded voices yield in trigger order.
The Rack low-pass and effects path has independent nodes for each lane.

Each patch accepts up to 128 zones and recordings, 6 MiB decoded mono PCM
and 16 simultaneous voices including release tails. Individual local files
use Fourier's existing 8 MiB and 30-second decode guards. Rack and the saved
patch library retain aggregate 12 MiB and 32 MiB audio limits. Recording
buffers can be reused by independent lanes while their mappings and filter
settings are copied. Patch and Rack readers remain compatible with older
versions. Sample start and loop positions affect playback only and preserve
the source recording.

The initial engine has one matching zone or round-robin voice per note.
Release-trigger samples, stereo sample maps, glide and keyboard pedal controls
are outside this implementation. Score and MIDI sustain extend the note gate
through the existing Score event model.

## Recording lineage

A mapped recording retains its workspace ID, source and origin IDs, provenance,
and derivation history. Zone trims do not alter its PCM. For a rendered note,
Microscope receives a new asset linked to the actual recording selected by
pitch and velocity. Send a recording from Factory or a region from Microscope
to the same sampler. A sampler recording can also return to Factory for
pad assignment. Saved sampler patches include the mapped PCM and lineage
metadata. An ancestor outside the patch can be recovered while it is still
in the workspace or if it was explicitly saved.

### Ownership in Instruments and Rack

Source recordings and their provenance are immutable. A sampler recipe maps
a recording to a trigger and root note and specifies trim, gain and tuning.
Builder pads are identified by their fixed trigger notes inside a kit ID.
An optional pad display name belongs to that assignment. Older patches
derive the label from the recording name. Pads that reuse a recording can
share PCM, and their lineage colour follows the original source.

The Instruments builder retains unsaved kits by kit ID for the current app
session. Use Resume in Instruments to reopen an unsaved kit and its
selected pad. Rack lanes edit their own snapshots. Leaving a lane edit retains
its draft and selection for reopening that lane. Apply replaces the
selected lane's settings, Cancel discards its draft, and Save as instrument
copy creates a separate library entry. Instrument and arrangement exports
still include the audio and accept legacy files. Retained takes continue
to count toward the sampler cap. Explicit take management and per-step
expression are outside this iteration.

### Build variations from one sound

In Edit mode select a populated pad, choose a destination in Duplicate to,
and select Duplicate sound. An occupied pad asks for confirmation. The
duplicate starts with the same heard pitch, trim, gain and name and keeps
the same recording. Its trigger and root move together to the new pad.
Each destination can then be shaped or renamed independently.

Undo and redo apply to the selected pad. Rack offers the same actions for
committed shapes on its own rows. History holds up to 12 edits per sound in
memory for the app session. Save reusable variant in the sound editor
stores a separate one-pad instrument with its audio, mapping and available
original. Source and shaping shows the stored lineage and allows comparison
with the original when the PCM is available.

In Keys mode, pick a pad sound and play it across the keyboard. C4 matches
the pad's current pitch, and the octave selector changes only the
keyboard pitch. Use the semitone field or octave buttons in the contextual
editor to save a tuning change on the pad itself.

New mic and file takes on pads default to **One-shot**. Each hit plays the
full trim at its current pitch, even across step boundaries. Repeated hits
overlap within the sampler's polyphony limit, then steal the oldest playing
voice. **Gate** follows key release or the Rack step gate and supports
loops. A pad tap auditions a Gate sound with a short fixed gate. Older
saved zones that omit one-shot still use Gate. Set Playback in the sound
editor to update an existing zone.

To play a word as a melody, open its pad editor, choose the note that
should sound like the pad (C4 by default), and select **Make pitched
instrument**. The resulting sampler reuses the pad's recording and trim.
Its reference note is a manual mapping, so speech and unpitched sounds
work without pitch detection. Play the keyboard or add the voice to
Rack and use named note rows such as C4, E4 and G4. The kit remains
available through Return to kit. Resample playback changes both pitch
and duration.

### Keep a word the same length across notes

Choose **Preserve duration** under Pitch processing. One-shot plays the
same number of frames at each supported pitch. Gate still releases with
the note. Resample remains the default for older files. Preserve duration
accepts unlooped trims up to six seconds and notes within one octave of the
recording's pitch, including fine tuning and the root-to-note interval.
Keys and Rack report notes outside that range.

The sampler resamples short grains and aligns their overlaps while keeping
the original output length. It keeps the source immutable and regenerates
the processed note from the portable recipe. Up to 48 processed notes
share a 12 MiB cache. New trims or transpositions require a new render.
The first trigger takes longer than a cache hit. Formants move with pitch,
and overlapping grains can change consonants or transients. The output
time stays tied to the trim. Independent time stretching needs a separate
control over the grain clock and its own artifact checks.
