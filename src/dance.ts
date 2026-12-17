import { newRack, trackFromPatch } from "./rack-session.js";
import { startingPatch } from "./synth.js";

export const spark = [62,null,null,69,null,null,65,null,64,null,67,null,null,62,null,null];

export function glass(stage: number, id: string) {
  const settings = startingPatch();
  settings.volume = .92;
  const [a,b] = settings.oscillators;
  a.wave = "sawtooth";
  a.level = .62;
  if (stage >= 1) {
    Object.assign(b, { wave: "square", level: .27, octave: 1 });
    settings.detune = 9;
  }
  if (stage >= 2) Object.assign(settings.envelope, { attack: .008, decay: .19, sustain: .08, release: .11 });
  if (stage >= 3) Object.assign(settings.filter, { bypass: false, cutoff: 680, resonance: 2, envelope: 3500 });
  return { version: 2, instrument: "synth", name: "Night glass", id, settings } as const;
}

export function nightRack(stage: number, bpm: number) {
  const rack = newRack();
  rack.bpm = bpm;
  rack.echo = false;
  const [bass,kick,hat,clap] = rack.tracks;
  bass.pattern = ". . 38 . . . 38 . . . 33 . 36 . 38 . | . . 34 . . . 34 . . . 36 . . 36 . .";
  bass.parameters.cutoff = 270;
  bass.gain = .18;
  kick.gain = .045;
  hat.pattern = "0010001000100010 | 0010001000110011";
  hat.gain = .085;
  clap.gain = .09;
  const lead = trackFromPatch(glass(stage, "night-glass"), 5);
  lead.gain = 1;
  lead.pattern = spark.map(n => n ?? ".").join(" ");
  if (stage >= 4) lead.insert = "Delay";
  rack.tracks.push(lead);
  return rack;
}
