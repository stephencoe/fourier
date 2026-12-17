import { headphonesEnabled } from "./listening.js";
import { basses, bassPatch, bassRack, bassVoice, beating, riff } from "./bass.js";
import { spectrum } from "./dsp.js";
import { openNative } from "./native-patch-ui.js";
import { openArrangement } from "./rack-ui.js";
import { bindKeyboard, keyboardMarkup } from "./synth-keys.js";
import { noteFrequency } from "./synth-voice.js";
import { $, chart, context, labels, onRouteExit, plot, routeSignal, slider, value } from "./ui.js";

export function bassLab() {
  $("content").innerHTML=`
    <h1>Bass Laboratory</h1>
    <div class="row"><button id="riff">Play riff</button><button id="hush">Stop</button>
    <label>Sound<select id="bass">${basses.map(p=>`<option>${p.name}</option>`).join("")}</select></label>
    <label>Listen to<select id="layer"><option>Both layers</option><option>Sub only</option><option>Harmonics only</option></select></label>
    <label><input type="checkbox" id="wide"> Stereo</label>
    <label><input type="checkbox" id="phone"> Small speaker</label></div>
    <p>On a phone, try Small speaker to lift the upper layer an octave. Hold A1 (H) to hear a slow pulse on Reese.</p>
    <div class="synth-keys" id="low-keys">${keyboardMarkup()}</div>
    <div class="row">${slider("spread","Detune (cents)",0,80,0)}${slider("move","Filter movement (cents)",0,2400,0,10)}${slider("push","Drive",1,8,1,.1)}</div>
    <div class="row"><button id="low">Edit sub</button><button id="high">Edit harmonics</button><button id="pair">Open both in Rack</button></div>
    <p>Rack keeps the two dry patches and upper drive. Stereo and Small speaker are for this comparison only.</p>
    <p id="beat"></p>
    ${chart("low-wave","Waveform · first 80 ms")}${chart("low-spectrum","Spectrum · 0–750 Hz")}${chart("beats","Amplitude over two seconds")}
    <details><summary>Intuition · Where did the bass go?</summary>Small speakers struggle to move enough air for a deep note. Try the upper layer alone. Your ear can follow the tune from higher multiples even when the bottom disappears.</details>
    <details><summary>Science · Count the swells</summary>Two close pitches drift in and out of step. Count the pulses each second to hear their frequency difference. Growl also sweeps a filter 3½ times per second.</details>
    <details><summary>Engineering · Fold to mono</summary>The sub stays centred. The right upper voice arrives 6 ms later. Small speaker in mono removes this offset to prevent cancellation and raises the upper filter cutoff to at least 600 Hz. Averaging left and right can cancel some harmonics. Compare the held-note plots, which show the left output in stereo and the limited mono mix after averaging. Drive bends the upper waveform before the spread.</details>`;
  const preset=$<HTMLSelectElement>("bass");
  const layer=$<HTMLSelectElement>("layer");
  const settings=()=>({...basses[preset.selectedIndex],detune:value("spread"),movement:value("move"),drive:value("push")});
  const phone=$<HTMLInputElement>("phone");
  const smallSpeaker=()=>phone.checked && !headphonesEnabled() && layer.selectedIndex!==1;
  const make=(audio:BaseAudioContext)=>bassVoice(audio,settings(),layer.selectedIndex,$<HTMLInputElement>("wide").checked,smallSpeaker());
  let live:ReturnType<typeof make>|undefined;
  let note=33, revision=0, timer=0, redraw=0;
  let rendering=false;
  const held=new Map<string,number>();
  const signal=routeSignal();
  function stop(){
    clearTimeout(timer);
    timer=0;
    held.clear();
    live?.dispose();
    live=undefined;
  }
  function start(){
    const audio=context();
    void audio.resume();
    live??=make(audio);
    return live.voices;
  }
  async function inspect(){
    redraw=0;
    if (rendering || signal.aborted) return;
    rendering=true;
    const id=revision;
    try {
      const p=settings();
      $("beat").textContent=`Held note · ${noteFrequency(note).toFixed(1)} Hz sub · ${layer.selectedIndex===1 ? "upper layer muted" : beating(note+(smallSpeaker()?12:0),p.detune).toFixed(2)+" beats/s between upper oscillators"}`;
      const audio=new OfflineAudioContext(2,96000,48000);
      const voice=make(audio);
      voice.voices.forEach(v=>v.scheduleNote(note,0,2));
      const data=await audio.startRendering().then(buffer=>buffer.getChannelData(0)).finally(voice.dispose);
      if(id!==revision || signal.aborted) return;
      plot("low-wave",data.slice(0,3840).map(x=>x*4));
      plot("low-spectrum",spectrum(data,16384).slice(0,256).map(x=>Math.min(1,x*4)),true);
      plot("beats",Float32Array.from({length:960},(_,i)=>Math.max(...data.subarray(i*100,i*100+100).map(Math.abs))*4),true);
    } finally {
      rendering=false;
      if (id!==revision && !redraw && !signal.aborted) queuePreview();
    }
  }
  function queuePreview() {
    revision++;
    clearTimeout(redraw);
    redraw=window.setTimeout(() => {
      void inspect().catch(error => {
        if (!signal.aborted) console.error("Bass preview unavailable",error);
      });
    },120);
  }
  const clear=bindKeyboard($("low-keys"),()=>1,signal,(token,n)=>{
    if (timer) stop();
    held.set(token,n);
    note=n;
    start().forEach(v=>v.noteOn(token,n));
    queuePreview();
  },token=>{
    held.delete(token);
    live?.voices.forEach(v=>v.noteOff(token));
    const next=Array.from(held.values()).at(-1);
    if (next!==undefined && next!==note) {
      note=next;
      queuePreview();
    }
  },stop);
  function update(){
    clear();
    phone.disabled=headphonesEnabled() || layer.selectedIndex===1;
    labels();
    queuePreview();
  }
  function load(){
    const p=basses[preset.selectedIndex];
    for(const [id,n] of Object.entries({spread:p.detune,move:p.movement,push:p.drive})) $<HTMLInputElement>(id).valueAsNumber=n;
    update();
  }
  preset.onchange=load;
  for(const id of ["layer","wide","phone","spread","move","push"]) $(id).oninput=update;
  $("riff").onclick=()=>{
    clear();
    const voices=start();
    const at=context().currentTime+.04;
    const step=15/132;
    riff.forEach((n,i)=>{if(n!==null) voices.forEach(v=>v.scheduleNote(n,at+i*step,.7*step));});
    timer=window.setTimeout(stop,2300);
  };
  $("hush").onclick=clear;
  $("low").onclick=()=>openNative(bassPatch(settings(),false));
  $("high").onclick=()=>openNative(bassPatch(settings(),true));
  $("pair").onclick=()=>openArrangement(bassRack(settings()));
  $("headphones").addEventListener("listeningchange",update,{signal});
  onRouteExit(()=>{clearTimeout(redraw); clear();});
  load();
}
