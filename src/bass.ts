import { connectEffect, defaultSaturation } from "./effects.js";
import { newRack, trackFromPatch } from "./rack-session.js";
import { createSynth, startingPatch } from "./synth.js";
import { noteFrequency } from "./synth-voice.js";

export const basses = [
  { name:"Garage sub", detune:0, movement:0, drive:1 },
  { name:"Reese", detune:32, movement:180, drive:2 },
  { name:"Jungle growl", detune:14, movement:2200, drive:6 },
];
export type Bass = typeof basses[number];
export const riff = [33,null,33,null,null,36,38,null,33,null,null,40,null,36,31,null];
export const beating = (note:number,cents:number) => noteFrequency(note+12)*(2**(cents/1200)-1);

export function bassPatch(p:Bass,upper:boolean) {
  const settings=startingPatch();
  settings.mono=true;
  settings.envelope.release=.16;
  if (upper) {
    const clean=p.name===basses[0].name;
    const [a,b]=settings.oscillators;
    a.wave=b.wave=clean ? "triangle" : "sawtooth";
    a.octave=b.octave=1;
    a.level=b.level=clean ? .13 : .48;
    settings.detune=p.detune;
    Object.assign(settings.filter,{bypass:false,cutoff:clean ? 240 : 550,resonance:2});
    Object.assign(settings.lfo,{rate:3.5,filter:p.movement});
  }
  return {version:2,instrument:"synth",settings,id:crypto.randomUUID(),name:p.name+(upper ? " · harmonics" : " · sub")} as const;
}

export function bassRack(p:Bass) {
  const rack=newRack();
  rack.bpm=132;
  rack.tracks=[false,true].map((upper,i)=>{
    const track=trackFromPatch(bassPatch(p,upper),i+1);
    track.pattern=riff.map(n=>n??".").join(" ");
    if(upper) {
      track.insert="Saturation";
      track.effect={...defaultSaturation,drive:p.drive};
      track.gain=.32;
    }
    return track;
  });
  return rack;
}

// A delayed copy of the upper layer goes to the right ear only.
// Folding the same channels together preserves the centred fundamental.
// This listening option leaves the saved patch and the sub frequency intact.
export function monitorPatch(p:Bass, upper:boolean, phone:boolean) {
  const {settings} = bassPatch(p,upper);
  if (phone && upper) {
    for (const osc of settings.oscillators) {
      osc.octave = 2;
      if (p.name === basses[0].name) osc.level = .55;
    }
    settings.filter.cutoff = Math.max(settings.filter.cutoff, 600);
  }
  return settings;
}

export function bassVoice(audio:BaseAudioContext,p:Bass,layer:number,stereo:boolean,phone=false) {
  const bus=audio.createGain();
  // Recover headroom reserved for polyphony in these two mono voices.
  bus.gain.value=12;
  const limit=audio.createWaveShaper();
  limit.curve=Float32Array.from({length:1025},(_,i)=>.22*Math.tanh((i/512-1)*4));
  bus.connect(limit).connect(audio.destination);
  const sub=audio.createGain();
  sub.gain.value=layer===2 ? 0 : .6;
  sub.connect(bus);
  const input=audio.createGain();
  const high=audio.createGain();
  high.gain.value=layer===1 ? 0 : .32;
  const effect=connectEffect(audio,input,high,{...defaultSaturation,drive:p.drive});
  const delay=audio.createDelay();
  delay.delayTime.value=phone && !stereo ? 0 : .006;
  const merge=audio.createChannelMerger(2);
  high.connect(merge,0,0);
  high.connect(delay).connect(merge,0,1);
  bus.channelCountMode="explicit";
  bus.channelCount=stereo ? 2 : 1;
  merge.connect(bus);
  const voices=[sub,input].map((out,i)=>createSynth(audio,monitorPatch(p,!!i,phone),out,false));
  return {
    voices,
    dispose(){
      voices.forEach(v=>v.dispose());
      effect.dispose();
      for(const node of [bus,limit,sub,input,high,delay,merge]) node.disconnect();
    },
  };
}
