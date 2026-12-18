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

## Instruments and Rack reference surfaces

#138 evolves the coral identity on Instruments and Rack. The surrounding Create and Explore routes preserve the existing palette. The same instrument components use warm neutral surfaces in light mode and layered graphite in dark mode, with coral for the primary action, active controls and the playback cursor. The route applies `.instrument-page` and the workbench uses `.instrument-surface`. Reuse their semantic roles in future work after owner review.

| Role | Use |
| --- | --- |
| `--surface-page`, `--surface-panel`, `--surface-deck` | Page, workbench, recessed transport and editor |
| `--surface-control`, `--surface-line` | Raised controls and quiet dividers |
| `--surface-text`, `--surface-muted` | Instrument names, concise instructions and secondary labels |
| `--surface-accent`, `--surface-live` | Focus, playback and explicit primary actions |
| `--surface-bass`, `--surface-keys`, `--surface-kit`, `--surface-sample`, `--surface-percussion` | Instrument-family colours paired with the same icon and asset name in the library, pads and Rack |

Titles use medium-heavy system sans. Readouts such as tempo, position and beat numbers use tabular monospaced figures. Icons are simple outlined vectors that match the existing site navigation. Familiar transport actions have accessible names and tooltips. Navigation, modes and unfamiliar actions keep visible labels. Grid cells retain keyboard focus and pressed states, and coarse-pointer step controls keep a 44 px minimum.

Create starts a creative activity. Instruments finds and plays an asset. Rack assembles and edits its tracks. Explore leads to Laboratory, reconstructions and musical studies. The Create invitations and pathname-independent hash routes remain available as #106 evolves.

My instruments reads the existing patch library. Factory cards route to the original instrument editors or load their existing recorded instruments. The sample workspace separates Play, Shape and Source, while the kit builder keeps Play, Record and Edit separate to protect assigned sounds. Renaming a pad keeps its recording ID and mapping. Patch and arrangement formats stay compatible with the existing readers.

Rack uses the existing arrangement lanes as the compact overview and keeps one visible track workspace. Pattern follows the playable mapping, Sound exposes the actual voice and only supported parameter controls and workbench links, Effects contains insert and send settings, and Mix contains gain, mute and solo. Reset and Remove are icon buttons in the selected track header with accessible names and a confirmation before they discard changes. The former Patch disclosure was empty for Kick and Hi-hat because those definitions expose neither a Patch workbench nor inline parameters. They now have Sound audition with a percussion label. The editor keeps leading row labels and beat headers pinned inside the same scroll viewport. The playback cursor follows the existing scheduled steps. Rack retains the track, view and pattern bar/octave/zoom selection across route handoffs.

[Comparison images and review paths](instrument-surfaces/README.md)

### Contextual sound selection

Open the sound picker at the point of assignment. Name the destination in the dialog title, place Record and Import above the searchable results, and provide separate Preview and Add actions. The preview button uses Play and Stop with accessible names, and the same sound colour follows an asset from its result into the assigned pad. Review captured audio with optional trim and naming, then return focus to the pad. Use a bottom sheet on narrow and short touch screens and a centred dialog on desktop.

Use Pads / Keys for the performance interface selector. The choice controls how the existing instrument is played and is stored separately from its Rack sequencing mapping.

[Mobile and desktop picker captures](contextual-sound-picker/README.md)
