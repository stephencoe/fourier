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

## Visual directions

**Instrument surface, recommended.** Warm enclosure, raised transport, large typography and a dark scope make a playable object. Mobile brings transport and the first parameters above the trace. Desktop places the scope left and the controls next to it. Voice and beat invitations sit directly after the instrument. Tactile groupings borrow the clarity of physical music hardware, and a trace makes parameter changes visible immediately.

**Question-led exhibit.** Editorial blue and white, serif question, flat controls and figure-first reading. On mobile a question and visual lead to a listening action. On desktop the question and next explorations occupy a side column while the exhibit stays on the right. The treatment is suited to predicting from a signal or examining a plot as a group. It puts more reading and scrolling before the first action on a small display.

Both are original interpretations. Teenage Engineering suggests the deliberate grouping of physical controls. Ableton Learning Synths suggests placing a single conceptual change beside its audible result. Science museum exhibits suggest a question with multiple ways to engage. The instrument is the stronger default for immediate play and one-handed use. Its risk is over-emphasising musical gear cues, so name actions in ordinary language and bring the exhibit’s questions and optional depth into Laboratory. Test whether the scope encourages exploration or occupies too much of the first screen. [Mobile and desktop screenshots of both directions](README.md)

## Conventions for the next design pass

| Element | Proposed convention |
| --- | --- |
| Type | System sans for headings, labels and body in Instrument. Use 16 px body, about 1.5 line height and 65 characters maximum for explanations. Scope metadata uses local monospace. Exhibit uses Georgia for the main question and section headings. |
| Colour | Warm canvas `#f3eee4`, ink `#242722`, primary transport `#ad351e` with white text. Dark scope `#172827` with mint signal. Exhibit swaps to `#edf3f5`, `#172d40` and `#24548a`. State uses text, pressed state, focus and changes in shape or weight alongside colour. Check normal text at 4.5:1 and meaningful control boundaries at 3:1. |
| Spacing | 4 px base increments, 8–16 px within controls and 24–32 px between tasks. 16 px phone gutters, expanded on tablet and desktop. Only use side-by-side panels when both stay legible. Keep meaningful focus order consistent with visible layout. |
| Controls | Use ≥44 px targets, explicit Play and Stop, labelled sliders with current values and units, and pressed states for toggles. Native controls support arrow keys. Add a numeric input if values require precision. Keep active transport in reach on long pages, with no content hidden by sticky controls. |
| Audio and recording | Never autoplay on route entry or permission grant. Start quietly, cap gains even when voices are summed, use short ramps and stop on hidden page or departure. Record only after permission and user action, visibly show timing, release tracks on stop/cancel and offer preset fallback. Keep recordings in memory and export only on request. |
| Undo and comparison | Reset restores a reproducible preset, including transport stopped. Keep original material available for labelled Original/Changed audition; avoid replacing it when adjusting parameters. Design undo for multi-step edits during #24–#26. Explain what reset, delete and export affect. |
| Visualisation | Name signal and units. Show a stable window and consistent scale for comparisons. Waveform maps amplitude over time, spectrum maps amplitude over frequency, and step grid maps steps to named parts. Align compared traces in time, distinguish original and changed with labels and line styles, and describe the meaningful result in text. Use a focusable control for range selection. Keep animation tied to playback, and provide a static or reduced-motion option. |

## Learning and representative journeys

The common loop is an invitation. Let people stop after a funny sound or open the next explanation at any point. Ask for a prediction aloud or mentally, with no required answer entry. At depth one describe what changed in everyday language. Science connects the effect to a mechanism. Maths labels variables and units and includes a worked example. Engineering shows the signal path, limits, approximation or measurement trade-off. A creative prompt suggests transfer to another sound.

| Journey | Play → Predict → Change | Observe → Understand → Apply |
| --- | --- | --- |
| Record and remix a voice | Replay a preset immediately. Tap Record, speak a short word and stop. Hear Original. Guess what Chipmunk does, then choose it. Permission denied or skipped returns to the same demo path. | Hear pitch rise and duration shorten. Compare a longer word on the same scale. Reveal how faster sample reads change pitch and time together. Use the voice as kit material or export locally. Reset edits should retain the source in the future flow. |
| Build a beat | Start a supplied pattern. Guess what happens if the next Snap is removed, then toggle that step. | See the playhead cross the gap and hear it at the same tempo. Show four steps per beat and 15/BPM seconds per step. Add one offbeat or try the pattern in another arrangement. |
| Explore an oscillator | Explicitly play a 220 Hz sine. Predict which waveform sounds brighter. Choose Square with pitch held fixed. | Hear the buzz and see the sharp transitions. Open the explanation to connect odd harmonics and aliasing. Test 440 Hz in the same time window, then build a square approximation in the existing additive lab. |
| Translate a filter into a circuit (future) | Hear a broadband source through a digital low-pass. Predict what doubling capacitance in an ideal RC model will do. Change C while keeping R fixed. | Compare response and sound at matched level. Derive f₍c₎ = 1/(2πRC), then predict a low-voltage measurement and compare it with the model. Discuss loading and component tolerance using a protected measurement interface. Treat the digital filter as an audible analogue, and document differences in response and sampling. No direct unconditioned output into computer or phone inputs. |

Review with a first-time child and a curious adult on the same starting screen. Time the first intentional audible change and ask each to describe one cause-and-effect discovery. Observe whether they can find Stop and recover their baseline without prompting. Also check keyboard use, controls at zoom, and whether optional depth gives the adult enough information to make a new prediction. These are review criteria, with no progress tracking in the application.
