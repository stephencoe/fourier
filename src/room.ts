export interface RoomSettings { kind:"Reverb"; decay:number; mix:number }
export const room: RoomSettings = {kind:"Reverb",decay:1.4,mix:.34};
export const roomFields = [
  ["decay","Decay to −60 dB (seconds)",.2,3,.05],
  ["mix","Room mix",0,1,.01],
] as const;

// Diffuse finite impulse with three early wall reflections.
// Normalize energy so longer tails don't simply make a louder room.
export function roomImpulse(rate:number, seconds:number) {
  const data=new Float32Array(Math.ceil(rate*seconds));
  let seed=29, energy=0;
  for(let i=Math.round(.022*rate);i<data.length;i++){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    data[i]=(seed/2**31-1)*10**(-3*i/data.length);
    energy+=data[i]**2;
  }
  for(let i=0;i<data.length;i++) data[i]*=.8/Math.sqrt(energy);
  [.012,.018,.021].forEach((t,i)=>data[Math.round(t*rate)]=.4-.08*i);
  return data;
}
