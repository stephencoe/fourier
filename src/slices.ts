import { defaultDrumKit, drumRate, renderDrum } from "./drum-kit.js";
import { nextSeed } from "./grains.js";
import { sampleSpeed } from "./patch-library.js";
import { soundAsset, type SoundAsset } from "./workspace.js";

export function streetBreak(bpm=120) {
  const data = new Float32Array(Math.round(drumRate * 240 / bpm));
  const voices = defaultDrumKit.voices.map((v,i) => renderDrum(v,i+1));
  function hit(step:number, voice:number, gain:number) {
    const at = Math.round(step * data.length / 16);
    const x = voices[voice];
    for (let i=0; i<x.length && i+at<data.length; i++) data[at+i] += x[i]*gain;
  }
  for (const beat of [0,6,10]) hit(beat,0,1);
  for (const beat of [4,12]) hit(beat,1,1);
  for (const beat of [3,9,14,15]) hit(beat,1,beat===15 ? .6 : .26);
  for (let i=0;i<16;i+=2) hit(i,2,.6);
  return soundAsset(`Street lights · ${bpm} BPM`,data,drumRate,"synthesis");
}

export function boundaries({data,rate}:SoundAsset, detect=false) {
  const cuts = [0];
  if (detect) {
    const hop = Math.round(rate*.005);
    let floor = 0;
    for (let i=0;i<data.length;i+=hop) {
      let peak = 0;
      for (let j=i;j<Math.min(i+hop,data.length);j++) peak=Math.max(peak,Math.abs(data[j]));
      if (peak>Math.max(.008,floor*2) && i-cuts.at(-1)!>=rate*.05 && data.length-i>=rate*.02 && cuts.length<16)
        cuts.push(i);
      floor = Math.max(peak,floor*.8);
    }
  } else {
    const count = Math.min(8,data.length);
    for (let i=1;i<count;i++) cuts.push(Math.floor(i*data.length/count));
  }
  return [...cuts,data.length];
}

export function variation(seed:number,count:number) {
  return Array.from({length:16},(_,i) => {
    seed=nextSeed(seed);
    return i%4===0 ? i/2%count : Math.floor(seed/2**32*count);
  });
}

export const jungle = [0,1,2,2,0,3,2,7,0,5,6,1,2,7,6,6];
export const cleanPad = () => ({pitch:0, reverse:false, repeats:1});
export type Pad = ReturnType<typeof cleanPad>;

export function renderCuts(sound:SoundAsset,cuts:number[],pads:Pad[],steps:number[],bpm:number,shuffle:number) {
  const step = sound.rate*15/bpm;
  const data = new Float32Array(Math.round(step*steps.length));
  const at = Array.from({length:steps.length+1},(_,i) =>
    i===steps.length ? data.length : Math.round(step*(i+(i%2)*shuffle)));
  steps.forEach((index,i) => {
    if (index<0) return;
    const {pitch,reverse,repeats} = pads[index];
    const rate = sampleSpeed(pitch,0);
    const width = (at[i+1]-at[i])/repeats;
    for (let r=0;r<repeats;r++) {
      const start = Math.round(at[i]+width*r);
      const size = Math.min(Math.round(at[i]+width*(r+1))-start, Math.ceil((cuts[index+1]-cuts[index])/rate));
      for (let j=0;j<size;j++) {
        const pos = reverse ? cuts[index+1]-1-j*rate : cuts[index]+j*rate;
        const safe = Math.max(cuts[index],Math.min(cuts[index+1]-1,pos));
        const left = Math.floor(safe);
        const right = Math.min(cuts[index+1]-1,left+1);
        const fade = Math.min(1,j/(sound.rate*.002),(size-1-j)/(sound.rate*.002));
        data[start+j] = fade*(sound.data[left]+(sound.data[right]-sound.data[left])*(safe-left));
      }
    }
  });
  return {data,at};
}
