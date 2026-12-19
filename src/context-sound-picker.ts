import { contextSoundEditor, type ZoneShape } from "./context-sound-editor.js";
import { padPlaysFullRegion } from "./builder-settings.js";
import { samplerRecording, samplerZone, type SamplerSettings } from "./sampler-settings.js";
import { importAudio } from "./audio-source.js";
import { icon, waveformThumbnail } from "./instrument-surface.js";
import { library, librarySound } from "./library.js";
import { recorder, type RecordingPhase } from "./record.js";
import { decodeAudio, player, routeSignal } from "./ui.js";
import { connectRegion, waveformRegionMarkup } from "./waveform-region.js";
import { listSounds, recentSounds, soundAsset, type SoundAsset } from "./workspace.js";

type Choice = { sound: SoundAsset; original?: SoundAsset; name?: string; shape?: ZoneShape };
type Destination = {
  title: string;
  addLabel?: string;
  sounds?: readonly SoundAsset[];
  recordingName?: string;
  sampler?: { settings: SamplerSettings; note: number };
  choose: (choice: Choice, start: number, end: number) => void | Promise<void>;
  take?: Choice;
  padDestination?: { controls: HTMLElement; choose: (choice: Choice) => void | Promise<void> };
  closed?: () => void;
};

let pickerCount = 0;
let factorySounds: SoundAsset[] | undefined;

export function soundColour(id: string) {
  let index = 0;
  for (const char of id) index = (index * 31 + char.charCodeAt(0)) % 5;
  return ["kit", "sample", "keys", "bass", "percussion"][index];
}

function friendlyFileName(filename: string) {
  return filename.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim()
    .replace(/^./, char => char.toUpperCase()) || "Imported sound";
}

export function soundDisplayName(sound: Pick<SoundAsset, "name" | "provenance">) {
  return sound.provenance === "file" && /\.(wav|aiff?|m4a|mp[34]|aac|caf|flac|ogg|opus|webm|wma)$/i.test(sound.name)
    ? friendlyFileName(sound.name) : sound.name;
}

export function namedSound(sound: SoundAsset, name = soundDisplayName(sound)) {
  if (name === sound.name) return sound;
  const history = soundDisplayName(sound) === sound.name ? sound.history :
    [...sound.history.slice(-15), `Imported file: ${sound.name}`];
  return { ...sound, name, history };
}

function thumbnail(sound: SoundAsset) {
  const canvas = document.createElement("canvas");
  canvas.width = 160;
  canvas.height = 30;
  canvas.setAttribute("aria-hidden", "true");
  waveformThumbnail(canvas, sound.data);
  return canvas;
}

export function contextSoundPicker(host: HTMLElement) {
  const signal = routeSignal();
  const id = `sound-dialog-${++pickerCount}-`;
  const dialog = document.createElement("dialog");
  dialog.className = "context-sound-picker";
  dialog.setAttribute("aria-labelledby", id + "title");
  dialog.innerHTML = `
    <div class="sound-picker-heading">
      <h2 id="${id}title" data-title tabindex="-1" autofocus></h2>
      <button type="button" class="sound-icon" data-close aria-label="Close sound picker" title="Close">${icon("close")}</button>
    </div>
    <div data-browse>
      <div class="sound-picker-tools">
        <button type="button" data-record>${icon("record")} Record</button>
        <button type="button" data-import>${icon("importAudio")} Import</button>
        <input data-file type="file" accept="audio/*,.wav,.mp3,.flac,.ogg,.m4a" hidden aria-label="Import audio">
        <button type="button" data-finish hidden>${icon("stop")} Finish recording</button>
        <button type="button" data-cancel-recording hidden>Cancel recording</button>
      </div>
      <label class="picker-search"><span class="picker-visually-hidden">Search sounds</span>${icon("search")}<input type="search" data-search placeholder="Search sounds"></label>
    </div>
    <p class="picker-message" data-message role="status"></p>
    <div class="sound-picker-body">
      <div data-list-view>
        <ul class="sound-results" data-list aria-label="Available sounds"></ul>
        <p data-empty hidden>No matching sounds.</p>
      </div>
      <section data-review hidden aria-label="Review sound">
        <label>Sound name <input data-name maxlength="80"></label>
        <div class="picker-review-wave" data-review-wave></div>
        <div data-destination></div>
        <button type="button" data-shape hidden>${icon("edit")} Shape before assigning</button>
        <details data-trim><summary>Trim sound</summary>${waveformRegionMarkup(id)}</details>
      </section>
    </div>
    <div class="sound-picker-footer" data-review-actions hidden>
      <button type="button" data-back>Back to sounds</button>
      <button type="button" data-listen>${icon("play")} Preview</button>
      <button type="button" data-assign hidden>Assign to pad</button>
      <button type="button" class="picker-add" data-choose>${icon("plus")} <span>Add</span></button>
    </div>
    <span data-audio-status hidden></span>`;
  host.append(dialog);
  const editor = contextSoundEditor(host);
  const el = <T extends HTMLElement = HTMLElement>(key: string) => dialog.querySelector<T>(`[data-${key}]`)!;
  const control = (key: string) => el<HTMLButtonElement>(key);
  const name = el<HTMLInputElement>("name");
  const file = el<HTMLInputElement>("file");
  const search = el<HTMLInputElement>("search");
  const status = el("message");
  const audioStatus = el("audio-status");
  const list = el("list");
  const body = dialog.querySelector(".sound-picker-body")!;
  const trim = el<HTMLDetailsElement>("trim");
  let destination: Destination | undefined;
  let candidate: Choice | undefined;
  let active: { button: HTMLButtonElement; sound: SoundAsset; review: boolean } | undefined;
  let rate = 24000;
  let phase: RecordingPhase = "idle";
  let importing = false;
  let committing = false;
  let revision = 0;
  let reviewTrigger: HTMLButtonElement | undefined;
  let listScroll = 0;
  const entries = new Map<string, Choice>();
  const preview = player(() => active!.sound.data, () => rate, false, { controls: false, statusElement: audioStatus });
  const region = connectRegion(() => { if (active) stopPreview(); }, id);

  function announce(message = "") { status.textContent = message; }

  function paintPreview(button: HTMLButtonElement, sound: SoundAsset, playing: boolean, review: boolean) {
    const action = playing ? "Stop" : "Preview";
    button.dataset.playing = String(playing);
    button.innerHTML = icon(playing ? "stop" : "play") + (review ? " " + action : "");
    const label = (playing ? "Stop preview of " : "Preview ") + soundDisplayName(sound);
    button.setAttribute("aria-label", label);
    button.title = label;
  }

  function stopPreview() {
    preview.stop();
    if (active) {
      paintPreview(active.button, active.sound, false, active.review);
      active = undefined;
    }
  }

  function audition(sound: SoundAsset, button: HTMLButtonElement, review = false) {
    if (active?.button === button) {
      stopPreview();
      announce();
      return;
    }
    stopPreview();
    active = { sound, button, review };
    rate = sound.rate;
    const [start, end] = review ? region.frames() : [0, sound.data.length];
    preview.play(sound.data.subarray(start, end));
    if (audioStatus.textContent === "Playing") {
      paintPreview(button, sound, true, review);
      announce(`Previewing ${soundDisplayName(sound)}`);
    } else {
      stopPreview();
      announce("Unable to play this sound.");
    }
  }

  const playback = new MutationObserver(() => {
    if (!active || audioStatus.textContent === "Playing") return;
    stopPreview();
    announce(audioStatus.textContent === "Audio unavailable" ? "Audio unavailable." : "");
  });
  playback.observe(audioStatus, { childList: true });

  function sync() {
    control("close").disabled = control("choose").disabled = control("assign").disabled = committing;
    el("destination").inert = committing;
    const busy = phase !== "idle" || importing;
    el("browse").hidden = !!candidate;
    el("list-view").hidden = !!candidate || busy;
    el("review").hidden = el("review-actions").hidden = !candidate;
    control("shape").hidden = !candidate || !destination?.sampler;
    control("listen").hidden = !!destination?.sampler;
    for (const item of ["record", "import", "search"]) el<HTMLInputElement | HTMLButtonElement>(item).disabled = busy;
    control("finish").hidden = phase !== "recording";
    control("cancel-recording").hidden = phase === "idle";
  }

  const capture = recorder(decodeAudio, (data, rate) => {
    if (!destination) return;
    review({ sound: soundAsset(destination.recordingName ?? "Microphone recording",
      data.map(frame => Math.max(-1, Math.min(1, frame))), rate, "microphone") });
  }, (next, message) => {
    phase = next;
    if (destination) {
      announce(candidate ? "Recording ready to preview." : message);
      sync();
      if (next === "recording") control("finish").focus();
    }
  });

  function close(restore = true) {
    const previous = destination;
    destination = undefined;
    revision++;
    stopPreview();
    if (phase !== "idle") capture.cancel();
    importing = false;
    committing = false;
    candidate = undefined;
    reviewTrigger = undefined;
    if (dialog.open) dialog.close();
    if (restore) previous?.closed?.();
  }

  async function accept(choice: Choice, start = 0, end = choice.sound.data.length, assign = false) {
    if (!destination || committing) return;
    const target = destination;
    stopPreview();
    committing = true;
    sync();
    try {
      if (assign) await target.padDestination?.choose(choice);
      else await target.choose(choice, start, end);
      if (destination === target) close();
    } catch (error) {
      if (destination === target) announce((error as Error).message);
    } finally {
      if (destination === target) { committing = false; sync(); }
    }
  }

  function review(choice: Choice, trigger?: HTMLButtonElement) {
    stopPreview();
    reviewTrigger = trigger;
    listScroll = body.scrollTop;
    candidate = choice;
    name.value = soundDisplayName(choice.sound).slice(0, 80);
    trim.open = false;
    el("review-wave").dataset.family = soundColour(choice.sound.id);
    el("review-wave").replaceChildren(thumbnail(choice.sound));
    region.load(choice.sound);
    paintPreview(control("listen"), choice.sound, false, true);
    announce();
    sync();
    body.scrollTop = 0;
    (destination?.sampler ? control("shape") : control("listen")).focus();
  }

  function filter() {
    const term = search.value.trim().toLocaleLowerCase();
    let matches = 0;
    for (const row of list.querySelectorAll<HTMLLIElement>("li")) {
      row.hidden = !row.dataset.search?.includes(term);
      if (!row.hidden) matches++;
    }
    el("empty").hidden = matches > 0;
  }

  function addToList(choice: Choice) {
    const { sound } = choice;
    const existing = entries.get(sound.id);
    if (existing) { existing.original ??= choice.original; return; }
    entries.set(sound.id, choice);
    const title = soundDisplayName(sound);
    const row = document.createElement("li");
    row.className = "sound-result";
    row.dataset.family = soundColour(sound.id);
    row.dataset.search = `${title} ${sound.name}`.toLocaleLowerCase();
    row.innerHTML = `
      <button type="button" class="sound-icon result-preview"></button>
      <button type="button" class="result-detail">
        <span class="result-text"><strong></strong><small></small></span>${icon("edit")}
      </button>
      <button type="button" class="picker-add result-add">${icon("plus")} <span></span></button>`;
    const detail = row.querySelector<HTMLButtonElement>(".result-detail")!;
    detail.setAttribute("aria-label", `Trim or rename ${title}`);
    detail.title = "Trim or rename";
    detail.querySelector("strong")!.textContent = title;
    detail.querySelector("small")!.textContent = `${sound.duration.toFixed(2)} s`;
    detail.insertBefore(thumbnail(sound), detail.lastElementChild);
    detail.onclick = () => review(choice, detail);
    const play = row.querySelector<HTMLButtonElement>(".result-preview")!;
    paintPreview(play, sound, false, false);
    play.onclick = () => audition(sound, play);
    const add = row.querySelector<HTMLButtonElement>(".result-add")!;
    const label = destination?.addLabel ?? "Add";
    add.querySelector("span")!.textContent = label;
    add.setAttribute("aria-label", `${label} ${title}`);
    add.onclick = () => accept(destination?.sampler ? choice : { ...choice, sound: namedSound(sound, title) });
    list.append(row);
  }

  function browse() {
    const trigger = reviewTrigger;
    stopPreview();
    candidate = undefined;
    reviewTrigger = undefined;
    announce();
    sync();
    body.scrollTop = listScroll;
    (trigger ?? control("record")).focus({ preventScroll: true });
  }

  function startRecording() {
    stopPreview();
    void capture.start();
  }

  control("close").onclick = () => close();
  dialog.addEventListener("keydown", event => event.stopPropagation());
  dialog.addEventListener("cancel", event => { event.preventDefault(); if (!committing) close(); });
  control("record").onclick = startRecording;
  control("finish").onclick = capture.finish;
  control("cancel-recording").onclick = () => { capture.cancel(); control("record").focus(); };
  control("import").onclick = () => { stopPreview(); file.click(); };
  search.oninput = () => { stopPreview(); announce(); filter(); };
  control("back").onclick = browse;
  control("listen").onclick = () => { if (candidate) audition(candidate.sound, control("listen"), true); };
  control("shape").onclick = () => {
    if (!candidate || !destination?.sampler) return;
    stopPreview();
    const choice = candidate;
    const { sound } = choice;
    const { settings, note } = destination.sampler;
    const [start, end] = region.frames();
    const zone = {
      ...samplerZone(0, end, note), low: note, high: note, start,
      ...(padPlaysFullRegion(sound) && { oneShot: true as const }),
      ...(choice.shape && { start: choice.shape.start, end: choice.shape.end, gain: choice.shape.gain, tune: choice.shape.tune }),
    };
    const pitchMode = choice.shape?.pitchMode;
    if (choice.shape?.oneShot === false) delete zone.oneShot;
    if (choice.shape?.oneShot === true) zone.oneShot = true;
    editor.open({
      name: name.value.trim() || soundDisplayName(sound),
      label: destination.title,
      sound, settings: { ...settings, recordings: [samplerRecording(sound)] },
      zone: { ...zone, ...(pitchMode === "preserve" && { pitchMode }) }, trigger: control("shape"), applyLabel: "Keep draft",
      apply({ start, end, gain, tune, oneShot, pitchMode }) {
        candidate = { ...choice, shape: { start, end, gain, tune, oneShot: !!oneShot, pitchMode: pitchMode ?? "resample" } };
        region.setSeconds(start / sound.rate, end / sound.rate);
        announce("Draft ready to assign.");
      },
    });
  };
  control("choose").onclick = () => {
    if (!candidate) return;
    const [start, end] = region.frames();
    const label = name.value.trim() || undefined;
    if (destination?.sampler) void accept({ ...candidate, name: label === soundDisplayName(candidate.sound) ? undefined : label }, start, end);
    else void accept({ ...candidate, sound: namedSound(candidate.sound, label) }, start, end);
  };
  control("assign").onclick = () => {
    if (candidate) void accept({ ...candidate, sound: namedSound(candidate.sound, name.value.trim() || undefined) }, undefined, undefined, true);
  };
  file.onchange = async () => {
    const selected = file.files?.[0];
    file.value = "";
    if (!selected || !destination) return;
    const request = revision;
    importing = true;
    announce("Reading audio…");
    sync();
    try {
      const { data, rate } = await importAudio(selected);
      if (request !== revision || signal.aborted) return;
      const title = friendlyFileName(selected.name);
      review({ sound: soundAsset(title, data, rate, "file", undefined, `Imported file: ${selected.name}`) });
    } catch (error) {
      if (request === revision && !signal.aborted) announce((error as Error).message);
    } finally {
      if (request === revision && !signal.aborted) { importing = false; sync(); }
    }
  };
  signal.addEventListener("abort", () => { close(false); playback.disconnect(); }, { once: true });
  window.addEventListener("pagehide", () => close(false), { signal });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && phase !== "idle") capture.cancel();
  }, { signal });

  return {
    open(target: Destination, record = false) {
      if (dialog.open || signal.aborted) return;
      destination = target;
      const request = ++revision;
      el("title").textContent = target.title;
      control("choose").querySelector("span")!.textContent = target.addLabel ?? "Add";
      control("back").hidden = !!target.take;
      trim.hidden = !!target.take || !!target.sampler;
      control("assign").hidden = !target.padDestination;
      el("destination").replaceChildren(...(target.padDestination ? [target.padDestination.controls] : []));
      if (target.take) {
        dialog.showModal();
        review(target.take);
        return;
      }
      search.value = "";
      announce();
      entries.clear();
      list.replaceChildren();
      for (const sound of [...(target.sounds ?? []), ...recentSounds()]) addToList({ sound });
      factorySounds ??= library.map((entry, index) => {
        const { data, rate } = librarySound(index);
        const sound = soundAsset(entry.name, data, rate, "library");
        const id = "fourier/sound/" + entry.id;
        return { ...sound, id, originId: id };
      });
      for (const sound of factorySounds) addToList({ sound });
      filter();
      sync();
      dialog.showModal();
      body.scrollTop = 0;
      void listSounds().then(items => {
        if (request !== revision || signal.aborted) return;
        for (const choice of items) {
          addToList(choice);
          if (choice.original) addToList({ sound: choice.original });
        }
        filter();
      }).catch(() => {
        if (request === revision && !signal.aborted && !status.textContent) announce("Saved sounds are unavailable.");
      });
      if (record) startRecording();
    },
  };
}
