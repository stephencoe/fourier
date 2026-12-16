import { acidPatch, parseAcidPattern, sixteenth, type AcidPatch } from "./acid.js";
import { createRack, rackSettings, type RackSettings } from "./rack.js";

export interface Reconstruction {
  version: 1;
  title: string;
  reference: { artist: string; title: string; url: string };
  bpm: number;
  patch: AcidPatch;
  sequence: string;
  mixer: RackSettings;
  learning: readonly string[];
}

export const acidBass: Reconstruction = {
  version: 1,
  title: "Reconstruction 001 · Acid Bass",
  reference: {
    artist: "Josh Wink",
    title: "Higher State of Consciousness (Tweekin Acid Funk)",
    url: "https://open.spotify.com/track/6cJ3yBgG1VzRpf4xrKsfB8",
  },
  bpm: 138,
  patch: { ...acidPatch, cutoff: 370, resonance: 15, depth: 3200, drive: 3.7 },
  sequence: "41! 41~ 53 . 44 41 . 48!~ 51 41 . 44! 39 41~ 46 .",
  mixer: { ...rackSettings, drumsMute: true, delay: false },
  learning: [
    "Oscillator → resonant low-pass → gain envelope → soft clipper → mixer → master ceiling.",
    "Switch from saw to square to hear the upper harmonics change before filtering.",
    "Resonance emphasises frequencies near cutoff. The decay control determines how long that moving emphasis stays bright.",
    "Accents increase gain and push the filter higher with a shorter pulse. Slides carry the gate across steps and glide to the new pitch.",
    "Drive adds harmonics after filtering. Enable percussion or dotted-eighth delay in the mixer after comparing the dry voice.",
  ],
};

export const comparisons = ["Oscillator", "Resonant filter", "Envelope", "Accents & slides", "Full sound"] as const;
export function comparison(config: Reconstruction, stage: number): Reconstruction {
  const full = stage === 4;
  return {
    ...config,
    patch: {
      ...config.patch,
      filter: stage >= 1,
      depth: stage >= 2 ? config.patch.depth : 0,
      accents: stage >= 3,
      slides: stage >= 3,
      drive: full ? config.patch.drive : 1,
    },
    mixer: {
      ...config.mixer,
      saturation: full && config.mixer.saturation,
      delay: full && config.mixer.delay,
      drumsMute: !full || config.mixer.drumsMute,
    },
  };
}

export async function renderReconstruction(config: Reconstruction) {
  const rate = 24000;
  const duration = sixteenth(config.bpm);
  const start = 0.025;
  const audio = new OfflineAudioContext(1, Math.ceil((start + duration * 32 + 1.25) * rate), rate);
  const rack = createRack(audio, audio.destination, config.patch, config.mixer, start);
  const steps = parseAcidPattern(config.sequence);
  for (let index = 0; index < 32; index++)
    rack.schedule(steps, index % 16, config.patch, start + duration * index, duration);
  const buffer = await audio.startRendering();
  const data = buffer.getChannelData(0);
  // End the finite listening excerpt quietly, including any delay tail.
  for (let i = 0; i < 240; i++) data[data.length - 1 - i] *= i / 240;
  return { data, rate };
}
