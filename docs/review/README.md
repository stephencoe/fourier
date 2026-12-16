# Evaluate the Fourier design prototype

Run `npm ci` and `npm run dev` with Node 22+ and Python 3. Open `http://localhost:3000/review.html` on your computer. The **Instrument** and **Exhibit** links switch directions. You can also open `/review.html?view=exhibit` directly. The production site links to the prototype from its existing home when this branch is served.

For a phone on the same Wi-Fi network, use your computer's LAN IP in `http://<computer-ip>:3000/review.html`. The dev server listens on all interfaces. Alternatively, serve the built `dist/` directory on a static HTTPS preview you control and open `review.html` under that preview's base path. Use HTTPS on a phone for microphone permission. Plain LAN HTTP can exercise the tone and beat demos without a microphone. On a computer, localhost also allows recording.

## Try this on both layouts

1. Start with device volume low. Find **Play tone** without scrolling where possible. Play the sine, predict what a square will sound like, choose **Square**, then move pitch up and watch the waveform. Try Stop and Reset.
2. Open **Why does the sound change?** and choose how far to read. Explain one change you could hear or see.
3. Follow **Remix a voice**. In Sound Factory use Record and Finish recording, audition Original, then choose a drum and a voice effect. Use Plucks if you skip microphone access. Follow **Build a beat** from the review page, start playback, change a step and stop.
4. Use **Laboratory** to find a familiar experiment by concept. Repeat at a narrow width and on desktop. With a keyboard, check focus, pitch arrows and disclosure. Time the first audible interaction and the first observation you can explain.

Both voice and beat links enter the current Sound Factory. Returning to the review page starts a new oscillator session. Use the test to compare layout and the existing entry points. The future cross-experiment journeys are described in the [design framework](DESIGN.md).

## Screenshots

| Direction | Phone · 390 × 844 | Desktop · 1440 × 1000 |
| --- | --- | --- |
| Instrument | [![Instrument phone](instrument-phone.png)](instrument-phone.png) | [![Instrument desktop](instrument-desktop.png)](instrument-desktop.png) |
| Exhibit | [![Exhibit phone](exhibit-phone.png)](exhibit-phone.png) | [![Exhibit desktop](exhibit-desktop.png)](exhibit-desktop.png) |

## Verification

`npm test` passes 19 tests. Headless Chromium exercised both directions at 320 × 740, 390 × 844, 768 × 1024 and 1440 × 1000. Checks covered horizontal overflow, play/stop, waveform changes, pitch arrows, reset and the explanation disclosure. The Sound Factory smoke test used Chromium's simulated microphone. Real handset audio, microphone permissions, Safari behaviour and the timing goals still need human review.
