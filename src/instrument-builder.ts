import { icon, waveformThumbnail } from "./instrument-surface.js";
import { importAudio } from "./audio-source.js";
import { assignPad, padNotes, starterBeat } from "./builder-settings.js";
import { takeNative, takeNativeApply } from "./native-patch-ui.js";
import type { NativePatch } from "./native-patch.js";
import { downloadJSON, packPatch, savePatch } from "./patch-library.js";
import { addPatchToRack } from "./rack-ui.js";
import { recorder, type RecordingPhase } from "./record.js";
import { createSampler } from "./sampler.js";
import { readSampler, recordingAsset, samplerRecording, samplerSettings } from "./sampler-settings.js";
import { bindKeyboard, keyboardMarkup } from "./synth-keys.js";
import { $, context, decodeAudio, routeSignal } from "./ui.js";
import { connectRegion, waveformRegionMarkup } from "./waveform-region.js";
import { findSound, handoff, listSounds, recentSounds, rememberSound, soundAsset, workspace, type SoundAsset } from "./workspace.js";

type Kit = Extract<NativePatch, { instrument: "sampler" }>;
type Mode = "play" | "record" | "edit";
let working: Kit | undefined;
let saved: Kit | undefined;
let selected: number = padNotes[0];
let apply: ReturnType<typeof takeNativeApply>;
let exploration: { route: "Microscope" | "Granular"; sound: string; mode: Mode } | undefined;

export function builderReturn(route: string) {
  if (exploration?.route !== route || exploration.sound !== workspace()?.sound.id || !working) return;
  const link = document.createElement("a");
  link.href = "#InstrumentBuilder";
  link.textContent = `Return to ${working.name} · Pad ${padNotes.findIndex(note => note === selected) + 1}`;
  return link;
}

function emptyKit(): Kit {
  return { version: 2, instrument: "sampler", name: "Untitled instrument", id: crypto.randomUUID(),
    settings: { ...samplerSettings(), auditionOctave: 4, builderView: "pads" } };
}

export function instrumentBuilder(fresh: boolean) {
  if (fresh) history.replaceState(history.state, "", "#InstrumentBuilder");
  const recalled = takeNative("sampler");
  if (recalled?.instrument === "sampler" || fresh || !working) {
    const pendingApply = takeNativeApply();
    saved = recalled?.instrument === "sampler" ? recalled : undefined;
    working = saved ?? emptyKit();
    selected = padNotes[0];
    apply = pendingApply;
  }
  let mode: Mode = !fresh && !recalled ? exploration?.mode ?? "play" : "play";
  exploration = undefined;
  let kit = working;
  let phase: RecordingPhase = "idle";
  let busy = false;
  let candidate: SoundAsset | undefined;
  let live: ReturnType<typeof createSampler> | undefined;
  let bus: GainNode | undefined;
  const signal = routeSignal();
  const element = (key: string) => $("builder-" + key);
  const field = (key: string) => $<HTMLInputElement>("builder-" + key);
  const choice = (key: string) => $<HTMLSelectElement>("builder-" + key);
  const button = (key: string) => $<HTMLButtonElement>("builder-" + key);
  const tell = (message: string) => { element("status").textContent = message; };

  $("content").innerHTML = `
    <div class="surface-heading"><h1 id="builder-title"></h1><a href="${apply ? "#Rack" : "#Instruments"}">${apply ? "Return to Rack" : "Instrument library"}</a></div>
    <div class="builder-meta"><p id="builder-count"></p><p id="builder-dirty" role="status"></p></div>
    <div class="row builder-toolbar" role="group" aria-label="Instrument mode">
      <div class="surface-segments">
        <button id="builder-play">${icon("play")} Play</button><button id="builder-record">${icon("record")} Record</button><button id="builder-edit">${icon("edit")} Edit</button>
      </div>
      <button id="builder-stop" aria-label="Stop audio" title="Stop audio">${icon("stop")}</button>
    </div>
    <div class="builder-layout">
      <section aria-label="Playing surface">
        <div class="row builder-view">
          <label>Play with <select id="builder-view"><option value="pads">Drum pads</option><option value="keyboard">Keyboard</option></select></label>
          <label id="builder-octave-label">Keyboard octave <select id="builder-octave">
          ${Array.from({ length: 10 }, (_, i) => `<option>${i}</option>`).join("")}</select></label>
        </div>
        <div id="builder-pads" class="builder-pads" aria-label="Drum pads"></div>
        <div id="builder-keyboard" class="synth-keys" role="group" aria-label="Instrument keyboard">${keyboardMarkup()}</div>
      </section>
      <section class="builder-panel" aria-label="Instrument actions">
        <p id="builder-status" role="status"></p>
        <div id="builder-capture" hidden>
          <h2 id="builder-target"></h2>
          <div class="row">
            <button id="builder-mic">${icon("record")} Start recording</button>
            <button id="builder-finish" hidden>Finish recording</button>
            <button id="builder-cancel" hidden>Cancel recording</button>
          </div>
          <div id="builder-import">
            <label>Import an audio file <input id="builder-file" type="file" accept="audio/*,.wav,.mp3,.flac,.ogg"></label>
            <div class="row"><label>Available sounds <select id="builder-sounds"></select></label>
            <button id="builder-use">Preview sound</button></div>
          </div>
          <div id="builder-take" hidden>
            <h3>Trim and audition</h3>
            <label>Sound name <input id="builder-sound-name" maxlength="80"></label>
            ${waveformRegionMarkup("take-")}
            <div class="row"><button id="builder-audition">Audition trim</button>
            <button id="builder-assign">Assign sound</button><button id="builder-discard">Discard take</button></div>
          </div>
        </div>
        <div id="builder-editing" hidden>
          <label>Instrument name <input id="builder-name" maxlength="80"></label>
          <div id="builder-shaping" hidden>
            <h2 id="builder-shape-title"></h2>
            <label>Sound name <input id="builder-pad-name" maxlength="80"></label>
            <label><input type="checkbox" id="builder-unlock"> Unlock shaping</label>
            <fieldset id="builder-shape" disabled>
              <legend>Shape sound</legend>
              <div class="row">
                <label>Volume (%) <input id="builder-volume" type="number" min="0" max="100" step="1"></label>
                <label>Pitch change (semitones) <input id="builder-pitch" type="number" min="-12" max="12" step="1"></label>
              </div>
              ${waveformRegionMarkup("shape-")}
              <button id="builder-apply-shape">Apply shaping</button>
            </fieldset>
            <details><summary>Pitch and mapping</summary><p id="builder-mapping"></p></details>
          </div>
        </div>
        <div class="row" id="builder-explore" hidden>
          <button id="builder-inspect">Inspect sound</button><button id="builder-grains">Explore with grains</button>
        </div>
        <div class="row builder-actions">
          <button id="builder-save">Save instrument</button>
          <button id="builder-revert">Revert changes</button>
          <button id="builder-beat">Make a beat</button>
          <button id="builder-apply-rack" hidden></button>
        </div>
        <details><summary>Instrument file</summary>
          <button id="builder-export">Export instrument with audio</button>
        </details>
      </section>
    </div>`;

  const takeRegion = connectRegion(() => {}, "take-");
  const shapeRegion = connectRegion(() => {}, "shape-");
  const capture = recorder(decodeAudio, (data, rate) => {
    showCandidate(soundAsset(`Recording ${padNotes.findIndex(note => note === selected) + 1}`,
      data.map(frame => Math.max(-1, Math.min(1, frame))), rate, "microphone"));
  }, (next, message) => {
    phase = next;
    if (signal.aborted) return;
    tell(message);
    sync();
  });
  const stop = () => {
    live?.dispose();
    bus?.disconnect();
    live = bus = undefined;
  };
  signal.addEventListener("abort", () => { stop(); capture.cancel(); }, { once: true });
  const zone = () => kit.settings.zones.find(item => item.low === selected);
  const source = () => kit.settings.recordings[zone()!.recording];
  const padNumber = () => padNotes.findIndex(note => note === selected) + 1;
  const pending = () => busy || phase !== "idle" || !!candidate;
  function change(next: Kit) { kit = working = next; }

  function engine(settings = kit.settings) {
    const audio = context();
    if (!live) {
      bus = audio.createGain();
      bus.gain.value = .3;
      bus.connect(audio.destination);
      live = createSampler(audio, bus, settings);
    }
    void audio.resume().catch(() => { stop(); tell("Audio unavailable."); });
    return live;
  }
  const panic = bindKeyboard(element("keyboard"), () => +choice("octave").value, signal,
    (token, note) => {
      if (!pending() && mode === "play" && kit.settings.zones.some(zone => zone.low === note))
        engine().noteOn(token, note);
    }, token => live?.noteOff(token), stop);

  function sync() {
    const hasSound = !!zone();
    const filled = kit.settings.zones.length;
    const dirty = saved ? kit !== saved : filled > 0 || kit.name !== "Untitled instrument";
    const blocked = pending();
    element("title").textContent = kit.name;
    element("count").textContent = `${filled} of ${padNotes.length} sounds`;
    element("dirty").textContent = dirty ? "Unsaved changes" : saved ? apply ? "Rack lane" : "Saved on this device" : "New instrument";
    for (const value of ["play", "record", "edit"] as const) {
      button(value).setAttribute("aria-pressed", String(mode === value));
      button(value).disabled = blocked;
    }
    const keyboard = kit.settings.builderView === "keyboard" && mode === "play";
    choice("view").value = kit.settings.builderView ?? "pads";
    choice("view").disabled = blocked || mode !== "play";
    choice("octave").value = String(kit.settings.auditionOctave ?? 4);
    element("octave-label").hidden = element("keyboard").hidden = !keyboard;
    element("pads").hidden = keyboard;
    for (const pad of element("pads").querySelectorAll<HTMLButtonElement>("button")) {
      pad.disabled = blocked;
      pad.setAttribute("aria-pressed", String(Number(pad.dataset.note) === selected));
    }
    element("capture").hidden = mode !== "record";
    element("target").textContent = hasSound ? `Replace sound on Pad ${padNumber()}` : `Add sound to Pad ${padNumber()}`;
    element("import").hidden = blocked;
    button("mic").hidden = blocked;
    button("finish").hidden = phase !== "recording";
    button("cancel").hidden = phase === "idle";
    element("take").hidden = !candidate;
    element("editing").hidden = mode !== "edit";
    element("shaping").hidden = !hasSound;
    element("explore").hidden = !hasSound || blocked;
    button("save").disabled = !filled || blocked || (!dirty && !apply);
    button("revert").disabled = !dirty || blocked;
    button("beat").disabled = button("export").disabled = !filled || blocked;
    button("apply-rack").disabled = !filled || blocked;
  }

  const playbackIcon = icon("play");
  function drawPads() {
    const pads = element("pads");
    const focused = (document.activeElement as HTMLElement | null)?.dataset.note;
    pads.replaceChildren(...padNotes.map((note, index) => {
      const current = kit.settings.zones.find(zone => zone.low === note);
      const pad = document.createElement("button");
      pad.type = "button";
      pad.dataset.note = String(note);
      pad.className = "builder-pad";
      pad.dataset.family = kit.settings.builderView === "keyboard" ? "sample" : "kit";
      if (!current) pad.dataset.empty = "";
      const label = document.createElement("span");
      label.className = "builder-pad-label";
      label.textContent = `Pad ${index + 1}`;
      const name = document.createElement("strong");
      name.textContent = current ? kit.settings.recordings[current.recording].name : "+ Add sound";
      pad.append(label, name);
      if (current) {
        const waveform = document.createElement("canvas");
        waveform.width = 160;
        waveform.height = 32;
        waveform.setAttribute("aria-hidden", "true");
        waveformThumbnail(waveform, kit.settings.recordings[current.recording].data.subarray(current.start, current.end));
        const icon = document.createElement("span");
        icon.innerHTML = playbackIcon;
        icon.className = "builder-pad-play";
        icon.setAttribute("aria-hidden", "true");
        pad.append(waveform, icon);
      }
      pad.onclick = () => {
        if (pending()) return;
        selected = note;
        if (!current && mode === "play") setMode("record");
        else {
          if (mode === "play") engine().noteOn("pad-" + note, note);
          if (mode === "edit") loadShape();
          sync();
        }
      };
      return pad;
    }));
    if (focused) pads.querySelector<HTMLButtonElement>(`[data-note="${focused}"]`)?.focus();
  }

  function loadShape() {
    field("unlock").checked = false;
    $<HTMLFieldSetElement>("builder-shape").disabled = true;
    const current = zone();
    if (!current) return;
    const recording = source();
    element("shape-title").textContent = recording.name;
    field("pad-name").value = recording.name;
    element("mapping").textContent =
      `Original pitch reference: note ${current.root}. Trigger note: ${current.low}. Keyboard octave changes which notes the keys play.`;
    field("volume").value = String(Math.round((current.gain ?? 1) * 100));
    field("pitch").value = String((current.tune ?? 0) / 100);
    shapeRegion.load(recordingAsset(recording));
    shapeRegion.setSeconds(current.start / recording.rate, current.end / recording.rate);
  }

  function setMode(next: Mode) {
    if (pending()) return;
    panic();
    mode = next;
    tell(next === "play" ? "Shaping is locked while you play." : "");
    if (next === "edit") { field("name").value = kit.name; loadShape(); }
    sync();
  }
  for (const value of ["play", "record", "edit"] as const) button(value).onclick = () => setMode(value);
  button("stop").onclick = panic;
  choice("view").onchange = () => {
    const builderView = choice("view").value === "keyboard" ? "keyboard" : "pads";
    change({ ...kit, settings: { ...kit.settings, builderView } });
    panic();
    sync();
  };
  choice("octave").onchange = () => {
    change({ ...kit, settings: { ...kit.settings, auditionOctave: +choice("octave").value } });
    panic();
    sync();
  };
  field("name").oninput = () => {
    const name = field("name").value.trim();
    if (name) change({ ...kit, name });
    sync();
  };
  field("pad-name").onchange = () => {
    const current = zone();
    if (mode !== "edit" || !current) return;
    const name = field("pad-name").value.trim() || source().name;
    field("pad-name").value = name;
    if (name === source().name) return;
    const recordings = kit.settings.recordings.map((recording, index) =>
      index === current.recording ? { ...recording, name } : recording);
    change({ ...kit, settings: { ...kit.settings, recordings } });
    element("shape-title").textContent = name;
    drawPads();
    sync();
  };
  field("unlock").onchange = () => { $<HTMLFieldSetElement>("builder-shape").disabled = !field("unlock").checked; };
  button("apply-shape").onclick = () => {
    if (mode !== "edit" || !field("unlock").checked || !zone()) return;
    const [start, end] = shapeRegion.frames();
    if (["volume", "pitch"].some(key => !field(key).checkValidity() || !Number.isFinite(field(key).valueAsNumber))) {
      tell("Enter volume from 0 to 100 and pitch from −12 to 12.");
      return;
    }
    const gain = field("volume").valueAsNumber / 100;
    const tune = field("pitch").valueAsNumber * 100;
    const zones = kit.settings.zones.map(item => item === zone() ? { ...item, start, end, gain, tune } : item);
    try {
      change({ ...kit, settings: readSampler({ ...kit.settings, zones }) });
      panic(); loadShape(); drawPads(); sync();
      engine().noteOn("shape", selected);
      tell("Shaping applied to the draft.");
    } catch (error) { tell((error as Error).message); }
  };

  function showCandidate(sound: SoundAsset) {
    candidate = sound;
    field("sound-name").value = sound.name.slice(0, 80);
    takeRegion.load(sound);
    sync();
  }
  function candidateSettings() {
    const [start, end] = takeRegion.frames();
    const name = field("sound-name").value.trim() || candidate!.name;
    return assignPad(kit.settings, selected, samplerRecording({ ...candidate!, name }), start, end);
  }
  button("mic").onclick = () => { panic(); void capture.start(); };
  button("finish").onclick = capture.finish;
  button("cancel").onclick = () => capture.cancel();
  button("discard").onclick = () => {
    stop(); candidate = undefined; sync(); tell("Take discarded.");
    button("mic").focus();
  };
  button("audition").onclick = () => {
    stop();
    try { engine(candidateSettings()).noteOn("take", selected); }
    catch (error) { tell((error as Error).message); }
  };
  button("assign").onclick = () => {
    try {
      const settings = candidateSettings();
      rememberSound(candidate!);
      candidate = undefined;
      change({ ...kit, settings });
      setMode("play"); drawPads(); sync();
      tell(`Sound assigned to Pad ${padNumber()}.`);
      element("pads").querySelector<HTMLButtonElement>(`[data-note="${selected}"]`)?.focus();
    } catch (error) { tell((error as Error).message); }
  };
  field("file").onchange = async () => {
    const file = field("file").files?.[0];
    field("file").value = "";
    if (!file || pending() || mode !== "record") return;
    busy = true; sync(); tell("Reading audio…");
    try {
      const { data, rate } = await importAudio(file);
      if (signal.aborted) return;
      showCandidate(soundAsset(file.name, data, rate, "file"));
      tell("Audio ready to trim and audition.");
    } catch (error) { if (!signal.aborted) tell((error as Error).message); }
    finally { busy = false; if (!signal.aborted) sync(); }
  };
  const available = new Map(recentSounds().map(sound => [sound.id, sound]));
  for (const [index, recording] of kit.settings.recordings.entries()) {
    if (!kit.settings.zones.some(zone => zone.recording === index)) {
      const sound = recordingAsset(recording);
      available.set(sound.id, sound);
    }
  }
  function showSounds() {
    const list = choice("sounds");
    list.replaceChildren(...Array.from(available.values(), sound => new Option(sound.name, sound.id)));
    if (!list.length) list.add(new Option("No available sounds", ""));
    button("use").disabled = !list.value;
  }
  showSounds();
  void listSounds().then(items => {
    if (signal.aborted) return;
    for (const { sound, original } of items) {
      available.set(sound.id, sound);
      if (original) available.set(original.id, original);
    }
    showSounds();
  }).catch(() => {});
  button("use").onclick = () => {
    const sound = available.get(choice("sounds").value);
    if (sound && !pending()) showCandidate(sound);
  };

  const currentPatch = () => ({ ...kit, settings: readSampler(kit.settings) });
  button("save").onclick = async () => {
    if (pending()) return;
    busy = true; sync();
    const snapshot = kit;
    try {
      await savePatch(currentPatch());
      if (!signal.aborted || working === snapshot) saved = snapshot;
      if (!signal.aborted) tell("Instrument saved on this device.");
    } catch (error) { if (!signal.aborted) tell((error as Error).message); }
    finally { busy = false; if (!signal.aborted) sync(); }
  };
  button("revert").onclick = () => {
    if (pending() || !confirm("Revert unsaved changes to this instrument?")) return;
    change(saved ?? emptyKit());
    setMode("play"); drawPads(); sync();
    tell("Changes reverted.");
  };
  function explore(route: "Microscope" | "Granular") {
    const sound = recordingAsset(source());
    if (sound.rate > 48000) { tell("This source exceeds the workspace sample rate."); return; }
    exploration = { route, sound: sound.id, mode };
    handoff(sound, route, findSound(sound.originId) ?? available.get(sound.originId) ?? sound);
  }
  button("inspect").onclick = () => explore("Microscope");
  button("grains").onclick = () => explore("Granular");
  button("beat").onclick = () => {
    try { addPatchToRack(currentPatch(), starterBeat(kit.settings), 100, true); }
    catch (error) { tell((error as Error).message); }
  };
  button("export").onclick = () => downloadJSON(kit.name, packPatch(currentPatch()));
  if (apply) {
    const action = apply;
    button("apply-rack").hidden = false;
    button("apply-rack").textContent = action.label;
    button("apply-rack").onclick = () => {
      try { action.apply(currentPatch()); location.hash = action.route; }
      catch (error) { tell((error as Error).message); }
    };
  }
  drawPads();
  if (mode === "edit") { field("name").value = kit.name; loadShape(); }
  sync();
}
