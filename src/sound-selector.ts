import { library, librarySound } from "./library.js";
import { recorder } from "./record.js";
import { fixture, importAudio } from "./audio-source.js";
import { $, decodeAudio, onRouteExit, player, routeSignal } from "./ui.js";
import {
  deleteSound, exportSound, findSound, forgetSound, listSounds, recentSounds,
  rememberSound, saveSound, soundAsset, type SoundAsset,
} from "./workspace.js";

export const soundPicker = `<section class="sound-picker" aria-label="Sound source">
  <p><strong id="selected-sound"></strong></p>
  <div class="row"><button id="sound-audition">Audition sound</button><button id="sound-stop">Stop audition</button></div>
  <details><summary>Choose a sound</summary>
    <div class="row">
      <label>Generate <select id="sound-generate"><option value="">Choose a tone</option><option value="chirp">Rising chirp</option><option value="plucks">Six plucks</option></select></label>
      <label>Library <select id="source-library"><option value="">Choose a sound</option>${library.map((item, i) => `<option value="${i}">${item.name}</option>`).join("")}</select></label>
      <label>My sounds <select id="sound-library"><option value="">Choose a sound</option></select></label>
    </div>
    <div class="row"><button id="sound-record">Record</button><button id="sound-cancel" hidden>Cancel recording</button></div>
    <label>Import audio · up to 8 MiB and 30 seconds <input id="sound-file" type="file"></label>
  </details>
  <p id="sound-message" role="status"></p>
  <details><summary>Sound details and storage</summary>
    <p id="sound-provenance"></p><ol id="sound-history"></ol>
    <div class="row"><button id="sound-save">Save sound locally</button><button id="sound-delete">Delete sound</button><button id="sound-export">Export WAV</button><button id="sound-original">Export original WAV</button></div>
  </details>
</section>`;

export function builtinSound(index: number) {
  const item = librarySound(index);
  return soundAsset(item.name, item.data, item.rate, "library");
}
export function generatedSound(sweep: boolean) {
  return soundAsset(sweep ? "Rising chirp" : "Six plucks", fixture(sweep), 48000, "synthesis");
}

export function soundSelector(initial: SoundAsset, change: (sound: SoundAsset) => void, interrupt = () => {}) {
  const signal = routeSignal();
  const field = <T extends HTMLElement = HTMLButtonElement>(id: string) => $<T>(id);
  const file = field<HTMLInputElement>("sound-file");
  const local = field<HTMLSelectElement>("sound-library");
  const message = $("sound-message");
  let current = initial;
  let revision = 0;
  let storageBusy = false;
  let saved: Awaited<ReturnType<typeof listSounds>> = [];
  const audio = player(() => current.data, () => current.rate, false, { controls: false, statusElement: message });
  function updateLibrary() {
    const options = new Map(recentSounds().map(sound => [sound.id, sound.name]));
    for (const { sound } of saved) options.set(sound.id, sound.name + " · saved");
    local.replaceChildren(new Option("Choose a sound", ""), ...Array.from(options, ([id, name]) => new Option(name, id)));
    local.value = current.id;
    if (local.selectedIndex < 0) local.selectedIndex = 0;
    field("sound-delete").disabled = !options.has(current.id) || storageBusy;
    field("sound-save").disabled = saved.some(item => item.sound.id === current.id) || storageBusy;
  }
  function load(sound: SoundAsset, notice = "", keep = true) {
    revision++;
    audio.stop();
    if (phase !== "idle" && sound.provenance !== "microphone") mic.cancel();
    current = sound;
    if (keep) rememberSound(sound);
    $("selected-sound").textContent = sound.name;
    $("sound-provenance").textContent = `${sound.provenance} · ${sound.duration.toFixed(3)} s · ${sound.rate} Hz · mono`;
    $("sound-history").replaceChildren(...sound.history.map(step => {
      const item = document.createElement("li");
      item.textContent = step;
      return item;
    }));
    field("sound-original").hidden = sound.originId === sound.id || !findSound(sound.originId);
    message.textContent = notice;
    updateLibrary();
    change(sound);
  }
  let phase = "idle";
  const mic = recorder(decodeAudio,
    (data, rate) => load(soundAsset("Microphone recording", data, rate, "microphone")),
    (next, notice) => {
      phase = next;
      field("sound-record").textContent = next === "recording" ? "Finish recording" : "Record";
      field("sound-record").disabled = next === "waiting" || next === "processing";
      field("sound-cancel").hidden = next === "idle";
      message.textContent = notice;
    });
  function cancel() { if (phase !== "idle") mic.cancel(); }
  onRouteExit(cancel);
  window.addEventListener("pagehide", cancel, { signal });
  document.addEventListener("visibilitychange", () => { if (document.hidden) cancel(); }, { signal });
  field("sound-record").onclick = () => {
    if (phase === "recording") { mic.finish(); return; }
    revision++;
    audio.stop();
    interrupt();
    void mic.start();
  };
  field("sound-cancel").onclick = cancel;
  field("sound-audition").onclick = () => { cancel(); interrupt(); audio.play(); };
  field("sound-stop").onclick = audio.stop;
  field("sound-export").onclick = () => exportSound(current);
  field("sound-original").onclick = () => {
    const original = findSound(current.originId);
    if (original) exportSound(original);
  };
  const generate = field<HTMLSelectElement>("sound-generate");
  generate.onchange = () => {
    if (generate.value) load(generatedSound(generate.value === "chirp"));
    generate.value = "";
  };
  const builtins = field<HTMLSelectElement>("source-library");
  builtins.onchange = () => {
    if (builtins.value) {
      const index = Number(builtins.value);
      load(builtinSound(index), library[index].description);
    }
    builtins.value = "";
  };
  local.onchange = () => {
    const record = saved.find(item => item.sound.id === local.value);
    const selected = record?.sound ?? findSound(local.value);
    if (record?.original) rememberSound(record.original);
    if (selected) load(selected);
  };
  file.onchange = async () => {
    const selected = file.files?.[0];
    file.value = "";
    if (!selected) return;
    cancel();
    const id = ++revision;
    file.disabled = true;
    message.textContent = "Decoding locally…";
    try {
      const { data, rate } = await importAudio(selected);
      if (!signal.aborted && id === revision) load(soundAsset(selected.name, data, rate, "file"), "Sound ready.");
    } catch (error) {
      if (!signal.aborted && id === revision)
        message.textContent = `${error instanceof Error ? error.message : "Could not import audio."} Previous sound retained.`;
    } finally { file.disabled = false; }
  };
  async function storage(action: () => Promise<void>, success?: string) {
    storageBusy = true;
    updateLibrary();
    try {
      await action();
      saved = await listSounds();
      if (!signal.aborted && success) message.textContent = success;
    } catch (error) {
      if (!signal.aborted) message.textContent = error instanceof Error ? error.message : "Local sound storage unavailable.";
    } finally {
      storageBusy = false;
      if (!signal.aborted) updateLibrary();
    }
  }
  field("sound-save").onclick = () => void storage(() => saveSound(current), "Sound saved on this device.");
  field("sound-delete").onclick = () => {
    const id = current.id;
    if (!confirm("Delete this sound from the sound workspace?")) return;
    void storage(async () => {
      if (saved.some(item => item.sound.id === id)) await deleteSound(id);
      forgetSound(id);
      if (!signal.aborted && current.id === id) load(initial.id === id ? builtinSound(0) : initial, "", false);
    }, "Sound deleted.");
  };
  load(initial, "", false);
  void storage(async () => {});
  return { load, stop: audio.stop, refresh: () => storage(async () => {}) };
}
