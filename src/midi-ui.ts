import { dreamCandidate } from "./dream.js";
import { createPhysical } from "./physical.js";
import { createFM, fmPresets } from "./fm.js";
import { midiLimit, readMidi, scoreFromMidi } from "./midi.js";
import { scorePhrase, scoreTime, soundingNotes } from "./music-score.js";
import type { NativePatch } from "./native-patch.js";
import { guideMarkup, performanceGuide } from "./performance.js";
import { openArrangement } from "./rack-ui.js";
import { scoreRack } from "./score-player.js";
import { presetPatch, presets } from "./synth-presets.js";
import { createSynth } from "./synth.js";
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
      <button id="map">Open score in Rack</button>
    </section>
    <details><summary>File limits</summary>Up to 32 tracks, 4096 notes and 50,000 events. Quarter-note timing only. Bend, aftertouch, programs and SysEx are ignored. Choose one part to preserve channel-specific pedal and expression.</details>`;
  const file = $<HTMLInputElement>("midi");
  const track = $<HTMLSelectElement>("track");
  const channel = $<HTMLSelectElement>("channel");
  const instrument = $<HTMLSelectElement>("instrument");
  instrument.selectedIndex = dreamStart ? presets.length + fmPresets.length : 5;
  const signal = routeSignal();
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
          const phrase = scorePhrase(document);
          const timing = scoreTime(document);
          const events = soundingNotes(phrase).map(n => ({
            note: n.pitch, tick: n.tick, duration: timing.at(n.tick + n.duration) - timing.at(n.tick),
          }));
          $("summary").textContent = `${events.length} notes · starts at ${imported.bpm.toFixed(1)} BPM`;
          const candidate = dream[instrument.selectedIndex - presets.length - fmPresets.length];
          const fm = fmPresets[instrument.selectedIndex - presets.length]?.settings;
          const meta = { version: 2 as const, id: crypto.randomUUID(), name: instrument.value };
          const patch: NativePatch = candidate ?? (fm ? { ...meta, instrument: "fm", settings: fm } :
            { ...meta, instrument: "synth", settings: { ...presetPatch(instrument.selectedIndex), mono: false } });
          $("guide").innerHTML = guideMarkup.replace("Tempo (BPM)", "Speed (%)");
          $("band").parentElement!.hidden = true;
          const pace = $<HTMLInputElement>("pace");
          pace.min = "25"; pace.max = "100"; pace.value = "100";
          const voice = (audio: AudioContext) => {
            if (patch.instrument === "physical") {
              const engine = createPhysical(audio, audio.destination);
              return { ...engine, noteOn: (token: string, note: number) => engine.noteOn(token, note, patch.settings) };
            }
            if (patch.instrument === "fm") {
              const engine = createFM(audio, audio.destination);
              return { ...engine, noteOn: (token: string, note: number) => engine.noteOn(token, note, patch.settings) };
            }
            if (patch.instrument !== "synth") throw Error("Invalid MIDI practice instrument.");
            return createSynth(audio, patch.settings, audio.destination, false);
          };
          performanceGuide(events.map(e => e.note), 4, {
            events, signal: active.signal, rack(speed, listen) {
              const rack = scoreRack(score, patch, 0, undefined, speed);
              rack.tracks[0].mute = !listen;
              return rack;
            },
          }, voice);
          map.disabled = false;
          map.onclick = () => openArrangement(scoreRack(score, patch));
        } catch (error) {
          $("summary").textContent = (error as Error).message;
          $("guide").replaceChildren();
          map.disabled = true;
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
