# Rack

Rack uses the same AudioContext time for both tracks. A 20 ms interval fills 75 ms of lookahead. At step one, Rack schedules the Loop Machine bar and its first acid step at the same timestamp. The remaining steps use a fixed sixteenth duration for the bar. A tempo edit takes effect at the next bar. The percussion buffer uses the existing Loop Machine renderer with a synthetic kick, clap and hat. It is cached until tempo or pattern changes.

Acid and percussion have individual smoothed gain and mute. The acid channel sends optionally to a dotted-eighth delay with 27% feedback and a 30% return. Parallel dry and saturated master branches feed an absolute signal ceiling of 0.28 and a 0.75 output gain. Stop fades the master and releases the percussion sources, voice, and feedback graph. Navigation and hidden pages also stop playback. Reset restores the preset and leaves transport stopped.

Rack settings export as versioned JSON with numeric tempo, acid patch, a sixteen-step string and mixer settings including three sixteen-character percussion rows. Apply the same settings through the instrument controls or supply the data to the player. The UI exports settings and has no file import. Generated audio continues to use the single-slot local sound workspace contract.

This implements the percussion and delay needed by #46 using the Loop Machine grid and native Web Audio. #16 retains its instrument synthesis and swing work, #18 retains its delay studies and visualisations, and #26 retains the broader workspace and handoff work.

## Instrument instances

The Rack route uses the version 2 session in `src/rack-session.ts`. The version 1 graph still drives the Reconstruction's timbre comparisons and finite WAV render. A version 2 Rack can save and load its complete patch, pattern and mixer settings as local JSON. Opening a Reconstruction patch seeds Rack's acid and percussion settings.

Definitions describe parameter domains and the default pattern. Every track has a numeric identity, instrument type, its own parameter values, pattern and mixer state. The session owns the shared clock and channel graph. Each live instance owns a source graph with one audio output and receives timestamped note or trigger events. The current sources require no audio inputs. Track removal fades its channel before disposing sources and connections. Reset touches only the selected track. Rack supports eight tracks including at most three eight-voice Synth 01 instances. The sample instrument selects from the built-in, bounded library. Each sample channel limits overlapping sources to 32.

## Arrangement and build-up

The arrangement loops one to four bars. Pattern text uses sixteen events per bar and a vertical bar between pattern bars. Shorter patterns repeat from the arrangement's first step, and the loop boundary restarts every lane. The clock latches tempo at each bar. The view holds scheduled steps until their audio timestamp arrives, with display precision limited by the animation frame. The highlighted lane indicates a scheduled note or trigger onset. The enabled label follows stage, gain, mute and solo.

Reconstruction 001 can open its edited acid patch in a staged arrangement. Start with kick, then bring in percussion, acid and a Synth 01 layer. The original Reconstruction comparison and WAV export use their own controls. Use the stage selector to revisit a layer, or solo a single enabled track.
