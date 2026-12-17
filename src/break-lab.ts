import { samplePatch, savePatch } from "./patch-library.js";
import { addPatchToRack } from "./rack-ui.js";
import { boundaries, cleanPad, jungle, renderCuts, streetBreak, variation } from "./slices.js";
import { soundPicker, soundSelector } from "./sound-selector.js";
import { $, chart, context, labels, onRouteExit, plot, plotColour, slider, value } from "./ui.js";
import { soundAsset } from "./workspace.js";

export function breakLab() {
  let sound = streetBreak();
  let cuts = boundaries(sound);
  let pads = cuts.slice(1).map(cleanPad);
  let steps = [...jungle];
  let selected = 0;
  let source: AudioBufferSourceNode | undefined;
  let frame = 0;
  $("content").innerHTML = `
    <h1>Breakbeat slicing</h1>
    <div class="row"><button id="chop">Jungle loop</button><button id="raw">Original</button>
      <button id="silence">Stop</button><button id="restore">Reset demo</button></div>
    ${chart("break-wave","Tap a slice to hear it")}
    <div class="row"><button id="grid">Even slices</button><button id="detect">Find attacks</button>
      <label>Start frame <input type="number" id="cut" step="1"></label></div>
    <div id="pads" class="break-grid"></div>
    <div class="row">${slider("pitch","Pitch (semitones)",-12,12,0)}
      <label><input id="flip" type="checkbox"> Reverse</label>
      <label>Hits per step<select id="hits"><option>1</option><option>2</option><option>4</option></select></label></div>
    <p>Pick a pad, then tap steps to place it. Tap again for a rest.</p>
    <div class="break-grid" id="break-steps"></div>
    <div class="row">${slider("speed","Tempo (BPM)",80,180,168)}${slider("swing","Shuffle (%)",0,45,10)}
    <label>Seed <input id="seed" type="number" value="27"></label><button id="vary">Vary</button></div>
    <p>Keep a one-bar sample with its original source. Slice edits are baked in. Match Rack tempo to keep it in time.</p>
    <div class="row"><button id="keep">Save instrument</button><button id="send">Add to Rack</button></div>
    <p role="status" id="result"></p>
    ${soundPicker}
    <details><summary>Intuition · Make a jungle break</summary>Start with even slices. Keep the kick on step one, put snare 3 just before the beat and double the last hit. Can you make the rhythm turn around?</details>
    <details><summary>Science · Where does a hit start?</summary>Even cuts follow time. Find attacks looks for a sudden jump in loudness. A quiet ghost hit can hide behind a ringing drum. Move the start frame to rescue it.</details>
    <details><summary>Engineering · Rate and edges</summary>Scan speed is 2 raised to semitones divided by 12. An octave up reads twice as fast and lasts half as long. Each step trims excess audio. Two millisecond fades soften clicks at both edges. Attack detection compares 5 ms peaks with twice the recent decaying peak and keeps up to 16 slices.</details>`;
  const wave = $<HTMLCanvasElement>("break-wave");
  const cut = $<HTMLInputElement>("cut");
  const flip = $<HTMLInputElement>("flip");
  const hits = $<HTMLSelectElement>("hits");
  function draw(active=-1,step=-1) {
    plot("break-wave",sound.data);
    const ctx = wave.getContext("2d")!;
    cuts.slice(0,-1).forEach((x,i) => {
      const scale = wave.width/sound.data.length;
      ctx.fillStyle = plotColour("trace-accent");
      ctx.fillRect(x*scale,0,2,wave.height);
      if (i===active || i===selected) {
        ctx.globalAlpha=i===active ? .48 : .15;
        ctx.fillRect(x*scale,0,(cuts[i+1]-x)*scale,wave.height);
        ctx.globalAlpha=1;
      }
      $("pads").children[i].classList.toggle("sounding",active===i);
    });
    Array.from($("break-steps").children).forEach((el,i)=>el.classList.toggle("sounding",step===i));
  }
  function stop() {
    cancelAnimationFrame(frame);
    source?.stop();
    source?.disconnect();
    source=undefined;
    if ($("pads").childElementCount===pads.length) draw();
  }
  function play(data:Float32Array,at:number[],order:number[],loop=true) {
    stop();
    picker.stop();
    const audio=context();
    void audio.resume();
    const node=source=audio.createBufferSource();
    node.buffer=audio.createBuffer(1,data.length,sound.rate);
    node.buffer.getChannelData(0).set(data);
    node.loop=loop;
    const volume=audio.createGain();
    volume.gain.value=.38;
    node.connect(volume).connect(audio.destination);
    const start=audio.currentTime;
    node.onended=()=>{ volume.disconnect(); if(source===node) stop(); };
    node.start(start);
    let last=-1;
    function tick() {
      const pos=(audio.currentTime-start)*sound.rate%data.length;
      const i=at.findIndex(x=>x>pos)-1;
      if(i!==last) draw(order[i],order===steps ? i : -1);
      last=i;
      frame=requestAnimationFrame(tick);
    }
    tick();
  }
  function choose(i:number) {
    selected=i;
    cut.disabled=i===0;
    cut.min=String(i ? cuts[i-1]+1 : 0);
    cut.max=String(cuts[i+1]-1);
    cut.value=String(cuts[i]);
    flip.checked=pads[i].reverse;
    hits.value=String(pads[i].repeats);
    $<HTMLInputElement>("pitch").value=String(pads[i].pitch);
    Array.from($("pads").children).forEach((el,j)=>el.setAttribute("aria-pressed",String(j===i)));
    labels();
    draw();
  }
  function audition(i:number) {
    choose(i);
    const duration=(cuts[i+1]-cuts[i])*2**(-pads[i].pitch/12);
    const {data,at}=renderCuts(sound,cuts,pads,[i],sound.rate*15/Math.max(1,duration),0);
    play(data,at,[i],false);
  }
  function sequence() {
    $("break-steps").replaceChildren(...steps.map((n,i)=>{
      const button=document.createElement("button");
      function refresh() {
        button.textContent=steps[i]<0 ? "–" : String(steps[i]+1);
        button.ariaLabel=`Step ${i+1}, ${steps[i]<0 ? "rest" : "pad "+button.textContent}`;
      }
      refresh();
      button.onclick=()=>{stop(); steps[i]=steps[i]===selected ? -1 : selected; refresh();};
      return button;
    }));
  }
  function reset(detect=false) {
    stop();
    cuts=boundaries(sound,detect);
    pads=cuts.slice(1).map(cleanPad);
    steps=jungle.map(i=>i%pads.length);
    $("pads").replaceChildren(...pads.map((_,i)=>{
      const button=document.createElement("button");
      button.textContent="Pad "+(i+1);
      button.onclick=()=>audition(i);
      return button;
    }));
    sequence();
    choose(0);
  }
  const picker=soundSelector(sound,next=>{sound=next; reset();},stop);
  wave.onclick=e=>audition(Math.max(0,cuts.findIndex(x=>x>e.offsetX/wave.clientWidth*sound.data.length)-1));
  cut.onchange=()=>{stop(); if(cut.checkValidity() && cut.value) cuts[selected]=cut.valueAsNumber; choose(selected);};
  for(const id of ["pitch","flip","hits","speed","swing"]) $(id).oninput=()=>{
    stop();
    pads[selected]={pitch:value("pitch"),reverse:flip.checked,repeats:Number(hits.value)};
    labels();
  };
  $("vary").onclick=()=>{stop(); steps=variation(value("seed"),pads.length); sequence();};
  $("grid").onclick=()=>reset();
  $("detect").onclick=()=>reset(true);
  $("restore").onclick=()=>{
    for(const id of ["speed","swing","seed"]) {
      const input=$<HTMLInputElement>(id);
      input.value=input.defaultValue;
    }
    picker.load(streetBreak());
  };
  const render=()=>renderCuts(sound,cuts,pads,steps,value("speed"),value("swing")/100);
  $("raw").onclick=()=>play(sound.data,cuts,pads.map((_,i)=>i));
  $("chop").onclick=()=>{const {data,at}=render(); play(data,at,steps);};
  $("silence").onclick=()=>{stop(); picker.stop();};
  for(const id of ["keep","send"]) $(id).onclick=async()=>{
    stop();
    const bpm=value("speed");
    const name="Chopped break · "+bpm+" BPM";
    const patch=samplePatch(name,soundAsset(name,render().data,sound.rate,"experiment",sound,"Slice and resequence"),sound);
    const status=$("result");
    try {
      if(id==="send") addPatchToRack(patch,"57"+" .".repeat(15),bpm);
      else { await savePatch(patch); status.textContent="Saved in Instruments."; }
    } catch(error) {status.textContent=(error as Error).message;}
  };
  reset();
  onRouteExit(stop);
}
