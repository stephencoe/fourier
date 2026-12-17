import { fft } from "./dsp.js";

export const spectralSizes = [512, 1024, 2048, 4096] as const;
export type SpectralSize = typeof spectralSizes[number];
export const spectralLimit = 8;
export const spectralWidth = 160;
export const spectralHeight = 120;
const turn = Math.PI * 2;

export interface SpectralRegion {
  from: number; to: number; low: number; high: number;
  operation: "attenuate" | "isolate" | "freeze" | "shift";
  amount: number; shift: number;
}
export interface SpectralConfig {
  size: SpectralSize;
  upper: number;
  regions: SpectralRegion[];
}
type Freeze = { magnitude: Float64Array; phase: Float64Array; advance: Float64Array; start: number };
export interface SpectralResult {
  data: Float32Array;
  dryMap: Float32Array;
  wetMap: Float32Array;
  clipped: number;
}

export async function renderSpectrum(input: Float32Array, rate: number, config: SpectralConfig,
  current = () => true, pause = () => Promise.resolve()): Promise<SpectralResult | undefined> {
  const { size, regions } = config;
  if (!Number.isFinite(rate) || rate < 8000 || rate > 48000 || !input.length || input.length > 30 * rate ||
      !spectralSizes.includes(size) || regions.length > spectralLimit || !(config.upper > 0) || config.upper > rate / 2)
    throw new RangeError("Spectral render exceeds its frame or sample budget.");
  if (regions.some(region => ![region.from, region.to, region.low, region.high, region.amount, region.shift].every(Number.isFinite) ||
      region.from < 0 || region.to < region.from || region.low < 0 || region.high < region.low || region.high > rate / 2 ||
      !["attenuate", "isolate", "freeze", "shift"].includes(region.operation)))
    throw new RangeError("Spectral region is outside the editing range.");
  const hop = size / 2;
  const bins = hop + 1, binHz = rate / size;
  const maxBin = Math.min(hop, Math.floor(config.upper / binHz));
  const window = Float64Array.from({ length: size }, (_, i) => Math.sin(Math.PI * i / size));
  const re = new Float64Array(size), im = new Float64Array(size);
  const oldPhase = new Float64Array(bins), phase = new Float64Array(bins);
  const movedRe = new Float64Array(bins), movedIm = new Float64Array(bins);
  const output = new Float32Array(input.length), weights = new Float32Array(input.length);
  const dryMap = new Float32Array(spectralWidth * spectralHeight);
  const wetMap = new Float32Array(dryMap.length);
  const freezes = new Map<number, Freeze>();
  const edits = regions.map(region => ({
    ...region,
    first: Math.max(0, Math.ceil(region.low / binHz)),
    last: Math.min(hop, Math.floor(region.high / binHz)),
    offset: Math.round(region.shift / binHz),
    gain: 10 ** (Math.max(-90, Math.min(0, region.amount)) / 20),
  }));
  function mapFrame(map: Float32Array, center: number) {
    const x = Math.min(spectralWidth - 1, Math.floor(center * spectralWidth / input.length));
    for (let y = 0; y < spectralHeight; y++) {
      const first = Math.max(0, Math.floor((y - .5) * maxBin / (spectralHeight - 1)));
      const last = Math.ceil((y + .5) * maxBin / (spectralHeight - 1));
      let magnitude = 0;
      for (let k = first; k <= Math.min(last, maxBin); k++) magnitude = Math.max(magnitude, Math.hypot(re[k], im[k]));
      const cell = y * spectralWidth + x;
      map[cell] = Math.max(map[cell], magnitude / size);
    }
  }
  let frame = 0;
  let previousCenter = 0;
  for (let start = -hop; start < input.length; start += hop, frame++) {
    if (!current()) return;
    if (frame % 12 === 0) await pause();
    if (!current()) return;
    const center = Math.min(input.length - 1, start + hop);
    for (let i = 0; i < size; i++) re[i] = (input[start + i] ?? 0) * window[i];
    im.fill(0);
    fft(re, im);
    const column = Math.min(spectralWidth - 1, Math.floor(center * spectralWidth / input.length));
    for (let k = 0; k < bins; k++) phase[k] = Math.atan2(im[k], re[k]);
    mapFrame(dryMap, center);
    for (const [index, edit] of edits.entries()) {
      if (center < edit.from * rate || center >= edit.to * rate) continue;
      const { first, last } = edit;
      switch (edit.operation) {
        case "attenuate":
        case "isolate":
          for (let k = 0; k < bins; k++) {
            const inside = k >= first && k <= last;
            if (inside === (edit.operation === "attenuate")) {
              const gain = edit.operation === "isolate" ? 0 : edit.gain;
              re[k] *= gain;
              im[k] *= gain;
            }
          }
          break;
        case "freeze": {
          let freeze = freezes.get(index);
          if (!freeze) {
            freeze = { magnitude: new Float64Array(bins), phase: new Float64Array(bins), advance: new Float64Array(bins), start: frame };
            for (let k = first; k <= last; k++) {
              const expected = turn * k * hop / size;
              const delta = phase[k] - oldPhase[k] - expected;
              freeze.magnitude[k] = Math.hypot(re[k], im[k]);
              freeze.phase[k] = Math.atan2(im[k], re[k]);
              freeze.advance[k] = expected + (frame ? delta - turn * Math.round(delta / turn) : 0);
            }
            freezes.set(index, freeze);
          }
          for (let k = first; k <= last; k++) {
            const angle = freeze.phase[k] + freeze.advance[k] * (frame - freeze.start);
            re[k] = freeze.magnitude[k] * Math.cos(angle);
            im[k] = freeze.magnitude[k] * Math.sin(angle);
          }
          break;
        }
        case "shift": {
          if (!edit.offset) break;
          const angle = turn * edit.offset * start / size;
          const cos = Math.cos(angle), sin = Math.sin(angle);
          for (let k = first; k <= last; k++) {
            movedRe[k] = re[k] * cos - im[k] * sin;
            movedIm[k] = re[k] * sin + im[k] * cos;
            re[k] = im[k] = 0;
          }
          for (let k = first; k <= last; k++) {
            const dest = k + edit.offset;
            if (dest < 1 || dest >= hop) continue;
            re[dest] += movedRe[k];
            im[dest] += movedIm[k];
          }
          break;
        }
      }
    }
    oldPhase.set(phase);
    im[0] = im[hop] = 0;
    for (let k = 1; k < hop; k++) {
      re[size - k] = re[k];
      im[size - k] = -im[k];
    }
    mapFrame(wetMap, center);
    // For short clips, stretch sampled columns to the next available frame.
    for (let x = previousCenter + 1; x < column; x++) {
      for (let row = 0; row < spectralHeight; row++) {
        const base = row * spectralWidth;
        dryMap[base + x] = dryMap[base + previousCenter];
        wetMap[base + x] = wetMap[base + previousCenter];
      }
    }
    previousCenter = column;
    fft(re, im, true);
    for (let i = Math.max(0, -start); i < Math.min(size, input.length - start); i++) {
      output[start + i] += re[i] * window[i];
      weights[start + i] += window[i] * window[i];
    }
  }
  for (let row = 0; row < spectralHeight; row++) {
    const base = row * spectralWidth;
    for (let x = previousCenter + 1; x < spectralWidth; x++) {
      dryMap[base + x] = dryMap[base + previousCenter];
      wetMap[base + x] = wetMap[base + previousCenter];
    }
  }
  let clipped = 0;
  for (let i = 0; i < output.length; i++) {
    const y = output[i] / weights[i];
    clipped += Number(Math.abs(y) > 1.000001);
    output[i] = Math.max(-1, Math.min(1, y));
  }
  return { data: output, dryMap, wetMap, clipped };
}

export function spectralFixture(kind: "chord" | "chirp" | "voice", rate = 24000) {
  return Float32Array.from({ length: rate * 3 }, (_, i) => {
    const t = i / rate;
    const edge = Math.min(1, 50 * t, 50 * (3 - t));
    if (kind === "chord") return edge * [220, 277.18, 329.63, 440].reduce((sum, hz) =>
      sum + .13 * Math.sin(turn * hz * t) + .035 * Math.sin(2 * turn * hz * t), 0);
    if (kind === "chirp") return .54 * edge * Math.sin(turn * (150 * t + 490 * t * t));
    const vowel = Math.min(3, Math.floor(t * 4 / 3));
    const formants = [[320, 2100, 2850], [720, 1220, 2600], [420, 890, 2300], [420, 1770, 2550]][vowel];
    const cycle = (t / .75) % 1;
    const gate = Math.min(1, cycle * 13, (1 - cycle) * 13);
    const phase = turn * (115 * t + 5.2 * Math.sin(t * 2.8));
    let sample = 0;
    for (let harmonic = 1; harmonic <= 25; harmonic++) {
      const hz = harmonic * 125;
      const resonance = formants.reduce((total, f, band) =>
        total + Math.exp(-.5 * ((hz - f) / (75 + 45 * band)) ** 2) / (band + 1), .08);
      sample += resonance * Math.sin(harmonic * phase) / Math.sqrt(harmonic);
    }
    return .28 * gate * sample;
  });
}
