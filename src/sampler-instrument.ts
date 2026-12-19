import { contextSoundEditor } from "./context-sound-editor.js";
import { loadRecordedInstrument, recordedInstruments, type RecordedInstrument } from "./instrument-library.js";
import { importSfz } from "./sfz-import.js";
import { importAudio } from "./audio-source.js";
import { emptyScore, pitchName } from "./music-score.js";
import { bindNativeActions, nativeActions, takeNative } from "./native-patch-ui.js";
import type { NativePatch } from "./native-patch.js";
import { createSampler } from "./sampler.js";
import { readSampler, recordingAsset, recordingBytes, samplerRecording, samplerBytes, samplerCount, samplerRegionSeconds, samplerSettings, samplerVoices, samplerZone,
  zoneSelector, type SamplerRecording, type SamplerZone } from "./sampler-settings.js";
import { openScore } from "./score-workbench.js";
import { bindKeyboard, keyboardMarkup } from "./synth-keys.js";
import { $, chart, context, plot, routeSignal } from "./ui.js";
import { handoff, rememberSound, soundAsset, workspace } from "./workspace.js";

const keyFields = [
  ["root", "Root MIDI note", 0, 127], ["low", "Lowest MIDI note", 0, 127], ["high", "Highest MIDI note", 0, 127],
  ["quiet", "Lowest velocity", 1, 127], ["loud", "Highest velocity", 1, 127], ["cycle", "Round-robin group", 0, 128],
] as const;
const frameFields = [["start", "Start"], ["end", "End"], ["loop-start", "Loop start"], ["loop-end", "Loop end"]] as const;
const envFields = [
  ["attack", "Attack (s)", .002, 2], ["decay", "Decay (s)", .002, 4], ["sustain", "Sustain", 0, 1],
  ["release", "Release (s)", .005, 4],
] as const;
const octaves = Array.from({ length: 10 }, (_, i) => `<option ${i === 4 ? "selected" : ""}>${i}</option>`).join("");

export function samplerInstrument() {
  const recalled = takeNative("sampler");
  let settings = recalled?.instrument === "sampler" ? recalled.settings : samplerSettings();
  const transferred = workspace()?.sound;
  const signal = routeSignal();
  $("content").innerHTML = `
    <h1>Sampler 01</h1>
    <div class="row transport"><button id="sampler-play">Play mapped note</button><button id="sampler-stop">Stop</button>
      <button id="sampler-context-edit">Edit sound</button>
      ${location.hash.endsWith("/from-kit") ? '<a href="#InstrumentBuilder">Return to kit</a>' : ""}</div>
    <div class="synth-keys" id="sampler-keys" role="group" aria-label="Sampler keyboard">${keyboardMarkup()}</div>
    <div class="row">
      <label>Octave <select id="sampler-octave" data-note-shortcuts>${octaves}</select></label>
      <label>Play velocity <input id="sampler-velocity" type="number" min="1" max="127" value="90"></label>
    </div>
    <p id="sampler-status" role="status"></p>
    <p>Map notes from an instrument, a voice or an everyday sound. <a href="#Factory">Record a sound</a></p>
    <div class="row"><label>Recorded instruments <select id="sampler-library">
      ${Object.entries(recordedInstruments).map(([id, entry]) => `<option value="${id}">${entry.name}</option>`).join("")}</select></label>
      <button id="sampler-load">Load instrument</button></div>
    <details open><summary>Source and sample mapping</summary>
      <div class="row">
        <label>Add recordings <input id="sampler-files" type="file" accept="audio/*,.wav,.mp3,.flac,.ogg" multiple></label>
        ${transferred ? '<button id="sampler-workspace">Map workspace sound</button>' : ''}
      </div>
      <details><summary>Import local SFZ</summary>
        <p>Choose an SFZ and its PCM WAV samples. Use the folder picker for relative paths.</p>
        <div class="row"><label>SFZ and WAV files <input id="sampler-sfz" type="file" accept=".sfz,.wav" multiple></label>
          <label>SFZ folder <input id="sampler-sfz-folder" type="file" webkitdirectory multiple></label></div>
      </details>
      <p>Map a quiet and a loud recording of the same note to different velocity ranges, then change play velocity and listen.</p>
      <p id="sampler-credit" hidden></p>
      <div id="sampler-map-panel" hidden>
        <div class="sampler-map-label">Velocity 127</div>
        <div id="sampler-map" role="group" aria-label="Pitch and velocity zones"></div>
        <div class="sampler-map-label">Velocity 1 <span>MIDI pitch 0–127, left to right</span></div>
        <div class="row">
          <label>Zone <select id="sampler-zone"></select></label>
          <button id="sampler-copy">Duplicate zone</button><button id="sampler-remove">Remove zone</button>
        </div>
        <div class="synth-controls">
          <label>Recording <select id="sampler-recording"></select></label>
          ${keyFields.map(([key, title, min, max]) =>
            `<label>${title} <input id="sampler-${key}" type="number" min="${min}" max="${max}"></label>`).join("")}
        </div>
        <p>Overlaps use the first zone. Zones with the same nonzero round-robin group take turns when they both match.</p>
        ${chart("sampler-wave", "Recording waveform")}
        <div class="synth-controls">
          <label><input id="sampler-loop" type="checkbox"> Loop during note and release</label>
          ${frameFields.map(([key, title]) =>
            `<label>${title} (s) <input id="sampler-${key}" type="number" min="0" step="any"></label>`).join("")}
        </div>
        <button id="sampler-apply-zone">Apply zone settings</button>
        <button id="sampler-inspect-source">Inspect recording</button>
        <button id="sampler-kit-source">Make a kit from recording</button>
      </div>
    </details>
    <details><summary>Shape and filter</summary>
      <div class="synth-controls">
        ${envFields.map(([key, title, min, max]) =>
          `<label>${title} <input id="sampler-${key}" type="number" min="${min}" max="${max}" step=".001"></label>`).join("")}
        <label>Polyphony <input id="sampler-polyphony" type="number" min="1" max="${samplerVoices}"></label>
        <label><input id="sampler-filter" type="checkbox"> Low-pass filter</label>
        <label>Cutoff (Hz) <input id="sampler-cutoff" type="number" min="80" max="20000"></label>
        <label>Resonance (Q) <input id="sampler-resonance" type="number" min=".1" max="14" step="any"></label>
      </div>
      <button id="sampler-apply-shape">Apply shape</button>
      <p>Use Rack to give each sampler lane its own insert effects and delay send.</p>
    </details>
    <div class="row"><button id="sampler-score">Compare on the same score</button>
      <button id="sampler-print">Inspect rendered note</button></div>
    ${nativeActions}
  `;
  const editor = contextSoundEditor($("content"));
  let selected = 0;
  let live: ReturnType<typeof createSampler> | undefined;
  let bus: GainNode | undefined;
  let busy = false;
  const input = (key: string) => $<HTMLInputElement>("sampler-" + key);
  const select = (key: string) => $<HTMLSelectElement>("sampler-" + key);
  const tell = (message: string) => { $("sampler-status").textContent = message; };
  const button = (key: string) => $<HTMLButtonElement>("sampler-" + key);
  select("octave").value = String(settings.auditionOctave ?? 4);
  const velocity = () => Math.min(127, Math.max(1, input("velocity").valueAsNumber || 90)) / 127;
  const patch = (id: string, name: string): NativePatch => ({
    version: 2, id, instrument: "sampler", name, settings: readSampler({ ...settings, auditionOctave: +select("octave").value }),
  });
  const named = () => patch(recalled?.id ?? crypto.randomUUID(), $<HTMLInputElement>("native-name").value.trim() || "Sampler 01");
  function stop() {
    live?.dispose();
    bus?.disconnect();
    live = bus = undefined;
  }
  signal.addEventListener("abort", stop, { once: true });
  function engine() {
    const audio = context();
    if (!live) {
      bus = audio.createGain();
      bus.gain.value = .3;
      bus.connect(audio.destination);
      live = createSampler(audio, bus, settings, tell);
    }
    void audio.resume().catch(() => { stop(); tell("Audio unavailable."); });
    return { audio, live };
  }
  const panic = bindKeyboard($("sampler-keys"), () => +select("octave").value, signal,
    (token, note) => {
      if (!settings.zones.length) { tell("Add a recording to play."); return; }
      const level = velocity();
      if (!settings.zones.some(zone => note >= zone.low && note <= zone.high &&
          Math.round(level * 127) >= zone.quiet && Math.round(level * 127) <= zone.loud)) {
        tell(`${note <= 127 ? pitchName(note) : "That key"} has no sample mapping at this octave and velocity.`);
        return;
      }
      tell("");
      engine().live.noteOn(token, note, level);
    }, token => live?.noteOff(token), stop);
  button("stop").onclick = () => { panic(); editor.stopAudition(); };
  select("octave").onchange = panic;
  button("context-edit").onclick = () => {
    const zone = settings.zones[selected];
    if (!zone) return;
    panic();
    const recording = settings.recordings[zone.recording];
    const original = recording.source
      ? settings.recordings.find(item => item.source?.id === recording.source?.originId)
      : recording;
    editor.open({
      name: zone.name ?? recording.name, label: "Sampler voice", sound: recordingAsset(recording),
      origin: original && recordingAsset(original), settings, zone, pitched: true, velocity: velocity(), trigger: button("context-edit"),
      apply(updated) {
        settings = readSampler({ ...settings, zones: settings.zones.map(item => item === zone ? updated : item) });
        show();
        tell("Sound updated.");
      },
    });
  };
  button("play").onclick = () => {
    const zone = settings.zones[selected];
    const note = Math.max(zone.low, Math.min(zone.high, zone.root));
    const playback = engine();
    playback.live.scheduleNote(note, playback.audio.currentTime, .7, velocity());
  };
  function show() {
    const zone = settings.zones[selected];
    $("sampler-map-panel").hidden = !zone;
    const credit = $("sampler-credit");
    credit.hidden = !settings.credit;
    credit.textContent = settings.credit ?? "";
    for (const id of ["sampler-play", "sampler-context-edit", "sampler-score", "sampler-print", "native-save", "native-rack", "native-apply", "native-export"])
      $<HTMLButtonElement>(id).disabled = !zone || busy;
    button("load").disabled = input("sfz").disabled = input("sfz-folder").disabled = busy;
    input("files").disabled = busy || settings.recordings.length >= samplerCount || settings.zones.length >= samplerCount;
    if ($("sampler-workspace")) button("workspace").disabled = input("files").disabled;
    button("copy").disabled = settings.zones.length >= samplerCount;
    for (const [key] of envFields) input(key).value = String(settings.envelope[key]);
    input("cutoff").value = String(settings.filter.cutoff);
    input("resonance").value = String(settings.filter.resonance);
    input("polyphony").value = String(settings.polyphony);
    input("filter").checked = !settings.filter.bypass;
    if (!zone) return;
    const options = settings.zones.map((item, index) => {
      const label = `${index + 1} · ${settings.recordings[item.recording].name} · ${pitchName(item.root)}`;
      return new Option(label, String(index));
    });
    select("zone").replaceChildren(...options);
    select("zone").selectedIndex = selected;
    $("sampler-map").replaceChildren(...settings.zones.map((item, i) => {
      const key = document.createElement("button");
      key.type = "button";
      key.title = options[i].text;
      key.setAttribute("aria-label", `${options[i].text}, MIDI ${item.low}–${item.high}, velocity ${item.quiet}–${item.loud}`);
      key.setAttribute("aria-pressed", String(i === selected));
      key.style.left = `${100 * item.low / 128}%`;
      key.style.width = `${100 * (item.high + 1 - item.low) / 128}%`;
      key.style.top = `${100 * (127 - item.loud) / 127}%`;
      key.style.height = `${100 * (item.loud + 1 - item.quiet) / 127}%`;
      key.style.setProperty("--root-note", `${100 * Math.max(0, Math.min(1, (item.root + .5 - item.low) / (item.high + 1 - item.low)))}%`);
      key.onclick = () => { selected = i; show(); select("zone").focus(); };
      return key;
    }));
    select("recording").replaceChildren(...settings.recordings.map((item, i) => new Option(item.name, String(i))));
    select("recording").selectedIndex = zone.recording;
    for (const [key] of keyFields) input(key).value = String(zone[key]);
    showRecording(zone);
  }
  function showRecording(zone: SamplerZone) {
    const recording = settings.recordings[zone.recording];
    $("sampler-waveTitle").textContent = recording.name;
    plot("sampler-wave", recording.data);
    input("loop").checked = !!zone.loop;
    const frames = [zone.start, zone.end, zone.loop?.start ?? zone.start, zone.loop?.end ?? zone.end];
    frameFields.forEach(([key], i) => {
      input(key).value = (frames[i] / recording.rate).toFixed(7);
      input(key).max = String(recording.data.length / recording.rate);
    });
  }
  select("zone").onchange = () => { selected = +select("zone").value; show(); };
  select("recording").onchange = () => {
    const index = +select("recording").value;
    showRecording(samplerZone(index, settings.recordings[index].data.length));
  };
  button("apply-zone").onclick = () => {
    const recording = +select("recording").value;
    const frame = (key: string) => Math.round(input(key).valueAsNumber * settings.recordings[recording].rate);
    const zone = { ...settings.zones[selected], recording } as SamplerZone;
    for (const [key] of keyFields) zone[key] = input(key).valueAsNumber;
    zone.start = frame("start");
    zone.end = frame("end");
    if (input("loop").checked) delete zone.oneShot;
    zone.loop = input("loop").checked ? { start: frame("loop-start"), end: frame("loop-end") } : undefined;
    const zones = [...settings.zones];
    zones[selected] = zone;
    try { settings = readSampler({ ...settings, zones }); panic(); show(); tell("Zone updated."); }
    catch (error) { tell((error as Error).message); }
  };
  button("apply-shape").onclick = () => {
    const valid = ["polyphony", "cutoff", "resonance", ...envFields.map(([key]) => key)]
      .every(key => input(key).checkValidity() && Number.isFinite(input(key).valueAsNumber));
    if (!valid) { tell("Enter a value within each shape control’s limits."); return; }
    settings = { ...settings, envelope: { ...settings.envelope },
      polyphony: input("polyphony").valueAsNumber,
      filter: { bypass: !input("filter").checked, cutoff: input("cutoff").valueAsNumber, resonance: input("resonance").valueAsNumber } };
    for (const [key] of envFields) settings.envelope[key] = input(key).valueAsNumber;
    panic();
    tell("Shape updated.");
  };
  button("copy").onclick = () => { settings.zones.push(structuredClone(settings.zones[selected])); selected = settings.zones.length - 1; panic(); show(); };
  button("remove").onclick = () => {
    const [{ recording }] = settings.zones.splice(selected, 1);
    if (!settings.zones.some(zone => zone.recording === recording)) {
      settings.recordings.splice(recording, 1);
      for (const zone of settings.zones) if (zone.recording > recording) zone.recording--;
    }
    selected = Math.max(0, Math.min(selected, settings.zones.length - 1));
    panic(); show(); (settings.zones.length ? select("zone") : input("files")).focus();
  };
  function add(recordings: SamplerRecording[]) {
    if (recordingBytes(settings.recordings) + recordingBytes(recordings) > samplerBytes)
      throw Error("Sampler audio exceeds 6 MiB.");
    const start = settings.recordings.length;
    selected = settings.zones.length;
    settings = { ...settings, recordings: [...settings.recordings, ...recordings],
      zones: [...settings.zones, ...recordings.map((recording, i) => samplerZone(start + i, recording.data.length))] };
    panic(); show(); tell(`Added ${recordings.length} recording${recordings.length === 1 ? "" : "s"}.`);
  }
  async function replace(load: () => Promise<{ settings: typeof settings; name: string }>) {
    if (busy) return;
    if (settings.zones.length && !confirm("Replace the current sampler mapping? Save it first if you want to keep it.")) return;
    busy = true;
    show();
    tell("Loading recordings…");
    try {
      const instrument = await load();
      if (signal.aborted) return;
      panic();
      settings = instrument.settings;
      selected = Math.max(0, settings.zones.findIndex(zone => zone.root === 60));
      const octave = Math.max(0, Math.min(9, Math.floor(settings.zones[selected].root / 12) - 1));
      select("octave").value = String(octave);
      $<HTMLInputElement>("native-name").value = instrument.name;
      tell(`${instrument.name} ready to play.`);
    } catch (error) { if (!signal.aborted) tell((error as Error).message); }
    finally { busy = false; if (!signal.aborted) show(); }
  }
  button("load").onclick = () => void replace(() => loadRecordedInstrument(select("library").value as RecordedInstrument, signal));
  for (const key of ["sfz", "sfz-folder"]) input(key).onchange = () => {
    const files = Array.from(input(key).files ?? []);
    input(key).value = "";
    if (files.length) void replace(() => importSfz(files, signal));
  };
  input("files").onchange = async () => {
    const files = Array.from(input("files").files ?? []);
    input("files").value = "";
    if (!files.length || busy) return;
    if (files.length + Math.max(settings.zones.length, settings.recordings.length) > samplerCount) {
      tell("Use up to 128 zones and recordings."); return;
    }
    busy = true;
    show();
    try {
      const recordings: SamplerRecording[] = [];
      let bytes = recordingBytes(settings.recordings);
      for (const file of files) {
        const { data, rate } = await importAudio(file);
        const recording = samplerRecording(soundAsset(file.name, data, rate, "file"));
        if (signal.aborted) return;
        bytes += recording.data.byteLength;
        if (bytes > samplerBytes) throw Error("Sampler audio exceeds 6 MiB.");
        recordings.push(recording);
      }
      add(recordings);
    } catch (error) { if (!signal.aborted) tell((error as Error).message); }
    finally { busy = false; if (!signal.aborted) show(); }
  };
  if (transferred) button("workspace").onclick = () => {
    try { add([samplerRecording(transferred)]); }
    catch (error) { tell((error as Error).message); }
  };
  function sendRecording(target: "Microscope" | "Factory") {
    const recording = settings.recordings[settings.zones[selected].recording];
    if (recording.rate > 48000) { tell("The workspace accepts recordings up to 48 kHz."); return; }
    handoff(recordingAsset(recording), target);
  }
  button("inspect-source").onclick = () => sendRecording("Microscope");
  button("kit-source").onclick = () => sendRecording("Factory");
  button("print").onclick = async () => {
    if (busy) return;
    const current = named();
    if (current.instrument !== "sampler") return;
    busy = true;
    show();
    try {
      const rate = 48000;
      const zone = current.settings.zones[selected];
      const note = Math.max(zone.low, Math.min(zone.high, zone.root));
      const force = velocity();
      const played = zoneSelector(current.settings.zones)(note, Math.round(127 * force));
      if (!played) throw Error("The note and velocity do not match a zone.");
      const original = recordingAsset(current.settings.recordings[played.recording]);
      const duration = played.oneShot && played.pitchMode === "preserve"
        ? samplerRegionSeconds(current.settings.recordings[played.recording], played, note)
        : 5;
      const audio = new OfflineAudioContext(1, Math.max(1, Math.ceil(rate * duration)), rate);
      createSampler(audio, audio.destination, current.settings, reason => { throw Error(reason); }).scheduleNote(note, 0, .7, force);
      const buffer = await audio.startRendering();
      if (!signal.aborted) {
        rememberSound(original);
        handoff(soundAsset(current.name, buffer.getChannelData(0), rate, "experiment",
          original, `Sampler 01 · ${pitchName(note)} · velocity ${Math.round(force * 127)} · mapped envelope and filter`),
          "Microscope", original);
      }
    } catch (error) { if (!signal.aborted) tell((error as Error).message); }
    finally { busy = false; if (!signal.aborted) show(); }
  };
  button("score").onclick = () => {
    const document = emptyScore("Same phrase, different sources", 96, 2);
    const root = settings.zones[selected].root;
    for (const [i, offset] of [0, 4, 7, 9, 7, 4, 2, 0].entries()) {
      document.phrases[0].notes.push({ tick: i * document.ppq, duration: Math.floor(.78 * document.ppq),
        pitch: Math.min(127, root + offset), velocity: [68, 87, 105, 78][i % 4] });
    }
    openScore({ document }, named());
  };
  bindNativeActions(recalled?.name ?? "Sampler 01", patch, recalled?.id);
  show();
}
