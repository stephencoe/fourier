# Experience design for issue #23

## Current experience audit

The existing six experiments have usable presets, substantive explanations and quiet explicit playback. The audit traces the current entry page and each implementation. Timing goals below are hypotheses for human review.

| Current surface | Finding and consequence | Proposed response |
| --- | --- | --- |
| Home and hash navigation | Six names have equal weight in navigation. Main content spotlights Genres and Anatomy but gives voice recording no clear entry. The sample-rate note precedes any shared invitation to listen. | Lead with playable invitations and group the full index by learning intent. Keep direct experiment links. |
| Oscillators | Wave preset and two plots precede transport. Its open explanation moves from square-wave brightness directly to four equations and aliasing. The three-cycle plot rescales with frequency, hiding why cycles get closer together in time. | Put Play near the first control, keep a fixed time window, reveal scientific and technical layers by choice. Keep harmonic editing in the full lab. |
| Microscope and Granular | Both have local presets and share file selection. Start/end sliders and several plots reward familiarity with sampling and grains. Navigation reloads the app, so a range selected in the Microscope cannot follow the learner into Granular. | Offer a named comparison, mark the active range on the signal and test explicit source handoff after #26. |
| Sound Factory | Play and Record work immediately. Tempo, randomisation, WAV actions, pads, 64 steps and effects compete for attention. The selected drum drives effects, and recording replacement or Delete & reset can discard the clip. | Separate the first sound, effect and beat decisions. Make original versus current obvious. Distinguish reset edits from deleting source in later design. |
| Anatomy and Genres | Presets and isolated layers aid listening. Anatomy starts from a staged build and Genres offers tour, crossbreed, blind challenge and comparison. Those workflows use different transport vocabulary and musical abstractions. | Keep their distinct teaching interactions. Standardise names for playback, stop, reset, comparison and active tracks. |
| Across experiments | Captions identify plots, but controls and plots vary in order and scale. Stop and reset differ by lab. Long pages can move transport off-screen. | Establish transport and visualisation conventions, compare narrow and wide ergonomics, and add text feedback for essential graph information. |

## Navigation and information architecture

Playground is the proposed landing. One playable sound sits alongside voice and beat invitations. Laboratory is a one-level index organised as Science of sound, Sound Factory, Synthesiser, Rhythm and Effects. Each experiment has one primary home and can appear as a contextual shortcut elsewhere. For example, the Sound Factory powers both Playground journeys, with an explanation linking to Granular or Oscillators where useful. Preserve the six existing hash URLs and meaningful browser history. On a phone keep the two destination links at the top and anchor to sections. On a wider screen use the same labels and order. Place a return to the parent learning area at the experiment heading.

Circuit Lab and Workshop reserve places in the architecture. Introduce them as real destinations when learners have an activity to try. The prototype links to current pages with their current state lifecycle. A future handoff should say what it passes (for example, “Inspect this recording”) and require an explicit action. The learner can always start over with an original fixture.

## Chosen visual identity

Fourier takes the keybed and pressed-key feedback from Wave Press, and the measured trace and editorial typography from Wave Sheet. Both finishes use the same panel, transport, focus order and controls. The oscillator puts selectable wave shapes and a one-period guide near the pitch control. The drum machine puts a bar waveform beside transport and a four-beat step grid below it. The layouts reflect each instrument’s task.

[Semantic tokens, component conventions and review criteria](SYSTEM.md) · [Clickable prototype and screenshots](README.md)

## Learning and representative journeys

The common loop is an invitation. Let people stop after a funny sound or open the next explanation at any point. Ask for a prediction aloud or mentally, with no required answer entry. At depth one describe what changed in everyday language. Science connects the effect to a mechanism. Maths labels variables and units and includes a worked example. Engineering shows the signal path, limits, approximation or measurement trade-off. A creative prompt suggests transfer to another sound.

| Journey | Play → Predict → Change | Observe → Understand → Apply |
| --- | --- | --- |
| Record and remix a voice | Replay a preset immediately. Tap Record, speak a short word and stop. Hear Original. Guess what Chipmunk does, then choose it. Permission denied or skipped returns to the same demo path. | Hear pitch rise and duration shorten. Compare a longer word on the same scale. Reveal how faster sample reads change pitch and time together. Use the voice as kit material or export locally. Reset edits should retain the source in the future flow. |
| Build a beat | Start a supplied pattern. Guess what happens if the next Snap is removed, then toggle that step. | See the playhead cross the gap and hear it at the same tempo. Show four steps per beat and 15/BPM seconds per step. Add one offbeat or try the pattern in another arrangement. |
| Explore an oscillator | Explicitly play a 220 Hz sine. Predict which waveform sounds brighter. Choose Square with pitch held fixed. | Hear the buzz and see the sharp transitions. Open the explanation to connect odd harmonics and aliasing. Test 440 Hz in the same time window, then build a square approximation in the existing additive lab. |
| Translate a filter into a circuit (future) | Hear a broadband source through a digital low-pass. Predict what doubling capacitance in an ideal RC model will do. Change C while keeping R fixed. | Compare response and sound at matched level. Derive f₍c₎ = 1/(2πRC), then predict a low-voltage measurement and compare it with the model. Discuss loading and component tolerance using a protected measurement interface. Treat the digital filter as an audible analogue, and document differences in response and sampling. No direct unconditioned output into computer or phone inputs. |

Review with a first-time child and a curious adult on the same starting screen. Time the first intentional audible change and ask each to describe one cause-and-effect discovery. Observe whether they can find Stop and recover their baseline without prompting. Also check keyboard use, controls at zoom, and whether optional depth gives the adult enough information to make a new prediction. These are review criteria, with no progress tracking in the application.
