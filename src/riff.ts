import { driveCurve } from "./acid.js";
import { createFM, fmDefault } from "./fm.js";
import { physicalPresets, renderPhysical } from "./physical.js";
import { sampleSpeed } from "./patch-library.js";
import { noteFrequency } from "./synth-voice.js";

export const riffSources = ["string", "sample", "fm"] as const;
export type RiffSource = typeof riffSources[number];

// Field definitions are shared by the patch reader and the editor.
export const riffFields = {
  string: {
    position: ["Pick position (fraction of string)", .05, .48, .01],
    hardness: ["Pick hardness", 0, 1, .01],
    brightness: ["Loop brightness", 0, 1, .01],
    decay: ["String decay (s)", .15, 2, .01],
    body: ["Body resonance gain (dB)", 0, 16, .5],
    bodyHz: ["Body resonance (Hz)", 120, 1800, 5],
    bend: ["Attack bend (cents)", -80, 80, 1],
  },
  sample: {
    hardness: ["Pick scrape", 0, 1, .01],
    decay: ["Printed decay (s)", .05, .45, .005],
    offset: ["Sample start (ms)", 0, 32, 1],
    pitch: ["Playback pitch (cents)", -600, 600, 1],
    bend: ["Attack bend (cents)", -80, 80, 1],
  },
  fm: {
    ratio: ["Modulator ratio", .4, 5, .01],
    index: ["Peak FM index", 0, 6, .05],
    transient: ["FM decay (ms)", 8, 160, 1],
    decay: ["Amplitude decay (s)", .04, .6, .005],
  },
  effects: {
    drive: ["Drive", 1, 24, .1],
    bias: ["Clipping asymmetry", -.8, .8, .01],
    highpass: ["Input high-pass (Hz)", 25, 800, 5],
    cutoff: ["Output low-pass (Hz)", 650, 9500, 50],
  },
} as const;

type Fields<T extends keyof typeof riffFields> = Record<keyof typeof riffFields[T], number>;
export type RiffPatch = { effects: Fields<"effects">; processed: boolean } &
  { [S in RiffSource]: { source: S; voice: Fields<S> } }[RiffSource];

export const riffNames: Record<RiffSource, string> = {
  string: "Picked wire", sample: "Resampled scrape", fm: "Inharmonic FM",
};
export const riffPaths: Record<RiffSource, string> = {
  string: "Pick excitation → fractional-delay string with loop damping → attack pitch bend → body resonance",
  sample: "Generated stiff-string and scrape one-shot → sample start trim → key-tracked resampling and attack pitch bend",
  fm: "Sine modulator → triangle carrier frequency → velocity-sensitive FM burst → short amplitude decay → input trim",
};
export const riffEffectsPath = "Input high-pass → oversampled asymmetric waveshaper → DC blocker → output low-pass";
export const riffPresets: readonly RiffPatch[] = [
  { source: "string", voice: { position: .12, hardness: .82, brightness: .79, decay: .82, body: 11, bodyHz: 580, bend: 23 },
    processed: true, effects: { drive: 12, bias: .34, highpass: 105, cutoff: 3250 } },
  { source: "sample", voice: { hardness: .85, decay: .21, offset: 2, pitch: -9, bend: -37 },
    processed: true, effects: { drive: 8, bias: -.47, highpass: 225, cutoff: 4650 } },
  { source: "fm", voice: { ratio: 1.73, index: 4.1, transient: 48, decay: .135 },
    processed: true, effects: { drive: 12, bias: .12, highpass: 140, cutoff: 2600 } },
];

export const oneShotRate = 24000;
const rootNote = 57;

// Print one original scrape. Inharmonic partials and a short seeded pick
// noise burst are baked into the recording, so playback rate moves both.
export function generateStringSample(hardness: number, decay: number) {
  const pcm = new Float32Array(Math.round(oneShotRate * .8));
  const fundamental = noteFrequency(rootNote);
  for (let partial = 1; partial <= 17; partial++) {
    const hz = fundamental * partial * Math.sqrt(1 + .0013 * (partial ** 2 - 1));
    const level = Math.sin(.24 * Math.PI * partial) * partial ** (-1.35 + .5 * hardness);
    const loss = 1 / (oneShotRate * decay / partial ** .65);
    const step = 2 * Math.PI * hz / oneShotRate;
    for (let i = 0; i < pcm.length; i++) pcm[i] += level * Math.sin(step * i) * Math.exp(-loss * i);
  }
  let seed = 392437, previous = 0;
  for (let i = 0; i < pcm.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 0x80000000 - 1;
    const scrape = hardness * .55 * (noise - previous) * Math.exp(-i / (oneShotRate * .011));
    const edge = Math.min(1, i / 30, (pcm.length - 1 - i) / 480);
    pcm[i] = .25 * (pcm[i] + scrape) * edge;
    previous = noise;
  }
  return pcm;
}

export function createRiff(audio: BaseAudioContext, target: AudioNode, patch: RiffPatch) {
  const sourceBus = audio.createGain();
  // FM budgets its output for six voices. Bring its per-note input closer
  // to the string and sample levels so dry playback and clipping are usable.
  sourceBus.gain.value = patch.source === "fm" ? 6 : 1;
  const nodes: AudioNode[] = [sourceBus];
  let out: AudioNode = sourceBus;
  const filter = (type: BiquadFilterType, hz: number) => {
    const node = audio.createBiquadFilter();
    node.type = type;
    node.frequency.value = hz;
    nodes.push(node);
    out.connect(node);
    out = node;
    return node;
  };
  if (patch.source === "string" && patch.voice.body > 0) {
    const body = filter("peaking", patch.voice.bodyHz);
    body.Q.value = 2.8;
    body.gain.value = patch.voice.body;
  }
  if (patch.processed) {
    const fx = patch.effects;
    filter("highpass", fx.highpass).Q.value = -.5;
    const shaper = audio.createWaveShaper();
    shaper.curve = driveCurve(fx.drive, .36, fx.bias);
    shaper.oversample = "4x";
    nodes.push(shaper);
    out.connect(shaper);
    out = shaper;
    filter("highpass", 24).Q.value = -.5;
    filter("lowpass", fx.cutoff).Q.value = -.5;
  }
  const master = audio.createGain();
  master.gain.value = .25;
  nodes.push(master);
  out.connect(master).connect(target);

  const fm = patch.source === "fm" ? createFM(audio, sourceBus) : undefined;
  const fmPatch = patch.source === "fm" ? {
    ...fmDefault, carrierWave: "triangle" as const, ratio: patch.voice.ratio, index: patch.voice.index, velocityIndex: .85,
    amplitude: { attack: .008, decay: patch.voice.decay, sustain: .04, release: .038 },
    modulation: { attack: .008, decay: patch.voice.transient / 1000, sustain: .035, release: .02 },
  } : undefined;
  const pcmBuffer = (data: Float32Array<ArrayBuffer>) => {
    const buffer = audio.createBuffer(1, data.length, oneShotRate);
    buffer.copyToChannel(data, 0);
    return buffer;
  };
  const sample = patch.source === "sample" ? pcmBuffer(generateStringSample(patch.voice.hardness, patch.voice.decay)) : undefined;
  const cache = new Map<string, AudioBuffer>();
  type Voice = { source: AudioBufferSourceNode; gain: GainNode; end: number };
  const voices = new Map<string, Voice>();
  const connected = new Set<Voice>();
  let serial = 0;

  function disconnect(voice: Voice) {
    connected.delete(voice);
    voice.source.disconnect();
    voice.gain.disconnect();
  }
  function release(voice: Voice, at: number) {
    if (at + .045 >= voice.end) return;
    voice.end = at + .045;
    voice.gain.gain.setTargetAtTime(0, at, .007);
    voice.source.stop(voice.end);
  }
  function start(token: string, note: number, time: number, velocity: number) {
    if (patch.source === "fm") return;
    for (const [id, voice] of voices) if (voice.end <= time) voices.delete(id);
    if (voices.has(token)) return;
    let active = 0;
    for (const voice of connected) if (voice.end > time) active++;
    if (active >= 8) return;
    let buffer = sample;
    if (patch.source === "string") {
      const touch = Math.round(velocity * 16) / 16;
      const key = `${note}/${touch}`;
      buffer = cache.get(key);
      if (!buffer) {
        const { position, hardness, brightness, decay } = patch.voice;
        buffer = pcmBuffer(renderPhysical({
          ...physicalPresets[0].settings, position, hardness, brightness, decay,
        }, note, touch, oneShotRate, .9).left);
        if (cache.size === 12) cache.delete(cache.keys().next().value!);
        cache.set(key, buffer);
      }
    }
    const source = audio.createBufferSource();
    source.buffer = buffer!;
    if (patch.source === "sample") source.playbackRate.value = sampleSpeed(note + patch.voice.pitch / 100, rootNote);
    source.detune.setValueAtTime(patch.voice.bend * velocity, time);
    source.detune.setTargetAtTime(0, time, .019);
    const gain = audio.createGain();
    gain.gain.value = patch.source === "sample" ? velocity : 1;
    const offset = patch.source === "sample" ? patch.voice.offset / 1000 : 0;
    // Fade the sample edit in so a nonzero start offset never adds a digital click.
    if (patch.source === "sample") {
      gain.gain.setValueAtTime(0, time);
      gain.gain.linearRampToValueAtTime(velocity, time + .0015);
    }
    const voice = { source, gain, end: time + (buffer!.duration - offset) / source.playbackRate.value * 1.05 };
    voices.set(token, voice);
    connected.add(voice);
    source.connect(gain).connect(sourceBus);
    source.onended = () => {
      if (voices.get(token) === voice) voices.delete(token);
      disconnect(voice);
    };
    source.start(time, offset);
  }

  return {
    noteOn(token: string, note: number, velocity = .78) {
      if (fm && fmPatch) fm.noteOn(token, note, fmPatch, velocity);
      else start(token, note, audio.currentTime, velocity);
    },
    noteOff(token: string) {
      fm?.noteOff(token);
      const voice = voices.get(token);
      if (voice) {
        voices.delete(token);
        release(voice, audio.currentTime);
      }
    },
    scheduleNote(note: number, time: number, duration: number, velocity: number) {
      if (fm && fmPatch) fm.scheduleNote(note, fmPatch, time, duration, velocity);
      else {
        const token = "scheduled" + serial++;
        start(token, note, time, velocity);
        const voice = voices.get(token);
        if (voice) release(voice, time + duration);
      }
    },
    dispose(time = audio.currentTime) {
      fm?.dispose(time);
      for (const voice of connected) {
        voice.source.stop(Math.min(voice.end, time));
        disconnect(voice);
      }
      voices.clear();
      cache.clear();
      for (const node of nodes) node.disconnect();
    },
  };
}
