import { preservePitchIssue } from "./sample-pitch.js";
import { pitchName } from "./music-score.js";
import { icon } from "./instrument-surface.js";
import { createSampler } from "./sampler.js";
import { samplerPitchRatio, samplerRegionSeconds, samplerRecording, samplerSettings, samplerZone, type SamplerSettings, type SamplerZone } from "./sampler-settings.js";
import { context, routeSignal, slider as sliderMarkup } from "./ui.js";
import { connectRegion, waveformRegionMarkup } from "./waveform-region.js";
import type { SoundAsset } from "./workspace.js";

export type ZoneShape = Pick<SamplerZone, "start" | "end" | "tune" | "gain"> & { oneShot?: boolean; pitchMode?: "resample" | "preserve" };

export function shapeZone(zone: SamplerZone, shape: ZoneShape, frames: number): SamplerZone {
  const { start, end, gain = 1, tune = 0 } = shape;
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start >= end || end > frames ||
      !Number.isFinite(gain) || gain < 0 || gain > 4 || !Number.isFinite(tune) || Math.abs(tune) > 1200)
    throw Error("Check the trim, gain and pitch values.");
  if (zone.loop && (start > zone.loop.start || end < zone.loop.end))
    throw Error("Keep both sample loop points inside the trim.");
  const { oneShot = !!zone.oneShot } = shape;
  if (oneShot && zone.loop) throw Error("Looped sounds use Gate playback.");
  const { pitchMode = zone.pitchMode } = shape;
  const { oneShot: previous, pitchMode: previousMode, ...mapping } = zone;
  return { ...mapping, start, end, gain, tune, ...(oneShot && { oneShot: true }),
    ...(pitchMode === "preserve" && { pitchMode }) };
}

type Target = {
  name: string;
  label: string;
  sound: SoundAsset;
  settings: SamplerSettings;
  zone: SamplerZone;
  beat?: { duration: () => number; preview: (zone?: SamplerZone) => void };
  apply: (zone: SamplerZone) => void;
  trigger: HTMLElement;
  applyLabel?: string;
  pitched?: boolean;
  velocity?: number;
  makePitched?: (zone: SamplerZone, reference: number) => void;
  origin?: SoundAsset;
  save?: (zone: SamplerZone) => Promise<void>;
  history?: { undo?: () => void; redo?: () => void };
};

let serial = 0;

export function contextSoundEditor(host: HTMLElement) {
  const signal = routeSignal();
  const prefix = `context-shape-${++serial}-`;
  const dialog = document.createElement("dialog");
  dialog.className = "context-sound-picker context-sound-editor";
  dialog.setAttribute("aria-labelledby", prefix + "title");
  dialog.innerHTML = `
    <div class="sound-picker-heading">
      <h2 id="${prefix}title" data-title></h2>
      <button type="button" data-cancel aria-label="Cancel sound edit">${icon("close")}</button>
    </div>
    <div class="sound-picker-body">
      <p data-target></p>
      ${waveformRegionMarkup(prefix)}
      <div class="row">
        ${sliderMarkup(prefix + "pitch-slider", "Pitch", -12, 12, 0).replace("<input ", "<input data-pitch-slider ")}
        <label>Semitones <input data-pitch type="number" min="-12" max="12" step="any" required></label>
        <label>Gain (%) <input data-gain type="number" min="0" max="400" step="any" required></label>
      </div>
      <div class="row" role="group" aria-label="Pitch steps">
        <button type="button" data-semitone-down>−1 semitone</button>
        <button type="button" data-semitone-up>+1 semitone</button>
      </div>
      <details><summary>Octave shortcuts</summary><div class="row">
        <button type="button" data-octave-down>−1 octave</button>
        <button type="button" data-octave-up>+1 octave</button>
      </div></details>
      <label data-root-label hidden>Reference note <select data-root></select></label>
      <label>Pitch processing <select data-pitch-mode><option value="resample">Resample · pitch and speed</option><option value="preserve">Preserve duration</option></select></label>
      <p data-pitch-result></p>
      <label>Playback <select data-playback><option value="one-shot">One-shot · play full trim</option><option value="gate">Gate · follow note length</option></select></label>
      <p data-playback-help></p>
      <div class="row">
        <button type="button" data-before>${icon("play")} Before</button>
        <button type="button" data-draft>${icon("play")} Draft</button>
        <label data-beat-label hidden><input type="checkbox" data-beat> Hear draft in beat</label>
      </div>
      <details data-source>
        <summary>Source and shaping</summary>
        <p data-source-name></p><ol data-lineage></ol>
        <p data-shaping></p>
        <button type="button" data-original>${icon("play")} Original source</button>
      </details>
        <div class="row" data-make-controls hidden>
          <label>Place current pad pitch on <select data-make-root></select></label>
          <button type="button" data-make-pitched>Make pitched instrument</button>
        </div>
      <p data-status role="status"></p>
    </div>
    <div class="sound-picker-footer">
      <button type="button" data-reset>Reset draft</button>
      <button type="button" data-unshape hidden>Reset shaping</button>
      <button type="button" data-undo hidden>Undo sound edit</button>
      <button type="button" data-redo hidden>Redo sound edit</button>
      <button type="button" data-save hidden>Save reusable variant</button>
      <button type="button" data-apply></button>
    </div>`;
  host.append(dialog);
  const field = <T extends HTMLElement = HTMLElement>(name: string) => dialog.querySelector<T>(`[data-${name}]`)!;
  const pitch = field<HTMLInputElement>("pitch");
  const slider = field<HTMLInputElement>("pitch-slider");
  const root = field<HTMLSelectElement>("root");
  const makeRoot = field<HTMLSelectElement>("make-root");
  for (let note = 0; note <= 127; note++) {
    root.add(new Option(`${pitchName(note)} · MIDI ${note}`, String(note)));
    if (note >= 24 && note <= 84) makeRoot.add(new Option(pitchName(note), String(note)));
  }
  const gain = field<HTMLInputElement>("gain");
  const beat = field<HTMLInputElement>("beat");
  let target: Target | undefined;
  let loading = false;
  let sampler: ReturnType<typeof createSampler> | undefined;
  let bus: GainNode | undefined;
  const playback = field<HTMLSelectElement>("playback");
  const pitchMode = field<HTMLSelectElement>("pitch-mode");
  const region = connectRegion(updateBeat, prefix);

  function stop() {
    sampler?.dispose();
    bus?.disconnect();
    sampler = bus = undefined;
  }

  function draft() {
    const [start, end] = region.frames();
    const zone = target!.pitched ? { ...target!.zone, root: Number(root.value) } : target!.zone;
    const shaped = shapeZone(zone, { start, end, tune: pitch.valueAsNumber * 100, gain: gain.valueAsNumber / 100,
      oneShot: playback.value === "one-shot", pitchMode: pitchMode.value === "preserve" ? "preserve" : "resample" }, target!.sound.data.length);
    if (shaped.pitchMode === "preserve") {
      const issue = preservePitchIssue(end - start, target!.sound.rate,
        samplerPitchRatio(shaped, previewNote(shaped, target!)), !!shaped.loop);
      if (issue) throw Error(issue);
    }
    return shaped;
  }

  function updateBeat() {
    if (!target || loading) return;
    stop();
    try {
      const shaped = draft();
      slider.value = pitch.value;
      dialog.querySelector<HTMLOutputElement>(`#${slider.id}Out`)!.value = pitch.value;
      const { start, end, tune = 0, gain = 1 } = shaped;
      const note = previewNote(shaped, target);
      const ratio = samplerPitchRatio(shaped, note);
      const seconds = samplerRegionSeconds(target.settings.recordings[shaped.recording], shaped, note);
      field("pitch-result").textContent = `${target.pitched ? pitchName(note) : pitchName(shaped.low) + " trigger (C4 in Keys)"} · ${ratio.toFixed(3)}× · ${seconds.toFixed(3)} s at full length`;
      field("shaping").textContent =
        `Trim ${(start / target.sound.rate).toFixed(3)}–${(end / target.sound.rate).toFixed(3)} s · ${tune / 100} semitones · ${Math.round(gain * 100)}% gain`;
      field("playback-help").textContent = shaped.oneShot
        ? "Each hit starts a full copy. Overlapping hits share the instrument’s voice limit."
        : "The sound releases at note-off. Looped sounds use Gate.";
      target.beat?.preview(beat.checked ? shaped : undefined);
      field("status").textContent = "";
    } catch (error) {
      target.beat?.preview();
      field("status").textContent = (error as Error).message;
    }
  }

  function reset() {
    if (!target) return;
    loading = true;
    region.setSeconds(target.zone.start / target.sound.rate, target.zone.end / target.sound.rate);
    pitch.value = String((target.zone.tune ?? 0) / 100);
    root.value = String(target.zone.root);
    gain.value = String((target.zone.gain ?? 1) * 100);
    pitchMode.value = target.zone.pitchMode ?? "resample";
    pitchMode.options[1].disabled = !!target.zone.loop;
    playback.value = target.zone.oneShot ? "one-shot" : "gate";
    playback.options[0].disabled = !!target.zone.loop;
    loading = false;
    updateBeat();
  }

  function close(restore = true) {
    const previous = target;
    target = undefined;
    stop();
    previous?.beat?.preview();
    if (dialog.open) dialog.close();
    if (restore) previous?.trigger.focus({ preventScroll: true });
  }

  function previewNote(zone: SamplerZone, soundTarget: Target) {
    return soundTarget.pitched ? Math.max(zone.low, Math.min(zone.high, zone.root)) : zone.low;
  }

  function audition(which: "before" | "draft" | "original", soundTarget = target) {
    if (!soundTarget) return;
    stop();
    try {
      const original = which === "original" ? soundTarget.origin : undefined;
      const zone = original
        ? { ...samplerZone(0, original.data.length), oneShot: true as const }
        : which === "before" ? soundTarget.zone : draft();
      const settings = original ? { ...samplerSettings(), recordings: [samplerRecording(original)] } : soundTarget.settings;
      const audio = context();
      bus = audio.createGain();
      bus.gain.value = .24;
      bus.connect(audio.destination);
      const voice = sampler = createSampler(audio, bus, { ...settings, zones: [zone] }, reason => {
        stop();
        field("status").textContent = reason;
      });
      const duration = soundTarget.beat?.duration() ?? .45;
      const intended = soundTarget.velocity ?? (soundTarget.beat ? .62 : .7);
      const velocity = Math.min(zone.loud / 127, Math.max(zone.quiet / 127, intended));
      field("status").textContent = { before: "Playing before edit.", draft: "Playing draft.", original: "Playing original source." }[which];
      voice.scheduleNote(original ? zone.root : previewNote(zone, soundTarget), audio.currentTime + .02, duration, velocity, () => {
        if (sampler === voice) stop();
      });
      void audio.resume().catch(() => {
        if (sampler === voice) { stop(); field("status").textContent = "Audio unavailable."; }
      });
    } catch (error) { field("status").textContent = (error as Error).message; }
  }

  pitch.oninput = gain.oninput = beat.onchange = playback.onchange = pitchMode.onchange = root.onchange = updateBeat;
  slider.oninput = () => { pitch.value = slider.value; updateBeat(); };
  for (const [key, offset] of [["octave-down", -12], ["octave-up", 12], ["semitone-down", -1], ["semitone-up", 1]] as const) {
    field(key).onclick = () => {
      pitch.value = String(Math.max(-12, Math.min(12, (pitch.valueAsNumber || 0) + offset)));
      updateBeat();
    };
  }
  field("before").onclick = () => audition("before");
  field("draft").onclick = () => audition("draft");
  field("original").onclick = () => audition("original");
  field("reset").onclick = reset;
  field("unshape").onclick = () => {
    if (!target) return;
    loading = true;
    pitch.value = "0";
    gain.value = "100";
    region.setSeconds(0, target.sound.duration);
    loading = false;
    updateBeat();
  };
  for (const direction of ["undo", "redo"] as const) field(direction).onclick = () => {
    target?.history?.[direction]?.();
    close();
  };
  field<HTMLButtonElement>("save").onclick = async () => {
    const current = target;
    if (!current?.save) return;
    const save = field<HTMLButtonElement>("save");
    save.disabled = true;
    try {
      await current.save(draft());
      if (target === current) field("status").textContent = "Variant saved to Instruments.";
    } catch (error) {
      if (target === current) field("status").textContent = (error as Error).message;
    } finally { save.disabled = false; }
  };
  field("make-pitched").onclick = () => {
    if (!target?.makePitched) return;
    try { target.makePitched(draft(), Number(makeRoot.value)); close(false); }
    catch (error) { field("status").textContent = (error as Error).message; }
  };
  field("cancel").onclick = () => close();
  dialog.oncancel = event => { event.preventDefault(); close(); };
  field("apply").onclick = () => {
    if (!target) return;
    try { target.apply(draft()); close(); }
    catch (error) { field("status").textContent = (error as Error).message; }
  };
  signal.addEventListener("abort", () => close(false), { once: true });
  window.addEventListener("pagehide", stop, { signal });

  return {
    stopAudition: stop,
    audition(next: Target) { audition("before", next); },
    open(next: Target) {
      if (target || signal.aborted) return;
      target = next;
      field("title").textContent = next.name;
      field("target").textContent = next.label;
      field("apply").textContent = next.applyLabel ?? "Apply to sound";
      field("beat-label").hidden = !next.beat;
      beat.checked = !!next.beat;
      field("root-label").hidden = !next.pitched;
      field("make-controls").hidden = !next.makePitched;
      makeRoot.value = "60";
      field("source").hidden = !next.save && !next.origin && !next.makePitched;
      field<HTMLDetailsElement>("source").open = false;
      field("source-name").textContent = next.origin ? next.origin.name : `${next.sound.name} · Original audio unavailable`;
      field("original").hidden = !next.origin;
      field("lineage").replaceChildren(...next.sound.history.map(step => {
        const item = document.createElement("li");
        item.textContent = step;
        return item;
      }));
      field("save").hidden = field("unshape").hidden = !next.save;
      field("undo").hidden = !next.history?.undo;
      field("redo").hidden = !next.history?.redo;
      loading = true;
      dialog.showModal();
      region.load(next.sound);
      reset();
    },
  };
}
