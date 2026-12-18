import { savedSamplers } from "./patch-library.js";
import { openScore } from "./score-workbench.js";
import { dreamCandidate } from "./dream.js";
import { fmPresets } from "./fm.js";
import { midiLimit, readMidi, scoreFromMidi } from "./midi.js";
import type { NativePatch } from "./native-patch.js";
import { openArrangement } from "./rack-ui.js";
import { scorePractice } from "./score-practice.js";
import { scoreRack } from "./score-player.js";
import { presetPatch, presets } from "./synth-presets.js";
import { $, routeSignal } from "./ui.js";

export function midiLab() {
  const dream = [dreamCandidate(3, false), dreamCandidate(3, true)];
  const dreamStart = location.hash === "#MIDI/dream";
  $("content").innerHTML=`
    <h1>Local MIDI</h1>
    <p>Open a Standard MIDI file on this device. Format 0 or 1 · 1 MiB · 10 minutes.</p>
    <label>Open MIDI <input type="file" id="midi" accept=".mid,.midi,audio/midi"></label>
    <p id="file-status" role="status"></p>
    <section id="selection" hidden>
      <div class="row"><label>Track<select id="track"></select></label>
      <label>Channel<select id="channel"></select></label>
      <label>Instrument<select id="instrument"><optgroup label="Synth 01">${presets.map(p=>`<option>${p.name}</option>`).join("")}</optgroup><optgroup label="Synth 02 · FM">${fmPresets.map(p=>`<option>${p.name}</option>`).join("")}</optgroup><optgroup label="After the Rain">${dream.map(p=>`<option>${p.name}</option>`).join("")}</optgroup></select></label></div>
      <p id="summary"></p>
      <div id="guide"></div>
      <div class="row"><button id="midi-score">Edit score</button><button id="map">Open score in Rack</button></div>
    </section>
    <details><summary>File limits</summary>Up to 32 tracks, 4096 notes and 50,000 events. Quarter-note timing only. Bend, aftertouch, programs and SysEx are ignored. Choose one part to preserve channel-specific pedal and expression.</details>`;
  const file = $<HTMLInputElement>("midi");
  const track = $<HTMLSelectElement>("track");
  const channel = $<HTMLSelectElement>("channel");
  const instrument = $<HTMLSelectElement>("instrument");
  instrument.selectedIndex = dreamStart ? presets.length + fmPresets.length : 5;
  const signal = routeSignal();
  const samplers = new Map<string, NativePatch>();
  void savedSamplers().then(saved => {
    if (signal.aborted || !saved.length) return;
    const group = document.createElement("optgroup");
    group.label = "Saved samplers";
    for (const patch of saved) {
      const value = "sampler:" + patch.id;
      samplers.set(value, patch);
      group.append(new Option(patch.name, value));
    }
    instrument.append(group);
  }).catch(() => { /* MIDI can still use the built-in instruments. */ });
  let active: AbortController | undefined;
  signal.addEventListener("abort", () => active?.abort(), { once: true });
  let revision = 0;
  file.onchange = async () => {
    const source = file.files?.[0];
    const request = ++revision;
    active?.abort();
    $("selection").hidden = true;
    $("file-status").textContent = "";
    if (!source) return;
    try {
      if (source.size > midiLimit) throw Error("Choose a file up to 1 MiB.");
      const bytes = await source.arrayBuffer();
      if (signal.aborted || revision !== request) return;
      const imported = readMidi(new Uint8Array(bytes));
      const options = (values: number[]) => [new Option("All", "0"), ...[...new Set(values)].sort((a, b) => a - b).map(n => new Option(String(n), String(n)))];
      track.replaceChildren(...options(imported.notes.map(n => n.track)));
      const inTrack = () => imported.notes.filter(n => !+track.value || +track.value === n.track);
      function update() {
        active?.abort();
        active = new AbortController();
        const map = $<HTMLButtonElement>("map");
        try {
          const document = scoreFromMidi(imported, source!.name, +track.value, +channel.value);
          const score = { document };
          $("summary").textContent = `${document.phrases[0].notes.length} notes · starts at ${imported.bpm.toFixed(1)} BPM`;
          const candidate = dream[instrument.selectedIndex - presets.length - fmPresets.length];
          const fm = fmPresets[instrument.selectedIndex - presets.length]?.settings;
          const meta = { version: 2 as const, id: crypto.randomUUID(), name: instrument.value };
          const patch: NativePatch = samplers.get(instrument.value) ?? candidate ?? (fm ? { ...meta, instrument: "fm", settings: fm } :
            { ...meta, instrument: "synth", settings: { ...presetPatch(instrument.selectedIndex), mono: false } });
          scorePractice($("guide"), score, patch, active.signal);
          $("midi-score").onclick = () => openScore(score, patch);
          $<HTMLButtonElement>("midi-score").disabled = false;
          map.disabled = false;
          map.onclick = () => openArrangement(scoreRack(score, patch));
        } catch (error) {
          $("summary").textContent = (error as Error).message;
          $("guide").replaceChildren();
          map.disabled = true;
          $<HTMLButtonElement>("midi-score").disabled = true;
        }
      }
      function tracks() {
        channel.replaceChildren(...options(inTrack().map(n => n.channel)));
        update();
      }
      track.onchange = tracks;
      channel.onchange = instrument.onchange = update;
      $("selection").hidden = false;
      tracks();
    } catch (error) {
      if (!signal.aborted && revision === request) $("file-status").textContent = (error as Error).message;
    }
  };
}
