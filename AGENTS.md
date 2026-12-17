# Working in Fourier

Use main as the integration branch. Keep each issue in its own PR. Run npm test and check narrow and wide screens, keyboard interaction and quiet playback. Prefer plain TypeScript, native Web Audio, local files and transparent math. Give each lab an immediate reproducible example. Keep LEARNINGS.md current with observations, limits and proposed experiments. No DAW features.
Keep oscillator tests independent of audio hardware.
Keep file handling local and guard size and duration before decoding.
Preserve seeded grain reproducibility and test exported PCM levels.
Target main directly for each PR. Check microphone denial, cancellation and track release for recording changes.
Keep the Anatomy score original and deterministic. Verify the break, finale and loop boundary after arrangement edits.
Keep genre presets reproducible and listening challenges blind until reveal.

Use [VISION.md](VISION.md) and the [experience design](docs/review/DESIGN.md) for the issue #23 review. Keep existing experiment entry points functional and offer an explicit, quiet first sound, reversible changes and optional explanation depth. Use the same underlying tools for different audiences. The review prototype lives at review.html. Human review precedes rollout, shared handoffs and work on Circuit Lab or Workshop.

## Instrument interaction

Put playing before configuration. Make the primary action obvious and
explain what changes in the sound before naming its controls. Group
available controls around Source, Shape, Modulate and Effects. Disclose
precise controls, signal paths and management actions as needed. Reuse the
sound selector, keyboard, waveform region and pattern editor across routes.
Prefer graphical interaction with accessible keyboard or numeric alternatives.
Test touch targets in portrait and landscape.

Make Intuition, Science and Engineering independently explorable. Start
with something audible, use real signal data and identify what a listening
analogy approximates. Keep the same experience open to all ages. Keep
recordings local and ephemeral until explicitly saved, preserve originals
and keep patch settings separate from Rack instances and rendered audio.

Keep native patch readers additive when introducing a new instrument. Verify
that the new type can be recalled in Instruments, copied into independent
Rack lanes and reopened for editing. For modulation, compare zero depth
and known sideband frequencies with a deterministic test signal.

For guided performances, keep the original phrase and Rack lead in sync.
Test wrong and right keys, transport cleanup and native patch round trips.

For percussion, keep pad noise and example grooves reproducible. Verify
pattern timing against scheduled onsets and check that copying a kit or
editing one Rack lane leaves other kit instances independent.

For reusable effects, measure the rendered graph with a known stimulus.
Check bypass and tail cleanup when switching inserts, stopping and
leaving a route. Preserve Rack defaults when imported settings omit
new effect parameters.

For circuit comparisons, document component units, ideal-model assumptions
and the sample rate of the audible approximation. Preserve the shared
sound's source and processing history. Keep physical measurements separate
from simulated or analytical results.

For DSP expansion, keep physical model PCM, virtual circuit voltages
and spectral edits measurable independently of device playback. Test
bounded voices, samples and render concurrency. Preserve native patch
settings separately from printed audio and keep human reference listening
in #83.
