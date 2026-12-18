# Review the Fourier instrument system

[Instruments and Rack reference surfaces for #138](instrument-surfaces/README.md)

Run `npm ci` and `npm run dev` with Node 22+ and Python 3. Open `http://localhost:3000/review.html`. Use **Oscillator** and **Drum machine** to switch instruments.

On a phone on the same Wi-Fi network, open `http://<computer-ip>:3000/review.html` with the computer’s LAN address. You can also serve `dist/` on a static HTTPS preview.

## Try the instruments

1. Start with device volume low. Play the oscillator and select Square. Double the pitch and compare the period and trace.
2. Open Drum machine and play the demo. Select Snap and remove step 5, then compare the sound and bar waveform. Change tempo, Stop, then Reset. The kit, bar renderer and quiet player come from the existing experiments.
3. Open the listening notes, then Science, Maths or Engineering. Use Tab to reach controls, arrow keys for waveform, track and range, and Space for a sequencer step.

## Screenshots

| Instrument and finish | Phone · 390 × 844 viewport | Desktop · 1440 × 1100 |
| --- | --- | --- |
| Oscillator · Experimental | [Phone](oscillator-light-phone.png) | [Desktop](oscillator-light-desktop.png) |
| Drum machine · Experimental | [Phone](drums-light-phone.png) | [Desktop](drums-light-desktop.png) |

[Design tokens and component conventions](SYSTEM.md)


## Verification

`npm test` passed. Headless Chromium exercised both instruments at 320, 390, 768 and 1440 px. Checks covered horizontal overflow, named keyboard controls, contrast of the intended text pairs, playback, step editing, reset, disclosure. The screenshots cover the full page. Physical handset audio and assistive-technology testing remain review tasks.
