# Contextual sound picker · mobile review

The picker opens over the selected pad and confirms the destination in its title. Each result has a separate preview toggle and Add or Replace action. Tap the sound name or waveform to rename or trim it before adding. Record and Import use the same review screen.

| State | Light · 390 × 844 | Dark · 390 × 844 |
| --- | --- | --- |
| Empty pad and Pads / Keys selector | [Light](light/empty-pad-portrait.png) | [Dark](dark/empty-pad-portrait.png) |
| Sound picker | [Light](light/picker-portrait.png) | [Dark](dark/picker-portrait.png) |
| Preview playing | [Light](light/preview-portrait.png) | [Dark](dark/preview-portrait.png) |
| Populated pad | [Light](light/populated-pad-portrait.png) | [Dark](dark/populated-pad-portrait.png) |

[Recorded take under review](dark/recording-review-portrait.png) · [Mobile landscape at 844 × 390](dark/picker-landscape.png) · [Desktop dialog at 1440 × 1000](dark/picker-desktop.png)

## Implementation decisions

- The picker accepts a destination label, optional contextual sounds, and a callback for the chosen asset and frame range. It combines the existing local sound library, recent sounds, factory sounds and any sounds supplied by the caller. Closing cancels recording and pending imports. Playback uses the shared short-fade player.
- Pads and Keys select the audition surface. The optional patch preference `performanceView` falls back to the existing builder setting. Existing sampler voices, zones and Rack pattern selection continue to read their existing fields. The selector leaves those fields alone.
- Imported clips use a cleaned filename as their starting display name. The original filename is stored in source history. The builder keeps full PCM and applies trims as zone frame bounds. A sound’s source ID determines its colour in the list and on the pad.

## Verification

The baseline check on `0f2584b` confirmed that preview left the assignment unchanged but moved the builder into inline Record mode and blocked browsing until the take was discarded or assigned.

Chromium checked browsing, searching, preview switches and dismissal, assignment and immediate pad playback in both finishes. It also checked focus and background scroll restoration, replacement cancellation, microphone denial, track release on cancelling and finishing a simulated recording, trimming, imported-name provenance, saving the performance preference and retaining the Rack pad grid. `npm test` covers the patch round trip and compatibility with the earlier performance default.

Recording and decoding retain the existing limits of six seconds per microphone take and up to 8 MiB / 30 seconds for imported audio. Headless checks use a simulated microphone. Real mobile microphone permissions, on-screen keyboards and touch ergonomics remain in [#83](https://github.com/stephencoe/fourier/issues/83).
