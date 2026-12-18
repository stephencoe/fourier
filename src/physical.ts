const tau = 2 * Math.PI;
export const physicalRate = 24000;
export const physicalVoices = 8;
const physicalBufferSeconds = 3.5;
const physicalEndFade = .04;
const physicalRelease = .14;
export const physicalModels = ["string", "pipe", "object", "piano"] as const;
export type PhysicalModel = typeof physicalModels[number];
export const physicalNames = { string: "Plucked string", pipe: "Resonating pipe", object: "Struck object", piano: "Hammer piano" };
export type Mode = { hz: number; level: number; decay: number };
export type PhysicalPatch = {
  model: PhysicalModel;
  length: number; decay: number; brightness: number; position: number; hardness: number;
  excitation: "pluck" | "noise"; boundary: "open" | "closed";
  strings: [boolean, boolean, boolean]; detune: number; body: number; spread: number;
  modes: Mode[];
};

// Length is measured at A4. The keyboard scales the effective length by pitch.
export const physicalRanges = {
  length: [.2, 2, .001], decay: [.15, 5, .01], brightness: [0, 1, .01],
  position: [.03, .97, .01], hardness: [0, 1, .01], detune: [0, 14, .1],
  body: [0, 1, .01], spread: [0, 1, .01],
} as const;
export const modeRanges = { hz: [40, 7500, 1], level: [0, 1, .01], decay: [.04, 5, .01] } as const;

const modalSet = (hz: number[], level: number[], decay: number[]): Mode[] =>
  hz.map((frequency, index) => ({ hz: frequency, level: level[index], decay: decay[index] }));
const base: PhysicalPatch = {
  model: "string", length: .65, decay: 1.7, brightness: .65, position: .22, hardness: .4,
  excitation: "pluck", boundary: "open", strings: [true, true, true], detune: 3.2, body: .35, spread: .62,
  modes: modalSet([440, 1170, 2095, 3350], [1, .6, .35, .24], [.42, .24, .12, .08]),
};
export const physicalPresets: { name: string; settings: PhysicalPatch }[] = [
  { name: "Nylon pluck", settings: base },
  { name: "Bright wire", settings: { ...base, excitation: "noise", position: .11, decay: 3.6, brightness: .85, hardness: .84 } },
  { name: "Open pipe", settings: { ...base, model: "pipe", length: .4, decay: .95 } },
  { name: "Closed pipe", settings: { ...base, model: "pipe", length: .2, boundary: "closed", decay: 1.3 } },
  { name: "Wood block", settings: { ...base, model: "object" } },
  { name: "Metal plate", settings: { ...base, model: "object", hardness: .74,
    modes: modalSet([440, 699, 1547, 3218], [.8, .7, .45, .55], [1.32, .94, .64, .48]) } },
  { name: "Bell", settings: { ...base, model: "object", hardness: .79,
    modes: modalSet([220, 440, 529, 666, 888, 1184], [.32, .86, .59, .66, .35, .26], [3, 3.8, 2.4, 1.8, 1.3, .92]) } },
  { name: "Felt piano", settings: { ...base, model: "piano", decay: 3, hardness: .48, brightness: .56, position: .12 } },
  { name: "Glass piano", settings: { ...base, model: "piano", decay: 3.8, hardness: .72, brightness: .78, position: .16, detune: 4.5 } },
];
export const physicalDefault = physicalPresets[0].settings;

const limit = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const keyRatio = (note: number) => 2 ** ((limit(note, 24, 96) - 69) / 12);

export function physicalTuning(p: PhysicalPatch, note: number) {
  const ratio = keyRatio(note);
  const length = p.length / ratio;
  const frequency = p.model === "pipe" ? 343 / (length * (p.boundary === "open" ? 2 : 4))
    : p.model === "string" ? 286 / length : p.model === "object" ? p.modes[0].hz * ratio : 440 * ratio;
  return { length, frequency, ratio };
}

function random(note: number) {
  let state = (Math.round(note) + 1) * 0x9e3779b1 | 0;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x80000000 - 1;
  };
}

function addMode(out: Float32Array, rate: number, hz: number, gain: number, decay: number) {
  if (!gain || hz >= rate * .45) return;
  const angle = tau * hz / rate;
  const radius = Math.exp(-1 / (rate * decay));
  const realStep = radius * Math.cos(angle);
  const imaginaryStep = radius * Math.sin(angle);
  let real = gain;
  let imaginary = 0;
  const end = Math.min(out.length, Math.ceil(8 * decay * rate));
  for (let i = 0; i < end; i++) {
    out[i] += imaginary;
    const next = real * realStep - imaginary * imaginaryStep;
    imaginary = imaginary * realStep + real * imaginaryStep;
    real = next;
  }
}

function pluck(out: Float32Array, p: PhysicalPatch, hz: number, noise: () => number, rate: number, velocity: number) {
  const angle = tau * hz / rate;
  const blend = .5 * (1 - p.brightness * (.68 + .32 * velocity));
  // Tune at the fundamental, including the phase delay of the loop smoothing filter.
  const phaseDelay = Math.atan2(blend * Math.sin(angle), 1 - blend + blend * Math.cos(angle)) / angle;
  const delay = rate / hz - phaseDelay;
  const ring = new Float64Array(Math.floor(delay));
  const fraction = delay - ring.length;
  const tangent = Math.tan(angle * fraction / 2) / Math.tan(angle / 2);
  const coefficient = (1 - tangent) / (1 + tangent);
  const peak = p.position * ring.length;
  let mean = 0;
  for (let i = 0; i < ring.length; i++) {
    const triangle = i < peak ? i / peak : (ring.length - i) / (ring.length - peak);
    ring[i] = p.excitation === "noise"
      ? triangle * noise() * (.35 + .65 * p.hardness)
      : triangle + triangle * noise() * p.hardness * velocity * .2;
    mean += ring[i] / ring.length;
  }
  for (let i = 0; i < ring.length; i++) ring[i] -= mean;
  const initial = Float32Array.from(ring);
  const loopGain = Math.exp(-1 / (p.decay * hz));
  let previous = ring[ring.length - 1], input = 0, fractional = previous, index = 0;
  for (let i = 0; i < out.length; i++) {
    const delayed = ring[index];
    const smooth = delayed * (1 - blend) + previous * blend;
    fractional = fraction < 1e-8 ? smooth : coefficient * (smooth - fractional) + input;
    input = smooth;
    previous = delayed;
    ring[index] = fractional * loopGain;
    out[i] = delayed;
    index++;
    if (index === ring.length) index = 0;
  }
  return initial;
}

export function physicalPartials(p: PhysicalPatch, note: number, velocity: number) {
  const { frequency, ratio } = physicalTuning(p, note);
  if (p.model === "object") return p.modes.map((mode, i) => ({
    ...mode, hz: mode.hz * ratio, level: mode.level * Math.sin(Math.PI * (i + 1) * p.position) *
      (.28 + .72 * p.hardness * velocity) ** (i / 2),
  }));
  const partials = p.model === "pipe" ? 8 : 13;
  return Array.from({ length: partials }, (_, i) => {
    const n = p.model === "pipe" && p.boundary === "closed" ? 2 * i + 1 : i + 1;
    const excitation = p.model === "pipe" && p.boundary === "closed"
      ? Math.cos(Math.PI * n * p.position / 2) : Math.sin(Math.PI * n * p.position);
    return {
      hz: frequency * n * (p.model === "piano" ? Math.sqrt(1 + .00019 * (n * n - 1)) : 1),
      level: excitation * Math.exp(-i * (1.12 - .87 * p.hardness * velocity - .24 * p.brightness)) / n ** .62,
      decay: p.decay * (p.model === "piano" ? limit(ratio ** -.42, .46, 1.8) : 1) / n ** (.48 + .42 * (1 - p.brightness)),
    };
  });
}

export function renderPhysical(p: PhysicalPatch, note: number, velocity: number, rate = physicalRate, seconds = physicalBufferSeconds) {
  if (!Number.isFinite(rate) || rate < 8000 || rate > 96000 || !(seconds > 0 && seconds <= 5))
    throw new RangeError("Physical render exceeds its sample budget.");
  velocity = limit(velocity, 0, 1);
  const left = new Float32Array(Math.ceil(rate * seconds));
  const stereo = p.model === "piano";
  const right = stereo ? new Float32Array(left.length) : left;
  const { frequency } = physicalTuning(p, note);
  const noise = random(note);
  const partials = p.model === "string" ? [] : physicalPartials(p, note, velocity);
  let delayLine: Float32Array | undefined;
  if (p.model === "string") {
    delayLine = pluck(left, p, Math.min(frequency, rate * .35), noise, rate, velocity);
  } else if (p.model === "piano") {
    const string = new Float32Array(left.length);
    for (const [index, enabled] of p.strings.entries()) {
      if (!enabled) continue;
      const side = index - 1;
      string.fill(0);
      for (const part of partials)
        addMode(string, rate, part.hz * 2 ** (side * p.detune / 1200), part.level, part.decay);
      const pan = side * p.spread;
      for (let i = 0; i < left.length; i++) {
        left[i] += string[i] * (1 - pan) / 3;
        right[i] += string[i] * (1 + pan) / 3;
      }
    }
    const coupling = p.strings.filter(Boolean).length / 3;
    if (coupling > 0) {
      string.fill(0);
      // A shared soundboard transient and a short, velocity-dependent hammer thump.
      addMode(string, rate, 188, p.body * .25, .14);
      addMode(string, rate, 351, p.body * .17, .095);
      let hammer = 0;
      for (let i = 0; i < Math.min(string.length, rate * .028); i++) {
        hammer += (.14 + .62 * p.hardness * velocity) * (noise() - hammer);
        string[i] += hammer * (.06 + p.hardness * velocity * .34) * Math.exp(-i / (rate * .0045));
      }
      for (let i = 0; i < left.length; i++) {
        left[i] += string[i] * coupling;
        right[i] += string[i] * coupling;
      }
    }
  } else {
    for (const part of partials) addMode(left, rate, part.hz, part.level, part.decay);
  }
  const scale = .43 * velocity ** 1.22;
  for (const channel of stereo ? [left, right] : [left]) {
    for (let i = 0; i < channel.length; i++) {
      const edge = Math.min(1, i / (rate * .003), (channel.length - 1 - i) / (rate * physicalEndFade));
      channel[i] = Math.tanh(channel[i] * scale) * .54 * edge;
    }
  }
  return { left, right, delayLine, partials };
}

export function createPhysical(audio: BaseAudioContext, target: AudioNode) {
  const output = audio.createGain();
  const ceiling = audio.createWaveShaper();
  ceiling.curve = Float32Array.from({ length: 2049 }, (_, i) => .23 * Math.tanh(2.5 * (i / 1024 - 1)));
  output.connect(ceiling).connect(target);
  type Voice = { source: AudioBufferSourceNode; gain: GainNode; end: number };
  const voices = new Map<string, Voice>();
  const connected = new Set<Voice>();
  const cache = new Map<string, AudioBuffer>();
  let serial = 0;
  let disposed = false;
  function disconnect(voice: Voice) {
    connected.delete(voice);
    voice.source.disconnect();
    voice.gain.disconnect();
  }
  function release(token: string, time: number) {
    const voice = voices.get(token);
    if (!voice || voice.end <= time + physicalRelease) return;
    voice.gain.gain.cancelScheduledValues(time);
    voice.gain.gain.setTargetAtTime(0, time, .023);
    voice.end = time + physicalRelease;
    voice.source.stop(voice.end);
  }
  function steal(token: string, time: number) {
    const voice = voices.get(token);
    if (!voice) return;
    voices.delete(token);
    voice.source.stop(time);
    if (time <= audio.currentTime) disconnect(voice);
  }
  function on(token: string, note: number, patch: PhysicalPatch, velocity: number, time: number, hold?: number) {
    if (disposed) return;
    // Successive lookahead and offline events can advance beyond nodes that
    // are still connected. Retire their slots without truncating those notes.
    for (const [id, voice] of voices) if (voice.end <= time) voices.delete(id);
    steal(token, time);
    if (voices.size >= physicalVoices) {
      if (hold !== undefined) return;
      steal(voices.keys().next().value!, time);
    }
    velocity = Math.round(limit(velocity, 0, 1) * 32) / 32;
    // Round up to cache lengths shared across similar gates. Leave room
    // for the scheduled release before the PCM's own terminal taper.
    const seconds = hold === undefined ? physicalBufferSeconds :
      Math.min(physicalBufferSeconds, Math.ceil(2 * (hold + physicalRelease + physicalEndFade)) / 2);
    const key = JSON.stringify([note, velocity, seconds, patch]);
    let buffer = cache.get(key);
    if (!buffer) {
      const rendered = renderPhysical(patch, note, velocity, physicalRate, seconds);
      const stereo = rendered.left !== rendered.right;
      buffer = audio.createBuffer(stereo ? 2 : 1, rendered.left.length, physicalRate);
      buffer.copyToChannel(rendered.left, 0);
      if (stereo) buffer.copyToChannel(rendered.right, 1);
      if (cache.size >= 12) cache.delete(cache.keys().next().value!);
      cache.set(key, buffer);
    }
    const source = audio.createBufferSource();
    const gain = audio.createGain();
    source.buffer = buffer;
    source.connect(gain).connect(output);
    const voice = { source, gain, end: time + buffer.duration };
    voices.set(token, voice);
    connected.add(voice);
    source.onended = () => {
      if (voices.get(token) === voice) voices.delete(token);
      disconnect(voice);
    };
    source.start(time);
  }
  return {
    noteOn(token: string, note: number, patch: PhysicalPatch, velocity = .75) {
      on(token, note, patch, velocity, audio.currentTime);
    },
    noteOff(token: string) { release(token, audio.currentTime); },
    scheduleNote(note: number, patch: PhysicalPatch, time: number, duration: number, velocity = .75) {
      const token = "scheduled" + serial++;
      on(token, note, patch, velocity, time, duration);
      release(token, time + duration);
    },
    dispose(time = audio.currentTime) {
      disposed = true;
      for (const voice of connected) {
        voice.source.stop(Math.min(voice.end, time));
        disconnect(voice);
      }
      voices.clear();
      cache.clear();
      output.disconnect();
      ceiling.disconnect();
    },
  };
}
