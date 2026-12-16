# Lab notebook

A sample is a pressure proxy at t = n / sampleRate. Plotting these values before playback separates synthesis from device volume and resampling. Browser hardware can change what we hear. How could we compare two devices objectively?

## 001
A harmonic is a sine at k times the fundamental. L1 normalization bounds the peak by the triangle inequality but changes perceived loudness. Integer Hz closes the two-second loop. Compare a band-limited saw against the naive ramp in a future experiment.

## 002
For the chirp sin(2π(110t + 330t²)), differentiating phase gives 110 + 660t Hz. Frame peaks represent the middle of the window. At 48 kHz, 4096 samples span 85.3 ms. Finer bin spacing costs timing precision. Short selections mostly show padding. The map subsamples long recordings and can miss transients.

Files stay local. Metadata and size checks precede decoding. The browser still allocates full decoded channels before the final sample guard, so misleading metadata can cause transient memory spikes. Mono averaging can cancel opposite phases. Could a mid/side display reveal this?
