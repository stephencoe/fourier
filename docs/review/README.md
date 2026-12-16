# Compare the three Fourier instruments

With Node 22+ and Python 3, run `npm ci` and `npm run dev`. Open `http://localhost:3000/review.html` and use the concept links to switch. Direct routes are `/review.html` for **Field Scope**, `/review.html?view=press` for **Wave Press**, and `/review.html?view=sheet` for **Wave Sheet**.

On a phone connected to the same Wi-Fi network, open `http://<computer-ip>:3000/review.html` using your computer's LAN address. You can also serve `dist/` on a static HTTPS preview. The oscillator works without microphone access. If you follow the recording link under **More experiments**, use HTTPS on a phone.

## One experiment, three ways to play it

1. Start with your device volume low. Find **Play**. Leave pitch at 220 Hz and switch from Sine to Square. Use the printed waveform keys and listen for the buzz.
2. Move pitch to about 440 Hz. Watch the waveform fit about twice as many cycles in the same 18 ms. On desktop drag Field Scope's dial up and down as well. In Wave Sheet, compare the dashed one-period guide and the period readout.
3. Find **Stop**, then **Reset**. Use the keyboard to test visible focus, arrow keys on pitch and waveform selection. Expand **Why does a square wave buzz?** when you want more depth.
4. Repeat on a phone. Look for the instrument you would reach for first and which one helps you explain what changed. Time the first audible action and first discovery if you're evaluating the learning goals.

The review switch starts a fresh session for each concept. The starting settings, output path and signal generation are identical. [Art direction and trade-offs](DESIGN.md#instrument-studies)

## Screenshots

| Instrument | Phone · 390 × 844 | Desktop · 1440 × 1000 |
| --- | --- | --- |
| Field Scope | [![Field Scope phone](field-scope-phone.png)](field-scope-phone.png) | [![Field Scope desktop](field-scope-desktop.png)](field-scope-desktop.png) |
| Wave Press | [![Wave Press phone](wave-press-phone.png)](wave-press-phone.png) | [![Wave Press desktop](wave-press-desktop.png)](wave-press-desktop.png) |
| Wave Sheet | [![Wave Sheet phone](wave-sheet-phone.png)](wave-sheet-phone.png) | [![Wave Sheet desktop](wave-sheet-desktop.png)](wave-sheet-desktop.png) |

## Verification

`npm test` covers the existing DSP, recording lifecycle and Pages build. Headless Chromium exercised all three concepts at 320 × 740, 390 × 844, 768 × 1024 and 1440 × 1000. The check covered explicit playback, shape changes, keyboard pitch adjustment, stop, reset, disclosure, overflow and desktop dial drag. It also opened all six existing experiment routes and exercised the Sound Factory beat and simulated microphone. Physical phone audio, Safari behaviour and the learning timing goals are for human review.
