import { instrumentState } from "./rack-instruments.js";
import { newRack } from "./rack-session.js";

export function acidArrangement() {
  const config = newRack();
  config.buildUp = true;
  const [acid, kick, hat, clap] = config.tracks;
  acid.layer = 3;
  acid.parameters.cutoff = 210;
  acid.parameters.resonance = 10;
  acid.gain = 0.58;
  acid.pattern = [
    "41! 41~ 53 . 44 41 . 48~ 51 41 . 44! 39 41~ 46 .",
    "41! . 41 53~ 51 41 . 44 41! . 48 46~ 44 . 39 .",
  ].join(" | ");
  acid.automation = {
    cutoff: { mode: "linear", points: [{ beat: 1, value: 210 }, { beat: 8, value: 380 },
      { beat: 13, value: 1250 }, { beat: 16, value: 210 }] },
    resonance: { mode: "step", points: [{ beat: 1, value: 9 }, { beat: 9, value: 13 }] },
    depth: { mode: "linear", points: [{ beat: 1, value: 1450 }, { beat: 12, value: 3100 },
      { beat: 16, value: 1450 }] },
  };
  acid.insert = "Saturation";
  acid.send = 0.25;
  kick.gain = 0.54;
  hat.layer = clap.layer = 2;
  hat.gain = 0.28;
  hat.pattern = "0010001000100010 | 0010001000100011";
  clap.gain = 0.32;
  const keys = instrumentState("synth", 5);
  keys.layer = 4;
  keys.gain = 0.65;
  keys.insert = "Delay";
  keys.pattern = [
    ". . . . . . . . . . . . . . . .",
    ". . 65 . . . 68 . . . 72 . . . 68 .",
    ". . . . . . . . . . . . . . . .",
    ". . 63 . . . 67 . . . 70 . . . 67 .",
  ].join(" | ");
  config.tracks.push(keys);
  return config;
}
