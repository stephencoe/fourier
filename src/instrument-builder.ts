import { icon, waveformThumbnail } from "./instrument-surface.js";
import { contextSoundPicker, soundColour, soundDisplayName } from "./context-sound-picker.js";
import { assignSoundToPad, padNotes, starterBeat } from "./builder-settings.js";
import { openNative, takeNative, takeNativeApply } from "./native-patch-ui.js";
import type { NativePatch } from "./native-patch.js";
import { downloadJSON, listPatches, packPatch, savePatch } from "./patch-library.js";
import { addPatchToRack } from "./rack-ui.js";
import { createSampler } from "./sampler.js";
import { performanceViews, readSampler, samplerSettings, type PerformanceView } from "./sampler-settings.js";
import { bindKeyboard, keyboardMarkup } from "./synth-keys.js";
import { $, context, routeSignal } from "./ui.js";
import { connectRegion, waveformRegionMarkup } from "./waveform-region.js";
import { findSound, handoff, rememberSound, workspace, type SoundAsset } from "./workspace.js";

type Kit = Extract<NativePatch, { instrument: "sampler" }>;
type Mode = "play" | "edit";
const performanceControls = {
  pads: { label: "Pads", glyph: "pads" },
  keyboard: { label: "Keys", glyph: "keys" },
} as const satisfies Record<PerformanceView, { label: string; glyph: "pads" | "keys" }>;
type Apply = ReturnType<typeof takeNativeApply>;
type Draft = { working: Kit; saved?: Kit; selected: number; mode: Mode; apply?: Apply };
const libraryDrafts = new Map<string, Draft>();
const laneDrafts = new WeakMap<object, Draft>();
let library: Draft | undefined;
let exploration: { route: "Microscope" | "Granular"; sound: string; draft: Draft } | undefined;

function newDraft(working: Kit, saved?: Kit, apply?: Apply): Draft {
  return { working, saved, selected: padNotes[0], mode: "play", apply };
}

function dirty(draft: Draft) {
  return draft.saved ? draft.working !== draft.saved
    : !!draft.working.settings.zones.length || draft.working.name !== "Untitled instrument";
}

export function builderDrafts() {
  return [...libraryDrafts.values()].filter(dirty).map(draft => ({
    id: draft.working.id,
    name: draft.working.name,
  }));
}

export function resumeBuilderDraft(id: string) {
  const draft = libraryDrafts.get(id);
  if (!draft) return;
  library = draft;
  exploration = undefined;
  location.hash = "InstrumentBuilder";
}

export function builderReturn(route: string) {
  if (exploration?.route !== route || exploration.sound !== workspace()?.sound.id) return;
  const { working, selected } = exploration.draft;
  const link = document.createElement("a");
  link.href = "#InstrumentBuilder";
  link.textContent = `Return to ${working.name} · Pad ${padNotes.findIndex(note => note === selected) + 1}`;
  return link;
}

function emptyKit(name = "Untitled instrument"): Kit {
  return { version: 2, instrument: "sampler", name, id: crypto.randomUUID(),
    settings: { ...samplerSettings(), auditionOctave: 4, builderView: "pads" } };
}

export async function capturePadTargets() {
  const active = library;
  const kits = (await listPatches()).filter((patch): patch is Kit =>
    patch.instrument === "sampler" && !!patch.settings.builderView && patch.id !== active?.working.id);
  const targets = [...(active ? [active.working] : []), ...kits];
  return {
    targets,
    async assign(id: string, note: number, sound: SoundAsset, original: SoundAsset) {
      const current = active && id === active.working.id ? active.working : id ? (await listPatches()).find(patch => patch.id === id) : emptyKit("Captured sounds");
      if (current?.instrument !== "sampler" || !current.settings.builderView || !padNotes.some(pad => pad === note))
        throw Error("That kit or pad is unavailable.");
      const filled = current.settings.zones.find(zone => zone.low === note);
      if (filled && !confirm(`Replace ${current.settings.recordings[filled.recording].name} on Pad ${note - padNotes[0] + 1}?`))
        throw Error("Pad kept. Choose another pad or close the capture.");
      const next = { ...current, settings: assignSoundToPad(current.settings, note, sound, 0, sound.data.length, original) };
      if (active && id === active.working.id) {
        active.working = next;
        libraryDrafts.set(next.id, active);
        return { name: next.name, open: () => { library = active; location.hash = "InstrumentBuilder"; } };
      }
      await savePatch(next);
      return {
        name: next.name,
        open() {
          openNative(next);
        },
      };
    },
  };
}

export function instrumentBuilder(fresh: boolean) {
  if (fresh) history.replaceState(history.state, "", "#InstrumentBuilder");
  const recalled = takeNative("sampler");
  let draft: Draft;
  if (recalled?.instrument === "sampler") {
    const action = takeNativeApply();
    if (action) {
      draft = (action.target && laneDrafts.get(action.target)) || newDraft(recalled, recalled);
      draft.apply = action;
      if (action.target) laneDrafts.set(action.target, draft);
    } else {
      draft = libraryDrafts.get(recalled.id) ?? newDraft(recalled, recalled);
      library = draft;
    }
  } else if (fresh) {
    draft = library = newDraft(emptyKit());
  } else {
    draft = exploration?.draft ?? (library ??= newDraft(emptyKit()));
  }
  exploration = undefined;
  const apply = draft.apply;
  let kit = draft.working;
  let busy = false;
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
        <button id="builder-play">${icon("play")} Play</button><button id="builder-edit">${icon("edit")} Edit</button>
      </div>
      <button id="builder-record">${icon("record")} Record</button>
      <button id="builder-replace" hidden>${icon("wave")} Replace sound</button>
      <button id="builder-stop" aria-label="Stop audio" title="Stop audio">${icon("stop")}</button>
    </div>
    <div class="builder-layout">
      <section aria-label="Playing surface">
        <div class="row builder-view">
          <div class="surface-segments" id="builder-view" role="group" aria-label="Performance interface">
            ${performanceViews.map(view => `<button type="button" data-performance="${view}">${icon(performanceControls[view].glyph)} ${performanceControls[view].label}</button>`).join("")}
          </div>
          <label id="builder-octave-label">Octave <select id="builder-octave">
          ${Array.from({ length: 10 }, (_, i) => `<option>${i}</option>`).join("")}</select></label>
        </div>
        <div id="builder-pads" class="builder-pads" aria-label="Drum pads"></div>
        <div id="builder-keyboard" class="synth-keys" role="group" aria-label="Instrument keyboard">${keyboardMarkup()}</div>
      </section>
      <section class="builder-panel" aria-label="Instrument actions">
        <p id="builder-status" role="status"></p>
        <div id="builder-editing" hidden>
          <label>Instrument name <input id="builder-name" maxlength="80"></label>
          <div id="builder-shaping" hidden>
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
            <details><summary>Source</summary><p id="builder-source"></p><ol id="builder-history"></ol>
              <button id="builder-original" hidden>Inspect original</button>
            </details>
            <details><summary>Pitch and mapping</summary><p id="builder-mapping"></p></details>
          </div>
        </div>
        <div class="row" id="builder-explore" hidden>
          <button id="builder-inspect">Inspect sound</button><button id="builder-grains">Explore with grains</button>
        </div>
        <div class="row builder-actions">
          <button id="builder-save">${apply ? "Save as instrument copy" : "Save instrument"}</button>
          <button id="builder-revert">Revert changes</button>
          <button id="builder-beat">Make a beat</button>
          <button id="builder-apply-rack" hidden></button>
          <button id="builder-cancel-rack" ${apply ? "" : "hidden"}>Cancel Rack edit</button>
        </div>
        <details><summary>Instrument file</summary>
          <button id="builder-export">Export instrument with audio</button>
        </details>
      </section>
    </div>`;

  const shapeRegion = connectRegion(() => {}, "shape-");
  const picker = contextSoundPicker($("content"));
  const stop = () => {
    live?.dispose();
    bus?.disconnect();
    live = bus = undefined;
  };
  signal.addEventListener("abort", stop, { once: true });
  const zone = () => kit.settings.zones.find(item => item.low === draft.selected);
  const padNumber = () => padNotes.findIndex(note => note === draft.selected) + 1;
  const performance = () => kit.settings.performanceView ?? kit.settings.builderView ?? "pads";
  const performanceButtons = [...element("view").querySelectorAll<HTMLButtonElement>("[data-performance]")];
  function localSound(index: number): SoundAsset {
    const { name, rate, data, source } = kit.settings.recordings[index];
    const id = `fourier/kit/${kit.id.slice(0, 100)}/${index}`;
    return { name, rate, data, channels: 1, duration: data.length / rate,
      ...(source ?? { id, originId: id, provenance: "file", history: [] }) };
  }
  function originFor(sound: SoundAsset) {
    if (sound.id === sound.originId) return sound;
    const index = kit.settings.recordings.findIndex(recording => recording.source?.id === sound.originId);
    return index >= 0 ? localSound(index) : findSound(sound.originId);
  }
  function change(next: Kit) {
    kit = draft.working = next;
    if (!apply) libraryDrafts.set(next.id, draft);
  }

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
      if (!busy && draft.mode === "play" && kit.settings.zones.some(zone => zone.low === note)) {
        draft.selected = note;
        engine().noteOn(token, note);
      }
    }, token => live?.noteOff(token), stop);

  function sync() {
    const hasSound = !!zone();
    const filled = kit.settings.zones.length;
    const modified = dirty(draft);
    const blocked = busy;
    element("title").textContent = kit.name;
    element("count").textContent = `${filled} of ${padNotes.length} sounds`;
    element("dirty").textContent = modified ? "Unsaved changes" : draft.saved ? apply ? "Rack lane" : "Saved on this device" : "New instrument";
    for (const value of ["play", "edit"] as const) {
      button(value).setAttribute("aria-pressed", String(draft.mode === value));
      button(value).disabled = blocked;
    }
    const keyboard = performance() === "keyboard" && draft.mode === "play";
    element("view").hidden = draft.mode !== "play";
    for (const control of performanceButtons) {
      control.disabled = blocked;
      control.setAttribute("aria-pressed", String(control.dataset.performance === performance()));
    }
    button("record").disabled = blocked;
    button("replace").hidden = draft.mode !== "edit" || !hasSound;
    button("replace").disabled = blocked;
    choice("octave").value = String(kit.settings.auditionOctave ?? 4);
    element("octave-label").hidden = element("keyboard").hidden = !keyboard;
    element("pads").hidden = keyboard;
    for (const pad of element("pads").querySelectorAll<HTMLButtonElement>("button")) {
      pad.disabled = blocked;
      pad.setAttribute("aria-pressed", String(Number(pad.dataset.note) === draft.selected));
    }
    element("editing").hidden = draft.mode !== "edit";
    element("shaping").hidden = !hasSound;
    element("explore").hidden = !hasSound || blocked;
    button("save").disabled = !filled || blocked || (!modified && !apply);
    button("revert").disabled = !modified || blocked;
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
      if (!current) pad.dataset.empty = "";
      const label = document.createElement("span");
      label.className = "builder-pad-label";
      label.textContent = `Pad ${index + 1}`;
      const name = document.createElement("strong");
      if (!current) name.innerHTML = `${icon("plus")} Add sound`;
      else {
        const sound = localSound(current.recording);
        pad.dataset.family = soundColour(sound.originId);
        name.textContent = current.name ?? soundDisplayName(sound);
      }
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
        if (busy) return;
        draft.selected = note;
        if (!current) { openPicker(pad); return; }
        if (draft.mode === "play") engine().noteOn("pad-" + note, note);
        if (draft.mode === "edit") loadShape();
        sync();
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
    const recording = kit.settings.recordings[current.recording];
    const sound = localSound(current.recording);
    const original = originFor(sound);
    field("pad-name").value = current.name ?? soundDisplayName(sound);
    element("source").textContent = original ? `Original · ${soundDisplayName(original)} · ${original.provenance}` : `Source · ${soundDisplayName(sound)}`;
    button("original").hidden = !original || original.id === sound.id || original.rate > 48000;
    element("history").replaceChildren(...sound.history.map(text => {
      const step = document.createElement("li");
      step.textContent = text;
      return step;
    }));
    element("mapping").textContent =
      `Original pitch reference: note ${current.root}. Trigger note: ${current.low}. Keyboard octave changes which notes the keys play.`;
    field("volume").value = String(Math.round((current.gain ?? 1) * 100));
    field("pitch").value = String((current.tune ?? 0) / 100);
    shapeRegion.load(localSound(current.recording));
    shapeRegion.setSeconds(current.start / recording.rate, current.end / recording.rate);
  }

  function setMode(next: Mode) {
    if (busy) return;
    panic();
    draft.mode = next;
    tell("");
    if (next === "edit") { field("name").value = kit.name; loadShape(); }
    sync();
  }
  for (const value of ["play", "edit"] as const) button(value).onclick = () => setMode(value);
  button("stop").onclick = panic;
  for (const control of performanceButtons) control.onclick = () => {
    const performanceView = performanceViews.find(view => view === control.dataset.performance);
    if (!performanceView || performanceView === performance()) return;
    change({ ...kit, settings: { ...kit.settings, performanceView } });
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
    if (draft.mode !== "edit" || !current) return;
    const name = field("pad-name").value.trim() || undefined;
    if (name === current.name) return;
    const zones = kit.settings.zones.map(item => item === current ? { ...item, name } : item);
    change({ ...kit, settings: { ...kit.settings, zones } });
    drawPads();
    sync();
  };
  field("unlock").onchange = () => { $<HTMLFieldSetElement>("builder-shape").disabled = !field("unlock").checked; };
  button("apply-shape").onclick = () => {
    if (draft.mode !== "edit" || !field("unlock").checked || !zone()) return;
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
      engine().noteOn("shape", draft.selected);
      tell("Shaping applied to the draft.");
    } catch (error) { tell((error as Error).message); }
  };

  function openPicker(trigger: HTMLButtonElement, record = false) {
    if (busy) return;
    panic();
    sync();
    const target = draft.selected;
    const label = `Pad ${padNumber()}`;
    const existing = zone();
    let assigned = false;
    picker.open({
      title: existing ? `Replace sound on ${label}` : `Add sound to ${label}`,
      addLabel: existing ? "Replace" : "Add",
      sounds: kit.settings.recordings.map((_, index) => localSound(index)),
      recordingName: `Recording ${padNumber()}`,
      choose({ sound, original }, start, end) {
        const settings = assignSoundToPad(kit.settings, target, sound, start, end, original ?? originFor(sound));
        if (original) rememberSound(original);
        if (sound.rate <= 48000) rememberSound(sound);
        change({ ...kit, settings });
        setMode("play");
        drawPads();
        sync();
        assigned = true;
        tell(`Sound assigned to ${label}.`);
      },
      closed() {
        const pad = element("pads").querySelector<HTMLButtonElement>(`[data-note="${target}"]`);
        (assigned && !element("pads").hidden ? pad : trigger)?.focus({ preventScroll: true });
      },
    }, record);
  }
  button("record").onclick = () => openPicker(button("record"), true);
  button("replace").onclick = () => openPicker(button("replace"));

  const currentPatch = () => ({ ...kit, settings: readSampler(kit.settings) });
  button("save").onclick = async () => {
    if (busy) return;
    busy = true; sync();
    const snapshot = kit;
    try {
      const patch = currentPatch();
      await savePatch(apply ? { ...patch, id: crypto.randomUUID() } : patch);
      if (!apply) {
        draft.saved = snapshot;
        if (draft.working === snapshot) libraryDrafts.delete(snapshot.id);
      }
      if (!signal.aborted) tell(apply ? "Instrument copy saved on this device." : "Instrument saved on this device.");
    } catch (error) { if (!signal.aborted) tell((error as Error).message); }
    finally { busy = false; if (!signal.aborted) sync(); }
  };
  button("revert").onclick = () => {
    if (busy || !confirm("Revert unsaved changes to this instrument?")) return;
    if (!apply) libraryDrafts.delete(kit.id);
    kit = draft.working = draft.saved ?? { ...emptyKit(), id: kit.id };
    setMode("play"); drawPads(); sync();
    tell("Changes reverted.");
  };
  function explore(route: "Microscope" | "Granular", sound = localSound(zone()!.recording)) {
    if (sound.rate > 48000) { tell("This source exceeds the workspace sample rate."); return; }
    exploration = { route, sound: sound.id, draft };
    handoff(sound, route, originFor(sound) ?? sound);
  }
  button("original").onclick = () => {
    const original = originFor(localSound(zone()!.recording));
    if (original) explore("Microscope", original);
  };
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
    function closeRackEdit() {
      if (action.target) laneDrafts.delete(action.target);
      location.hash = action.route;
    }
    button("cancel-rack").onclick = closeRackEdit;
    button("apply-rack").onclick = () => {
      try { action.apply(currentPatch()); closeRackEdit(); }
      catch (error) { tell((error as Error).message); }
    };
  }
  drawPads();
  if (draft.mode === "edit") { field("name").value = kit.name; loadShape(); }
  sync();
}
