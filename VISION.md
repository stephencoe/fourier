# Fourier — play with sound, discover how it works

Fourier is a musical instrument you can immediately play, an interactive science exhibit that shows you what changed, and eventually an electronics workbench that connects the sound to a real component. A child making a silly voice track and an adult investigating spectra use the same tools and sounds. A plain-language action opens the door. Optional depth lets either person keep going.

| Destination | Purpose | Examples |
| --- | --- | --- |
| Instruments | Build and play a sound as an editable instrument | Sample patches, Synth 01 and Acid |
| Rack | Combine instruments and hear how layers, automation and effects shape an arrangement | Independent acid, Synth 01, percussion and sample lanes |
| Reconstructions | Rebuild an interesting musical sound, one audible change at a time | Acid bass, a dance pluck and a jungle arrangement with optional keyboard practice |
| Playground | Make a sound, change it, make something with it | Remix a voice, build a beat, shape a tone |
| Laboratory | Explore a question with repeatable comparisons and visible signals | Science of sound, Sound Factory, Synthesiser, Rhythm, Effects |
| Circuit Lab | Connect audible changes to component behaviour | Analytical RC, clipping, amplification, envelopes and timer experiments |
| Workshop | Reproduce a virtual experiment on a physical instrument | Future low-voltage builds and measured comparisons |

Start new work with a musical sound and a question about how it was made. Identify the oscillator, articulation and processing needed to recreate its character, then extend the shared instruments only where the reconstruction needs it. Each entry links to a licensed reference and uses independently synthesized audio and an original sequence. Keep the patch, sequence and effects reproducible. Let listeners compare stages, bypass them, and rebuild the sound from a basic oscillator. Label the limits of the model and include a human listening checkpoint alongside engineering tests.

**Play → Predict → Change → Observe → Understand → Apply.** Entry is anywhere. A preset starts quietly after an explicit action. A question offers one variable to change. A plot shows what the ear just heard. The explanation can go from everyday language to physical mechanism, equation and implementation. A new use gives the learner a reason to try again.

Aim for ten seconds to an intentional sound and one minute to an interesting discovery. Observe those moments in a review session with newcomers. Keep recording local and in memory by default. Provide quiet gain, a visible stop and reversible changes. Reward curiosity through audible results and creative prompts, with no mandatory lessons, points, streaks or progress gates.

Rack is where instruments come together. Its shared transport lets learners hear one layer, bring in others and compare how an arrangement changes. Reconstructions continue to set the direction for shared instrument and Rack capabilities. Keep the coral identity across instruments and experiments.

The longer-term workbench follows **digital instrument → component model → virtual circuit → physical build → measure and compare**. Software synthesis, a circuit solver and a real instrument can address the same musical question with different signal types, operating limits and results. Start with a passive RC low-pass and compare the predicted digital and ideal circuit responses with a properly measured breadboard circuit. See the [hybrid instrument decision](docs/HYBRID-INSTRUMENTS.md).

Keep native Web Audio, TypeScript, local processing and static hosting. The design review covers proposals and a small browser prototype. Incremental rollout and shared state depend on human review. Circuit Lab uses the Laboratory until a separate destination is warranted. Workshop remains a future destination.

- [Experience audit, design framework and journeys](docs/review/DESIGN.md)
- [Backlog map and sequencing](docs/review/BACKLOG.md)
- [Screenshots and evaluation steps](docs/review/README.md)

## Layered learning

Components → Sound → Processing → Instrument → Rack → Track are levels of abstraction, not difficulty levels or mandatory lessons. Enter at any layer and move in either direction. Construction takes a raw sound through processing into a playable instrument and a musical arrangement; deconstruction isolates a layer of a finished track and traces it back to its source and processing. Every layer should be independently explorable, with meaningful Inspect, Modify, Save, Combine and Compare actions where applicable.

Distinguish instrument definitions (sound generation and controls), reusable patches (configuration and source assets), and rack instances (independent patch state, sequence, routing and lifecycle). A local user instrument library should make creations reusable and editable, with explicit saving, provenance and export. Preserve source assets and processing history where practical. Recordings remain ephemeral unless explicitly saved. Reconstructions are editable examples of the same model, not a separate engine. Future circuit and hardware modules extend this learning flow rather than introducing isolated applications.

## Learning through instruments

Playground starts with a sound. Laboratory makes a comparison repeatable
and explains the mechanism. Instruments gives playing and shaping priority.
Rack puts an independent instrument in a musical pattern and arrangement.
Reconstructions begin with a sound worth investigating and let listeners
trace it back through these layers.

Explain behaviour before terminology. Intuition asks what the ear hears,
Science explains the change, and Engineering exposes the signal path and
math. Open any layer independently. When a musical control can show its
result, use audio and measured or computed signal data alongside a
keyboard-accessible graph or precise field. Reveal technical and management
details as needed. Use the same controls and coral, ivory and near-black
palette across destinations. Keep keyboard access and touch targets usable
in portrait and landscape.

## Optional paths
Use one practical question per step. A path points into the same workbench
as a direct link. Its forward action uses the tool's normal sound or patch
handoff. Leaving the guide keeps the instrument mounted. A local bookmark
stores only route and step. Save patches and export arrangements separately.
