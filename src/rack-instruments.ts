import { createSampler } from "./sampler.js";
import type { MusicScore } from "./music-score.js";
import type { EffectSettings } from "./effects.js";
import { createDrums, defaultDrumKit, drumPatterns } from "./drum-kit.js";
import { createRiff, riffPresets } from "./riff.js";
import { createPhysical, physicalDefault } from "./physical.js";
import { createFM, fmDefault } from "./fm.js";
import { sampleEnvelope, sampleFilters } from "./sample-shape.js";
import type { NativePatch } from "./native-patch.js";
import { sampleSpeed, type SamplePatch } from "./patch-library.js";
import type { Automation, AutomationTarget } from "./rack-automation.js";
import type { Insert } from "./rack-effects.js";
import { acidPatch, acidPattern, createAcid, parseAcidPattern, parseAcidStep, type AcidStep } from "./acid.js";
import { library, libraryRate, librarySound } from "./library.js";
import { synth } from "./score.js";
import { createSynth, startingPatch, type SynthPatch } from "./synth.js";
import { waveforms } from "./synth-voice.js";

export const scoreInstruments = ["acid", "synth", "fm", "physical", "sampler", "riff"] as const;
export type InstrumentType = "acid" | "synth" | "fm" | "physical" | "sampler" | "riff" | "drums" | "kick" | "hat" | "sample" | "sample-patch";
type Parameter = {
  id: string;
  label: string;
  initial: number;
} & ({ min: number; max: number; step: number } | { choices: readonly string[] });

export interface InstrumentState {
  id: number;
  name?: string;
  patch?: SamplePatch;
  native?: NativePatch;
  type: InstrumentType;
  parameters: Record<string, number>;
  pattern: string;
  score?: { document: MusicScore; phrase?: string; uniform?: boolean };
  gain: number;
  mute: boolean;
  solo: boolean;
  layer: number;
  automation: Automation;
  insert: Insert;
  effect?: EffectSettings;
  bypass: boolean;
  send: number;
}

export interface RackStep extends AcidStep { additional?: AcidStep[] }

export interface InstrumentInstance {
  setSamplerZones?: ReturnType<typeof createSampler>["setZones"];
  readonly state: InstrumentState;
  readonly output: GainNode;
  readonly automation?: Partial<Record<AutomationTarget, AudioParam[]>>;
  update(): void;
  schedule(events: readonly RackStep[], step: number, time: number, duration: number): void;
  scheduleNote?(note: number, time: number, duration: number, velocity: number, accent: boolean, glide: boolean): void;
  dispose(time: number): void;
}

const range = (id: string, label: string, initial: number, min: number, max: number, step = 1): Parameter =>
  ({ id, label, initial, min, max, step });
const select = (id: string, label: string, initial: number, choices: readonly string[]): Parameter =>
  ({ id, label, initial, choices });
const toggle = (id: string, initial: boolean) => select(id, id, Number(initial), ["Off", "On"]);

export const instruments: Record<InstrumentType, {
  name: string;
  pitched: boolean;
  pattern: string;
  parameters: readonly Parameter[];
}> = {
  acid: {
    name: "Acid", pitched: true, pattern: acidPattern, parameters: [
      select("wave", "Wave", 0, ["Sawtooth", "Square"]),
      range("cutoff", "Cutoff (Hz)", acidPatch.cutoff, 90, 5000),
      range("resonance", "Resonance (dB)", acidPatch.resonance, 0, 18, 0.1),
      range("depth", "Envelope depth (cents)", acidPatch.depth, 0, 3600),
      range("decay", "Decay (s)", acidPatch.decay, 0.025, 0.6, 0.005),
      range("gate", "Gate fraction", acidPatch.gate, 0.15, 0.95, 0.01),
      range("glide", "Glide (s)", acidPatch.glide, 0.015, 0.11, 0.001),
      range("drive", "Drive", acidPatch.drive, 1, 6, 0.1),
      toggle("filter", acidPatch.filter), toggle("accents", acidPatch.accents), toggle("slides", acidPatch.slides),
    ],
  },
  synth: {
    name: "Synth 01", pitched: true, pattern: ". . 65 . . . 68 . . . 72 . . . 68 .", parameters: [
      select("wave", "Wave A", 1, waveforms), select("waveB", "Wave B", 0, waveforms),
      range("levelB", "Oscillator B", 0.28, 0, 1, 0.01),
      range("detune", "Detune B (cents)", 12, -80, 80),
      range("cutoff", "Cutoff (Hz)", 1400, 80, 12000),
      range("resonance", "Resonance", 0.7, 0.1, 14, 0.1),
      range("depth", "LFO filter depth (cents)", 70, 0, 2400),
      range("release", "Release (s)", 0.15, 0.008, 2, 0.001),
    ],
  },
  drums: { name: "Drum kit", pitched: false, pattern: drumPatterns[0].text, parameters: [] },
  sampler: { name: "Sampler 01", pitched: true, pattern: "60 . . . 64 . . . 67 . . . 64 . . .", parameters: [] },
  riff: { name: "Riff voices", pitched: true, pattern: "57 . . . 57 . . . 60 . . . 55 . . .", parameters: [] },
  physical: { name: "Physical Modelling", pitched: true, pattern: "57 . . . 60 . . . 64 . . . 62 . . .", parameters: [] },
  fm: { name: "Synth 02 · FM", pitched: true, pattern: "57 . . . 60 . . . 64 . . . 62 . . .", parameters: [] },
  kick: { name: "Kick", pitched: false, pattern: "1000100010001000", parameters: [] },
  hat: { name: "Hi-hat", pitched: false, pattern: "0010001000100010", parameters: [] },
  "sample-patch": {
    name: "User sample", pitched: true, pattern: "57 . . . 60 . . . 64 . . . 62 . . .",
    parameters: [range("root", "Original MIDI note", 57, 36, 84), range("cutoff", "Cutoff (Hz)", 20000, 90, 20000)],
  },
  sample: {
    name: "Sample player", pitched: false, pattern: "0000100000001000",
    parameters: [select("sample", "Sound", 1, library.map(sound => sound.name))],
  },
};

export function instrumentState(type: InstrumentType, id: number): InstrumentState {
  const definition = instruments[type];
  return {
    id, type, pattern: definition.pattern, gain: type === "synth" ? 0.6 : 0.45, mute: false, solo: false, layer: 1, automation: {},
    insert: "Off", bypass: false, send: 0,
    parameters: Object.fromEntries(definition.parameters.map(parameter => [parameter.id, parameter.initial])),
  };
}

export const samplerHitsPerStep = 8;
export const rackPatternLimit = (type: InstrumentType) => type === "sampler" ? 4 * 16 * samplerHitsPerStep * 5 + 9 : 512;

export function parseRackPattern(type: InstrumentType, text: string): RackStep[] {
  if (text.length > rackPatternLimit(type)) throw new Error("Pattern is too long.");
  const bars = text.trim().split(/\s*\|\s*/);
  if (bars.length > 4) throw new Error("Use up to four bars separated by |.");
  return bars.flatMap(bar => {
    if (type === "drums") {
      const steps = bar.split(/\s+/);
      if (steps.length !== 16 || steps.some(step => !/^[0-9a-f]{2}!?$/i.test(step)))
        throw Error("Enter sixteen two-digit hex drum masks, optionally followed by ! for Accent.");
      return steps.map(step => ({ note: Number.parseInt(step, 16) || null, accent: step.endsWith("!"), slide: false }));
    }
    if (type === "sampler") {
      const steps = bar.split(/\s+/);
      if (steps.length !== 16) throw Error("Enter 16 steps.");
      return steps.map(token => {
        if (!token.includes("+")) return parseAcidStep(token);
        const hits = token.split("+");
        if (hits.length > samplerHitsPerStep) throw Error("Use up to eight simultaneous notes.");
        const [first, ...additional] = hits.map(parseAcidStep);
        const notes = [first, ...additional].map(hit => hit.note);
        if (notes.includes(null) || new Set(notes).size !== notes.length)
          throw Error("Use distinct notes for simultaneous hits.");
        return { ...first, additional };
      });
    }
    if (instruments[type].pitched) return parseAcidPattern(bar);
    if (!/^[01]{16}$/.test(bar)) throw new Error("Enter sixteen triggers per bar using 0 and 1.");
    return Array.from(bar, hit => ({ note: hit === "1" ? 0 : null, accent: false, slide: false }));
  });
}

export function acidParameters(p: InstrumentState["parameters"]) {
  return {
    ...acidPatch, ...p, wave: p.wave === 1 ? "square" as const : "sawtooth" as const,
    filter: Boolean(p.filter), accents: Boolean(p.accents), slides: Boolean(p.slides),
  };
}

export function synthParameters(p: InstrumentState["parameters"], source?: SynthPatch): SynthPatch {
  const patch = source ? structuredClone(source) : startingPatch();
  patch.oscillators[0].wave = waveforms[p.wave];
  patch.oscillators[1].wave = waveforms[p.waveB];
  patch.oscillators[1].level = p.levelB;
  patch.detune = p.detune;
  Object.assign(patch.filter, { cutoff: p.cutoff, resonance: p.resonance, bypass: source?.filter.bypass ?? false });
  patch.lfo.filter = p.depth;
  patch.envelope.release = p.release;
  return patch;
}

export function createInstrument(audio: BaseAudioContext, state: InstrumentState, start: number, samplerUnavailable?: (reason: string) => void): InstrumentInstance {
  const output = audio.createGain();
  let automation: InstrumentInstance["automation"];
  let update = () => {};
  let dispose = (_time: number) => {};
  let schedule: InstrumentInstance["schedule"];
  let scheduleNote: InstrumentInstance["scheduleNote"];
  let setSamplerZones: InstrumentInstance["setSamplerZones"];
  switch (state.type) {
    case "drums": {
      const engine = createDrums(audio, output);
      schedule = (events, step, time, duration) => {
        const { note, accent } = events[step];
        if (note === null) return;
        const kit = state.native?.instrument === "drums" ? state.native.settings : defaultDrumKit;
        engine.trigger(kit, note, step, time, duration, accent);
      };
      dispose = engine.dispose;
      break;
    }
    case "sampler": {
      if (state.native?.instrument !== "sampler") throw Error("The Rack lane needs a sampler patch.");
      const voice = createSampler(audio, output, state.native.settings, samplerUnavailable);
      setSamplerZones = voice.setZones;
      scheduleNote = (note, time, duration, velocity) => voice.scheduleNote(note, time, duration, velocity);
      schedule = (events, step, time, duration) => {
        const event = events[step];
        for (const { note, accent } of [event, ...(event.additional ?? [])]) {
          if (note !== null) voice.scheduleNote(note, time, duration * .82, accent ? .94 : .62);
        }
      };
      dispose = voice.dispose;
      break;
    }
    case "riff": {
      const patch = state.native?.instrument === "riff" ? state.native.settings : riffPresets[0];
      const voice = createRiff(audio, output, patch);
      scheduleNote = voice.scheduleNote;
      schedule = (events, step, time, duration) => {
        const { note, accent } = events[step];
        if (note !== null) voice.scheduleNote(note, time, duration * .8, accent ? .94 : .62);
      };
      dispose = voice.dispose;
      break;
    }
    case "physical": {
      const voice = createPhysical(audio, output);
      scheduleNote = (note, time, duration, velocity) =>
        voice.scheduleNote(note, state.native?.instrument === "physical" ? state.native.settings : physicalDefault, time, duration, velocity);
      schedule = (events, step, time, duration) => {
        const { note, accent } = events[step];
        if (note === null) return;
        const patch = state.native?.instrument === "physical" ? state.native.settings : physicalDefault;
        voice.scheduleNote(note, patch, time, Math.max(.22, duration * 2.4), accent ? .94 : .62);
      };
      dispose = voice.dispose;
      break;
    }
    case "fm": {
      const voice = createFM(audio, output);
      scheduleNote = (note, time, duration, velocity) =>
        voice.scheduleNote(note, state.native?.instrument === "fm" ? state.native.settings : fmDefault, time, duration, velocity);
      schedule = (events, step, time, duration) => {
        const note = events[step].note;
        if (note === null) return;
        const patch = state.native?.instrument === "fm" ? state.native.settings : fmDefault;
        const velocity = patch.velocityIndex ? (events[step].accent ? .94 : .62) : 1;
        voice.scheduleNote(note, patch, time, duration * .82, velocity);
      };
      dispose = voice.dispose;
      break;
    }
    case "acid": {
      let patch = acidParameters(state.parameters);
      const voice = createAcid(audio, output, patch, start);
      automation = voice.automation;
      update = () => { patch = acidParameters(state.parameters); voice.update(patch); };
      schedule = (events, step, time, duration) => voice.schedule(events, step, patch, time, duration);
      scheduleNote = (note, time, duration, velocity, accent, glide) =>
        voice.scheduleNote(note, patch, time, duration, velocity, accent, glide);
      dispose = voice.dispose;
      break;
    }
    case "synth": {
      const native = state.native?.instrument === "synth" ? state.native.settings : undefined;
      const voice = createSynth(audio, synthParameters(state.parameters, native), output, false);
      automation = voice.automation;
      update = () => voice.update(synthParameters(state.parameters, native));
      schedule = (events, step, time, duration) => {
        const note = events[step].note;
        if (note !== null) voice.scheduleNote(note, time, duration * 0.7);
      };
      scheduleNote = voice.scheduleNote;
      dispose = voice.dispose;
      break;
    }
    default: {
      const sources = new Set<AudioBufferSourceNode>();
      const patch = state.patch;
      const filter = patch ? audio.createBiquadFilter() : undefined;
      const shape = patch?.shape;
      if (filter) {
        filter.Q.value = shape?.resonance ?? 0;
        if (shape) filter.type = sampleFilters[shape.mode];
        filter.connect(output);
        automation = { cutoff: [filter.frequency] };
      }
      let buffer: AudioBuffer;
      let selection = -1;
      update = () => {
        if (filter && patch) {
          filter.frequency.setTargetAtTime(state.parameters.cutoff, audio.currentTime, 0.01);
          if (buffer) return;
          buffer = audio.createBuffer(1, patch.sound.data.length, patch.sound.rate);
          buffer.getChannelData(0).set(patch.sound.data);
          return;
        }
        if (state.type === "sample" && state.parameters.sample === selection) return;
        selection = state.parameters.sample;
        const data = state.type === "sample" ? librarySound(state.parameters.sample).data :
          synth(state.type === "kick" ? 0 : 2, 1, 65);
        buffer = audio.createBuffer(1, data.length, libraryRate);
        buffer.getChannelData(0).set(data);
      };
      update();
      schedule = (events, step, time, duration) => {
        const note = events[step].note;
        if (note === null || sources.size >= (patch ? 8 : 32)) return;
        const source = audio.createBufferSource();
        source.buffer = buffer;
        if (patch) source.playbackRate.value = sampleSpeed(note, state.parameters.root);
        const gain = shape && audio.createGain();
        if (gain && shape) {
          sampleEnvelope(gain.gain, shape, time, duration * .7, .65);
          source.connect(gain).connect(filter!);

        } else source.connect(filter ?? output);
        sources.add(source);
        source.onended = () => { sources.delete(source); source.disconnect(); gain?.disconnect(); };
        source.start(time);
        if (shape) source.stop(time + duration * .7 + shape.release);
      };
      dispose = time => {
        for (const source of sources) source.stop(time);
        filter?.disconnect();
      };
    }
  }
  return {
    state, output, automation, update, schedule, scheduleNote, setSamplerZones,
    dispose(time) {
      output.disconnect();
      dispose(time);
    },
  };
}
