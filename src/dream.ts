import dreamScore from "./music/dream.json" with { type: "json" };
import backing from "./music/after-the-rain-backing.json" with { type: "json" };
import { readScore } from "./music-score.js";
import { fmDefault } from "./fm.js";
import type { NativePatch } from "./native-patch.js";
import { physicalPresets, type PhysicalPatch } from "./physical.js";
import { instrumentState } from "./rack-instruments.js";
import { newRack, trackFromPatch } from "./rack-session.js";
import { room } from "./room.js";
import { presetPatch } from "./synth-presets.js";

const score = readScore(dreamScore);
export const dreamBpm = Math.round(60e6 / score.tempos[0].us);

// Keep the legacy Rack catalogue's gate and accent behavior for this study.
function legacyPianoPattern() {
  const part = score.phrases[0];
  const unit = score.ppq / 4;
  const steps = Array<string>(part.length / unit).fill(".");
  for (const note of part.notes) steps[note.tick / unit] = String(note.pitch) + (note.accent ? "!" : "");
  return Array.from({ length: steps.length / 16 }, (_, bar) => steps.slice(bar * 16, bar * 16 + 16).join(" ")).join(" | ");
}

export function dreamCandidate(stage: number, alternate: boolean): NativePatch {
  const identity = { version: 2 as const, id: crypto.randomUUID() };
  if (alternate) return {
    ...identity, name: "Glass FM piano", instrument: "fm",
    settings: { ...fmDefault, ratio: 1, index: stage >= 2 ? 2.8 : stage ? 1.4 : .44,
      velocityIndex: stage >= 2 ? .72 : 0,
      amplitude: { attack: .008, decay: stage >= 2 ? .61 : .26, sustain: stage >= 2 ? .19 : .4, release: stage >= 3 ? .63 : .32 },
      modulation: { attack: .008, decay: stage >= 2 ? .11 : .18, sustain: .11, release: .15 },
    },
  };
  const settings: PhysicalPatch = structuredClone(physicalPresets[7].settings);
  Object.assign(settings, {
    position: .145, hardness: stage >= 2 ? .66 : .22, brightness: stage >= 2 ? .72 : .43,
    decay: stage >= 2 ? 3.8 : 1.55, detune: 3.8, body: stage >= 3 ? .54 : 0, spread: stage >= 3 ? .7 : 0,
    strings: stage >= 1 ? [true, true, true] : [false, true, false],
  });
  return { ...identity, name: "Hammer and strings", instrument: "physical", settings };
}

export function dreamPiano(stage: number, alternate: boolean) {
  const piano = trackFromPatch(dreamCandidate(stage, alternate), 1);
  piano.pattern = legacyPianoPattern();
  piano.gain = alternate ? .95 : .61;
  if (stage === 4) {
    piano.insert = "Reverb";
    piano.effect = { ...room, decay: 1.8, mix: .29 };
    piano.send = .29;
  }
  return piano;
}

export function dreamRack() {
  const rack = newRack();
  rack.bpm = dreamBpm;
  const piano = dreamPiano(4, false);
  const pad = presetPatch(7);
  Object.assign(pad.envelope, { attack: .043, decay: .6, sustain: .61, release: 1.5 });
  Object.assign(pad.filter, { cutoff: 860, resonance: .8 });
  pad.volume = .69;
  const lower = trackFromPatch({ version: 2, id: crypto.randomUUID(), name: "Haze pad", instrument: "synth", settings: pad }, 2);
  lower.pattern = backing.lowerPad;
  lower.gain = .78;
  lower.insert = "Reverb";
  lower.effect = { ...room, decay: 2.4, mix: .44 };
  const upper = trackFromPatch({ ...lower.native!, id: crypto.randomUUID(), name: "High haze" }, 3);
  upper.pattern = backing.upperPad;
  upper.gain = .42;
  upper.send = .25;

  const sub = presetPatch(2);
  sub.oscillators[0].wave = "triangle";
  sub.oscillators[1].level = .16;
  Object.assign(sub.filter, { cutoff: 510, resonance: .8, envelope: 480 });
  Object.assign(sub.envelope, { attack: .009, decay: .19, sustain: .52, release: .18 });
  const bass = trackFromPatch({ version: 2, id: crypto.randomUUID(), name: "Offbeat bass", instrument: "synth", settings: sub }, 4);
  bass.gain = .85;
  bass.pattern = backing.bass;

  const kick = instrumentState("kick", 5);
  kick.pattern = backing.kick;
  kick.gain = .095;
  const hats = instrumentState("hat", 6);
  hats.pattern = backing.hats;
  hats.gain = .17;
  const clap = instrumentState("sample", 7);
  clap.parameters.sample = 1;
  clap.pattern = backing.clap;
  clap.gain = .12;
  rack.tracks = [piano, lower, upper, bass, kick, hats, clap];
  return rack;
}
