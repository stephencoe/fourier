import { readSampler, type SamplerSettings } from "./sampler-settings.js";
import { drumFilters, drumNames, drumRanges, drumWaves, type DrumKit } from "./drum-kit.js";
import { type FMPatch } from "./fm.js";
import { acidPatch, type AcidPatch } from "./acid.js";
import { filterModes, type SynthPatch } from "./synth.js";
import { physicalModels, physicalRanges, modeRanges, type PhysicalPatch } from "./physical.js";
import { riffFields, riffSources, type RiffPatch } from "./riff.js";
import { waveforms } from "./synth-voice.js";

export type NativePatch = {
  version: 2; id: string; name: string;
} & ({ instrument: "sampler"; settings: SamplerSettings } | { instrument: "synth"; settings: SynthPatch } | { instrument: "acid"; settings: AcidPatch } | { instrument: "fm"; settings: FMPatch } | { instrument: "drums"; settings: DrumKit } | { instrument: "physical"; settings: PhysicalPatch } | { instrument: "riff"; settings: RiffPatch });

export function readNativePatch(input: Record<string, unknown>, id: string, name: string): NativePatch {
  function object(value: unknown) {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Invalid synthesis settings.");
    return value as Record<string, unknown>;
  }
  function number(value: unknown, min: number, max: number) {
    if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max)
      throw Error("Synthesis setting out of range.");
    return value;
  }
  function flag(value: unknown) {
    if (typeof value !== "boolean") throw Error("Invalid synthesis switch.");
    return value;
  }
  function choice<T extends string>(value: unknown, choices: readonly T[]): T {
    const match = choices.find(item => item === value);
    if (match === undefined) throw Error("Invalid synthesis mode.");
    return match;
  }
  if (input.instrument === "sampler")
    return { version: 2, id, name, instrument: "sampler", settings: readSampler(input.settings) };
  const p = object(input.settings);
  if (input.instrument === "riff") {
    const source = choice(p.source, riffSources);
    function fields<T extends Record<string, readonly [string, number, number, number]>>(ranges: T, value: unknown) {
      const values = object(value);
      return Object.fromEntries(Object.entries(ranges).map(([key, [, min, max]]) =>
        [key, number(values[key], min, max)])) as Record<keyof T, number>;
    }
    const settings = { effects: fields(riffFields.effects, p.effects), processed: flag(p.processed) };
    const voice = p.voice;
    const metadata = { version: 2 as const, id, name, instrument: "riff" as const };
    if (source === "string") return { ...metadata, settings: { ...settings, source, voice: fields(riffFields.string, voice) } };
    if (source === "sample") return { ...metadata, settings: { ...settings, source, voice: fields(riffFields.sample, voice) } };
    return { ...metadata, settings: { ...settings, source, voice: fields(riffFields.fm, voice) } };
  }
  if (input.instrument === "physical") {
    if (!Array.isArray(p.strings) || p.strings.length !== 3 ||
        !Array.isArray(p.modes) || p.modes.length < 1 || p.modes.length > 8)
      throw Error("Invalid string or mode count.");
    const setting = (key: keyof typeof physicalRanges) => number(p[key], physicalRanges[key][0], physicalRanges[key][1]);
    return { version: 2, id, name, instrument: "physical", settings: {
      model: choice(p.model, physicalModels), length: setting("length"), decay: setting("decay"),
      brightness: setting("brightness"), position: setting("position"), hardness: setting("hardness"),
      detune: setting("detune"), body: setting("body"), spread: setting("spread"),
      excitation: choice(p.excitation, ["pluck", "noise"] as const),
      boundary: choice(p.boundary, ["open", "closed"] as const),
      strings: [flag(p.strings[0]), flag(p.strings[1]), flag(p.strings[2])],
      modes: p.modes.map(value => {
        const mode = object(value);
        return { hz: number(mode.hz, modeRanges.hz[0], modeRanges.hz[1]),
          level: number(mode.level, 0, 1), decay: number(mode.decay, modeRanges.decay[0], modeRanges.decay[1]) };
      }),
    } };
  }
  if (input.instrument === "drums") {
    if (!Array.isArray(p.voices) || p.voices.length !== drumNames.length) throw Error("Expected eight drum voices.");
    return { version: 2, id, name, instrument: "drums", settings: {
      swing: number(p.swing, 0, .45),
      voices: p.voices.map(value => {
        const voice = object(value);
        const [tuning, decay, brightness, sweep, noise, drive] = drumRanges.map(([key, , min, max]) =>
          number(voice[key], min, max));
        return { tuning, decay, brightness, sweep, noise, drive, wave: choice(voice.wave, drumWaves),
          filter: choice(voice.filter, drumFilters), bursts: flag(voice.bursts) };
      }),
    } };
  }
  if (input.instrument === "fm") {
    const envelope = (value: unknown) => {
      const e = object(value);
      return { attack: number(e.attack, .008, 2), decay: number(e.decay, .008, 2),
        sustain: number(e.sustain, 0, 1), release: number(e.release, .008, 2) };
    };
    return { version: 2, id, name, instrument: "fm", settings: {
      carrier: number(p.carrier, 110, 880), carrierWave: choice(p.carrierWave, waveforms),
      modulatorWave: choice(p.modulatorWave, waveforms), mode: choice(p.mode, ["ratio", "fixed"] as const),
      ratio: number(p.ratio, .125, 8), modulator: number(p.modulator, .1, 1000), index: number(p.index, 0, 8),
      amplitude: envelope(p.amplitude), modulation: envelope(p.modulation),
      ...(p.velocityIndex !== undefined && { velocityIndex: number(p.velocityIndex, 0, 1) }),
    } };
  }
  if (input.instrument === "acid") {
    const settings = {
      ...acidPatch, wave: choice(p.wave, ["sawtooth", "square"] as const),
      cutoff: number(p.cutoff, 90, 5000), resonance: number(p.resonance, 0, 18),
      depth: number(p.depth, 0, 3600), decay: number(p.decay, .025, .6),
      gate: number(p.gate, .15, .95), glide: number(p.glide, .015, .11),
      drive: number(p.drive, 1, 6), filter: flag(p.filter), accents: flag(p.accents), slides: flag(p.slides),
    };
    return { version: 2, id, name, instrument: "acid", settings };
  }
  if (input.instrument !== "synth") throw Error("Unsupported native patch.");
  function oscillator(value: unknown) {
    const o = object(value);
    return {
      wave: choice(o.wave, waveforms), level: number(o.level, 0, 1),
      octave: number(o.octave, -2, 2), semitone: number(o.semitone, -12, 12), fine: number(o.fine, -50, 50),
    };
  }
  if (!Array.isArray(p.oscillators) || p.oscillators.length !== 2) throw Error("Invalid oscillator pair.");
  const f = object(p.filter), e = object(p.envelope), l = object(p.lfo);
  const settings: SynthPatch = {
    oscillators: [oscillator(p.oscillators[0]), oscillator(p.oscillators[1])],
    detune: number(p.detune, -80, 80), mono: flag(p.mono), volume: number(p.volume, 0, 1),
    filter: { mode: choice(f.mode, filterModes), cutoff: number(f.cutoff, 80, 12000),
      resonance: number(f.resonance, .3, 14), envelope: number(f.envelope, -3600, 3600), bypass: flag(f.bypass) },
    envelope: { attack: number(e.attack, .008, 2), decay: number(e.decay, .008, 2),
      sustain: number(e.sustain, 0, 1), release: number(e.release, .008, 2), bypass: flag(e.bypass) },
    lfo: { wave: choice(l.wave, waveforms), rate: number(l.rate, .1, 24), pitch: number(l.pitch, 0, 600),
      filter: number(l.filter, 0, 2400), amplitude: number(l.amplitude, 0, 1), bypass: flag(l.bypass) },
  };
  return { version: 2, id, name, instrument: "synth", settings };
}
