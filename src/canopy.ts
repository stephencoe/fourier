import { basses, bassPatch } from "./bass.js";
import { duck } from "./dynamics.js";
import { samplePatch } from "./patch-library.js";
import { instrumentState } from "./rack-instruments.js";
import { newRack, trackFromPatch } from "./rack-session.js";
import { boundaries, cleanPad, jungle, renderCuts, streetBreak } from "./slices.js";
import { presetPatch } from "./synth-presets.js";
import { soundAsset } from "./workspace.js";

export const keys=[69,null,null,64,null,null,72,null,null,67,64,null,62,null,null,null];
export function pianoPatch() {
  return {version:2,instrument:"synth",id:crypto.randomUUID(),name:"Rain keys",settings:presetPatch(5)} as const;
}
export function canopy(bpm:number,stage=6) {
  const rack=newRack();
  rack.bpm=bpm;
  rack.echo=false;
  const piano=trackFromPatch(pianoPatch(),1);
  piano.pattern=keys.map(n=>n??".").join(" ");
  piano.gain=.96;

  const cloud=presetPatch(7);
  cloud.envelope.attack=.045;
  cloud.envelope.release=1.75;
  const air=trackFromPatch({...pianoPatch(),name:"Mist",settings:cloud},2);
  air.gain=.88;
  air.pattern="57 . . . . . . . 64 . . . . . . . | 53 . . . . . . . 60 . . . . . . .";
  const sound=streetBreak(bpm);
  const straight=trackFromPatch(samplePatch("Street lights",sound),3);
  const cuts=boundaries(sound);
  const pads=cuts.slice(1).map(cleanPad);
  pads[7].reverse=true;
  pads[6].repeats=2;
  pads[1].pitch=5;
  const {data}=renderCuts(sound,cuts,pads,jungle,bpm,.12);
  const print=soundAsset("Canopy cuts",data,sound.rate,"experiment",sound,"Reverse 8, roll 7, pitch 2 up five semitones");
  const chop=trackFromPatch(samplePatch(print.name,print,sound),4);
  const bar="57"+" .".repeat(15);
  const rest="."+" .".repeat(15);
  straight.pattern=stage<4 ? bar : [bar,rest,rest,rest].join(" | ");
  chop.pattern=[rest,bar,bar,bar].join(" | ");
  straight.gain=.2;
  chop.gain=.12;
  const sub=bassPatch(basses[0],false);
  sub.settings.volume=1;
  const bass=trackFromPatch(sub,5);
  bass.pattern="33 . . 33 . . . . 36 . . . 31 . . . | 29 . . . . . 29 . 36 . 36 . . . 31 .";
  bass.gain=.95;
  const kick=instrumentState("kick",6);
  kick.pattern="1000000000100000 | 1000001000000000";
  kick.gain=.08;
  rack.tracks=[piano,air,straight,chop,bass,kick].slice(0,stage);
  if(stage===6){
    piano.insert="Delay";
    air.insert="Reverb";
    bass.insert="Sidechain";
    bass.effect={...duck,threshold:-42};
    bass.pattern=[rest,rest,bass.pattern].join(" | ");
    kick.pattern="0000000000000000 | 0000000000000000 | "+kick.pattern;
    chop.pattern=[rest,bar,bar,"57 . . . . . . . 69 . . . . . . ."].join(" | ");
  }
  return rack;
}
