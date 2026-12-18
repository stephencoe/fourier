import { bindInstrumentViews, instrumentViewButtons } from "./instrument-surface.js";
import { previewQueue } from "./preview-queue.js";
import { spectrum } from "./dsp.js";
import { createFM, fmPresets, fmTuning, type FMPatch } from "./fm.js";
import { bindNativeActions, nativeActions, takeNative } from "./native-patch-ui.js";
import { bindKeyboard, keyboardMarkup } from "./synth-keys.js";
import { waveforms } from "./synth-voice.js";
import { $, chart, context, labels, onRouteExit, plot, routeSignal, slider, transport, value } from "./ui.js";
import { handoff, soundAsset } from "./workspace.js";

const rate = 48000;
const envelopeFields = [
  ["attack", "Attack (s)", .008, 2],
  ["decay", "Decay (s)", .008, 2],
  ["sustain", "Sustain", 0, 1],
  ["release", "Release (s)", .008, 2],
] as const;
const envelopes = ["amplitude", "modulation"] as const;
const frequencies = [
  ["carrier", "Carrier at A4 (Hz)", 110, 880, 1],
  ["ratio", "Modulator/carrier ratio", .125, 8, .001],
  ["modulator", "Fixed modulator (Hz)", .1, 1000, .1],
  ["index", "Modulation index", 0, 8, .01],
  ["velocityIndex", "Velocity to brightness", 0, 1, .01],
] as const;
const waves = ["carrierWave", "modulatorWave"] as const;
const select = (id: string) => $<HTMLSelectElement>(id);

async function render(patch: FMPatch, note: number, traces = false, force = 1) {
  const gate = .8;
  const audio = new OfflineAudioContext(traces ? 3 : 1, Math.ceil(rate * (gate + patch.amplitude.release)), rate);
  const merge = audio.createChannelMerger(traces ? 3 : 1);
  merge.connect(audio.destination);
  createFM(audio, merge).scheduleNote(note, patch, 0, gate, force);
  if (traces) {
    const tuning = fmTuning(patch, note);
    for (const [index, key] of (["carrier", "modulator"] as const).entries()) {
      const oscillator = audio.createOscillator();
      oscillator.type = patch[waves[index]];
      oscillator.frequency.value = tuning[key];
      oscillator.connect(merge, 0, index + 1);
      oscillator.start();
    }
  }
  return audio.startRendering();
}

export function fmInstrument() {
  const recalled = takeNative("fm");
  const preset = fmPresets[1];
  let patch = structuredClone(recalled?.instrument === "fm" ? recalled.settings : preset.settings);
  $("content").innerHTML = `
    <h1>Synth 02 · FM</h1>
    ${transport}
    <div class="synth-keys" id="fm-keys" role="group" aria-label="FM keyboard">${keyboardMarkup()}</div>
    ${instrumentViewButtons}
    <div class="surface-toolbar" data-instrument-panel="play">
      <label>Octave <select id="fm-octave">${[2, 3, 4, 5].map(n => `<option ${n === 4 ? "selected" : ""}>${n}</option>`).join("")}</select></label>
      <label>Preset <select id="fm-preset"><option value="">Custom</option>${fmPresets.map((item,i) => `<option value="${i}">${item.name}</option>`).join("")}</select></label>
      ${slider("fm-force", "Playing force", .1, 1, 1, .01)}
    </div>
    <div data-instrument-panel="shape" hidden>
      ${slider("index", frequencies[3][1], 0, 8, patch.index, .01)}
      ${slider("velocityIndex", "Velocity to brightness", 0, 1, patch.velocityIndex ?? 0, .01)}
      ${envelopes.map(key => `<details><summary>${key === "amplitude" ? "Amplitude" : "Modulation depth"} envelope</summary>
        <div class="synth-controls">${envelopeFields.map(([id,label,min,max]) => slider(`${key}-${id}`,label,min,max,patch[key][id],.001)).join("")}</div></details>`).join("")}
    </div>
    <div data-instrument-panel="source" hidden>
    <details><summary>Carrier and modulator</summary><div class="synth-controls">
      ${waves.map((id,i) => `<label>${i ? "Modulator" : "Carrier"} waveform <select id="${id}">${waveforms.map(wave => `<option>${wave}</option>`).join("")}</select></label>`).join("")}
      <label>Modulator tuning <select id="mode"><option value="ratio">Follow carrier</option><option value="fixed">Fixed frequency</option></select></label>
      ${frequencies.slice(0,3).map(([id,title,min,max,step]) => slider(id,title,min,max,patch[id] ?? 0,step)).join("")}
    </div></details>
    <details open><summary>Signals and spectrum</summary><p id="fm-tuning"></p>
      <div class="synth-controls">
        ${chart("fm-carrier", "Unmodulated carrier · 20 ms")}
        ${chart("fm-modulator", "Modulator before depth envelope · 20 ms")}
        ${chart("fm-result", "Rendered note · 20 ms")}
        ${chart("fm-spectrum", "Rendered spectrum · 0–6 kHz")}
      </div>
      <button id="fm-inspect">Inspect rendered note in Microscope</button>
    </details>
    </div>
    ${nativeActions}
    <details open><summary>Intuition</summary><p>Start with Smooth sine. Hold a key and increase the index on successive notes. Find a bell by changing depth, ratio and how quickly the bright edge fades. Use the synthesiser as your only source.</p></details>
    <details><summary>Science</summary><p>At a few cycles per second, frequency modulation is heard as vibrato. Faster changes generate sidebands around the carrier. An integer ratio places those components on a common harmonic grid for the carrier. A fractional ratio can put them between the carrier’s harmonics, making the tone sound metallic.</p></details>
    <details><summary>Engineering</summary><p>The modulator shifts instantaneous carrier frequency by its waveform times the depth envelope, modulation index and modulator frequency. The oscillator accumulates phase from that frequency. With two sines and steady depth, sidebands occur at fᶜ ± n fᵐ. Index controls their relative levels. Strong modulation can push components above Nyquist, where they fold back as aliases. The preview renders one note at 48 kHz. Waveform plots share an interval starting 80 ms after the note onset.</p></details>`;

  const signal = routeSignal();
  const enqueuePreview = previewQueue(signal, 65);
  let engine: ReturnType<typeof createFM> | undefined;
  let note = 69;
  let preview: AudioBuffer | undefined;
  let demoTimer = 0;
  function stop() {
    window.clearTimeout(demoTimer);
    demoTimer = 0;
    engine?.dispose();
    engine = undefined;
    $("status").textContent = "Stopped";
  }
  function queuePreview() {
    preview = undefined;
    const inspect = $<HTMLButtonElement>("fm-inspect");
    inspect.disabled = true;
    const tuning = fmTuning(patch, note);
    $("fm-tuning").textContent = `Carrier ${tuning.carrier.toFixed(2)} Hz · Modulator ${tuning.modulator.toFixed(2)} Hz`;
    enqueuePreview(async current => {
      try {
        const result = await render(patch, note, true, value("fm-force"));
        if (!current()) return;
        preview = result;
        const samples = result.getChannelData(0);
        plot("fm-carrier", result.getChannelData(1).subarray(3840, 4800));
        plot("fm-modulator", result.getChannelData(2).subarray(3840, 4800));
        plot("fm-result", samples.slice(3840, 4800).map(sample => sample / .03));
        plot("fm-spectrum", spectrum(samples.subarray(3840), 8192).slice(0, 1024).map(bin =>
          Math.max(0, Math.min(1, (20 * Math.log10(bin / .03) + 80) / 80))), true);
        inspect.disabled = false;
      } catch {
        if (current()) $("status").textContent = "Preview unavailable.";
      }
    });
  }
  function play(token: string, midi: number) {
    const audio = context();
    void audio.resume().catch(() => { if (!signal.aborted) $("status").textContent = "Audio unavailable."; });
    engine ??= createFM(audio, audio.destination);
    if (token !== "preview" && demoTimer) {
      window.clearTimeout(demoTimer);
      demoTimer = 0;
      engine.noteOff("preview");
    }
    engine.noteOn(token, midi, patch, value("fm-force"));
    $("status").textContent = "Playing";
    if (note !== midi) { note = midi; queuePreview(); }
  }
  const clear = bindKeyboard($("fm-keys"), () => Number(select("fm-octave").value), signal,
    play, token => {
      engine?.noteOff(token);
      if (!$("fm-keys").querySelector(".pressed")) $("status").textContent = "Released";
    }, stop);
  bindInstrumentViews($("content"));
  $("stop").onclick = clear;
  $("play").onclick = () => {
    clear();
    play("preview", (Number(select("fm-octave").value) + 1) * 12 + 9);
    demoTimer = window.setTimeout(() => { demoTimer = 0; engine?.noteOff("preview"); $("status").textContent = "Released"; }, 800);
  };
  onRouteExit(clear);

  function sync() {
    for (const [id] of frequencies) $<HTMLInputElement>(id).value = String(patch[id] ?? 0);
    for (const id of waves) select(id).value = patch[id];
    select("mode").value = patch.mode;
    $<HTMLInputElement>("ratio").disabled = patch.mode !== "ratio";
    $<HTMLInputElement>("modulator").disabled = patch.mode !== "fixed";
    for (const key of envelopes) for (const [id] of envelopeFields)
      $<HTMLInputElement>(`${key}-${id}`).value = String(patch[key][id]);
    labels();
    queuePreview();
  }
  function edit(update: () => void) {
    update();
    select("fm-preset").value = "";
    sync();
  }
  for (const [id] of frequencies) $(id).oninput = () => edit(() => { patch = { ...patch, [id]: value(id) }; });
  for (const id of waves) select(id).onchange = () => edit(() => { patch = { ...patch, [id]: select(id).value }; });
  select("mode").onchange = () => edit(() => { patch = { ...patch, mode: select("mode").value as FMPatch["mode"] }; });
  for (const key of envelopes) for (const [id] of envelopeFields)
    $(`${key}-${id}`).oninput = () => edit(() => { patch = { ...patch, [key]: { ...patch[key], [id]: value(`${key}-${id}`) } }; });
  $("fm-force").oninput = () => { labels(); queuePreview(); };
  select("fm-preset").value = recalled ? "" : "1";
  select("fm-preset").onchange = () => {
    const option = select("fm-preset").value;
    if (option === "") return;
    clear();
    const chosen = fmPresets[Number(option)];
    patch = structuredClone(chosen.settings);
    $<HTMLInputElement>("native-name").value = chosen.name;
    sync();
  };
  $("fm-inspect").onclick = () => {
    if (!preview) return;
    const name = $<HTMLInputElement>("native-name").value.trim() || "FM note";
    handoff(soundAsset(name, preview.getChannelData(0), rate, "synthesis", undefined,
      `Synth 02 · MIDI ${note}, index ${patch.index}, ${patch.mode === "ratio" ? "ratio " + patch.ratio : patch.modulator + " Hz"}`), "Microscope");
  };
  bindNativeActions(recalled?.name ?? preset.name, (id, name) =>
    ({ version: 2, id, name, instrument: "fm", settings: structuredClone(patch) }), recalled?.id);
  sync();
}
