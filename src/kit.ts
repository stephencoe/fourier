export const effects = [
  "Clean",
  "Chipmunk",
  "Monster",
  "Robot",
  "Alien",
  "Reverse",
  "Echo",
];
export const drums = ["Boom", "Snap", "Tick", "Pop"];
export const initial = [
  "1000000010100000",
  "0000100000001000",
  "1010101010101010",
  "0000000100000010",
];
export function remix(seed: number) {
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  }
  const rows = initial.map((row, r) =>
    Array.from(row, (hit, i) =>
      i % 8 === [0, 4, 2, 7][r] || random() < (hit === "1" ? 0.62 : 0.14)
        ? "1"
        : "0",
    ).join(""),
  );
  return {
    rows,
    voices: drums.map(() => effects[1 + Math.floor(random() * 6)]),
    tempo: 88 + Math.floor(random() * 53),
  };
}

// Split the active portion into quarters. Find a strong transient in each,
// falling back to the global peak when a quarter contains only room tone.
export function slices(x: Float32Array, rate: number) {
  let peak = 0;
  for (let i = 1; i < x.length; i++)
    if (Math.abs(x[i]) > Math.abs(x[peak])) peak = i;
  const gate = Math.abs(x[peak]) * 0.12;
  let a = 0,
    b = x.length - 1;
  while (a < b && Math.abs(x[a]) < gate) a++;
  while (b > a && Math.abs(x[b]) < gate) b--;
  return drums.map((_, r) => {
    let p = Math.floor(a + ((b - a) * r) / 4);
    for (let i = p; i <= a + ((b - a) * (r + 1)) / 4; i++)
      if (Math.abs(x[i]) > Math.abs(x[p])) p = i;
    if (Math.abs(x[p]) < gate) p = peak;
    return Math.max(0, p - Math.round(0.003 * rate));
  });
}
export function transform(
  x: Float32Array,
  rate: number,
  effect: string,
  speed = 1,
) {
  const step =
    speed * (effect === "Chipmunk" ? 1.7 : effect === "Monster" ? 0.6 : 1);
  const delay = effect === "Echo" ? Math.round(rate * 0.16) : 0;
  const n = Math.min(Math.ceil(x.length / step), rate * 10);
  const y = new Float32Array(n + delay);
  for (let i = 0; i < n; i++) {
    const pos = i * step,
      j = Math.floor(pos);
    let v = x[j] + ((x[j + 1] ?? x[j]) - x[j]) * (pos - j);
    if (effect === "Reverse") v = x[x.length - 1 - j];
    if (effect === "Robot")
      v *= Math.sign(Math.sin((2 * Math.PI * 55 * i) / rate));
    if (effect === "Alien") v *= Math.cos((2 * Math.PI * 171 * i) / rate);
    y[i] += delay ? v * 0.7 : v;
    if (delay) y[i + delay] += v * 0.3;
  }
  return y;
}
export function hit(
  x: Float32Array,
  rate: number,
  start: number,
  r: number,
  effect: string,
  tune: number,
  decay: number,
  brightness: number,
) {
  const speed = [0.38, 0.95, 1.9, 1.28][r] * 2 ** (tune / 12);
  const clip = x.subarray(start, start + Math.round(rate * 0.45));
  const y = transform(
    clip,
    rate,
    effect === "Reverse" ? "Clean" : effect,
    speed,
  );
  const cutoff = ([260, 700, 3100, 1600][r] * brightness) / 100;
  const alpha = 1 - Math.exp((-2 * Math.PI * cutoff) / rate);
  const length = Math.min(
    y.length,
    Math.round((rate * [0.42, 0.24, 0.1, 0.31][r] * decay) / 100) +
      (effect === "Echo" ? Math.round(0.16 * rate) : 0),
  );
  const out = new Float32Array(length);
  let low = 0,
    peak = 0.0001;
  for (let i = 0; i < length; i++) {
    low += alpha * (y[i] - low);
    const filtered = r === 1 || r === 2 ? y[i] - low : low;
    const envelope =
      Math.min(1, (i + 1) / (0.002 * rate), (length - i) / (0.005 * rate)) *
      Math.exp((-4 * i) / length);
    out[i] = filtered * envelope;
    peak = Math.max(peak, Math.abs(out[i]));
  }
  if (effect === "Reverse") out.reverse();
  return out.map((v) => v / peak);
}
export function sequence(
  kit: Float32Array[],
  rows: string[],
  rate: number,
  bpm: number,
) {
  const bar = new Float32Array(Math.round((rate * 240) / bpm));
  for (const [r, sound] of kit.entries()) {
    for (let i = 0; i < 16; i++) {
      if (rows[r][i] !== "1") continue;
      const offset = Math.round((i * bar.length) / 16);
      for (let j = 0; j < sound.length; j++)
        bar[(offset + j) % bar.length] += sound[j] * 0.45;
    }
  }
  let peak = 1;
  for (const v of bar) peak = Math.max(peak, Math.abs(v));
  if (peak > 1) for (let i = 0; i < bar.length; i++) bar[i] /= peak;
  return bar;
}
