import { dreamRack } from "./dream.js";
import { acidArrangement } from "./rack-demo.js";
import { nightRack } from "./dance.js";
import { canopy } from "./canopy.js";
import { journeyArrangement } from "./journey-score.js";
import { newRack, type RackConfig } from "./rack-session.js";

interface Arrangement {
  name: string;
  layers: number[];
  stages: string[];
  create: () => RackConfig;
}

export const arrangements: Record<string, Arrangement> = {
  acid: { name: "Acid", layers: [3,1,2,2,4], stages: ["Kick","Percussion","Acid bass","Synth replies"], create: acidArrangement },
  night: { name: "Night Glass", layers: [4,2,3,3,1], stages: ["Pluck","Kick","Offbeats","Bass"], create: () => nightRack(4,126) },
  canopy: { name: "Canopy", layers: [1,2,3,3,4,4], stages: ["Piano","Mist","Straight → cuts","Sub and kick"], create: () => canopy(168) },
  dream: { name: "After the Rain", layers: [1,2,2,3,4,4,4], stages: ["Piano","Atmospheric pads","Offbeat bass","Kick, hats and clap"], create: dreamRack },
  firefly: { name: "Firefly", layers: [1,2,3,4], stages: ["Grains","Kick","Hats","Bass"], create: journeyArrangement },
  blank: { name: "Blank", layers: [], stages: [], create: () => ({ ...newRack(), tracks: [] }) },
};

export function arrangement(id: string, rack = arrangements[id].create()) {
  const entry = arrangements[id];
  rack.arrangement = id;
  rack.buildUp = !!entry.layers.length;
  rack.tracks.forEach((track,i) => track.layer = entry.layers[i] ?? 1);
  return rack;
}
