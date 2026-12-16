import { deletePatch, downloadJSON, listPatches, packPatch, readPatch, samplePatch, savePatch, type SamplePatch } from "./patch-library.js";
import { $, player, routeSignal } from "./ui.js";
import { workspace } from "./workspace.js";

let draft: SamplePatch | undefined;

export function patchWorkbench() {
  const signal = routeSignal();
  const transfer = workspace();
  $("content").innerHTML = `
    <h1>Instrument library</h1>
    <div class="row">
      <label>Saved patches <select id="patches"></select></label>
      <button id="recall-patch">Recall</button>
      <label>Open patch JSON <input id="import-patch" type="file" accept=".json,application/json"></label>
    </div>
    <p id="patch-status" role="status"></p>
    <section id="patch-editor" hidden aria-label="Sample patch">
      <div class="row">
        <label>Patch name <input id="patch-name" maxlength="80"></label>
        <button id="preview-patch">Play sample</button><button id="stop-patch">Stop</button>
      </div>
      <p id="patch-source"></p>
      <ol id="patch-history"></ol>
      <div class="row">
        <button id="save-patch">Save locally</button>
        <button id="copy-patch">Duplicate and save</button>
        <button id="export-patch">Export patch with audio</button>
        <button id="delete-patch">Delete saved patch</button>
        <button id="discard-patch">Close patch</button>
      </div>
      <p>Saving or exporting includes the sample and its original audio.</p>
    </section>
    <button id="shared-patch" ${transfer ? "" : "hidden"}>Make a patch from shared sound</button>
    <a href="#Playground">Find a sound in Playground</a>`;
  const editor = $("patch-editor");
  const select = $<HTMLSelectElement>("patches");
  const name = $<HTMLInputElement>("patch-name");
  const status = $("patch-status");
  const controls = [...editor.querySelectorAll("button"), $("recall-patch"), $("shared-patch")] as HTMLButtonElement[];
  let saved: SamplePatch[] = [];
  const preview = player(() => draft!.sound.data, () => draft!.sound.rate, false, { controls: false });
  function show(patch?: SamplePatch) {
    preview.stop();
    draft = patch;
    editor.hidden = !patch;
    if (!patch) return;
    name.value = patch.name;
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
  $("recall-patch").onclick = () => {
    show(saved.find(item => item.id === select.value));
    updateControls(false);
    status.textContent = "Patch opened.";
  };
  $("shared-patch").onclick = () => {
    if (!transfer) return;
    show(samplePatch(transfer.sound.name, transfer.sound, transfer.original));
    updateControls(false);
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
  $("preview-patch").onclick = () => preview.play();
  $("stop-patch").onclick = preview.stop;
  $<HTMLInputElement>("import-patch").onchange = event => {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    void act(async () => {
      if (file.size > 72 * 1024 * 1024) throw new Error("Patch file is too large.");
      const patch = readPatch(JSON.parse(await file.text()));
      if (!signal.aborted) show({ ...patch, id: crypto.randomUUID() });
    });
  };
  show(draft);
  void act(refresh);
}
