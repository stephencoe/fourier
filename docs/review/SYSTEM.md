# Fourier design system

The review prototype combines Wave Press’s keys and Wave Sheet’s scientific figure. Experimental uses a coral panel and a warm ivory reading surface. A stepped key edge, exposed rule lines, direct labels and a strong instrument name define the shared construction.

## Semantic tokens

[The shared stylesheet](../../public/design.css) defines palette values separately from their roles. Use semantic tokens in components.

| Role | Coral identity |
| --- | --- |
| `--page`, `--text` | Warm ivory, near-black |
| `--panel`, `--panel-text` | Coral, near-black |
| `--key`, `--key-active` | Ivory, muted sage |
| `--key-active-text` | Near-black |
| `--primary`, `--primary-text` | Near-black, ivory |
| `--scope`, `--signal` | Near-black, ivory |
| `--edge`, `--focus` | Near-black, deep green |
| `--accent` | Darkened coral for small editorial text |

Use high contrast role pairs. Near-black ink on coral is about 6.4:1, near-black on sage is about 5.9:1, and mint on the recessed scope is about 12.7:1. Use darkened coral against ivory for small text. Grid lines are secondary guides, with labelled plot boundaries and text readouts for the values. Validate normal text at 4.5:1 and focus and essential boundaries at 3:1.

## Reusable components

- **Nameplate and typography.** Heavy system sans for the instrument name, compact monospace for pitch, tempo, units and labelled scales. Georgia for scientific explanations. Use a 4 px spacing increment, tighter group spacing within a panel and an editorial break below it.
- **Transport.** Triangle for Play, square for Stop. Include the text labels. Play starts on an explicit action at bounded gain. Stop fades the sound. Reset restores the documented starting values and leaves playback stopped. Indicate active playback with both status text and a lamp.
- **Keys and steps.** Use native radios for one selected sound or track and pressed buttons where steps toggle independently. The selected key changes colour and edge treatment. Keep targets at least 44 px high with accessible names, native keyboard semantics and visible focus.
- **Control and display.** Keep Play, the main range and the trace adjacent. Let the controls stack ahead of the trace at narrow widths. Both instruments show real signal samples. Label the time window and identify the plotted source. The oscillator reads one period in milliseconds. The drum machine plots the complete mixed bar and uses the audio clock for the playback cursor. Suppress the moving cursor and key motion under reduced motion.
- **Editorial section.** Offer one experiment to try in ordinary language. Keep Science, Maths and Engineering available as native disclosures independent of playback.

Review on desktop and a physical phone. Watch whether someone can reach Play, make one change and read its result. Ask whether the reading surface gives them a reason to try a second change.
