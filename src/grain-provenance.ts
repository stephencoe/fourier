import type { Settings } from "./grains.js";
import { soundAsset, type SoundAsset } from "./workspace.js";

export function grainSound(output: Float32Array, source: SoundAsset, from: number, to: number, settings: Settings, seconds = false) {
  return soundAsset("Granular texture", output, source.rate, "experiment", source,
    `Grains: ${from}–${to}${seconds ? " s" : "‰"}; ${JSON.stringify(settings)}`);
}

export function grainSettingsForSource(sound: SoundAsset, original: SoundAsset) {
  if (sound.originId !== original.id || sound.history.length !== original.history.length + 1) return undefined;
  const match = /^Grains: ([\d.]+)–([\d.]+)(‰| s); (\{.*\})$/.exec(sound.history.at(-1) ?? "");
  if (!match) return undefined;
  const from = Number(match[1]), to = Number(match[2]);
  const seconds = match[3] === " s";
  if (!(from >= 0 && from < to && to <= (seconds ? original.duration : 1000))) return undefined;
  try {
    const settings: Settings = JSON.parse(match[4]);
    const limits = {
      duration: [10, 300], density: [1, 60], position: [0, 99], scatter: [0, 50],
      pitch: [-24, 24], seed: [1, 999],
    } as const;
    for (const key of Object.keys(limits) as (keyof typeof limits)[]) {
      const [min, max] = limits[key];
      if (!Number.isInteger(settings[key]) || settings[key] < min || settings[key] > max) return undefined;
    }
    for (const key of ["reverse", "freeze", "triangle"] as const)
      if (typeof settings[key] !== "boolean") return undefined;
    return { from, to, settings, ...(seconds && { seconds }) };
  } catch { return undefined; }
}
