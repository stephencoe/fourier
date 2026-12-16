export const sampleFilters = ["lowpass", "highpass", "bandpass"] as const;
export interface SampleShape { attack: number; decay: number; sustain: number; release: number; cutoff: number; resonance: number; mode: number }
export const defaultSampleShape: SampleShape = {
  attack: .008, decay: .12, sustain: 1, release: .03, cutoff: 20000, resonance: 0, mode: 0,
};
export const sampleShapeControls = [
  ["attack", "Attack · seconds", .008, 2, .001], ["decay", "Decay · seconds", .008, 2, .001],
  ["sustain", "Sustain · level", 0, 1, .01], ["release", "Release · seconds", .008, 2, .001],
  ["cutoff", "Cutoff · Hz", 90, 20000, 1], ["resonance", "Resonance", 0, 14, .1],
] as const;

export function readSampleShape(value: unknown): SampleShape {
  if (!value || typeof value !== "object") throw Error("Invalid sample shape.");
  const source = value as SampleShape;
  const result = { ...defaultSampleShape };
  for (const [key, , min, max] of sampleShapeControls) {
    if (!Number.isFinite(source[key]) || source[key] < min || source[key] > max) throw Error("Invalid sample shape.");
    result[key] = source[key];
  }
  if (!Number.isInteger(source.mode) || !sampleFilters[source.mode]) throw Error("Invalid sample filter.");
  return { ...result, mode: source.mode };
}

export function sampleEnvelope(param: AudioParam, shape: SampleShape, time: number, gate: number, level = 1) {
  const attack = Math.min(shape.attack, gate);
  const decay = Math.min(shape.decay, gate - attack);
  const sustain = decay ? 1 - (1 - shape.sustain) * decay / shape.decay : 1;
  param.setValueAtTime(0, time);
  param.linearRampToValueAtTime(level * attack / shape.attack, time + attack);
  if (decay) param.linearRampToValueAtTime(level * sustain, time + attack + decay);
  param.setValueAtTime(level * (decay ? sustain : attack / shape.attack), time + gate);
  param.linearRampToValueAtTime(0, time + gate + shape.release);
}
