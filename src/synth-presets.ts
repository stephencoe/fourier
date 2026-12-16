import { startingPatch, type SynthPatch } from "./synth.js";
import type { OscillatorSettings } from "./synth-voice.js";

type Recipe = {
  a: Partial<OscillatorSettings>;
  b?: Partial<OscillatorSettings>;
  mono?: boolean;
  detune?: number;
  filter?: Partial<SynthPatch["filter"]>;
  envelope?: Partial<SynthPatch["envelope"]>;
  lfo?: Partial<SynthPatch["lfo"]>;
};

export const presets: { name: string; listen: string; recipe: Recipe }[] = [
  { name: "Retro Arcade", listen: "Hold a note, then play two together. Listen for the quick pulse.",
    recipe: { a: { wave: "square", level: 0.78 }, b: { wave: "triangle", level: 0.44, octave: 1 },
      filter: { cutoff: 2700 }, envelope: { decay: 0.14, sustain: 0.65 },
      lfo: { wave: "square", rate: 8, pitch: 22, amplitude: 0.23 } } },
  { name: "Warm Analogue Bass", listen: "Drop an octave. The triangle gives the buzz a round bottom.",
    recipe: { a: { wave: "sawtooth", octave: -1 }, b: { wave: "triangle", level: 0.7, octave: -2 },
      mono: true, filter: { cutoff: 480, resonance: 2, envelope: 550 },
      envelope: { decay: 0.28, sustain: 0.72, release: 0.22 } } },
  { name: "Acid Bass", listen: "Tap the same note repeatedly to hear the resonant cutoff snap down.",
    recipe: { a: { wave: "sawtooth", octave: -1 }, mono: true,
      filter: { cutoff: 330, resonance: 13, envelope: 3100 }, envelope: { decay: 0.13, sustain: 0.26, release: 0.09 } } },
  { name: "Space Invaders", listen: "Hold a note for a two-pitch step. Change the LFO rate to speed it up.",
    recipe: { a: { wave: "square" }, b: { wave: "square", level: 0.22, octave: -1 },
      filter: { cutoff: 1600 }, lfo: { wave: "square", rate: 6, pitch: 500, amplitude: 0.5 } } },
  { name: "Alien Landing", listen: "Hold a low key as the bright band sweeps past the oscillator harmonics.",
    recipe: { a: { wave: "sawtooth" }, b: { wave: "square", level: 0.6, semitone: 7 }, detune: 28,
      filter: { mode: "bandpass", cutoff: 760, resonance: 3, envelope: 1500 },
      envelope: { attack: 0.65, decay: 0.75, sustain: 0.65, release: 0.9 },
      lfo: { wave: "triangle", rate: 1.5, filter: 1700, pitch: 70 } } },
  { name: "Electric Piano", listen: "The bright upper tone fades as you hold a chord.",
    recipe: { a: { wave: "triangle" }, b: { wave: "sine", level: 0.32, octave: 2 }, detune: 6,
      filter: { cutoff: 950, envelope: 1600 }, envelope: { decay: 0.7, sustain: 0.28, release: 0.4 },
      lfo: { rate: 5.6, amplitude: 0.17 } } },
  { name: "Deep Space", listen: "Hold a chord for a few seconds and listen for the slow shimmer.",
    recipe: { a: { wave: "triangle", octave: -1 }, b: { wave: "sine", octave: 1, level: 0.66 },
      detune: 17, filter: { mode: "highpass", cutoff: 170 }, envelope: { attack: 0.9, release: 1.65 },
      lfo: { rate: 0.32, filter: 580, amplitude: 0.35 } } },
  { name: "Soft Analogue Pad", listen: "Build a chord one finger at a time. The detuned waves beat against each other.",
    recipe: { a: { wave: "sawtooth", level: 0.55 }, b: { wave: "sawtooth", level: 0.55 }, detune: 19,
      filter: { cutoff: 660, envelope: 450 }, envelope: { attack: 0.7, decay: 0.65, sustain: 0.78, release: 1.25 },
      lfo: { rate: 0.4, filter: 480 } } },
  { name: "Plucked String", listen: "Attack and decay make a held key sound like a short pluck.",
    recipe: { a: { wave: "triangle" }, b: { wave: "sawtooth", level: 0.32, octave: 1 },
      filter: { cutoff: 550, envelope: 2200 }, envelope: { attack: 0.008, decay: 0.38, sustain: 0, release: 0.11 } } },
  { name: "Starting Point", listen: "Listen to a pure sine, then change only the first waveform.",
    recipe: { a: {} } },
];

export function presetPatch(index: number): SynthPatch {
  const patch = startingPatch();
  const recipe = presets[index].recipe;
  return {
    ...patch,
    oscillators: [{ ...patch.oscillators[0], ...recipe.a }, { ...patch.oscillators[1], ...recipe.b }],
    mono: recipe.mono ?? patch.mono, detune: recipe.detune ?? patch.detune,
    filter: { ...patch.filter, bypass: !recipe.filter, ...recipe.filter },
    envelope: { ...patch.envelope, ...recipe.envelope },
    lfo: { ...patch.lfo, ...recipe.lfo },
  };
}
