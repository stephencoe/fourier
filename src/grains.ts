export const nextSeed = (seed: number) => (Math.imul(1664525, seed) + 1013904223) >>> 0;
export interface Settings {
  duration: number;
  density: number;
  scatter: number;
  pitch: number;
  position: number;
  seed: number;
  reverse: boolean;
  freeze: boolean;
  triangle: boolean;
}
export function grains(x: Float32Array, rate: number, p: Settings) {
  const output = new Float32Array(rate * 3);
  const size = Math.round((rate * p.duration) / 1000);
  const step = 2 ** (p.pitch / 12) * (p.reverse ? -1 : 1);
  const starts: number[] = [];
  let seed = p.seed;
  const window = Float32Array.from({ length: size }, (_, i) => {
    const t = i / (size - 1);
    return p.triangle
      ? 1 - Math.abs(2 * t - 1)
      : 0.5 - 0.5 * Math.cos(2 * Math.PI * t);
  });
  for (let k = 0; k < 3 * p.density; k++) {
    const offset = Math.round((k * rate) / p.density);
    seed = nextSeed(seed);
    const jitter = (((2 * seed) / 2 ** 32 - 1) * p.scatter) / 100;
    const scan = p.freeze ? 0 : offset / output.length;
    const start = ((1 + p.position / 100 + scan + jitter) % 1) * x.length;
    starts.push(start);
    for (let i = 0; i < size && offset + i < output.length; i++) {
      const pos = (((start + i * step) % x.length) + x.length) % x.length;
      const left = Math.floor(pos),
        fraction = pos - left;
      const sample =
        x[left] * (1 - fraction) + x[(left + 1) % x.length] * fraction;
      output[offset + i] += sample * window[i];
    }
  }
  let peak = 1;
  for (const y of output) peak = Math.max(peak, Math.abs(y));
  for (let i = 0; i < output.length; i++) {
    const edge = Math.min(1, (output.length - 1 - i) / (0.01 * rate));
    output[i] *= edge / peak;
  }
  return { output, starts, span: size * step };
}
export function wav(samples: Float32Array, rate: number) {
  const buffer = new ArrayBuffer(44 + 2 * samples.length);
  const view = new DataView(buffer);
  function tag(offset: number, text: string) {
    for (let i = 0; i < text.length; i++)
      view.setUint8(offset + i, text.charCodeAt(i));
  }
  tag(0, "RIFF");
  view.setUint32(4, buffer.byteLength - 8, true);
  tag(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, "data");
  view.setUint32(40, 2 * samples.length, true);
  samples.forEach((s, i) =>
    view.setInt16(44 + 2 * i, Math.round(32767 * 0.12 * s), true),
  );
  return buffer;
}
