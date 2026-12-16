import { grainSound } from "./grain-provenance.js";
import { grains, type Settings } from "./grains.js";
import { library, librarySound } from "./library.js";
import { samplePatch } from "./patch-library.js";
import { instrumentState } from "./rack-instruments.js";
import { newRack, trackFromPatch } from "./rack-session.js";
import { soundAsset } from "./workspace.js";

export const journeyToneIndex = library.findIndex(sound => sound.id === "tone");
export const journeyGrains: Settings = {
  duration: 90, density: 11, position: 35, scatter: 8, pitch: 0,
  seed: 42, reverse: false, freeze: true, triangle: false,
};
export function journeyTone() {
  const sound = librarySound(journeyToneIndex);
  return soundAsset(sound.name, sound.data, sound.rate, "library", undefined, "220 Hz fundamental with 440 and 660 Hz harmonics");
}

export function journeyArrangement() {
  const original = journeyTone();
  const { output } = grains(original.data, original.rate, journeyGrains);
  const sample = grainSound(output, original, 0, 1000, journeyGrains);
  const melody = trackFromPatch(samplePatch("Firefly tone", sample, original), 1);
  melody.pattern = "57 . . . . . 60 . . . 64 . . . . . | 57 . . . . . 62 . . . 64 . . . 67 .";
  melody.gain = 0.27;
  melody.parameters.cutoff = 2200;
  melody.automation.cutoff = { mode: "linear", points: [{ beat: 1, value: 1400 }, { beat: 7, value: 4100 }] };
  melody.send = 0.21;
  const kick = instrumentState("kick", 2);
  kick.pattern = "1000001010000010";
  kick.gain = 0.38;
  const hat = instrumentState("hat", 3);
  hat.pattern = "0010001000100110";
  hat.gain = 0.18;
  const bass = instrumentState("synth", 4);
  bass.pattern = "33 . . . . . . . 36 . . . . . . . | 38 . . . . . . . 31 . . . . . . .";
  bass.parameters.cutoff = 720;
  bass.gain = 0.38;
  return { ...newRack(), bpm: 112, bars: 2, tracks: [melody, kick, hat, bass] };
}
