import { spectrum } from "./dsp.js";
import { bindNativeActions, nativeActions, takeNative } from "./native-patch-ui.js";
import { createPhysical, modeRanges, physicalNames, physicalPresets, physicalRanges, physicalRate, physicalTuning, renderPhysical, type PhysicalPatch } from "./physical.js";
import { bindKeyboard, keyboardMarkup } from "./synth-keys.js";
import { $, chart, context, labels, onRouteExit, plot, routeSignal, slider, transport, value } from "./ui.js";
import { handoff, soundAsset } from "./workspace.js";
import { previewQueue } from "./preview-queue.js";

const controls = {
  length: "Effective length at A4 (m)", decay: "Decay time (s)", brightness: "Brightness",
  position: "Excitation position", hardness: "Excitation hardness", detune: "Outer string detune (cents)",
  body: "Soundboard resonance", spread: "Stereo width",
};
const fields = {
  string: ["length", "position", "brightness", "decay", "hardness"],
  pipe: ["length", "position", "brightness", "decay", "hardness"],
  object: ["position", "hardness"],
  piano: ["position", "hardness", "brightness", "decay", "detune", "body", "spread"],
} as const;
const modeFields = { hz: "Frequency at A4 (Hz)", level: "Mode amplitude", decay: "Mode decay (s)" };
const frame = 240;

export function physicalInstrument() {
  const recalled = takeNative("physical");
  const defaultPreset = physicalPresets[0];
  let patch = structuredClone(recalled?.instrument === "physical" ? recalled.settings : defaultPreset.settings);
  let note = 69;
  let mode = 0;
  let voice: ReturnType<typeof createPhysical> | undefined;
  let preview: ReturnType<typeof renderPhysical> | undefined;
  let demoTimer: number | undefined;
  $("content").innerHTML = `
    <h1>Physical Modelling</h1>
    ${transport}
    <p>Pluck a string, excite a pipe or strike a solid object. Change where the energy enters and hear which vibrations survive.</p>
    <div class="synth-keys" id="physical-keys" role="group" aria-label="Physical model keyboard">${keyboardMarkup()}</div>
    <div class="row">
      <label>Preset <select id="physical-preset"><option value="">Custom</option>${physicalPresets.map((p, i) =>
        `<option value="${i}">${p.name}</option>`).join("")}</select></label>
      <label>Octave <select id="physical-octave">${[2, 3, 4, 5, 6].map(n => `<option ${n === 4 ? "selected" : ""}>${n}</option>`).join("")}</select></label>
      ${slider("physical-velocity", "Playing force", .1, 1, .75, .01)}
      <button id="physical-reset">Reset</button>
    </div>
    <h2 id="physical-model"></h2>
    <div id="physical-components"></div>
    <p id="physical-tuning"></p>
    <details open><summary>Generated signal and energy</summary>
      <div class="synth-controls">
        ${chart("physical-source", "Excitation and resonances")}
        ${chart("physical-wave", "Note onset · first 55 ms")}
        ${chart("physical-energy", "Energy · 10 ms RMS, full note")}
        ${chart("physical-spectrum", "Spectrum · 0–6 kHz")}
      </div>
      <p>Listen for the difference between the sharp onset and the tail. RMS is the average signal strength in each time slice.</p>
      <div class="row"><button id="physical-inspect">Inspect rendered note in Microscope</button>
      <button id="physical-circuit">Send note to Circuit Lab</button></div>
    </details>
    ${nativeActions}
    <details><summary>How the models work</summary>
      <p>The string model feeds an initial bend or noise burst through a loop whose delay sets pitch. The excitation position changes which harmonics are strong. A short smoothing filter darkens each pass, and gain below unity dissipates energy.</p>
      <p>The pipe has a fixed speed of sound of 343 m/s. Open–open uses every harmonic of v/(2L), while closed–open uses odd harmonics of v/(4L). Length includes any end correction you choose. This linear mode bank omits airflow, radiation and bore geometry.</p>
      <p>Struck objects ring at independent frequencies. Changing strike position weights each mode by a simplified standing-wave shape. Harder strikes put more energy into the upper modes. The frequency field sets each mode at A4 and the keyboard transposes the whole object.</p>
      <p>Hammer piano uses up to three slightly detuned stiff-string mode banks, a short filtered impact and two soundboard modes. Higher notes decay faster. Outer strings separate in stereo. Disable strings individually to hear the beating disappear.</p>
      <p>Native patches retain component settings. Microscope gets a 24 kHz mono render of the last note and force setting. Return here to edit the model itself.</p>
    </details>`;

  const signal = routeSignal();
  const queue = previewQueue(signal, 65);
  const preset = $<HTMLSelectElement>("physical-preset");
  const octave = $<HTMLSelectElement>("physical-octave");
  const velocity = () => value("physical-velocity");
  const inspect = $<HTMLButtonElement>("physical-inspect");
  function queuePreview() {
    inspect.disabled = true;
    $<HTMLButtonElement>("physical-circuit").disabled = true;
    const tuning = physicalTuning(patch, note);
    $("physical-tuning").textContent = `Last note MIDI ${note} · ${tuning.frequency.toFixed(2)} Hz` +
      (patch.model === "pipe" || patch.model === "string" ? ` · ${tuning.length.toFixed(3)} m effective length` : "");
    queue(async current => {
      const result = renderPhysical(patch, note, velocity());
      if (!current()) return;
      preview = result;
      const mono = result.left === result.right ? result.left : result.left.map((sample, i) => (sample + result.right[i]) * .5);
      $("physical-sourceTitle").textContent = result.delayLine
        ? "Initial delay line · one round trip" : "Model partials · magnitude by frequency (0–6 kHz)";
      const bins = new Float32Array(240);
      for (const partial of result.partials) {
        const i = Math.floor(partial.hz / 25);
        if (i < bins.length) bins[i] = Math.max(bins[i], Math.abs(partial.level));
      }
      plot("physical-source", result.delayLine ?? bins, !result.delayLine);
      plot("physical-wave", mono.subarray(0, 1320).map(x => x * 2));
      const rms = Float32Array.from({ length: Math.floor(mono.length / frame) }, (_, i) => {
        const block = mono.subarray(i * frame, (i + 1) * frame);
        return Math.sqrt(block.reduce((sum, x) => sum + x * x, 0) / frame) * 3;
      });
      plot("physical-energy", rms, true);
      plot("physical-spectrum", spectrum(mono, 4096).slice(0, 1024).map(x => Math.max(0, (20 * Math.log10(x) + 85) / 85)), true);
      inspect.disabled = false;
      $<HTMLButtonElement>("physical-circuit").disabled = false;
    });
  }
  function stop() {
    clearTimeout(demoTimer);
    voice?.dispose();
    voice = undefined;
    $("status").textContent = "Stopped";
  }
  function play(token: string, midi: number) {
    const audio = context();
    void audio.resume().catch(() => { if (!signal.aborted) $("status").textContent = "Audio unavailable"; });
    voice ??= createPhysical(audio, audio.destination);
    voice.noteOn(token, midi, patch, velocity());
    $("status").textContent = "Playing";
    if (midi !== note) {
      note = midi;
      queuePreview();
    }
  }
  const clear = bindKeyboard($("physical-keys"), () => Number(octave.value), signal, play,
    token => voice?.noteOff(token), stop);
  onRouteExit(clear);
  $("stop").onclick = clear;
  $("play").onclick = () => {
    clear();
    play("test", 12 * (Number(octave.value) + 1) + 9);
    demoTimer = window.setTimeout(() => {
      voice?.noteOff("test");
      $("status").textContent = "Released";
    }, 1700);
  };
  function send(target: "Microscope" | "CircuitLab") {
    if (!preview || inspect.disabled) return;
    const { left, right } = preview;
    const mono = left === right ? left : left.map((sample, i) => (sample + right[i]) * .5);
    handoff(soundAsset($<HTMLInputElement>("native-name").value, mono, physicalRate, "synthesis", undefined,
      `Physical Modelling · MIDI ${note} · force ${velocity()} · ${JSON.stringify(patch)}`), target);
  }
  inspect.onclick = () => send("Microscope");
  $("physical-circuit").onclick = () => send("CircuitLab");
  function edited() {
    preset.value = "";
    labels();
    queuePreview();
  }
  function components() {
    const area = $("physical-components");
    $("physical-model").textContent = physicalNames[patch.model];
    area.innerHTML = `<div class="synth-controls">
      ${fields[patch.model].map(id => {
        const [min, max, step] = physicalRanges[id];
        return slider("physical-" + id, controls[id], min, max, patch[id], step);
      }).join("")}
      ${patch.model === "string" ? `<label>Excitation <select id="physical-excitation"><option value="pluck">Initial bend</option><option value="noise">Noise burst</option></select></label>` : ""}
      ${patch.model === "pipe" ? `<label>Boundary <select id="physical-boundary"><option value="open">Both ends open</option><option value="closed">One end closed</option></select></label>` : ""}
      ${patch.model === "piano" ? patch.strings.map((enabled, i) =>
        `<label><input id="physical-string-${i}" type="checkbox" ${enabled ? "checked" : ""}> ${["Flat", "Centre", "Sharp"][i]} string</label>`).join("") : ""}
      ${patch.model === "object" ? `<label>Resonant mode <select id="physical-mode">${patch.modes.map((_, i) =>
        `<option value="${i}" ${i === mode ? "selected" : ""}>Mode ${i + 1}</option>`).join("")}</select></label>
        ${(Object.keys(modeFields) as (keyof typeof modeFields)[]).map(key => {
          const [min, max, step] = modeRanges[key];
          return slider("physical-mode-" + key, modeFields[key], min, max, patch.modes[mode][key], step);
        }).join("")}<button id="physical-mode-solo">Audition selected mode</button>` : ""}
      </div>`;
    for (const id of fields[patch.model]) $("physical-" + id).oninput = () => {
      patch[id] = value("physical-" + id);
      edited();
    };
    for (const key of ["excitation", "boundary"] as const) {
      const field = $<HTMLSelectElement>("physical-" + key);
      if (!field) continue;
      field.value = patch[key];
      field.onchange = () => { patch = { ...patch, [key]: field.value }; edited(); };
    }
    if (patch.model === "piano") patch.strings.forEach((_, i) => {
      const field = $<HTMLInputElement>("physical-string-" + i);
      field.onchange = () => { patch.strings[i] = field.checked; edited(); };
    });
    if (patch.model === "object") {
      const field = $<HTMLSelectElement>("physical-mode");
      field.onchange = () => {
        mode = Number(field.value);
        for (const key of Object.keys(modeFields) as (keyof typeof modeFields)[])
          $<HTMLInputElement>("physical-mode-" + key).value = String(patch.modes[mode][key]);
        labels();
      };
      for (const key of Object.keys(modeFields) as (keyof typeof modeFields)[])
        $("physical-mode-" + key).oninput = () => {
          patch.modes[mode][key] = value("physical-mode-" + key);
          edited();
        };
      $("physical-mode-solo").onclick = () => {
        clear();
        const audio = context();
        void audio.resume();
        voice = createPhysical(audio, audio.destination);
        const solo = { ...patch, modes: patch.modes.map((item, index) => index === mode ? item : { ...item, level: 0 }) };
        voice.noteOn("mode", note, solo, velocity());
        $("status").textContent = `Playing mode ${mode + 1}`;
      };
    }
    labels();
    queuePreview();
  }
  function load(index: number) {
    clear();
    const item = physicalPresets[index];
    patch = structuredClone(item.settings);
    $<HTMLInputElement>("native-name").value = item.name;
    preset.value = String(index);
    mode = 0;
    components();
  }
  preset.value = recalled ? "" : "0";
  preset.onchange = () => { if (preset.value) load(Number(preset.value)); };
  $("physical-reset").onclick = () => {
    octave.value = "4";
    $<HTMLInputElement>("physical-velocity").value = ".75";
    note = 69;
    load(0);
  };
  $("physical-velocity").oninput = () => { labels(); queuePreview(); };
  bindNativeActions(recalled?.name ?? defaultPreset.name, (id, name) =>
    ({ version: 2, id, name, instrument: "physical", settings: structuredClone(patch) }), recalled?.id);
  components();
}
