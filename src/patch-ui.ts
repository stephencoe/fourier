import { bindEnvelopeLesson, bindFilterLesson, envelopeLesson, filterLesson } from "./sound-lessons.js";
import { defaultSampleShape, sampleFilters, sampleShapeControls } from "./sample-shape.js";
import { openNative } from "./native-patch-ui.js";
import { bindKeyboard, keyboardMarkup } from "./synth-keys.js";
import { builtinSound, soundPicker, soundSelector } from "./sound-selector.js";
import { grainSettingsForSource } from "./grain-provenance.js";
import { addPatchToRack } from "./rack-ui.js";
import { deletePatch, downloadJSON, listPatches, packPatch, readPatch, samplePatch, sampleSpeed, savePatch, type SamplePatch, type EditablePatch } from "./patch-library.js";
import { $, chart, plot, player, routeSignal, slider } from "./ui.js";
import { findSound, handoff, workspace, type SoundAsset } from "./workspace.js";

let draft: SamplePatch | undefined;
let fromRack = false;
let rackApply: ((patch: SamplePatch) => void) | undefined;

export function openPatch(patch: SamplePatch, rack = false, apply?: (patch: SamplePatch) => void) {
  rackApply = apply;
  draft = rack ? { ...patch, id: crypto.randomUUID() } : patch;
  fromRack = rack;
  location.hash = "Instruments";
}

export function makeInstrument(sound: SoundAsset, original = sound, root = 57) {
  const source = findSound(sound.originId) ?? workspace()?.original;
  openPatch(samplePatch(sound.name, sound, source?.id === sound.originId ? source : original, root));
}


export function patchWorkbench() {
  const signal = routeSignal();
  const transfer = workspace();
  $("content").innerHTML = `
    <h1>Instruments</h1><p><a class="instrument-builder-link" href="#InstrumentBuilder/new">Build an instrument</a></p><div class="row"><a href="#Score">Edit a musical score</a><a href="#MIDI">Import local MIDI and practise</a></div>
    <p><a href="#InstrumentSynth">Play Synth 01</a> · <a href="#InstrumentAcid">Play Acid</a> · <a href="#InstrumentFM">Play Synth 02</a> · <a href="#InstrumentPhysical">Play physical models</a> · <a href="#InstrumentRiff">Play riff voices</a> · <a href="#InstrumentDrums">Play drums</a> · <a href="#InstrumentSampler">Play Sampler 01</a></p>
    <div class="row">
      <label>Saved patches <select id="patches"></select></label>
      <button id="recall-patch">Recall</button>
      <button id="rack-saved-patch">Add saved patch to Rack</button>
    </div>
    <details><summary>Import a patch</summary><label>Patch JSON <input id="import-patch" type="file" accept=".json,application/json"></label></details>
    <p id="patch-status" role="status"></p>
    <section id="patch-editor" hidden aria-label="Sample patch">
      <div class="row">
        <label>Patch name <input id="patch-name" maxlength="80"></label>
        <button id="preview-patch">Play sample</button><button id="stop-patch">Stop</button>
      </div>
      <div class="row" aria-label="Play notes">
        <label>Original pitch <select id="patch-root"></select></label>
        <label>Keyboard octave <select id="sample-octave">${[2, 3, 4, 5, 6].map(n => `<option ${n === 4 ? "selected" : ""}>${n}</option>`).join("")}</select></label>
      </div>
      <div class="synth-keys" id="sample-keys" role="group" aria-label="Sample keyboard">${keyboardMarkup()}</div>
      <fieldset><legend>Shape</legend><div class="grid">
        ${sampleShapeControls.map(([key, label, min, max, step]) => slider("sample-" + key, label, min, max, defaultSampleShape[key], step)).join("")}
        <label>Filter <select id="sample-filter">${sampleFilters.map(mode => `<option>${mode}</option>`).join("")}</select></label>
      </div>${envelopeLesson}${filterLesson}</fieldset>
      <details><summary>Source and processing history</summary>
      <div class="row">
        <button id="play-original">Compare original</button>
        <button id="inspect-original">Inspect original</button>
        <button id="inspect-patch">Inspect sample</button>
        <button id="modify-patch">Shape sample with grains</button>
        <button id="replay-grains" hidden>Reopen grain settings</button>
      </div>
      ${chart("patch-wave", "Sample waveform")}
      <p>Signal path · Sample → Filter → Amplitude → Output</p>
      <p id="patch-source"></p>
      <ol id="patch-history"></ol></details>
      <div class="row">
        <button id="save-patch">Save locally</button>
        <button id="rack-draft-patch">Add to Rack</button>
        <button id="rack-apply-patch" ${rackApply ? "" : "hidden"}>Apply to Rack instance</button>
      </div><details><summary>Manage patch</summary><div class="row">
        <button id="copy-patch">Duplicate and save</button>
        <button id="export-patch">Export patch with audio</button>
        <button id="delete-patch">Delete saved patch</button>
        <button id="discard-patch">Close patch</button>
      </div>
      <p>Saving or exporting includes the sample and its original audio.</p></details>
    </section>
    ${soundPicker}
    <a href="#Rack">${fromRack ? "Return to Rack arrangement" : "Open Rack"}</a>
    <a href="#Playground">Find a sound in Playground</a>`;
  const editor = $("patch-editor");
  const select = $<HTMLSelectElement>("patches");
  const name = $<HTMLInputElement>("patch-name");
  const status = $("patch-status");
  const controls = [...editor.querySelectorAll("button"), $("recall-patch"), $("rack-saved-patch")] as HTMLButtonElement[];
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
    editor.hidden = !patch;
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
    reopen.onclick = recipe ? () => handoff(patch.original, "Granular", patch.original, recipe) : null;
    $("patch-source").textContent = `Source: ${patch.original.name} · ${patch.original.provenance} · ${patch.sound.duration.toFixed(2)} s`;
    $("patch-history").replaceChildren(...patch.sound.history.map(step => {
      const item = document.createElement("li");
      item.textContent = step;
      return item;
    }));
  }
  function updateControls(busy: boolean) {
    for (const button of controls) button.disabled = busy;
    $<HTMLButtonElement>("recall-patch").disabled = busy || !select.value;
    $<HTMLButtonElement>("rack-saved-patch").disabled = busy || !select.value;
    $<HTMLButtonElement>("delete-patch").disabled = busy || !saved.some(item => item.id === draft?.id);
    $<HTMLInputElement>("import-patch").disabled = busy;
  }
  async function refresh() {
    saved = await listPatches();
    if (signal.aborted) return;
    select.replaceChildren(...saved.map(patch => new Option(patch.name, patch.id)));
    if (!saved.length) select.add(new Option("No saved patches", ""));
    if (saved.some(item => item.id === draft?.id)) select.value = draft!.id;
  }
  async function act(action: () => Promise<void>) {
    updateControls(true);
    try { await action(); }
    catch (error) { status.textContent = error instanceof Error ? error.message : "Library unavailable."; }
    finally { if (!signal.aborted) updateControls(false); }
  }
  const named = () => ({ ...draft!, name: name.value.trim() || draft!.name });
  name.oninput = () => { draft = named(); };
  function add(patch?: EditablePatch) {
    if (!patch) return;
    try { addPatchToRack(patch); }
    catch (error) { status.textContent = (error as Error).message; }
  }
  $("rack-saved-patch").onclick = () => add(saved.find(item => item.id === select.value));
  $("rack-draft-patch").onclick = () => add(named());
  const apply = rackApply;
  rackApply = undefined;
  $("rack-apply-patch").onclick = () => {
    try { apply?.(named()); location.hash = "Rack"; }
    catch (error) { status.textContent = (error as Error).message; }
  };
  $("recall-patch").onclick = () => {
    const patch = saved.find(item => item.id === select.value);
    if (patch && patch.instrument !== "sample") { openNative(patch); return; }
    show(patch);
    updateControls(false);
    status.textContent = "Patch opened.";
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
    preview.play(undefined, 0, note === undefined ? 1 : sampleSpeed(note, draft!.root));
  }
  function shapeChange() {
    if (!draft) return;
    const shape = { ...defaultSampleShape, mode: $<HTMLSelectElement>("sample-filter").selectedIndex };
    for (const [key] of sampleShapeControls) {
      shape[key] = $<HTMLInputElement>("sample-" + key).valueAsNumber;
      $("sample-" + key + "Out").textContent = String(shape[key]);
    }
    draft = { ...draft, shape };
    envelopeDemo.draw();
    filterDemo.draw();
  }
  for (const [key] of sampleShapeControls) $("sample-" + key).oninput = shapeChange;
  $("sample-filter").onchange = shapeChange;
  root.onchange = () => { draft = { ...draft!, root: Number(root.value) }; stop(); };
  let activeKey = "";
  bindKeyboard($("sample-keys"), () => Number($<HTMLSelectElement>("sample-octave").value), signal,
    (token, note) => {
      if (!draft) return;
      activeKey = token;
      play(note);
    }, token => { if (activeKey === token) preview.release(); }, stop);
  $("preview-patch").onclick = () => play();
  $("stop-patch").onclick = stop;
  $("play-original").onclick = () => { stop(); original.play(); };
  $("inspect-original").onclick = () => handoff(draft!.original, "Microscope");
  $("inspect-patch").onclick = () => handoff(draft!.sound, "Microscope", draft!.original);
  $("modify-patch").onclick = () => handoff(draft!.sound, "Granular", draft!.original);
  $<HTMLInputElement>("import-patch").onchange = event => {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    void act(async () => {
      if (file.size > 72 * 1024 * 1024) throw new Error("Patch file is too large.");
      const patch = readPatch(JSON.parse(await file.text()));
      if (signal.aborted) return;
      if (patch.instrument === "sample") show({ ...patch, id: crypto.randomUUID() });
      else openNative({ ...patch, id: crypto.randomUUID() });
    });
  };
  const previous = draft;
  soundSelector(draft?.sound ?? transfer?.sound ?? builtinSound(0), sound => {
    show(samplePatch(sound.name, sound, findSound(sound.originId) ?? sound));
    updateControls(false);
  }, stop);
  if (previous) show(previous);
  void act(refresh);
}
