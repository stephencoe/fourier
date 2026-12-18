import { spectrum } from "./dsp.js";

export const pitchMinimum = 55;
export const pitchMaximum = 1000;
export const pitchThreshold = .8;
export const spectrumTop = 6000;

export function audioLevel(data: Float32Array) {
  let power = 0, peak = 0;
  for (const sample of data) {
    power += sample * sample;
    peak = Math.max(peak, Math.abs(sample));
  }
  return { rms: Math.sqrt(power / Math.max(1, data.length)), peak };
}

export function comparisonLevels(levels: ReturnType<typeof audioLevel>[], match: boolean) {
  const audible = levels.every(level => level.rms > 1e-5);
  if (!match || !audible || levels.length !== 2) return { gains: levels.map(() => .18), matched: false };
  const crest = Math.max(...levels.map(level => level.peak / level.rms));
  const target = Math.min(.05, .2 / crest, 4 * Math.min(...levels.map(level => level.rms)));
  return { gains: levels.map(level => target / level.rms), matched: true };
}

// YIN-style cumulative mean-normalised difference and a local interpolation.
export function pitchEstimate(data: Float32Array, rate: number) {
  const minLag = Math.max(2, Math.floor(rate / pitchMaximum));
  const maxLag = Math.ceil(rate / pitchMinimum);
  const length = data.length - maxLag;
  if (length < maxLag * 2 || audioLevel(data).rms < .0008) return { hz: 0, confidence: 0 };
  const difference = new Float64Array(maxLag + 1);
  let cumulative = 0;
  for (let lag = 1; lag <= maxLag; lag++) {
    let squared = 0;
    for (let i = 0; i < length; i++) squared += (data[i] - data[i + lag]) ** 2;
    cumulative += squared;
    difference[lag] = cumulative > 1e-12 ? squared * lag / cumulative : 1;
  }
  let lag = minLag;
  while (lag < maxLag && difference[lag] > 1 - pitchThreshold) lag++;
  while (lag < maxLag && difference[lag + 1] < difference[lag]) lag++;
  const confidence = Math.max(0, 1 - difference[lag]);
  if (confidence < pitchThreshold || lag === maxLag) return { hz: 0, confidence };
  const [a, b, c] = difference.subarray(lag - 1, lag + 2);
  const curvature = a - 2 * b + c;
  const hz = rate / (lag + (curvature > 0 ? .5 * (a - c) / curvature : 0));
  return { hz: hz >= pitchMinimum && hz <= pitchMaximum ? hz : 0, confidence };
}

function pitchTrack(data: Float32Array, rate: number) {
  const stride = Math.max(1, Math.round(rate / 8000));
  const reducedRate = rate / stride;
  const frameLength = Math.floor(.075 * reducedRate);
  const sourceLength = frameLength * stride;
  const count = Math.min(120, Math.max(1, Math.floor(data.length / (rate * .025))));
  const frame = new Float32Array(frameLength);
  if (data.length < sourceLength) return [];
  return Array.from({ length: count }, (_, i) => {
    const start = Math.round(i * (data.length - sourceLength) / Math.max(1, count - 1));
    for (let j = 0; j < frameLength; j++) {
      let sum = 0;
      for (let k = 0; k < stride; k++) sum += data[start + j * stride + k];
      frame[j] = sum / stride;
    }
    return { time: (start + sourceLength / 2) / rate, ...pitchEstimate(frame, reducedRate) };
  });
}

function spectrumTrace(data: Float32Array, rate: number) {
  const size = 4096;
  const bins = new Float32Array(size / 2);
  const count = Math.min(16, Math.ceil(data.length / size));
  for (let i = 0; i < count; i++) {
    const index = Math.round(i * Math.max(0, data.length - size) / Math.max(1, count - 1));
    const frame = spectrum(data.subarray(index, index + size), size);
    for (let j = 0; j < bins.length; j++) bins[j] += frame[j] ** 2 / count;
  }
  const columns = 240;
  return Float32Array.from({ length: columns }, (_, i) => {
    const first = Math.max(1, Math.floor(i * spectrumTop * size / (rate * columns)));
    const end = Math.max(first + 1, Math.ceil((i + 1) * spectrumTop * size / (rate * columns)));
    if (first >= bins.length) return NaN;
    let peak = 0;
    for (let j = first; j < Math.min(end, bins.length); j++) peak = Math.max(peak, bins[j]);
    return Math.max(-90, 10 * Math.log10(peak));
  });
}

export function referenceAnalysis(data: Float32Array, rate: number) {
  const frames = Math.min(480, data.length);
  const waveform: { time: number; low: number; high: number }[] = [];
  const envelope: { time: number; rms: number }[] = [];
  for (let i = 0; i < frames; i++) {
    const start = Math.floor(i * data.length / frames), end = Math.floor((i + 1) * data.length / frames);
    const time = (start + end) / (2 * rate);
    let low = data[start], high = low, power = 0;
    for (let j = start; j < end; j++) {
      const sample = data[j];
      low = Math.min(low, sample);
      high = Math.max(high, sample);
      power += sample * sample;
    }
    waveform.push({ time, low, high });
    envelope.push({ time, rms: Math.sqrt(power / (end - start)) });
  }
  return { waveform, envelope, spectrum: spectrumTrace(data, rate), pitch: pitchTrack(data, rate) };
}
