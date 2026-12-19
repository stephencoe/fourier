import { addPatchToRack } from "./rack-ui.js";
import { downloadJSON, packPatch, savePatch } from "./patch-library.js";
import { copySampler } from "./sampler-settings.js";
import type { NativePatch } from "./native-patch.js";
import { $, routeSignal } from "./ui.js";

let pending: NativePatch | undefined;
let pendingApply: { apply: (patch: NativePatch) => void; route: string; label: string; target?: object } | undefined;

export function openNative(patch: NativePatch, apply?: (patch: NativePatch) => void,
  route = "Rack", label = "Apply to Rack instance", target?: object) {
  pendingApply = apply && { apply, route, label, target };
  pending = patch.instrument === "sampler" ? { ...patch, settings: copySampler(patch.settings) } : structuredClone(patch);
  location.hash = !apply && route === "InstrumentBuilder" ? "InstrumentSampler/from-kit"
    : patch.instrument === "sampler" && patch.settings.builderView ? "InstrumentBuilder" : { synth: "InstrumentSynth", drums: "InstrumentDrums", fm: "InstrumentFM", acid: "InstrumentAcid", physical: "InstrumentPhysical", sampler: "InstrumentSampler", riff: "InstrumentRiff" }[patch.instrument];
}
export function takeNative(type: NativePatch["instrument"]) {
  const result = pending?.instrument === type ? pending : undefined;
  pending = undefined;
  return result;
}
export function takeNativeApply() {
  const apply = pendingApply;
  pendingApply = undefined;
  return apply;
}

export const nativeActions = `<div class="row">
  <label>Patch name <input id="native-name" maxlength="80"></label>
  <button id="native-save">Save patch</button><button id="native-rack">Add to Rack</button>
  <button id="native-apply" hidden>Apply to Rack instance</button>
  <a id="native-library" href="#Instruments">Instrument library</a></div>
  <p id="native-status" role="status"></p>
  <details><summary>Manage patch</summary><button id="native-export">Export settings</button></details>`;

export function bindNativeActions(name: string, make: (id: string, name: string) => NativePatch, id: string = crypto.randomUUID(), arrangement?: () => { pattern: string; bpm: number }) {
  const field = $<HTMLInputElement>("native-name");
  field.value = name;
  const title = $("content").querySelector("h1");
  if (title) {
    title.textContent = name;
    field.oninput = () => { title.textContent = field.value.trim() || name; };
  }
  const current = () => make(id, field.value.trim() || name);
  const message = $("native-status");
  const apply = takeNativeApply();
  if (apply) {
    const back = $<HTMLAnchorElement>("native-library");
    back.href = "#" + apply.route;
    back.textContent = apply.route === "Rack" ? "Return to Rack" : "Return to score";
    $("native-apply").hidden = false;
    $("native-apply").textContent = apply.label;
    $("native-apply").onclick = () => {
      try { apply.apply(current()); location.hash = apply.route; }
      catch (error) { message.textContent = (error as Error).message; }
    };
  }
  const signal = routeSignal();
  const save = $<HTMLButtonElement>("native-save");
  save.onclick = async () => {
    save.disabled = true;
    try { await savePatch(current()); if (!signal.aborted) message.textContent = "Patch saved on this device."; }
    catch (error) { if (!signal.aborted) message.textContent = (error as Error).message; }
    finally { save.disabled = false; }
  };
  $("native-rack").onclick = () => {
    try {
      const settings = arrangement?.();
      addPatchToRack(current(), settings?.pattern, settings?.bpm);
    }
    catch (error) { message.textContent = (error as Error).message; }
  };
  $("native-export").onclick = () => downloadJSON(current().name, packPatch(current()));
}
