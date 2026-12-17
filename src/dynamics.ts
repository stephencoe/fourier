export interface Dynamics {
  kind: "Compression" | "Sidechain";
  threshold:number;
  ratio:number;
  attack:number;
  release:number;
  mix:number;
}
export const compressor:Dynamics={kind:"Compression",threshold:-28,ratio:4,attack:6,release:65,mix:1};
export const duck:Dynamics={...compressor,kind:"Sidechain",threshold:-36,ratio:8};
export const dynamicsFields=[
  ["threshold","Threshold (dBFS)",-54,-6,1],
  ["ratio","Ratio",1,16,1],
  ["attack","Gain smoothing (ms)",1,80,1],
  ["release","Detector smoothing (ms)",10,300,1],
  ["mix","Mix",0,1,.01],
] as const;
export function reduction(level:number,p:Dynamics) {
  const over=Math.max(0,20*Math.log10(level)-p.threshold);
  return 1-10**(-over*(1-1/p.ratio)/20);
}

export function dynamics(audio:BaseAudioContext,input:AudioNode,output:AudioNode,p:Dynamics,key?:AudioNode) {
  function smooth(ms:number) {
    const pole=Math.exp(-1000/(audio.sampleRate*ms));
    return audio.createIIRFilter([1-pole],[1,-pole]);
  }
  const detector=smooth(p.release);
  const control=smooth(p.attack);
  const rectify=audio.createWaveShaper();
  rectify.curve=Float32Array.from({length:8193},(_,i)=>Math.abs(i/4096-1));
  const curve=audio.createWaveShaper();
  curve.curve=Float32Array.from({length:8193},(_,i)=>-p.mix*reduction(Math.abs(i/4096-1),p));
  const gain=audio.createGain();
  const trigger=p.kind==="Sidechain" ? key : input;
  trigger?.connect(rectify);
  rectify.connect(detector).connect(curve).connect(control).connect(gain.gain);
  input.connect(gain).connect(output);
  return {
    detector,control,
    dispose(){
      trigger?.disconnect(rectify);
      input.disconnect(gain);
      for(const node of [gain,rectify,detector,curve,control]) node.disconnect();
    },
  };
}
