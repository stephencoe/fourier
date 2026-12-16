# Fourier

Play with sound, discover how it works. Start with a preset, predict what one control will do, listen at low volume and compare the plots. Everything runs locally.

Start in **Playground** to hear a preset, record a sound, build a beat or shape a tone. Open **Laboratory** to find the experiments by learning area. Fourier uses coral instrument panels, ivory reading surfaces and recessed dark displays.

See the [product vision](VISION.md), [design system](docs/review/SYSTEM.md) and [rollout checks](docs/review/ROLLOUT.md).

Use Node 22+ and Python 3. Run `npm ci`, then `npm test` to compile and test or `npm run dev` to build and serve on port 3000. Restart after edits. Serve dist over HTTP. Relative URLs support the /fourier/ project path.

Choose GitHub Actions under Settings → Pages. Pull requests run tests. Pushes to main deploy dist. No backend or API keys.
### 001 · Oscillators
Choose Additive at 220 Hz and raise the even harmonics.
### 002 · Microscope
Move Start through Rising chirp to watch the FFT peak climb.
### 003 · Granular
Choose Frozen chirp, scrub through the selection and save the three-second mono WAV.

### 004 · [The Sound Factory](https://stephencoe.github.io/fourier/#Factory)

Tap Play for a demo. Or tap Record, allow microphone access, make a sound and finish within six seconds. Try Surprise me, then save Song WAV. Delete & reset restores Plucks. Selecting another demo replaces your recording.

Use HTTPS or localhost for recording. A browser with MediaRecorder and a compatible decoder is required. If access is blocked, check site permissions or use a demo. Audio stays in memory unless downloaded. Original WAV saves the unprocessed first channel at the lab’s reduced output level.

### 005 · [Anatomy of a song](https://stephencoe.github.io/fourier/#Anatomy)

Choose **Build the song** to hear *After Hours*, an original 16-second funk-pop study. Each column is one bar. Pick Bass in the third column, play from that bar and toggle S to hear how the bass fits the drums. Pick a step, change its pitch, then compare Humanise at 0% and 100%. Reset restores the original score.

### 006 · [The Genre Machine](https://stephencoe.github.io/fourier/#Genres)

Play **Tour all five** for a four-bar theme arranged as disco, UK garage, liquid drum and bass, jazz and Detroit techno. Select a style while playing to explore its controls. Mix drum, bass and harmony sources with Crossbreed. Try Guess the groove, then compare A and B in What changed? All sounds are synthesized locally.

## Synth 01

Open **Synth 01** from Playground and hold a key. Choose a preset, compare Mixer and Filter in the signal path, or send a note to the Microscope, Granular or Sound Factory through the shared workspace. See [Synth 01 architecture](docs/SYNTH.md).

## Sound Factory

Open **Sound Factory** from Playground. Tap a Sample Pad immediately, or replace Robot banana with a local recording, WAV/MP3 file, library sound or an explicit handoff. Edit the sixteen-step Loop Machine pattern, change tempo, try Surprise Me, and export four repetitions as WAV. Open **How the pads are made** for the source and hit waveforms, pitch and envelope controls, and optional explanations.

Use **Inspect source**, **Granular source** or **Inspect loop** to pass audio between experiments. The Oscillators can send a tone to the Factory, and Granular can send its current output. The shared sound and its original stay in memory until deleted, replaced, or the page reloads. Audio is processed locally. [Sound library provenance](docs/SOUNDS.md).

## Reconstruction 001 · Acid Bass

Open Reconstructions, press Play and compare the oscillator, filtered voice, articulated sequence and processed version. Edit the pattern or patch, download the settings and a locally rendered WAV, or share the render with the Microscope. [Architecture and listening review](docs/RECONSTRUCTION.md)
