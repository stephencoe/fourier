# Fourier

A personal sound laboratory. Start with a preset, predict what one control will do, listen at low volume and compare the plots. Everything runs locally.

Use Node 22+ and Python 3. Run `npm ci`, then `npm test` to compile and test or `npm run dev` to build and serve on port 3000. Restart after edits. Serve dist over HTTP. Relative URLs support the /fourier/ project path.

Choose GitHub Actions under Settings → Pages. Pull requests run tests. Pushes to main deploy dist. No backend or API keys.
### 001 · Oscillators
Choose Additive at 220 Hz and raise the even harmonics.
### 002 · Microscope
Move Start through Rising chirp to watch the FFT peak climb.
### 003 · Granular
Choose Frozen chirp, scrub through the selection and save the three-second mono WAV.
