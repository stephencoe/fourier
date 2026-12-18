# Instruments and Rack · design review

The comparison uses `78e721f` (main after #137) as the baseline. Both builds use the same local “Desk kit” fixture with four named sounds saved through the existing library API. The baseline uses its fixed coral finish in both colour-scheme runs. The updated Instruments and Rack use the operating system’s colour-scheme preference.

Each pair is **before → after**. Portrait is 390 × 844, landscape is 844 × 390, and desktop is 1440 × 1000. “Pattern grid” captures scroll to the editor so the short landscape viewport shows the interactive controls.

| View | Light portrait | Dark portrait | Light landscape | Dark landscape | Light desktop | Dark desktop |
| --- | --- | --- | --- | --- | --- | --- |
| Saved library | [Before](before/light/library-portrait.png) · [After](after/light/library-portrait.png) | [Before](before/dark/library-portrait.png) · [After](after/dark/library-portrait.png) | [Before](before/light/library-landscape.png) · [After](after/light/library-landscape.png) | [Before](before/dark/library-landscape.png) · [After](after/dark/library-landscape.png) | [Before](before/light/library-desktop.png) · [After](after/light/library-desktop.png) | [Before](before/dark/library-desktop.png) · [After](after/dark/library-desktop.png) |
| Factory | [After](after/light/factory-portrait.png) | [After](after/dark/factory-portrait.png) | [After](after/light/factory-landscape.png) | [After](after/dark/factory-landscape.png) | [After](after/light/factory-desktop.png) | [After](after/dark/factory-desktop.png) |
| Selected kit | [Before](before/light/desk-kit-portrait.png) · [After](after/light/desk-kit-portrait.png) | [Before](before/dark/desk-kit-portrait.png) · [After](after/dark/desk-kit-portrait.png) | [Before](before/light/desk-kit-landscape.png) · [After](after/light/desk-kit-landscape.png) | [Before](before/dark/desk-kit-landscape.png) · [After](after/dark/desk-kit-landscape.png) | [Before](before/light/desk-kit-desktop.png) · [After](after/light/desk-kit-desktop.png) | [Before](before/dark/desk-kit-desktop.png) · [After](after/dark/desk-kit-desktop.png) |
| Rack overview | [Before](before/light/rack-portrait.png) · [After](after/light/rack-portrait.png) | [Before](before/dark/rack-portrait.png) · [After](after/dark/rack-portrait.png) | [Before](before/light/rack-landscape.png) · [After](after/light/rack-landscape.png) | [Before](before/dark/rack-landscape.png) · [After](after/dark/rack-landscape.png) | [Before](before/light/rack-desktop.png) · [After](after/light/rack-desktop.png) | [Before](before/dark/rack-desktop.png) · [After](after/dark/rack-desktop.png) |
| Rack pattern grid | [Before](before/light/rack-editor-portrait.png) · [After](after/light/rack-editor-portrait.png) | [Before](before/dark/rack-editor-portrait.png) · [After](after/dark/rack-editor-portrait.png) | [Before](before/light/rack-editor-landscape.png) · [After](after/light/rack-editor-landscape.png) | [Before](before/dark/rack-editor-landscape.png) · [After](after/dark/rack-editor-landscape.png) | [Before](before/light/rack-editor-desktop.png) · [After](after/light/rack-editor-desktop.png) | [Before](before/dark/rack-editor-desktop.png) · [After](after/dark/rack-editor-desktop.png) |

[Mix on a dark phone screen, with Reset and Remove in the track header](after/dark/rack-mix-portrait.png)

## Review paths

- In Instruments, switch between My instruments and Factory, search by name or type, audition a card or open its workspace. In a recorded kit, switch to Edit, rename a pad, inspect it and return. Make a beat and check the same sound name in the Rack pattern row.
- Select Acid, Kick and a drum kit in Rack. The editors are a piano roll, a single trigger row and a named grid. Scroll the grid in both directions. Beat numbers stay at the top and pitch or pad labels stay at the leading edge. Use arrow keys to move between cells and Enter or Space to toggle.
- In Rack, try Pattern, Sound, Effects and Mix. Use the reset arrow and bin in the track header to restore or remove the selected track. Cancel either confirmation to keep the current track. Audition Sound separately from the arrangement. Open the Acid instrument and return to the same track and view. Change the octave before leaving and check it on return. Play and stop to check the editor cursor and arrangement position.
- In Explore, open Laboratory and Rebuild. Existing links such as `#Reconstructions`, `#InstrumentAcid`, and `#InstrumentBuilder/new` continue to work.

## Verification

- `npm test` passed all 40 repository test files, including native patch and Rack arrangement round trips, recording lifecycle tests and theme scoping.
- Headless Chromium exercised the six viewport/theme combinations. It checked the library and Rack document width, the visible track workspace, pinned row and beat labels, keyboard navigation and step toggling, and scheduled playback and stop.
- Chromium reopened the saved kit, exercised microphone denial with a simulated device, and followed a renamed pad through Microscope and back into Rack. It also checked the selected track, view and octave after a Rack-to-Acid round trip.
- The lowest contrast across the main text, muted text and accent roles on the four work surfaces was 5.12:1 in light mode and 6.42:1 in dark mode. Text on coral was 8.33:1 in both.

## Limits

Rack keeps the existing one-note-per-step contract for pitched and recorded sampler lanes. The synthetic drum kit retains its existing drum masks, which can trigger multiple drums in a step. Zoom respects the available width and touch targets, so narrow portrait views still scroll horizontally. Score-clock tracks retain their score editor and existing score timing. Recorded sound previews reflect PCM; factory synth cards use type icons and explicit audition.

The reference workspaces use the shared visual treatment. Native instrument editors retain their instrument-specific control structure. Native editor layout is tracked in [#139](https://github.com/stephencoe/fourier/issues/139). Wider Laboratory adoption depends on owner review and is tracked in [#140](https://github.com/stephencoe/fourier/issues/140). #83 covers physical Android and iOS checks and reference listening.
