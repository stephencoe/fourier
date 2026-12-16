# Rack

Rack uses the same AudioContext time for both tracks. A 20 ms interval fills 75 ms of lookahead. At step one, Rack schedules the Loop Machine bar and its first acid step at the same timestamp. The remaining steps use a fixed sixteenth duration for the bar. A tempo edit takes effect at the next bar. The percussion buffer uses the existing Loop Machine renderer with a synthetic kick, clap and hat. It is cached until tempo or pattern changes.

Acid and percussion have individual smoothed gain and mute. The acid channel sends optionally to a dotted-eighth delay with 27% feedback and a 30% return. Parallel dry and saturated master branches feed an absolute signal ceiling of 0.28 and a 0.75 output gain. Stop fades the master and releases the percussion sources, voice, and feedback graph. Navigation and hidden pages also stop playback. Reset restores the preset and leaves transport stopped.

Rack settings export as versioned JSON with numeric tempo, acid patch, a sixteen-step string and mixer settings including three sixteen-character percussion rows. Apply the same settings through the instrument controls or supply the data to the player. The UI exports settings and has no file import. Generated audio continues to use the single-slot local sound workspace contract.

This implements the percussion and delay needed by #46 using the Loop Machine grid and native Web Audio. #16 retains its instrument synthesis and swing work, #18 retains its delay studies and visualisations, and #26 retains the broader workspace and handoff work.
