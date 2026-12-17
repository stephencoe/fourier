import { $ } from "./ui.js";

type Step = [route:string, objective:string, comparison:string, next:string, action?:string];
export const paths: {name:string; steps:Step[]}[] = [
  {name:"Oscillator to finished track",steps:[
    ["Oscillators","Find a bright tone","Switch sine to square at 220 Hz. Odd harmonics give the square its edge.","Play this tone","patch-tone"],
    ["Instruments","Give it a shape","Compare a short and long release on the same key. The tail fills the gap after you lift.","Add patch to Rack","rack-draft-patch"],
    ["Rack","Finish a four-bar loop","Solo your tone, then restore the drums. Leave rests where the snare answers. Export the arrangement to keep it.","Explore Rack"],
  ]},
  {name:"Voice recording to playable drum kit",steps:[
    ["Microscope","Record a short syllable","Play the whole word and then just the consonant. A sharp start makes a clearer hit.","Make a kit","send-source"],
    ["Factory","Play your voice as drums","Tap the kick and hat. Filtering one source separates the thump from the hiss. Select a favourite pad.","Play this pad","patch-pad"],
    ["Instruments","Tune your hit","Compare two keys an octave apart. Faster playback shortens the hit. Save your patch for another beat.","Explore Instruments"],
  ]},
  {name:"Jungle production",steps:[
    ["Canopy","Find the break","Compare piano alone with the full band. Hear how the short gaps leave space for the drums.","Slice a fresh break"],
    ["Breaks","Turn the rhythm around","Compare Original and Jungle loop. Reverse a pad and listen for the attack moving to the end.","Add cuts to Rack","send"],
    ["Rack","Balance the break","Solo the cuts, then add bass. Match the printed tempo so the next downbeat lands cleanly.","Explore Rack"],
  ]},
  {name:"Classic synth reconstruction",steps:[
    ["Night","Find the pluck","Compare the saw and the filtered stage. Short decay leaves room for an echo.","Edit this patch","edit"],
    ["InstrumentSynth","Tune the tail","Tap a key with short then long release. Choose where the next attack stays clear.","Add patch to Rack","native-rack"],
    ["Rack","Give the pluck a reply","Compare the lead dry and with Delay. The repeats fall between the written notes.","Explore Rack"],
  ]},
  {name:"From physics to instrument",steps:[
    ["InstrumentPhysical","Excite a virtual object","Play Nylon pluck, then move the pluck towards the end. Listen for changes to the higher notes within the sound.","Send the rendered note through circuits","physical-circuit"],
    ["CircuitLab","Shape the voltage","Compare the filter and diode stages. Select Full chain output when you are ready to carry the sound forward.","Inspect the circuit output","circuit-inspect"],
    ["Microscope","Change one band","Draw a region over the upper frequencies. Compare dry and processed playback, then make the processed audio playable.","Make the processed instrument","spectral-patch"],
    ["Instruments","Save and play","Set Original pitch to the note you printed. Save the patch, play it across the keyboard, then add it to Rack.","Add your instrument to Rack","rack-draft-patch"],
    ["Rack","Make it part of a track","Put the sample in a pattern with a bass or drum lane. Solo it to hear the processing, then hear it in the mix.","Finish"],
  ]},
];

const key="fourier.path";
function read() {
  try { return localStorage.getItem(key); } catch { return null; }
}
export function invitations() {
  const links=paths.map((path,i)=>`<a href="#${path.steps[0][0]}/${i}/0">${path.name}</a>`);
  const resume=read();
  paths.forEach((path,i)=>path.steps.forEach(([route,title],j)=>{
    if (resume===`${route}/${i}/${j}`) links.push(`<a href="#${resume}">Resume · ${title}</a>`);
  }));
  return links.join("");
}

let pending="";
export function guide(route:string) {
  const parts=location.hash.slice(1).split("/");
  if (pending && pending.split("/")[0]===route && parts.length===1) {
    history.replaceState(null,"","#"+pending);
    parts.splice(0,1,...pending.split("/"));
  }
  pending="";
  const i=Number(parts[1]), j=Number(parts[2]);
  const path=paths[i], step=path?.steps[j];
  if (!step || step[0]!==route) return;
  const [,title,listen,next,action]=step;
  const link=(n:number)=>`#${path.steps[n][0]}/${i}/${n}`;
  const panel=document.createElement("aside");
  panel.className="path";
  panel.innerHTML=`<strong>${path.name} · ${j+1}/${path.steps.length} · ${title}</strong>
    <p>${listen}</p><div class="row">
    ${j?`<a href="${link(j-1)}">Previous step</a>`:""}
    <button id="path-next">${next} →</button>
    <label><input id="remember" type="checkbox"> Remember step locally</label>
    <a href="#${route}" id="leave-path">Leave guide</a></div>`;
  $("content").prepend(panel);
  const remember=$<HTMLInputElement>("remember");
  remember.checked=!!read();
  function save() {
    try { if (remember.checked) localStorage.setItem(key,link(j).slice(1)); else localStorage.removeItem(key); }
    catch { remember.checked=false; remember.disabled=true; }
  }
  remember.onchange=save;
  if (remember.checked) save();
  function leave() {
    history.replaceState(null,"","#"+route);
    panel.remove();
  }
  $("leave-path").onclick=e=>{e.preventDefault();leave();};
  $("path-next").onclick=()=>{
    if (!path.steps[j+1]) return leave();
    if (!action) { location.hash=link(j+1); return; }
    const target=$(action) ?? (route==="Night" ? $("shape") : null);
    if (!target || target.matches(":disabled") || target.closest("[hidden]")) {
      panel.querySelector("p")!.textContent="Choose or create a patch in this tool first.";
      return;
    }
    pending=link(j+1).slice(1);
    target.click();
    if (location.hash===link(j)) pending="";
  };
}
