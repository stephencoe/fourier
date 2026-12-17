import { canopy, keys, pianoPatch } from "./canopy.js";
import { openNative } from "./native-patch-ui.js";
import { guideMarkup, performanceGuide } from "./performance.js";
import { openArrangement } from "./rack-ui.js";
import { createSynth } from "./synth.js";
import { $, value } from "./ui.js";

const stages=[
  ["Piano","Notice how the gaps make room for the answer at the end."],
  ["Atmosphere","Long tails connect the short taps without filling every gap with a new attack."],
  ["Straight break","Listen for the quiet snare between louder hits. It pulls the groove forward."],
  ["Chopped break","Bar one stays straight. Listen for the reversed eighth slice and double hits from bar two."],
  ["Sub","The low notes change the harmony under the repeating piano."],
  ["Full arrangement","The break turns in bar two. Bass and kick enter in bar three. A pitched retrigger overlaps the last bar while the kick ducks the sub."],
];

export function jungleLab() {
  $("content").innerHTML=`
    <h1>003 · Canopy</h1>
    <div class="row"><label>Build the jungle track<select id="build">
      ${stages.map(([name],i)=>`<option>${i+1} · ${name}</option>`).join("")}</select></label>
      <button id="full-rack">Open this stage in Rack</button></div>
    <p id="reason"></p>
    ${guideMarkup}
    <div class="row"><button id="rain">Edit piano</button><a href="#Breaks">Slice the source rhythm</a>
    <a href="#Bass">Compare bass layers</a></div>
    <p>Open the full arrangement in Rack and use Solo to hear one part. Edit its notes or open the instrument. To replace a part, mute it and add another patch.</p>
    <details><summary>Intuition · Let the drums answer</summary>Try a two-note answer during the last bar. What changes if you leave that bar empty?</details>
    <details><summary>Science · Space between hits</summary>The upper notes have a sharp start and the mist fades slowly. A kick and sub compete for the same low space. Each kick briefly lowers the bass so both shapes come through.</details>
    <details><summary>Engineering · Follow the layers</summary>Three Synth 01 patches, two printed drum loops and a kick share the Rack clock. The guide rebuilds the loops at your practice tempo. After transfer the samples stay at that tempo. Compare delay on piano, room on mist and sidechain on bass with Bypass.</details>
    <details><summary>Listening reference · grown-ups</summary>Original music and synthesis inspired by the layering in <a href="https://open.spotify.com/track/6tkNpYnAeGfANgcpLC8x8r">DJ SS · The Lighter ↗ (explicit)</a>. No recording or melody was borrowed. For another take on space around drums, listen for the contrast in Omni Trio’s Renegade Snares.</details>`;
  const build=$<HTMLSelectElement>("build");
  build.selectedIndex=5;
  $<HTMLInputElement>("pace").value="168";
  const arrangement=()=>canopy(value("pace"),build.selectedIndex+1);
  const clear=performanceGuide(keys,4,(_,listen,band)=>{
    const rack=arrangement();
    for(const track of rack.tracks) track.mute=track.id===1 ? !listen : !band;
    return rack;
  },audio=>createSynth(audio,pianoPatch().settings,audio.destination,false));
  function explain(){
    clear();
    $("reason").textContent=stages[build.selectedIndex][1]+" Press Listen to phrase.";
  }
  build.onchange=explain;
  $("rain").onclick=()=>openNative(pianoPatch());
  $("full-rack").onclick=()=>openArrangement(arrangement());
  explain();
}
