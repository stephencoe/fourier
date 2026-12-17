import { addPatchToRack } from "./rack-ui.js";
import { downloadJSON, savePatch } from "./patch-library.js";
import type { NativePatch } from "./native-patch.js";
import { $, routeSignal } from "./ui.js";

let pending: NativePatch | undefined;
let pendingApply: ((patch: NativePatch) => void) | undefined;

export function openNative(patch: NativePatch, apply?: (patch: NativePatch) => void) {
  pendingApply = apply;
  pending = structuredClone(patch);
  location.hash = patch.instrument === "synth" ? "InstrumentSynth" : patch.instrument === "drums" ? "InstrumentDrums" : patch.instrument === "fm" ? "InstrumentFM" : "InstrumentAcid";
}
export function takeNative(type: NativePatch["instrument"]) {
  const result = pending?.instrument === type ? pending : undefined;
  pending = undefined;
  return result;
}
export const nativeActions = `<div class="row">
  <label>Patch name <input id="native-name" maxlength="80"></label>
  <button id="native-save">Save patch</button><button id="native-rack">Add to Rack</button>
  <button id="native-apply" hidden>Apply to Rack instance</button>
  <a href="#Instruments">Saved patches</a></div>
  <p id="native-status" role="status"></p>
  <details><summary>Manage patch</summary><button id="native-export">Export settings</button></details>`;

export function bindNativeActions(name: string, make: (id: string, name: string) => NativePatch, id: string = crypto.randomUUID(), arrangement?: () => { pattern: string; bpm: number }) {
  const field = $<HTMLInputElement>("native-name");
  field.value = name;
  const current = () => make(id, field.value.trim() || name);
  const message = $("native-status");
  const apply = pendingApply;
  pendingApply = undefined;
  if (apply) {
    $("native-apply").hidden = false;
    $("native-apply").onclick = () => { apply(current()); location.hash = "Rack"; };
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
  $("native-export").onclick = () => downloadJSON(current().name, current());
}
