import { createAcid } from "./acid.js";
import { arrangements } from "./arrangements.js";
import { connectEffect, defaultDelay } from "./effects.js";
import { openNative } from "./native-patch-ui.js";
import { guideMarkup, performanceGuide } from "./performance.js";
import { instruments, parseRackPattern } from "./rack-instruments.js";
import { openArrangement } from "./rack-ui.js";
import { candidate, production, studies, type Study } from "./studies.js";
import { createSynth } from "./synth.js";
import { $, value } from "./ui.js";

export function study(id:Study) {
  const item = studies[id];
  let step = 4;
  let alternate = true;
  const layers = [...arrangements[id].stages,"Effects"];
  $("content").innerHTML = `
    <h1>${item.title}</h1>
    <div class="row">${Object.values(studies).map(s=>`<a href="#${s.route}">${s.title}</a>`).join("")}</div>
    <h2>Reference &amp; target</h2>
    <p><a href="${item.url}" target="_blank" rel="noopener">${item.reference} (Spotify)</a> · ${item.target}</p>
    <p>Original phrase · synthesis hypotheses awaiting listening review.</p>
    <h2>Build the sound</h2>
    <div class="row"><button id="back-stage">Previous stage</button>
    <label>Sound stage<select id="stage">${item.stages.map((s,i)=>`<option>${i+1} · ${s}</option>`).join("")}</select></label>
    <button id="next-stage">Next stage</button></div>
    <p id="hint"></p>
    <div class="row"><button id="a">A · Study solo</button><button id="b">B · Candidate solo</button>
    <button id="edit">Edit dry patch</button></div>
    <h2>Guided performance</h2>${guideMarkup}
    <h2>Build the arrangement</h2>
    <div class="row"><label>Layers<select id="layers">${layers.map((s,i)=>`<option>${i+1} · ${s}</option>`).join("")}</select></label>
    <button id="mix">Hear layers</button><button id="send">Open in Rack</button></div>
    <p>Each column is a bar. Stripes show attacks. Mixer changes apply on replay.</p>
    <label><input id="detail" type="checkbox"> Show MIDI notes and rests</label>
    <div style="overflow:auto"><table id="score" class="compact"></table></div>
    <h2>Explore further</h2><div class="row">
    ${id==="acid"?'<a href="#AcidStudy">Original spectrum study &amp; WAV export</a>':id==="canopy"?'<a href="#Breaks">Slice the break</a><a href="#Bass">Shape the sub</a>':'<a href="#Effects">Explore echoes</a>'}
    <a href="#Instruments">Saved patches</a></div>`;
  const stage = $<HTMLSelectElement>("stage");
  const layer = $<HTMLSelectElement>("layers");
  const band = $<HTMLInputElement>("band");
  layer.selectedIndex = 4;
  $<HTMLInputElement>("pace").value = String(item.bpm);
  const initial = production(id,step,alternate,item.bpm);
  const phrase = parseRackPattern(initial.tracks[item.lead].type,initial.tracks[item.lead].pattern).map(e=>e.note);
  const score = $("score");
  $<HTMLInputElement>("detail").onchange=()=>score.classList.toggle("compact");
  score.innerHTML = "<thead><tr><th>Entry</th><th>Mute</th><th>Solo</th>"+[1,2,3,4].map(i=>`<th aria-label="Bar ${i}">${i}</th>`).join("")+"</tr></thead>";
  const rows = initial.tracks.map((t,i)=>{
    const row = document.createElement("tr");
    const name = t.type==="sample" && t.parameters.sample===1 ? "Clap" : t.native?.name ?? t.patch?.name ?? instruments[t.type].name;
    const events = parseRackPattern(t.type,t.pattern);
    row.innerHTML = `<th>${t.layer} · ${name}</th><td><input aria-label="Mute ${name}" type="checkbox"></td><td><input aria-label="Solo ${name}" type="checkbox"></td>`+
      [0,1,2,3].map(bar=>`<td style="white-space:nowrap;font-family:monospace">${Array.from({length:16},(_,i)=>{
        const n = events[(bar*16+i)%events.length].note;
        return `<span class="${n===null?"rest":"hit"}">${n===null?"·":n||"×"}</span>`;
      }).join(" ")}</td>`).join("");
    score.append(row);
    return row;
  });
  const patch = () => candidate(id,step,alternate);
  function config() {
    const rack = production(id,step,alternate,value("pace"));
    rack.stage = layer.selectedIndex+1;
    rack.tracks.forEach((t,i)=>{
      const [mute,solo] = rows[i].querySelectorAll("input");
      t.mute = mute.checked;
      t.solo = solo.checked;
    });
    return rack;
  }
  const clear = performanceGuide(phrase,4,(_,listen,backing)=>{
    const rack = config();
    if (!backing) rack.stage = 5;
    rack.tracks.forEach((t,i)=>{
      if (!backing) { t.solo=false; t.mute=true; }
      if (i===item.lead) t.mute = !listen || (backing && t.mute);
    });
    return rack;
  },(audio,bpm)=>{
    const p = patch();
    const out = audio.createGain();
    out.gain.value=.23;
    const fx=connectEffect(audio,out,audio.destination,step===4 && id!=="acid"?defaultDelay:undefined);
    fx.tempo(audio.currentTime,15/bpm);
    const close=()=>{fx.dispose();out.disconnect();};
    if (p.instrument==="synth") {
      const synth=createSynth(audio,p.settings,out,false);
      return {...synth,dispose(){synth.dispose();close();}};
    }
    if (p.instrument!=="acid") throw Error("Expected lead patch");
    const acid=createAcid(audio,out,p.settings,audio.currentTime);
    return {
      noteOn(_:string,note:number){acid.schedule([{note,accent:false,slide:false}],0,p.settings,audio.currentTime,15/bpm);},
      noteOff(){},dispose(){acid.dispose(audio.currentTime);close();}
    };
  },position=>rows.forEach(row=>{
    const previous=row.querySelector("mark");
    if (previous) previous.replaceWith(...previous.childNodes);
    if (position<0) return;
    const cell=row.querySelectorAll("span")[position];
    const mark=document.createElement("mark");
    cell.replaceWith(mark);
    mark.append(cell);
  }));
  function select(index:number) {
    clear();
    stage.selectedIndex=step=index;
    $<HTMLButtonElement>("back-stage").disabled=!step;
    $<HTMLButtonElement>("next-stage").disabled=step===4;
    $("hint").textContent=item.hints[step];
    $("a").setAttribute("aria-pressed",String(!alternate));
    $("b").setAttribute("aria-pressed",String(alternate));
    rows.forEach((row,i)=>row.style.opacity=initial.tracks[i].layer>layer.selectedIndex+1?".5":"1");
  }
  stage.onchange=()=>select(stage.selectedIndex);
  layer.onchange=()=>select(step);
  $("back-stage").onclick=()=>select(step-1);
  $("next-stage").onclick=()=>select(step+1);
  function play(backing:boolean) { band.checked=backing; $("hear").click(); }
  $("a").onclick=()=>{alternate=false;select(step);play(false);};
  $("b").onclick=()=>{alternate=true;select(step);play(false);};
  $("mix").onclick=()=>play(true);
  $("send").onclick=()=>openArrangement(config());
  $("edit").onclick=()=>openNative(patch());
  select(step);
}
