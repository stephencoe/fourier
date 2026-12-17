export interface RCValues { ohms: number; nanofarads: number }

export const rcLimits = { ohms: [100, 1_000_000], nanofarads: [.1, 10_000] } as const;
export const rcPresets = [
  { label: "10 kΩ · 10 nF", ohms: 10_000, nanofarads: 10 },
  { label: "4.7 kΩ · 4.7 nF", ohms: 4700, nanofarads: 4.7 },
  { label: "22 kΩ · 47 nF", ohms: 22_000, nanofarads: 47 },
  { label: "100 kΩ · 100 nF", ohms: 100_000, nanofarads: 100 },
] as const;

const turn = 2 * Math.PI;
export function rcTime({ ohms, nanofarads }: RCValues) {
  if (!Number.isFinite(ohms) || ohms < rcLimits.ohms[0] || ohms > rcLimits.ohms[1] ||
      !Number.isFinite(nanofarads) || nanofarads < rcLimits.nanofarads[0] || nanofarads > rcLimits.nanofarads[1])
    throw RangeError("Use 100 Ω–1 MΩ and 0.1 nF–10 µF.");
  return ohms * nanofarads * 1e-9;
}

export const rcCutoff = (values: RCValues) => 1 / (turn * rcTime(values));
export const rcCharging = (seconds: number, tau: number) => -Math.expm1(-Math.max(0, seconds) / tau);

export function idealResponse(hz: number, tau: number) {
  const ratio = turn * hz * tau;
  return { gain: 1 / Math.hypot(1, ratio), phase: -Math.atan(ratio) };
}

export const rcCoefficient = (rate: number, tau: number) => -Math.expm1(-1 / (rate * tau));

export function discreteResponse(hz: number, rate: number, alpha: number) {
  const angle = turn * hz / rate;
  const real = alpha + (1 - alpha) * 2 * Math.sin(angle / 2) ** 2;
  const imaginary = (1 - alpha) * Math.sin(angle);
  return { gain: alpha / Math.hypot(real, imaginary), phase: -Math.atan2(imaginary, real) };
}

export function filterRC(input: Float32Array, rate: number, tau: number) {
  const alpha = rcCoefficient(rate, tau);
  let previous = 0;
  return input.map(sample => {
    previous += alpha * (sample - previous);
    return previous;
  });
}

// Synth 01 and sample patches filter with Web Audio's low-pass biquad.
export function comparisonBiquad(audio: BaseAudioContext, cutoff: number) {
  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = Math.min(audio.sampleRate * .499, cutoff);
  filter.Q.value = .7;
  return filter;
}
