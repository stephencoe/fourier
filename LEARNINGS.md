# Lab notebook

A sample is a pressure proxy at t = n / sampleRate. Plotting these values before playback separates synthesis from device volume and resampling. Browser hardware can change what we hear. How could we compare two devices objectively?

## 001
A harmonic is a sine at k times the fundamental. L1 normalization bounds the peak by the triangle inequality but changes perceived loudness. Integer Hz closes the two-second loop. Compare a band-limited saw against the naive ramp in a future experiment.

## 002
For the chirp sin(2π(110t + 330t²)), differentiating phase gives 110 + 660t Hz. Frame peaks represent the middle of the window. At 48 kHz, 4096 samples span 85.3 ms. Finer bin spacing costs timing precision. Short selections mostly show padding. The map subsamples long recordings and can miss transients.

Files stay local. Metadata and size checks precede decoding. The browser still allocates full decoded channels before the final sample guard, so misleading metadata can cause transient memory spikes. Mono averaging can cancel opposite phases. Could a mid/side display reveal this?

## 003
Grains decouple hop time from read speed. For a periodic Hann, w(t) + w(t + ½) = 1. Here we use symmetric endpoints and arbitrary read positions, so exact reconstruction is not expected. Linear interpolation is cheap but does not suppress pitch-up aliasing. Dense textures can cancel or reinforce. Freeze locks the scan, not the random offsets. The render restarts on edits and tapers its final 10 ms. Compare cubic interpolation and low-pass filtering in a future experiment.

## 004 · The Sound Factory

A single clap can have long quiet margins. Gate at 12% of its peak, split the active interval into quarters and begin each hit 3 ms before a local peak. Reverse after shaping so a short transient survives. A one-pole low-pass follows y += (1 − exp(−2πf / rate)) × (x − y). Subtract y for a high-pass. Peak scaling can emphasize room noise. Try comparing onset detection with peak slicing in a future experiment.

One bar lasts 240 / BPM seconds. Round each onset from the bar origin to avoid accumulating timing error. Wrap tails into the first beat and reuse the bar for playback and WAV export. Edits restart the bar. Audio runs on the Web Audio clock while the playhead updates only on step changes. The optional waveform plots stay idle when collapsed.

Headless Chromium with touch emulation at 320 and 390 px showed no horizontal overflow and about 17 ms between frames at the 95th percentile over 30 frames during playback. This short desktop simulation cannot predict phone thermal throttling or Safari codec support. Test real devices next.

Recording stops after six seconds or on leaving the page. A pending browser permission prompt can outlive Cancel, so discard late grants and stop their tracks. The browser controls whether it remembers permission. No persistent stream is required.

## 005 · Anatomy of a song

At 120 BPM, eight four-beat bars take 16 seconds. The same D Dorian palette (D E F G A B C) connects the parts. Compare the break with the finale. Removing kick and bass changes the apparent weight of the same high textures.

The kick has instantaneous frequency f(t) = 48 + 112 exp(−t/0.032) Hz. Integrating frequency gives phase 2π[48t + 112 × 0.032(1 − exp(−t/0.032))]. Simply multiplying f(t) by t would add an unwanted t f′(t) term to the pitch.

The seven mono tracks at 24 kHz occupy about 10.3 MiB before mixing. Pre-rendering keeps onset timing independent of browser animation. Playback edits rebuild the mix and resume near the same musical position with a short fade. The plots sample the part before mute and solo, once per sixteenth, so they may miss short transients. A 2048-point Hann FFT spans 85 ms. Its 11.7 Hz bins cannot distinguish the string detuning. Try comparing longer windows in a future experiment.

Humanise uses deterministic sine and cosine offsets for timing and velocity. Try listening for changes in kick and bass alignment. A future comparison could separate shared groove timing from independent player variation.
