# Built-in sound library

The library renders ten original mono sounds locally at 24 kHz. All are released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). No field recordings, speech recordings, third-party samples or services are used. Robot banana is a formant-based voice approximation. Clap, spoon on glass, rubber band, bird call, water droplet and fan hum are synthetic approximations of their namesakes.

Use the Playground selector to compare transients, sustained harmonics, sweeps, resonances, modulation and broadband noise. The sound descriptions suggest something specific to listen for.

## User instrument library

The sample instrument definition describes playback. A version 1 sample patch owns its name, root note, sample and original with workspace provenance. Rack instance values belong to the arrangement. The library uses IndexedDB structured cloning for PCM, with a 24-patch and 32 MiB PCM budget checked inside the write transaction. The same version can travel as JSON with both assets. Browser storage can be cleared or evicted. Only Save locally and Duplicate and save write to the library.
