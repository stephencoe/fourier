import { rate, synth, frequency } from "./score.js";
export const names = [
  "Disco",
  "UK garage",
  "Liquid D&B",
  "Jazz",
  "Detroit techno",
];
export const lessons = [
  "Four kicks anchor the bar. Listen for the bass jumping an octave on the offbeat. Doubling frequency preserves the note name.",
  "The missing kicks leave room for the sub. Delay alternate sixteenths to make the hats shuffle without changing the length of a beat.",
  "Quiet ghost snares fill the gaps. Two detuned bass oscillators beat against one another at the difference between their frequencies.",
  "Walking bass lands on quarter notes. The ride swings in eighths. Extend the piano triad by stacking another third to hear a seventh.",
  "A repeating bass figure sits under short chord stabs. A moving low-pass filter changes brightness while the notes stay fixed.",
];
export const rows = ["Kick", "Snare", "Hats", "Bass", "Keys", "Hook"];
export const roots = [1, 4, 7, 5];
const beats = [
  [
    "1...1...1...1...",
    "....1.......1...",
    "..1...1...1...1.",
    "181.1.8.1.8.1.85",
    "..1...1..1....1.",
    "1..3..5...3..2..",
  ],
  [
    "1......1..1.....",
    "....1.......1...",
    "..11.1.1..11.1.1",
    "1.....5..1....3.",
    "...1..1....1..1.",
    "1...3..5.....32.",
  ],
  [
    "1.........1.....",
    "....1..g.1..1.g.",
    "1.1.1.111.1.1.11",
    "1.......5..3....",
    "1.......1.......",
    "1.....3.5...3.2.",
  ],
  [
    "1.......g.......",
    "......g.....1...",
    "1...1.1.1...1.1.",
    "1...3...5...6...",
    "1.....1.....1...",
    "1.3...5...3.2...",
  ],
  [
    "1...1...1...1...",
    "....1.......1...",
    "..1...1...1...11",
    ".1.1..5..1.1..5.",
    "..1.......1..1..",
    "1..3..5...3..2..",
  ],
];
export function preset(i: number) {
  return {
    snareShift: 0,
    drums: i,
    bass: i,
    harmony: i,
    bpm: [118, 132, 174, 142, 136][i],
    swing: [52, 61, 51, 66, 50][i],
    human: [35, 20, 18, 75, 0][i],
    density: 50,
    electric: [32, 82, 88, 5, 100][i],
    extension: [45, 65, 80, 100, 0][i],
    drive: [10, 22, 30, 5, 45][i],
  };
}
export type Setup = ReturnType<typeof preset>;
export function pattern(p: Setup) {
  return rows.map((_, r) => {
    const style = r < 3 ? p.drums : r === 3 ? p.bass : p.harmony;
    const tokens = [...beats[style][r]];
    if (r === 1 && p.snareShift) tokens.unshift(tokens.pop()!);
    return tokens.map((c, i) => {
      const threshold = (i * 37 + r * 19) % 50;
      if (c === "." && r < 4 && threshold < p.density - 50) return "g";
      if (c !== "." && i % 4 && threshold < 50 - p.density) return ".";
      return c;
    });
  });
}
export function timing(k: number, p: Setup) {
  const unit = p.drums === 3 ? 2 : 1;
  const delay = Math.floor(k / unit) % 2 ? unit * (p.swing / 50 - 1) : 0;
  return ((k + delay) * 15) / p.bpm;
}
function tone(r: number, n: number, p: Setup) {
  if (r < 3) return synth(r, 1, p.drums === 3 ? 95 : 65);
  const bass = r === 3,
    keys = r === 4;
  const f = frequency(bass ? 3 : keys ? 4 : 6, n);
  const chord = [0, 2, 4, 6].map((d) => frequency(4, n + d));
  const length = bass
    ? [0.16, 0.39, 0.65, 0.36, 0.16][p.bass]
    : keys
      ? [0.33, 0.19, 0.86, 0.46, 0.13][p.harmony]
      : 0.19;
  const out = new Float32Array(Math.floor(length * rate));
  const e = p.electric / 100;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate,
      a = 2 * Math.PI * t,
      x = a * f,
      s = Math.sin;
    let v = 0;
    if (keys) {
      for (let j = 0; j < 4; j++) {
        const phase = a * chord[j];
        v +=
          ((s(phase) + e * 0.23 * s(phase * 2.003)) *
            (j === 3 ? p.extension / 100 : 1)) /
          4;
      }
    } else if (bass) {
      v = s(x) + 0.45 * (1 - e) * s(2 * x) + 0.25 * e * s(3 * x);
      if (p.bass === 2) v = 0.55 * (v + s(x * 1.014) + 0.3 * s(x * 2.028));
    } else v = s(x + 0.3 * s(a * 5)) + 0.3 * e * s(2 * x);
    const attack = keys && p.harmony === 2 ? 0.08 : 0.004;
    out[i] =
      v *
      Math.min(1, t / attack, (length - t) / 0.025) *
      Math.exp((-t / length) * (bass && p.bass === 2 ? 1 : 2.6));
  }
  return out;
}
export function groove(p: Setup) {
  const grid = pattern(p);
  const audio = new Float32Array(Math.round((rate * 240 * 4) / p.bpm));
  const cache = new Map<string, Float32Array>();
  for (const [r, row] of grid.entries()) {
    const layer = new Float32Array(audio.length);
    for (let k = 0; k < 64; k++) {
      const token = row[k % 16];
      if (token === ".") continue;
      const root = roots[Math.floor(k / 16)];
      const n = r < 3 ? 1 : root + (Number(token) || 1) - 1;
      const key = r + "-" + n;
      const sound = cache.get(key) ?? tone(r, n, p);
      cache.set(key, sound);
      const offset = Math.round(
        rate * (timing(k, p) + p.human * 0.00009 * Math.sin(27 * k + 9 * r)),
      );
      const gain =
        [0.77, 0.56, 0.29, 0.48, 0.48, 0.24][r] *
        (token === "g" ? 0.27 : 1) *
        (1 + 0.0015 * p.human * Math.cos(11 * k + r));
      for (let i = 0; i < sound.length; i++)
        layer[(offset + i + audio.length) % audio.length] += gain * sound[i];
    }
    let low = 0;
    for (let i = 0; i < audio.length; i++) {
      if (r === 3 && p.bass === 4) {
        const cutoff = 400 + 310 * Math.sin((4 * Math.PI * i) / audio.length);
        low +=
          (1 - Math.exp((-2 * Math.PI * cutoff) / rate)) * (layer[i] - low);
        audio[i] += low;
      } else audio[i] += layer[i];
    }
  }
  const gain = 1 + p.drive * 0.04;
  for (let i = 0; i < audio.length; i++)
    audio[i] = Math.tanh(audio[i] * gain * 0.63) / Math.sqrt(gain);
  return audio;
}
