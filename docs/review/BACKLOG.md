# Backlog and dependencies

Inventory at the #23 review. Issue numbers link to GitHub and statuses are as observed. The repository has issues #1–#5 and #14–#28. #6–#13 are pull requests. Anatomy and Genres ship on main via PRs #12 and #13.

| Issue or implementation | Learning area | Dependency or next decision |
| --- | --- | --- |
| [#1](https://github.com/stephencoe/fourier/issues/1) Foundation · closed | All | Keep static TypeScript, local DSP, reproducible fixtures and visible maths. |
| [#2](https://github.com/stephencoe/fourier/issues/2) Oscillators · closed | Synthesiser, Science of sound | Reuse oscillator and spectrum for waveform and harmonics comparisons. |
| [#3](https://github.com/stephencoe/fourier/issues/3) Microscope · closed | Science of sound | Local file selection, waveform, FFT and spectrogram support later effects and handoffs. |
| [#4](https://github.com/stephencoe/fourier/issues/4) Granular · closed | Effects | Uses local selection. Grain tools inform break slicing and sample-based journeys. |
| [#5](https://github.com/stephencoe/fourier/issues/5) Sound Factory · closed | Sound Factory, Rhythm, Effects | Existing voice, kit and step grid power Playground and inform #25 and #16. |
| [PR #12](https://github.com/stephencoe/fourier/pull/12) Anatomy · shipped | Rhythm, Synthesiser | Layer isolation, synthesis helpers and arrangement vocabulary support #16. |
| [PR #13](https://github.com/stephencoe/fourier/pull/13) Genres · shipped | Rhythm, Synthesiser | Swing, detuning and comparison offer scaffolding for #17 and #19. |
| [#14](https://github.com/stephencoe/fourier/issues/14) Modulation Playground · open | Synthesiser, Effects | Start with oscillator; add local sources through #26 where appropriate. Shared modulation can support #17–#19. |
| [#15](https://github.com/stephencoe/fourier/issues/15) Dynamics · open | Effects | Needs aligned signals and level-matched comparison. Envelope examples can draw on Anatomy and #16. |
| [#16](https://github.com/stephencoe/fourier/issues/16) Drum Machine · open | Rhythm, Synthesiser | Reuse #5 grid and Anatomy synthesis. Coordinate with #24 controls and #25 beat journey. Unlock shared sequencing patterns for #17. |
| [#17](https://github.com/stephencoe/fourier/issues/17) Acid · open | Synthesiser, Rhythm | Oscillator, resonant filter, modulation and #16 grid. Clarify shared cutoff/envelope vocabulary. |
| [#18](https://github.com/stephencoe/fourier/issues/18) Dub Space · open | Effects | #5 offers an echo introduction. #14 informs moving delay. Require clear-tail semantics and impulse fixtures. |
| [#19](https://github.com/stephencoe/fourier/issues/19) Bass · open | Synthesiser | Reuse Genres detuning plus modulation and filter work from #14/#17. Plan phone speaker and mono comparisons. |
| [#20](https://github.com/stephencoe/fourier/issues/20) Amen Lab · open | Rhythm, Effects | Build on #3/#4 selection/granular and #16 sequencing. Use an original synthesized break and align slice/playhead feedback. |
| [#21](https://github.com/stephencoe/fourier/issues/21) Physical Modelling · open | Synthesiser, Electronics bridge | Delay and damping link to #18. Introduces resonance and physical model limitations ahead of #27. |
| [#22](https://github.com/stephencoe/fourier/issues/22) Spectral Surgery · open | Science of sound, Effects | Extend #3 FFT and spectrogram after validating inverse reconstruction and mobile memory. #26 could supply sources. |
| [#23](https://github.com/stephencoe/fourier/issues/23) Vision · open | All | Human design review gates rollout. |
| [#24](https://github.com/stephencoe/fourier/issues/24) Shared experience · open | All active areas | Requires #23 approval. Prove transport, responsive shell and controls in one migration first. |
| [#25](https://github.com/stephencoe/fourier/issues/25) Challenges and Sound Factory · open | Playground, Sound Factory, Rhythm | Requires #23/#24. Start within the existing factory. Coordinate with #26 when a challenge crosses experiments. |
| [#26](https://github.com/stephencoe/fourier/issues/26) Shared sound workspace · open | Science of sound, Sound Factory, Effects, Rhythm | After #23 approval. Prove one explicit handoff with source provenance, bounded memory and delete/export lifecycle. |
| [#27](https://github.com/stephencoe/fourier/issues/27) Circuit Lab · open | Electronics | After core experience; connect to #21 and add an ideal RC comparison first. Evaluate fidelity, licensing and realtime cost of simulator integration. |
| [#28](https://github.com/stephencoe/fourier/issues/28) Workshop · open | Electronics, physical builds | After #27. Verify component tolerances, low-voltage signal limits and protected instrumentation before a build guide. |

## Recommended sequencing after review

1. Approve a direction in #23, then prove #24 transport, touch and keyboard controls on one experiment. Migrate incrementally. Keep earlier URLs and repeatable examples.
2. Use #25 to validate voice and beat discovery within Sound Factory. In parallel after approval, spec #26 and validate one handoff from recording to inspection, then use that contract for cross-lab journeys.
3. Prioritise #14 and #16 for reuse, then #15/#17/#18 and the richer comparisons that depend on them. #20 and #22 should follow explicit selection and memory validation. #21 can follow a stable delay/resonance learning example and provide a bridge into electronics.
4. Defer #27 and #28 until the core loop is established. Begin with one low-pass model and one measured comparison.

Gaps for review include a simple digital filter comparison ahead of electronics, consistent level-matched A/B, undo versus destructive reset, accessible alternatives for visual-only signal information, and observed learning on real phones and tablets. Decide whether those fit #24–#27 or need new issues after review. This map prioritises the prerequisite work without changing backlog states.
