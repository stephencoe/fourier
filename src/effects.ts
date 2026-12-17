import { dynamics, dynamicsFields, type Dynamics } from "./dynamics.js";
import { roomFields, roomImpulse, type RoomSettings } from "./room.js";
import { driveCurve } from "./acid.js";

export interface DelaySettings {
  kind: "Delay";
  steps: number;
  feedback: number;
  damping: number;
  mix: number;
  modulation: number;
  rate: number;
}

export interface SaturationSettings {
  kind: "Saturation";
  drive: number;
  mix: number;
}

export type EffectSettings = DelaySettings | SaturationSettings | RoomSettings | Dynamics;

export const defaultDelay: DelaySettings = {
  kind: "Delay", steps: 3, feedback: .27, damping: 3400, mix: .32, modulation: 0, rate: .65,
};
export const defaultSaturation: SaturationSettings = { kind: "Saturation", drive: 1.8, mix: 1 };
export const effectTail = 4;

export const delayFields = [
  ["steps", "Delay (sixteenths)", 1, 4, 1],
  ["feedback", "Feedback", 0, .6, .01],
  ["damping", "Damping cutoff (Hz)", 150, 12000, 1],
  ["mix", "Effect mix", 0, 1, .01],
  ["modulation", "Modulation depth (ms)", 0, 12, .1],
  ["rate", "Modulation rate (Hz)", .1, 5, .01],
] as const;
export const saturationFields = [
  ["drive", "Drive", 1, 8, .01],
  ["mix", "Effect mix", 0, 1, .01],
] as const;

export function readEffect(value: unknown): EffectSettings {
  if (!value || typeof value !== "object") throw Error("Invalid effect settings.");
  const item = value as Record<string, unknown>;
  const fields = item.kind === "Compression" || item.kind === "Sidechain" ? dynamicsFields : item.kind === "Reverb" ? roomFields : item.kind === "Delay" ? delayFields : item.kind === "Saturation" ? saturationFields : undefined;
  if (!fields) throw Error("Unknown effect.");
  const result: Record<string, unknown> = { kind: item.kind };
  for (const [key, , min, max, step] of fields) {
    const number = item[key];
    if (typeof number !== "number" || !Number.isFinite(number) || number < min || number > max ||
        (step === 1 && key === "steps" && !Number.isInteger(number))) throw Error("Invalid effect parameter.");
    result[key] = number;
  }
  return result as unknown as EffectSettings;
}

export const delaySeconds = (settings: DelaySettings, stepLength: number) =>
  Math.min(.988, Math.max(.06, stepLength * settings.steps));

export function safeFeedback(requested: number, seconds: number) {
  return Math.min(.6, Math.max(0, requested), 10 ** (-3 * seconds / effectTail));
}

export function delayReturn(audio: BaseAudioContext, input: AudioNode, output: AudioNode, settings: DelaySettings) {
  const delay = audio.createDelay(1);
  const feedback = audio.createGain();
  const returning = audio.createGain();
  const damping = audio.createBiquadFilter();
  damping.type = "lowpass";
  damping.Q.value = -3.0103;
  damping.frequency.value = settings.damping;
  returning.gain.value = settings.mix;
  delay.delayTime.value = delaySeconds(settings, .125);
  feedback.gain.value = safeFeedback(settings.feedback, delay.delayTime.value + settings.modulation / 1000);
  input.connect(delay);
  delay.connect(damping).connect(feedback).connect(delay);
  delay.connect(returning).connect(output);
  const oscillator = settings.modulation ? audio.createOscillator() : undefined;
  const depth = oscillator ? audio.createGain() : undefined;
  if (oscillator && depth) {
    oscillator.frequency.value = settings.rate;
    depth.gain.value = settings.modulation / 1000;
    oscillator.connect(depth).connect(delay.delayTime);
    oscillator.start();
  }
  return {
    tempo(time: number, step: number) {
      const seconds = delaySeconds(settings, step);
      delay.delayTime.cancelScheduledValues(time);
      feedback.gain.cancelScheduledValues(time);
      delay.delayTime.setValueAtTime(seconds, time);
      feedback.gain.setValueAtTime(safeFeedback(settings.feedback, seconds + settings.modulation / 1000), time);
    },
    dispose() {
      input.disconnect(delay);
      oscillator?.stop();
      oscillator?.disconnect();
      depth?.disconnect();
      for (const node of [delay, feedback, returning, damping]) node.disconnect();
    },
  };
}

export const saturationCurve = (settings: SaturationSettings) => driveCurve(settings.drive, .65);

export function connectEffect(audio: BaseAudioContext, input: AudioNode, output: AudioNode, settings?: EffectSettings, key?: AudioNode) {
  if (settings?.kind === "Compression" || settings?.kind === "Sidechain") {
    const graph = dynamics(audio, input, output, settings, key);
    return { tempo(_time: number, _step: number) {}, dispose: graph.dispose };
  }
  const dry = audio.createGain();
  dry.gain.value = !settings || settings.kind === "Delay" ? 1 : 1 - settings.mix;
  input.connect(dry).connect(output);
  const echo = settings?.kind === "Delay" ? delayReturn(audio, input, output, settings) : undefined;
  const room = settings?.kind === "Reverb" ? audio.createConvolver() : undefined;
  const returnGain = room && audio.createGain();
  if (settings?.kind === "Reverb" && room && returnGain) {
    const impulse = roomImpulse(audio.sampleRate, settings.decay);
    room.normalize = false;
    const buffer = audio.createBuffer(1, impulse.length, audio.sampleRate);
    buffer.getChannelData(0).set(impulse);
    // ConvolverNode acquires the PCM when the buffer is assigned.
    room.buffer = buffer;
    returnGain.gain.value = settings.mix;
    input.connect(room).connect(returnGain).connect(output);
  }
  const distortion = settings?.kind === "Saturation" ? audio.createWaveShaper() : undefined;
  const wet = distortion ? audio.createGain() : undefined;
  if (settings?.kind === "Saturation" && distortion && wet) {
    distortion.curve = saturationCurve(settings);
    wet.gain.value = settings.mix;
    input.connect(distortion).connect(wet).connect(output);
  }
  return {
    tempo(time: number, step: number) { echo?.tempo(time, step); },
    dispose() {
      echo?.dispose();
      if (room) { input.disconnect(room); room.disconnect(); returnGain?.disconnect(); }
      input.disconnect(dry);
      dry.disconnect();
      if (distortion) { input.disconnect(distortion); distortion.disconnect(); }
      wet?.disconnect();
    },
  };
}
