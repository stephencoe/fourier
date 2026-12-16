import { wav, type Settings } from "./grains.js";

export interface SoundAsset {
  readonly id: string;
  readonly name: string;
  readonly rate: number;
  readonly channels: 1;
  readonly duration: number;
  readonly provenance: "microphone" | "file" | "library" | "synthesis" | "experiment";
  readonly originId: string;
  readonly history: readonly string[];
  readonly data: Float32Array;
}

export function soundAsset(
  name: string, data: Float32Array, rate: number, provenance: SoundAsset["provenance"],
  parent?: SoundAsset, operation?: string,
): SoundAsset {
  if (!Number.isFinite(rate) || rate < 8000 || rate > 48000 ||
      !data.length || data.length > rate * 30) throw new RangeError("Sound exceeds workspace limits.");
  const identity = crypto.randomUUID();
  return {
    id: identity, name: name.slice(0, 512) || "Sound", rate, channels: 1, duration: data.length / rate,
    provenance, originId: parent?.originId ?? identity,
    history: operation ? [...(parent?.history ?? []).slice(-15), operation] : [],
    data,
  };
}

// One handoff plus its original, with an explicit destination. Same-tab memory only.
type GrainSelection = { from: number; to: number; settings: Settings };
let slot: { sound: SoundAsset; original: SoundAsset; target: string; grains?: GrainSelection } | undefined;
export function handoff(sound: SoundAsset, target: "Factory" | "Microscope" | "Granular", origin = sound, grains?: GrainSelection) {
  const original = slot?.original.id === sound.originId ? slot.original : origin;
  slot = { sound, original, target, ...(grains && { grains }) };
  location.hash = target;
}
export function workspace() { return slot; }
export function forgetSound() { slot = undefined; }
export function exportSound(sound: SoundAsset) {
  const url = URL.createObjectURL(new Blob([wav(sound.data, sound.rate)], { type: "audio/wav" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = sound.name + ".wav";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
