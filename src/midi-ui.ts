import { dreamCandidate } from "./dream.js";
import { createPhysical } from "./physical.js";
import { createFM, fmPresets } from "./fm.js";
import { midiLimit, midiPatterns, readMidi } from "./midi.js";
import { guideMarkup, performanceGuide } from "./performance.js";
import { newRack, trackFromPatch } from "./rack-session.js";
import { openArrangement } from "./rack-ui.js";
import { presetPatch, presets } from "./synth-presets.js";
import { createSynth } from "./synth.js";
import { $, routeSignal } from "./ui.js";

export function midiLab() {
  const dream = [dreamCandidate(3, false), dreamCandidate(3, true)];
  const dreamStart = location.hash === "#MIDI/dream";
  $("content").innerHTML=`
    <h1>Local MIDI</h1>
    <p>Choose a Standard MIDI file on this device. Nothing is uploaded. Format 0 or 1 · 1 MiB · 10 minutes.</p>
    <label>Open MIDI <input type="file" id="midi" accept=".mid,.midi,audio/midi"></label>
    <p id="file-status" role="status"></p>
    <section id="selection" hidden>
      <div class="row"><label>Track<select id="track"></select></label>
      <label>Channel<select id="channel"></select></label>
      <label>Instrument<select id="instrument"><optgroup label="Synth 01">${presets.map(p=>`<option>${p.name}</option>`).join("")}</optgroup><optgroup label="Synth 02 · FM">${fmPresets.map(p=>`<option>${p.name}</option>`).join("")}</optgroup><optgroup label="After the Rain">${dream.map(p=>`<option>${p.name}</option>`).join("")}</optgroup></select></label></div>
      <p id="summary"></p>
      <div id="guide"></div>
      <p>Listen plays chords with up to eight physical or Synth 01 voices, or six FM voices including release tails. While stopped, practise chord tones one by one. Play along follows the clock.</p>
      <h2>Arrange in Rack</h2>
      <p>First four 4/4 bars · nearest sixteenth · fixed gates and initial tempo · up to three notes per step, MIDI 24–84. Loud hits get an accent marker. Printed dynamics and tempo changes stay in practice.</p>
      <button id="map">Open in Rack</button>
    </section>
    <details><summary>File limits</summary>Up to 32 tracks, 4096 notes and 50,000 events. Quarter-note timing only. Controllers including sustain, bends, aftertouch, programs, meter and SysEx are ignored. Drum channels play as pitches.</details>`;
  const file=$<HTMLInputElement>("midi");
  const track=$<HTMLSelectElement>("track");
  const channel=$<HTMLSelectElement>("channel");
  const instrument=$<HTMLSelectElement>("instrument");
  instrument.selectedIndex=dreamStart ? presets.length + fmPresets.length : 5;
  const signal=routeSignal();
  let active:AbortController|undefined;
  signal.addEventListener("abort",()=>active?.abort());
  let revision=0;
  file.onchange=async()=>{
    const source=file.files?.[0];
    const request=++revision;
    active?.abort();
    $("selection").hidden=true;
    $("file-status").textContent="";
    if (!source) return;
    try {
      if (source.size>midiLimit) throw Error("Choose a file up to 1 MiB.");
      const bytes=await source.arrayBuffer();
      if (signal.aborted || revision!==request) return;
      const {notes,bpm,division}=readMidi(new Uint8Array(bytes));
      const options=(values:number[])=>[new Option("All","0"),...[...new Set(values)].sort((a,b)=>a-b).map(n=>new Option(String(n),String(n)))];
      track.replaceChildren(...options(notes.map(n=>n.track)));
      const inTrack=()=>notes.filter(n=>!+track.value || +track.value===n.track);
      function update() {
        active?.abort();
        active=new AbortController();
        const events=inTrack().filter(n=>!+channel.value || +channel.value===n.channel);
        const {patterns,skipped}=midiPatterns(events,division);
        const rackTempo=Math.max(60,Math.min(180,Math.round(bpm)));
        $("summary").textContent=`${events.length} notes · starts at ${bpm.toFixed(1)} BPM · Rack ${rackTempo} BPM, ${skipped} notes omitted`;
        const candidate = dream[instrument.selectedIndex - presets.length - fmPresets.length];
        const fm = candidate?.instrument === "fm" ? candidate.settings : fmPresets[instrument.selectedIndex-presets.length]?.settings;
        const settings=presetPatch(fm || candidate ? 0 : instrument.selectedIndex);
        settings.mono=false;
        $("guide").innerHTML=guideMarkup.replace("Tempo (BPM)","Speed (%)");
        $("band").parentElement!.hidden=true;
        const pace=$<HTMLInputElement>("pace");
        pace.min="25"; pace.max="100"; pace.value="100";
        const voice=(audio:AudioContext)=>{
          if (candidate?.instrument === "physical") {
            const engine = createPhysical(audio, audio.destination);
            return {
              ...engine,
              noteOn: (token: string, note: number) => engine.noteOn(token, note, candidate.settings),
              scheduleNote: (note: number, time: number, duration: number, velocity: number) =>
                engine.scheduleNote(note, candidate.settings, time, duration, velocity),
            };
          }
          if (!fm) return createSynth(audio,settings,audio.destination,false);
          const engine=createFM(audio,audio.destination);
          return {
            ...engine,
            noteOn:(token:string,note:number)=>engine.noteOn(token,note,fm),
            scheduleNote:(note:number,time:number,duration:number,velocity:number)=>
              engine.scheduleNote(note,fm,time,duration,velocity),
          };
        };
        performanceGuide(events.map(e=>e.note),4,{events,signal:active.signal,instrument:voice},voice);
        const map=$<HTMLButtonElement>("map");
        map.disabled=!patterns.length;
        map.onclick=()=>{
          const rack=newRack();
          rack.bpm=rackTempo;
          rack.tracks=patterns.map((pattern,i)=>{
            const meta={version:2 as const,id:crypto.randomUUID(),name:instrument.value};
            const lane=trackFromPatch(candidate ? { ...candidate, ...meta } : fm ? {...meta,instrument:"fm",settings:fm} :
              {...meta,instrument:"synth",settings},i+1);
            lane.pattern=pattern;
            return lane;
          });
          openArrangement(rack);
        };
      }
      function tracks() {
        channel.replaceChildren(...options(inTrack().map(n=>n.channel)));
        update();
      }
      track.onchange=tracks;
      channel.onchange=instrument.onchange=update;
      $("selection").hidden=false;
      tracks();
    } catch (error) {
      if (!signal.aborted && revision===request) $("file-status").textContent=(error as Error).message;
    }
  };
}
