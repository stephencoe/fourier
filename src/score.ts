export const rate = 24000,
  bar = 2 * rate,
  step = bar / 16;
export const sections = [
  "Pulse",
  "Groove",
  "Bass",
  "Keys",
  "Strings",
  "Hook",
  "Break",
  "Finale",
];
export const parts = [
  [
    "Kick",
    "A falling sine moves from 160 to 48 Hz. A short decay turns a note into a thump.",
  ],
  [
    "Snare",
    "Subtract successive noise samples to bring out the highs. Add a 185 Hz body for weight.",
  ],
  [
    "Hats",
    "A 32 ms noise decay leaves space between ticks. Try moving a tick off the beat.",
  ],
  [
    "Bass",
    "A sine plus its second and third harmonics makes the low notes audible on small speakers.",
  ],
  [
    "Keys",
    "Stack three scale notes, two scale steps apart. Short chords answer the bass.",
  ],
  [
    "Strings",
    "Two tones 0.4% apart drift in and out of phase. A slow attack lets the keys speak first.",
  ],
  [
    "Lead",
    "A 5 Hz vibrato bends the pitch. The last two notes anticipate the next bar.",
  ],
];
const patterns = [
  "1...1...1...1...",
  "....1.......1...",
  "1.1.1.1.1.1.1.1.",
  "1..5..3.1.7..5..",
  "..1....4..1...5.",
  "3.......5.......",
  "5..7.6..3.2...45",
];
export function score() {
  return patterns.map((base, r) =>
    sections.map((_, b) => {
      let pattern = base;
      if (b < [0, 1, 1, 2, 3, 4, 5][r] || (b === 6 && [0, 1, 3, 4].includes(r)))
        return Array(16).fill(0) as number[];
      if (b === 7 && r === 6) pattern = "7.6..5.3..2.1...";
      if (b === 6 && r === 6) pattern = "..3.5......2....";
      if (b % 2 && r === 0) pattern = "1...1..11...1...";
      return [...pattern].map((c) => Number(c) || 0);
    }),
  );
}
export const scale = ["D", "E", "F", "G", "A", "B", "C"];
export function frequency(r: number, n: number) {
  const midi =
    [38, 54, 80, 38, 62, 62, 74][r] +
    [0, 2, 3, 5, 7, 9, 10][(n - 1) % 7] +
    12 * Math.floor((n - 1) / 7);
  return 440 * 2 ** ((midi - 69) / 12);
}
export function synth(r: number, n: number, color: number) {
  const length = [0.37, 0.23, 0.09, 0.22, 0.29, 0.96, 0.24][r];
  const f = frequency(r, n),
    tau = 2 * Math.PI;
  const chord = [n, n + 2, n + 4].map((k) => frequency(r, k));
  let seed = 17,
    previous = 0;
  const x = new Float32Array(Math.round(length * rate));
  for (let i = 0; i < x.length; i++) {
    const t = i / rate,
      p = tau * f * t,
      s = Math.sin;
    let v = 0;
    const env = Math.min(1, t / 0.002, (length - t) / 0.015);
    if (r === 0)
      v =
        s(tau * (48 * t + 112 * 0.032 * (1 - Math.exp(-t / 0.032)))) *
        Math.exp(-10 * t);
    if (r === 1 || r === 2) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      const noise = seed / 2 ** 31 - 1;
      v =
        ((noise - previous) * 0.45 + (r === 1 ? 0.4 * s(tau * 185 * t) : 0)) *
        Math.exp(-t / (r === 1 ? 0.075 : 0.032));
      previous = noise;
    }
    if (r === 3)
      v = (s(p) + 0.36 * s(2 * p) + 0.19 * s(3 * p)) * 0.65 * Math.exp(-6 * t);
    if (r === 4)
      for (const hz of chord) v += (s(tau * hz * t) * Math.exp(-9 * t)) / 3;
    if (r === 5)
      v =
        (s(p) + s(p * 1.004)) * 0.4 * Math.min(1, t / 0.17, (length - t) / 0.2);
    if (r === 6)
      v =
        (s(p + 0.46 * s(tau * 5 * t)) + 0.18 * s(2 * p)) *
        0.7 *
        Math.exp(-4 * t);
    x[i] = env * v * Math.exp((-t * (100 - color)) / 20);
  }
  return x;
}
export function render(
  r: number,
  notes: number[][],
  human: number,
  color: number,
) {
  const track = new Float32Array(bar * sections.length);
  const cache = new Map<number, Float32Array>();
  notes.flat().forEach((n, k) => {
    if (!n) return;
    const sound = cache.get(n) ?? synth(r, n, color);
    cache.set(n, sound);
    // Stable offsets keep A/B comparisons repeatable.
    const offset =
      k * step +
      Math.round(((rate * 0.012 * human) / 100) * Math.sin(17 * k + 23 * r));
    const gain =
      [0.85, 0.63, 0.34, 0.78, 0.55, 0.3, 0.46][r] *
      (1 + human * 0.0015 * Math.cos(19 * k + r));
    for (let j = 0; j < sound.length && offset + j < track.length; j++) {
      if (offset + j >= 0) track[offset + j] += gain * sound[j];
    }
  });
  return track;
}
export function mix(tracks: Float32Array[], mute: boolean[], solo: number) {
  const y = new Float32Array(tracks[0].length);
  tracks.forEach((x, r) => {
    if (solo >= 0 ? r !== solo : mute[r]) return;
    for (let i = 0; i < y.length; i++) y[i] += x[i] * 0.55;
  });
  let peak = 1;
  for (const v of y) peak = Math.max(peak, Math.abs(v));
  if (peak > 1) for (let i = 0; i < y.length; i++) y[i] /= peak;
  return y;
}
