import { fade, noteFrequency, selectVoice, type Waveform } from "./synth-voice.js";

export interface FMEnvelope { attack: number; decay: number; sustain: number; release: number }
export interface FMPatch {
  carrier: number;
  carrierWave: Waveform;
  modulatorWave: Waveform;
  mode: "ratio" | "fixed";
  ratio: number;
  modulator: number;
  index: number;
  velocityIndex?: number;
  amplitude: FMEnvelope;
  modulation: FMEnvelope;
}

export const fmDefault: FMPatch = {
  carrier: 440, carrierWave: "sine", modulatorWave: "sine", mode: "ratio",
  ratio: 1, modulator: 5, index: 0,
  amplitude: { attack: .012, decay: .4, sustain: .65, release: .2 },
  modulation: { attack: .012, decay: .25, sustain: .4, release: .15 },
};

export const fmPresets: readonly { name: string; settings: FMPatch }[] = [
  { name: "Smooth sine", settings: fmDefault },
  { name: "Glass bell", settings: { ...fmDefault, ratio: 2.76, index: 3.4,
    amplitude: { attack: .008, decay: 1.3, sustain: .1, release: .6 } } },
  { name: "Steel taps", settings: { ...fmDefault, ratio: 4.19, index: 5.2,
    amplitude: { attack: .008, decay: .18, sustain: 0, release: .12 } } },
  { name: "Electric keys", settings: { ...fmDefault, ratio: 1, index: 2.7,
    amplitude: { attack: .008, decay: .7, sustain: .25, release: .4 } } },
  { name: "Razor bass", settings: { ...fmDefault, carrier: 220, ratio: 1, index: 5.5,
    carrierWave: "triangle", modulation: { ...fmDefault.modulation, sustain: .8 } } },
  { name: "Orbiting glass", settings: { ...fmDefault, ratio: 1.414, index: 4.3,
    modulatorWave: "triangle", modulation: { attack: .7, decay: 1.1, sustain: .5, release: .8 } } },
  { name: "Slow vibrato", settings: { ...fmDefault, mode: "fixed", index: 2.5 } },
];

export function fmTuning(patch: FMPatch, note: number) {
  const carrier = patch.carrier * noteFrequency(note) / 440;
  return { carrier, modulator: patch.mode === "ratio" ? carrier * patch.ratio : patch.modulator };
}

const capacity = 6;
const voiceGain = .18 / capacity;

function shape(param: AudioParam, peak: number, envelope: FMEnvelope, time: number) {
  const decayStart = time + envelope.attack;
  const sustainStart = decayStart + envelope.decay;
  const sustain = peak * envelope.sustain;
  param.setValueAtTime(0, time);
  param.linearRampToValueAtTime(peak, decayStart);
  param.linearRampToValueAtTime(sustain, sustainStart);
  let release: { at: number; duration: number; from: number } | undefined;
  return (at: number, duration: number) => {
    let held = sustain;
    if (release && at >= release.at) {
      held = release.from * Math.max(0, 1 - (at - release.at) / release.duration);
    } else if (at < decayStart) {
      held = peak * Math.max(0, (at - time) / envelope.attack);
    } else if (at < sustainStart) {
      held = peak + (sustain - peak) * (at - decayStart) / envelope.decay;
    }
    param.cancelAndHoldAtTime(at);
    // Anchor the release explicitly when the last envelope event has finished.
    param.setValueAtTime(held, at);
    param.linearRampToValueAtTime(0, at + duration);
    release = { at, duration, from: held };
  };
}

export function createFM(audio: BaseAudioContext, destination: AudioNode) {
  let order = 0;
  const active = new Set<ReturnType<typeof connect>>();
  const voices = Array.from({ length: capacity }, () => ({
    token: undefined as string | undefined, until: 0, order: 0,
    graph: undefined as ReturnType<typeof connect> | undefined,
  }));

  function connect(patch: FMPatch, note: number, time: number, velocity: number) {
    const tuning = fmTuning(patch, note);
    const carrier = audio.createOscillator();
    const modulator = audio.createOscillator();
    const amplitude = audio.createGain();
    const deviation = audio.createGain();
    carrier.type = patch.carrierWave;
    modulator.type = patch.modulatorWave;
    carrier.frequency.value = tuning.carrier;
    modulator.frequency.value = tuning.modulator;
    modulator.connect(deviation).connect(carrier.frequency);
    carrier.connect(amplitude).connect(destination);
    const releaseAmplitude = shape(amplitude.gain, voiceGain * velocity, patch.amplitude, time);
    const releaseModulation = shape(deviation.gain, patch.index * tuning.modulator * (1 - (patch.velocityIndex ?? 0) * (1 - velocity)), patch.modulation, time);
    carrier.start(time);
    modulator.start(time);
    let stopAt = Infinity;
    const graph = {
      release(at: number, fast = false) {
        const duration = fast ? fade : patch.amplitude.release;
        if (stopAt <= at + duration) return stopAt;
        stopAt = at + duration;
        if (at < time) {
          amplitude.gain.cancelScheduledValues(time);
          amplitude.gain.setValueAtTime(0, at);
          stopAt = at;
          carrier.stop(at);
          modulator.stop(at);
          return stopAt;
        }
        releaseAmplitude(at, duration);
        releaseModulation(at, fast ? fade : patch.modulation.release);
        carrier.stop(at + duration);
        modulator.stop(at + duration);
        return stopAt;
      },
    };
    active.add(graph);
    carrier.onended = () => {
      active.delete(graph);
      for (const node of [carrier, modulator, amplitude, deviation]) node.disconnect();
    };
    return graph;
  }

  function stop(voice: typeof voices[number], time: number, fast = false) {
    if (!voice.graph) return;
    voice.until = voice.graph.release(time, fast);
    voice.token = undefined;
  }

  function start(voice: typeof voices[number], note: number, patch: FMPatch, time: number, token?: string, velocity = 1) {
    voice.graph = connect(patch, note, time, velocity);
    voice.token = token;
    voice.order = ++order;
    voice.until = Infinity;
  }

  return {
    noteOn(token: string, note: number, patch: FMPatch, velocity = 1) {
      if (voices.some(voice => voice.token === token)) return;
      const time = audio.currentTime;
      const voice = selectVoice(voices, time);
      const occupied = voice.until > time;
      if (occupied) stop(voice, time, true);
      start(voice, note, patch, time + (occupied ? fade : 0), token, velocity);
    },
    noteOff(token: string) {
      const voice = voices.find(candidate => candidate.token === token);
      if (voice) stop(voice, audio.currentTime);
    },
    scheduleNote(note: number, patch: FMPatch, time: number, duration: number, velocity = 1) {
      const voice = voices.find(candidate => !candidate.token && candidate.until <= time);
      if (!voice) return;
      start(voice, note, patch, time, undefined, velocity);
      stop(voice, time + duration);
    },
    dispose(time = audio.currentTime) {
      for (const graph of active) graph.release(time, true);
      for (const voice of voices) {
        voice.until = time + fade;
        voice.token = undefined;
      }
    },
  };
}
