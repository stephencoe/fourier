import { builderDrafts, capturePadTargets, resumeBuilderDraft } from "./instrument-builder.js";
import { padNotes } from "./builder-settings.js";
import { contextSoundPicker } from "./context-sound-picker.js";
import { captureMatches, renderCapturedNote } from "./note-capture.js";
import { pitchName } from "./music-score.js";
import { bindInstrumentViews, instrumentViewButtons, icon, instrumentAudition, instrumentIdentity, waveformThumbnail } from "./instrument-surface.js";
import { instrumentState, type InstrumentType } from "./rack-instruments.js";
import { trackFromPatch } from "./rack-session.js";
import { loadRecordedInstrument, recordedInstruments, type RecordedInstrument } from "./instrument-library.js";
import { bindEnvelopeLesson, bindFilterLesson, envelopeLesson, filterLesson } from "./sound-lessons.js";
import { defaultSampleShape, sampleFilters, sampleShapeControls } from "./sample-shape.js";
import { openNative } from "./native-patch-ui.js";
import { bindKeyboard, keyboardMarkup } from "./synth-keys.js";
import { builtinSound, soundPicker, soundSelector } from "./sound-selector.js";
import { grainSettingsForSource } from "./grain-provenance.js";
import { addPatchToRack } from "./rack-ui.js";
import { deletePatch, downloadJSON, listPatches, packPatch, readPatch, samplePatch, sampleSpeed, savePatch, type SamplePatch, type EditablePatch } from "./patch-library.js";
import { $, chart, plot, player, routeSignal, slider } from "./ui.js";
import { findSound, handoff, saveSound, workspace, type SoundAsset } from "./workspace.js";

let draft: SamplePatch | undefined;
let fromRack = false;
let rackApply: ((patch: SamplePatch) => void) | undefined;

export function openPatch(patch: SamplePatch, rack = false, apply?: (patch: SamplePatch) => void) {
  rackApply = apply;
  sampleView = "play";
  draft = rack ? { ...patch, id: crypto.randomUUID() } : patch;
  fromRack = rack;
  location.hash = "InstrumentSample";
}

export function makeInstrument(sound: SoundAsset, original = sound, root = 57) {
  const source = findSound(sound.originId) ?? workspace()?.original;
  openPatch(samplePatch(sound.name, sound, source?.id === sound.originId ? source : original, root));
}


const factoryInstruments = [
  ["synth", "Synth 01", "Subtractive synthesiser", "InstrumentSynth"],
  ["acid", "Acid", "Bass synthesiser", "InstrumentAcid"],
  ["fm", "Synth 02 · FM", "FM synthesiser", "InstrumentFM"],
  ["physical", "Physical Modelling", "Plucked strings and resonators", "InstrumentPhysical"],
  ["riff", "Riff voices", "Hybrid instrument", "InstrumentRiff"],
  ["drums", "Drum kit", "Eight percussion voices", "InstrumentDrums"],
  ["sampler", "Sampler 01", "Sample mapping", "InstrumentSampler"],
] as const;

let libraryGroup: "mine" | "factory" = "factory";
let libraryQuery = "";
let libraryVisited = false;

export function instrumentLibrary() {
  const signal = routeSignal();
  const audition = instrumentAudition();
  $("content").innerHTML = `
    <div class="surface-heading">
      <h1>Instruments</h1>
      <a class="surface-primary" href="#InstrumentBuilder/new">${icon("plus")} New instrument</a>
    </div>
    <div class="surface-toolbar">
      <div class="surface-segments" role="group" aria-label="Instrument collection">
        <button id="library-mine">My instruments</button><button id="library-factory">Factory</button>
      </div>
      <label class="library-search">Search instruments <input id="library-search" type="search" placeholder="Name or type"></label>
    </div>
    <div class="row" id="library-drafts" role="group" aria-label="Unsaved instrument drafts" hidden></div>
    <p id="library-status" role="status"></p>
    <div id="library-cards" class="instrument-cards"></div>
    <details class="library-utilities"><summary>Import and tools</summary>
      <label>Import patch JSON <input id="import-patch" type="file" accept=".json,application/json"></label>
      <div class="row"><a href="#InstrumentSample">Open sample workspace</a><a href="#Score">Score editor</a><a href="#MIDI">Import MIDI</a></div>
    </details>`;
  const drafts = $("library-drafts");
  for (const { id, name } of builderDrafts()) {
    const resume = document.createElement("button");
    resume.type = "button";
    resume.textContent = `Resume ${name}`;
    resume.onclick = () => resumeBuilderDraft(id);
    drafts.append(resume);
  }
  drafts.hidden = !drafts.childElementCount;
  const search = $<HTMLInputElement>("library-search");
  const status = $("library-status");
  let saved: EditablePatch[] = [];
  let loading = true;
  let request = 0;
  let savedSelected = libraryVisited;
  const report = (error: unknown) => { if (!signal.aborted) status.textContent = (error as Error).message; };

  function card(name: string, description: string, type: InstrumentType, open: () => void | Promise<void>,
    preview?: () => ReturnType<typeof instrumentState> | Promise<ReturnType<typeof instrumentState>>, patch?: EditablePatch) {
    const identity = instrumentIdentity(type, patch?.instrument === "sampler" && patch.settings.builderView === "pads");
    const element = document.createElement("article");
    element.className = "instrument-card";
    element.dataset.family = identity.family;
    element.innerHTML = `<button class="instrument-card-open"><span class="instrument-card-face">${icon(identity.glyph)}</span>
        <span class="instrument-card-name"></span><small></small></button>
      <div class="instrument-card-actions">${preview ? `<button data-audition>${icon("play")}</button>` : ""}
        ${patch ? '<details><summary>More</summary><button data-rack>Add to Rack</button><button data-export>Export patch</button><button data-delete>Delete patch</button></details>' : ""}</div>`;
    const zone = patch?.instrument === "sampler" ? patch.settings.zones[0] : undefined;
    const pcm = patch?.instrument === "sample" ? patch.sound.data :
      patch?.instrument === "sampler" && zone ? patch.settings.recordings[zone.recording].data.subarray(zone.start, zone.end) : undefined;
    if (pcm) {
      const canvas = document.createElement("canvas");
      canvas.width = 160;
      canvas.height = 32;
      canvas.setAttribute("aria-hidden", "true");
      waveformThumbnail(canvas, pcm);
      element.querySelector(".instrument-card-face")!.append(canvas);
    }
    element.querySelector(".instrument-card-name")!.textContent = name;
    element.querySelector("small")!.textContent = description;
    const run = async (action: () => void | Promise<void>) => {
      try { await action(); } catch (error) { report(error); }
    };
    element.querySelector<HTMLButtonElement>(".instrument-card-open")!.onclick = () => {
      ++request;
      audition.stop();
      void run(open);
    };
    const play = element.querySelector<HTMLButtonElement>("[data-audition]");
    if (play && preview) {
      play.title = "Audition " + name;
      play.setAttribute("aria-label", play.title);
      play.onclick = () => {
        const current = ++request;
        audition.stop();
        void run(async () => {
          const state = await preview();
          if (!signal.aborted && current === request) await audition.play(state);
        });
      };
    }
    if (patch) {
      element.querySelector<HTMLButtonElement>("[data-rack]")!.onclick = () => void run(() => addPatchToRack(patch));
      element.querySelector<HTMLButtonElement>("[data-export]")!.onclick = () => downloadJSON(name, packPatch(patch));
      element.querySelector<HTMLButtonElement>("[data-delete]")!.onclick = () => {
        if (!confirm("Delete this instrument from the local library?")) return;
        void run(async () => {
          await deletePatch(patch.id);
          if (draft?.id === patch.id) draft = undefined;
          await refresh();
          if (!signal.aborted) $("library-mine").focus();
        });
      };
    }
    return element;
  }

  function draw() {
    $("library-mine").setAttribute("aria-pressed", String(libraryGroup === "mine"));
    $("library-factory").setAttribute("aria-pressed", String(libraryGroup === "factory"));
    const matches = (name: string, kind: string) => (name + " " + kind).toLowerCase().includes(libraryQuery.trim().toLowerCase());
    const factory = factoryInstruments.filter(([, name, kind]) => matches(name, kind)).map(([type, name, kind, route]) =>
      card(name, kind, type, () => { location.hash = route; }, type === "sampler" ? undefined : () => instrumentState(type, 1)));
    for (const [id, entry] of Object.entries(recordedInstruments)) {
      if (!matches(entry.name, "Recorded instrument")) continue;
      const load = () => loadRecordedInstrument(id as RecordedInstrument, signal);
      factory.push(card(entry.name, "Recorded instrument", "sampler", async () => {
        const current = request;
        const patch = await load();
        if (!signal.aborted && current === request) openNative(patch);
      }, async () => trackFromPatch(await load(), 1)));
    }
    const mine = saved.flatMap(patch => {
      const type = patch.instrument === "sample" ? "sample-patch" : patch.instrument;
      const kind = instrumentIdentity(type, patch.instrument === "sampler" && patch.settings.builderView === "pads").mapping;
      return matches(patch.name, kind) ? [card(patch.name, kind, type, () => {
        if (patch.instrument === "sample") openPatch(patch);
        else openNative(patch);
      }, patch.instrument === "sampler" && !patch.settings.zones.length ? undefined : () => trackFromPatch(patch, 1), patch)] : [];
    });
    const cards = libraryGroup === "factory" ? factory : mine;
    $("library-cards").replaceChildren(...cards);
    if (!cards.length) $("library-cards").textContent = loading && libraryGroup === "mine" ? "Loading instruments…" :
      !libraryQuery && libraryGroup === "mine" ? "Save an instrument to see it here." : "No matching instruments.";
  }
  async function refresh() {
    saved = await listPatches();
    if (signal.aborted) return;
    loading = false;
    if (!savedSelected && saved.length && !libraryQuery) libraryGroup = "mine";
    savedSelected = libraryVisited = true;
    draw();
  }
  search.value = libraryQuery;
  search.oninput = () => { savedSelected = libraryVisited = true; libraryQuery = search.value; draw(); };
  for (const group of ["mine", "factory"] as const) {
    $("library-" + group).onclick = () => { savedSelected = libraryVisited = true; libraryGroup = group; draw(); };
  }
  $<HTMLInputElement>("import-patch").onchange = async event => {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    try {
      if (file.size > 72 * 1024 * 1024) throw Error("Patch file is too large.");
      const patch = { ...readPatch(JSON.parse(await file.text())), id: crypto.randomUUID() };
      if (signal.aborted) return;
      if (patch.instrument === "sample") openPatch(patch);
      else openNative(patch);
    } catch (error) { report(error); }
  };
  draw();
  void refresh().catch(report);
}

let sampleView = "play";
let sampleReturn: string | undefined;

export function sampleWorkspaceReturn(route: string) {
  if (route !== sampleReturn) return;
  const link = document.createElement("a");
  link.href = "#InstrumentSample";
  link.textContent = "Return to sample instrument";
  return link;
}

export function patchWorkbench() {
  const signal = routeSignal();
  const transfer = workspace();
  sampleReturn = undefined;
  $("content").innerHTML = `
    <div class="surface-heading"><h1 id="sample-title">Sample workspace</h1>
      <a href="${fromRack ? "#Rack" : "#Instruments"}">${fromRack ? "Return to Rack" : "Instrument library"}</a>
    </div>
    <p id="patch-status" role="status"></p>
    <section id="patch-editor" hidden aria-label="Sample patch">
      <div class="surface-toolbar">
        ${instrumentViewButtons}
        <button id="preview-patch" aria-label="Play sample" title="Play sample">${icon("play")}</button>
        <button id="stop-patch" aria-label="Stop sample" title="Stop sample">${icon("stop")}</button>
      </div>
      ${chart("patch-wave", "Sample waveform")}
      <div data-instrument-panel="play">
      <div class="row" aria-label="Play notes">
        <label>Original pitch <select id="patch-root"></select></label>
        <label>Keyboard octave <select id="sample-octave">${[2, 3, 4, 5, 6].map(n => `<option ${n === 4 ? "selected" : ""}>${n}</option>`).join("")}</select></label>
      </div>
      <div class="synth-keys" id="sample-keys" role="group" aria-label="Sample keyboard">${keyboardMarkup()}</div>
      <div class="surface-toolbar">
        <button id="capture-note" aria-describedby="capture-summary" disabled>${icon("record")} Capture sound</button>
        <small id="capture-summary" role="status">Play a note to capture it.</small>
        <button id="capture-kit" hidden>Open kit</button>
      </div>
      </div><fieldset data-instrument-panel="shape"><legend>Shape</legend><div class="grid">
        ${sampleShapeControls.map(([key, label, min, max, step]) => slider("sample-" + key, label, min, max, defaultSampleShape[key], step)).join("")}
        <label>Filter <select id="sample-filter">${sampleFilters.map(mode => `<option>${mode}</option>`).join("")}</select></label>
      </div>${envelopeLesson}${filterLesson}</fieldset>
      <section data-instrument-panel="source" aria-label="Source and processing history">
      <div class="row">
        <button id="play-original">Compare original</button>
        <button id="inspect-original">Inspect original</button>
        <button id="inspect-patch">Inspect sample</button>
        <button id="modify-patch">Shape sample with grains</button>
        <button id="replay-grains" hidden>Reopen grain settings</button>
      </div>
      <p>Signal path · Sample → Filter → Amplitude → Output</p>
      <p id="patch-source"></p>
      <ol id="patch-history"></ol></section>
      <div class="row">
        <button id="save-patch">Save locally</button>
        <button id="rack-draft-patch">Add to Rack</button>
        <button id="rack-apply-patch" ${rackApply ? "" : "hidden"}>Apply to Rack instance</button>
      </div><details><summary>Manage instrument</summary><label>Instrument name <input id="patch-name" maxlength="80"></label><div class="row">
        <button id="copy-patch">Duplicate and save</button>
        <button id="export-patch">Export patch with audio</button>
        <button id="delete-patch">Delete saved patch</button>
        <button id="discard-patch">Close patch</button>
      </div>
      <p>Saving or exporting includes the sample and its original audio.</p></details>
    </section>
    <details id="sample-picker"><summary>Choose a source sound</summary>${soundPicker}</details>`;
  const editor = $("patch-editor");
  const picker = contextSoundPicker($("content"));
  const capture = $<HTMLButtonElement>("capture-note");
  const kitLink = $<HTMLButtonElement>("capture-kit");
  let last: { patch: SamplePatch; note: number; held?: number; started: boolean; stale: boolean } | undefined;
  let captureBusy = false;
  function showCapture() {
    const current = last && !last.stale;
    capture.disabled = captureBusy || !current || !last?.started;
    $("capture-summary").textContent = current && last?.started ?
      `Last played: ${pitchName(last.note)} · root ${pitchName(last.patch.root)} · ${last.note - last.patch.root >= 0 ? "+" : ""}${last.note - last.patch.root} semitones` :
      last ? "Play again to capture the current sound and settings." : "Play a note to capture it.";
  }
  function checkCaptureSettings() {
    if (last && !captureMatches(last.patch, draft)) last.stale = true;
    showCapture();
  }
  const name = $<HTMLInputElement>("patch-name");
  const status = $("patch-status");
  const controls = [...editor.querySelectorAll("button")];
  const octave = $<HTMLSelectElement>("sample-octave");
  octave.onchange = () => { if (draft) draft = { ...draft, auditionOctave: Number(octave.value) }; };
  const root = $<HTMLSelectElement>("patch-root");
  const pitchNames = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
  for (let note = 36; note <= 84; note++)
    root.add(new Option(pitchNames[note % 12] + (Math.floor(note / 12) - 1), String(note)));
  let saved: EditablePatch[] = [];
  const preview = player(() => draft!.sound.data, () => draft!.sound.rate, false, { controls: false, shape: () => draft?.shape });
  const original = player(() => draft!.original.data, () => draft!.original.rate, false, { controls: false });
  function stop() { preview.stop(); original.stop(); }
  const envelopeDemo = bindEnvelopeLesson(() => ({ ...defaultSampleShape, ...draft?.shape, bypass: !draft?.shape }), () => { stop(); filterDemo.stop(); });
  const filterDemo = bindFilterLesson(() => {
    const shape = draft?.shape ?? defaultSampleShape;
    return { ...shape, mode: sampleFilters[shape.mode], bypass: !draft?.shape };
  }, () => { stop(); envelopeDemo.stop(); });
  function show(patch?: SamplePatch) {
    stop();
    draft = patch;
    checkCaptureSettings();
    editor.hidden = !patch;
    $("sample-title").textContent = patch?.name ?? "Sample workspace";
    ($("sample-picker") as HTMLDetailsElement).open = !patch;
    if (!patch) return;
    name.value = patch.name;
    const shape = patch.shape ?? defaultSampleShape;
    for (const [key] of sampleShapeControls) {
      $<HTMLInputElement>("sample-" + key).value = String(shape[key]);
      $("sample-" + key + "Out").textContent = String(shape[key]);
    }
    $<HTMLSelectElement>("sample-filter").selectedIndex = shape.mode;
    plot("patch-wave", patch.sound.data);
    envelopeDemo.draw();
    filterDemo.draw();
    root.value = String(patch.root);
    octave.value = String(patch.auditionOctave ?? 4);
    const recipe = grainSettingsForSource(patch.sound, patch.original);
    const reopen = $("replay-grains");
    reopen.hidden = !recipe;
    reopen.onclick = recipe ? () => {
      sampleReturn = "Granular";
      handoff(patch.original, "Granular", patch.original, recipe);
    } : null;
    $("patch-source").textContent = `Source: ${patch.original.name} · ${patch.original.provenance} · ${patch.sound.duration.toFixed(2)} s`;
    $("patch-history").replaceChildren(...patch.sound.history.map(step => {
      const item = document.createElement("li");
      item.textContent = step;
      return item;
    }));
  }
  function updateControls(busy: boolean) {
    for (const button of controls) button.disabled = busy;
    $<HTMLButtonElement>("delete-patch").disabled = busy || !saved.some(item => item.id === draft?.id);
    if (!busy) showCapture();
  }
  async function refresh() { saved = await listPatches(); }
  async function act(action: () => Promise<void>) {
    updateControls(true);
    try { await action(); }
    catch (error) { status.textContent = error instanceof Error ? error.message : "Library unavailable."; }
    finally { if (!signal.aborted) updateControls(false); }
  }
  const named = () => ({ ...draft!, name: name.value.trim() || draft!.name });
  name.oninput = () => { draft = named(); $("sample-title").textContent = draft.name; };
  function add(patch?: EditablePatch) {
    if (!patch) return;
    try { addPatchToRack(patch); }
    catch (error) { status.textContent = (error as Error).message; }
  }
  $("rack-draft-patch").onclick = () => add(named());
  $("rack-apply-patch").onclick = () => {
    try { rackApply?.(named()); location.hash = "Rack"; }
    catch (error) { status.textContent = (error as Error).message; }
  };
  $("save-patch").onclick = () => void act(async () => {
    const patch = named();
    await savePatch(patch);
    if (signal.aborted) return;
    show(patch);
    await refresh();
    status.textContent = "Patch saved on this device.";
  });
  $("copy-patch").onclick = () => void act(async () => {
    const patch = { ...named(), id: crypto.randomUUID(), name: named().name.slice(0, 75) + " copy" };
    await savePatch(patch);
    if (signal.aborted) return;
    show(patch);
    await refresh();
    status.textContent = "Copy saved on this device.";
  });
  $("delete-patch").onclick = () => {
    if (!confirm("Delete this patch from the local library?")) return;
    void act(async () => {
      await deletePatch(draft!.id);
      if (signal.aborted) return;
      show(undefined);
      await refresh();
      status.textContent = "Saved patch deleted.";
    });
  };
  $("discard-patch").onclick = () => { show(undefined); updateControls(false); };
  $("export-patch").onclick = () => downloadJSON(named().name, packPatch(named()));
  function play(note?: number) {
    stop();
    envelopeDemo.stop();
    filterDemo.stop();
    return preview.play(undefined, 0, note === undefined ? 1 : sampleSpeed(note, draft!.root));
  }
  function shapeChange() {
    if (!draft) return;
    const shape = { ...defaultSampleShape, mode: $<HTMLSelectElement>("sample-filter").selectedIndex };
    for (const [key] of sampleShapeControls) {
      shape[key] = $<HTMLInputElement>("sample-" + key).valueAsNumber;
      $("sample-" + key + "Out").textContent = String(shape[key]);
    }
    draft = { ...draft, shape };
    checkCaptureSettings();
    envelopeDemo.draw();
    filterDemo.draw();
  }
  for (const [key] of sampleShapeControls) $("sample-" + key).oninput = shapeChange;
  $("sample-filter").onchange = shapeChange;
  root.onchange = () => {
    if (!draft) return;
    draft = { ...draft, root: Number(root.value) };
    stop();
    checkCaptureSettings();
  };
  let releaseKey: ((token: string) => void) | undefined;
  bindKeyboard($("sample-keys"), () => Number(octave.value), signal, (token, note) => {
    if (!draft || editor.hidden || $("sample-keys").closest("[hidden]")) return;
    const played = play(note);
    if (!played) return;
    const playedNote = { patch: draft, note, started: false, stale: false, held: undefined as number | undefined };
    last = playedNote;
    releaseKey = released => {
      if (token !== released) return;
      playedNote.held = Math.max(0, played.now() - played.time);
      releaseKey = undefined;
      preview.release();
    };
    void played.started.then(() => {
      if (!signal.aborted && last === playedNote) { playedNote.started = true; showCapture(); }
    }, () => { if (!signal.aborted && last === playedNote) showCapture(); });
    showCapture();
  }, token => releaseKey?.(token), stop);
  capture.onclick = async () => {
    if (!last?.started || last.stale || captureBusy) return;
    const played = last;
    const { patch, note, held } = played;
    captureBusy = true;
    showCapture();
    stop();
    try {
      const [take, { targets, assign }] = await Promise.all([renderCapturedNote(patch, note, held), capturePadTargets()]);
      if (signal.aborted || last !== played || played.stale) return;
      const fields = document.createElement("div");
      fields.innerHTML = `<p><small>Capture includes the sample voice. Rack effects and mix are outside this capture.</small></p>
        <div class="row"><label>Kit <select data-capture-kit></select></label><label>Pad <select data-capture-pad></select></label></div>`;
      const kit = fields.querySelector<HTMLSelectElement>("[data-capture-kit]")!;
      const pad = fields.querySelector<HTMLSelectElement>("[data-capture-pad]")!;
      for (const target of targets) kit.add(new Option(target.name, target.id));
      kit.add(new Option("New kit · Captured sounds", ""));
      function updatePads() {
        const settings = targets.find(target => target.id === kit.value)?.settings;
        pad.replaceChildren();
        const choices = padNotes.map((note, i) => {
          const zone = settings?.zones.find(zone => zone.low === note);
          pad.add(new Option(`Pad ${i + 1} · ${zone ? zone.name ?? settings?.recordings[zone.recording].name : "Empty"}`, String(note)));
          return zone ? undefined : note;
        });
        pad.value = String(choices.find(note => note !== undefined) ?? padNotes[0]);
      }
      kit.onchange = updatePads;
      updatePads();
      picker.open({
        title: `Capture ${pitchName(note)}`,
        addLabel: "Save to library",
        take,
        async choose({ sound }) {
          await saveSound(sound, take.original);
          if (!signal.aborted) {
            void sources.refresh();
            status.textContent = `${sound.name} saved to the sound library.`;
          }
        },
        padDestination: {
          controls: fields,
          async choose({ sound }) {
            const target = await assign(kit.value, Number(pad.value), sound, take.original);
            if (signal.aborted) return;
            kitLink.hidden = false;
            kitLink.onclick = target.open;
            status.textContent = `${sound.name} assigned in ${target.name}.`;
          },
        },
        closed: () => { captureBusy = false; showCapture(); capture.focus({ preventScroll: true }); },
      });
    } catch (error) {
      if (!signal.aborted) status.textContent = (error as Error).message;
    } finally {
      if (!signal.aborted && !$("content").querySelector("dialog[open]")) { captureBusy = false; showCapture(); }
    }
  };
  $("preview-patch").onclick = () => play();
  $("stop-patch").onclick = stop;
  $("play-original").onclick = () => { stop(); original.play(); };
  function inspect(route: "Microscope" | "Granular", sound: SoundAsset, origin = sound) {
    sampleReturn = route;
    handoff(sound, route, origin);
  }
  $("inspect-original").onclick = () => inspect("Microscope", draft!.original);
  $("inspect-patch").onclick = () => inspect("Microscope", draft!.sound, draft!.original);
  $("modify-patch").onclick = () => inspect("Granular", draft!.sound, draft!.original);
  const paintView = bindInstrumentViews(editor, sampleView, view => { stop(); sampleView = view; });
  const previous = draft;
  const sources = soundSelector(draft?.sound ?? transfer?.sound ?? builtinSound(0), sound => {
    if (!draft) sampleView = "play";
    show(samplePatch(sound.name, sound, findSound(sound.originId) ?? sound));
    paintView(sampleView);
    updateControls(false);
  }, stop);
  show(previous);
  void act(refresh);
}
