import { acidPatch, acidPattern, articulation, createAcid, parseAcidPattern, sixteenth, type AcidPatch } from "./acid.js";
import { createRack, rackSettings, type RackSettings } from "./rack.js";
import { acidBass, comparison, comparisons, renderReconstruction, type Reconstruction } from "./reconstruction.js";
import { exportSound, handoff, soundAsset } from "./workspace.js";
import { openInRack } from "./rack-ui.js";
import { stepClock } from "./step-clock.js";
import { $, chart, context, labels, onRouteExit, plot, routeSignal, slider, transport, value } from "./ui.js";

const ranges = [
  ["cutoff", "Cutoff (Hz)", 90, 5000, 1],
  ["resonance", "Resonance (dB)", 0, 18, 0.1],
  ["depth", "Filter envelope (cents)", 0, 3600, 1],
  ["decay", "Decay (s)", 0.025, 0.6, 0.005],
  ["gate", "Gate fraction", 0.15, 0.95, 0.01],
  ["glide", "Glide (s)", 0.015, 0.11, 0.001],
  ["drive", "Drive", 1, 6, 0.1],
] as const;

let transfer: Reconstruction | undefined;
let savedAcid: Reconstruction | undefined;
let resetAcid: Reconstruction | undefined;

export function acidLab(mode: "acid" | "reconstruction" = "acid") {
  const reconstruction = mode === "reconstruction";
  const rackMode = mode !== "acid";
  if (transfer) resetAcid = transfer;
  const preset = reconstruction ? acidBass : resetAcid;
  const resume = !reconstruction && !transfer ? savedAcid : undefined;
  transfer = undefined;
  const initialPatch = preset?.patch ?? acidPatch;
  const initialPattern = preset?.sequence ?? acidPattern;
  const initialTempo = preset?.bpm ?? 138;
  const initialMixer = preset?.mixer ?? rackSettings;
  let rack: ReturnType<typeof createRack> | undefined;
  let mixer: RackSettings = { ...initialMixer };
  $("content").innerHTML = `
    <h1>${reconstruction ? acidBass.title : "Acid Laboratory"}</h1>
    <p>Start the loop, then sweep cutoff and resonance.</p>
    ${reconstruction ? `<p>Reference by ${acidBass.reference.artist}. <a href="${acidBass.reference.url}">${acidBass.reference.title} on Spotify</a></p>` : ""}
    ${transport}<button id="acid-reset">Reset</button>
    ${reconstruction ? `<div class="row">
      <label>Compare stages <select id="comparison">${comparisons.map((stage, i) =>
        `<option value="${i}" ${i === 3 ? "selected" : ""}>${stage}</option>`).join("")}</select></label>
      <button id="acid-render">Download rendered WAV</button>
      <button id="acid-share">Inspect render in Microscope</button>
      <button id="acid-open-lab">Open patch in Acid Laboratory</button>
      <button id="acid-open-rack">Open patch in Rack</button>
      <button id="acid-build-up">Build up the arrangement in Rack</button>
    </div>` : ""}
    <div class="row">
      <label>Oscillator <select id="acid-wave"><option value="sawtooth" ${initialPatch.wave === "sawtooth" ? "selected" : ""}>Sawtooth</option><option value="square" ${initialPatch.wave === "square" ? "selected" : ""}>Square</option></select></label>
      ${slider("bpm", "Tempo (BPM)", 60, 180, initialTempo)}
      ${ranges.map(([id, label, min, max, step]) => slider(id, label, min, max, initialPatch[id], step)).join("")}
    </div>
    <div class="row">
      ${(["filter", "accents", "slides"] as const).map(id => `<label><input id="${id}" type="checkbox" ${initialPatch[id] ? "checked" : ""}> ${id}</label>`).join("")}
    </div>
    ${rackMode ? `<fieldset class="synth-section">
      <legend>Mixer</legend>
      ${slider("acidLevel", "Acid volume", 0, 1, mixer.acidLevel, 0.01)}
      ${slider("drumsLevel", "Percussion volume", 0, 1, mixer.drumsLevel, 0.01)}
      <div class="row"><label><input type="checkbox" id="acidMute" ${mixer.acidMute ? "checked" : ""}> Mute acid</label>
      <label><input type="checkbox" id="drumsMute" ${mixer.drumsMute ? "checked" : ""}> Mute percussion</label>
      <label><input type="checkbox" id="delay" ${mixer.delay ? "checked" : ""}> Dotted eighth delay</label>
      <label><input type="checkbox" id="saturation" ${mixer.saturation ? "checked" : ""}> Master saturation</label></div>
      <button id="rack-settings">Download Rack settings</button>
      <p>Acid and Loop Machine percussion share the transport. Tempo changes at the next bar.</p>
    </fieldset>` : ""}
    <label>16 steps (MIDI notes)<textarea id="acid-pattern" rows="2" aria-describedby="acid-help">${initialPattern}</textarea></label>
    <p id="acid-help">Use a dot for a rest, ! for an accent and ~ to slide into the next note. Valid edits apply to upcoming steps. Invalid edits keep the last playable pattern.</p>
    <div class="synth-controls">
      ${chart("acid-pitch", "Pitch · one bar, rests at bottom")}
      ${chart("acid-gate", "Gate · one bar")}
      ${chart("acid-cutoff", "Estimated cutoff · one bar")}
      ${chart("acid-spectrum", rackMode ? "Acid spectrum before mixer · 0 to Nyquist" : "Output spectrum · 0 to Nyquist")}
    </div>
    ${reconstruction ? `<details open><summary>Rebuild the signal path</summary>
      <ol>${acidBass.learning.map(note => `<li>${note}</li>`).join("")}</ol>
      <p>Select Oscillator and work through the comparison stages. Then use the filter, accent, slide, drive and mixer controls to isolate individual changes. The sequence is an original pattern. The reference gives a listening target for the moving timbre.</p>
      <p><a href="#Oscillators">Oscillators and harmonics</a> · <a href="#Synth">Synth 01 filter and envelope</a> · <a href="#Acid">Acid Laboratory</a> · <a href="#Rack">Rack</a></p>
    </details>` : ""}
    <details><summary>Why do slides and accents change the groove?</summary>
      <p>A fresh note opens the gate and kicks the cutoff envelope up. An accent increases gain and sends a stronger, faster pulse into the resonant filter. A slide holds the gate into the following step and changes pitch continuously, with no new filter pulse unless that step carries an accent. Rests close the gate and break ties. The bar boundary breaks ties too.</p>
      <p>The cutoff moves by 2 raised to envelope cents divided by 1200. This uses a digital biquad, independent gain and filter controls, and a static soft clipper. A TB-303’s analogue filter and accent circuit couple these behaviours and can accumulate accent charge across notes.</p>
    </details>`;
  const input = $<HTMLTextAreaElement>("acid-pattern");
  const status = $("status");
  let steps = parseAcidPattern(initialPattern);
  let patch: AcidPatch = { ...initialPatch };
  let voice: ReturnType<typeof createAcid> | undefined;
  let stopClock: (() => void) | undefined;
  let frame = 0;
  const bins = new Uint8Array(1024);
  function update() {
    labels();
    patch = {
      ...patch,
      wave: $<HTMLSelectElement>("acid-wave").value as AcidPatch["wave"],
      filter: $<HTMLInputElement>("filter").checked,
      slides: $<HTMLInputElement>("slides").checked,
      accents: $<HTMLInputElement>("accents").checked,
    };
    for (const [id] of ranges) patch[id] = value(id);
    voice?.update(patch);
    if (rackMode) {
      for (const id of ["acidMute", "drumsMute", "delay", "saturation"] as const)
        mixer[id] = $<HTMLInputElement>(id).checked;
      mixer.acidLevel = value("acidLevel");
      mixer.drumsLevel = value("drumsLevel");
      rack?.update(mixer);
    }
    try {
      steps = parseAcidPattern(input.value);
      input.setCustomValidity("");
    } catch (error) {
      input.setCustomValidity((error as Error).message);
    }
    input.setAttribute("aria-invalid", String(!input.validity.valid));
    const pitch = new Float32Array(960);
    const gate = new Float32Array(960);
    const cutoff = new Float32Array(960);
    let lastPulse = 0;
    for (let i = 0; i < pitch.length; i++) {
      const index = Math.floor(i / 60);
      const step = steps[index];
      const elapsed = (i % 60) * sixteenth(value("bpm")) / 60;
      const { legato, tie, accent } = articulation(steps, index, patch);
      if (i % 60 === 0 && step.note !== null && (!legato || accent)) lastPulse = accent ? 1.33 : 1;
      const note = step.note ?? 24;
      const from = legato ? steps[index - 1].note! : note;
      const glide = Math.min(patch.glide, sixteenth(value("bpm")) * 0.85);
      pitch[i] = (from + (note - from) * Math.min(1, elapsed / glide) - 24) / 30 - 1;
      const hold = legato ? Math.max(0.85, patch.gate) : patch.gate;
      gate[i] = step.note !== null && (tie || i % 60 < hold * 60) ? (accent ? 0.95 : 0.5) : -0.95;
      cutoff[i] = Math.min(1, Math.log2(patch.cutoff * 2 ** (patch.depth * lastPulse / 1200) / 90) / 4 - 1);
      lastPulse *= Math.exp(-sixteenth(value("bpm")) / (60 * patch.decay * 0.4));
    }
    plot("acid-pitch", pitch);
    plot("acid-gate", gate);
    plot("acid-cutoff", cutoff);
  }
  function monitor() {
    if (!voice) return;
    voice.analyser.getByteFrequencyData(bins);
    plot("acid-spectrum", Float32Array.from(bins, n => n / 255), true);
    frame = requestAnimationFrame(monitor);
  }
  function stop() {
    stopClock?.();
    stopClock = undefined;
    cancelAnimationFrame(frame);
    if (rack) rack.dispose(context().currentTime);
    else voice?.dispose(context().currentTime);
    rack = undefined;
    voice = undefined;
    status.textContent = "Stopped";
  }
  $("play").onclick = () => {
    if (voice || !input.reportValidity()) return;
    const audio = context();
    const time = audio.currentTime + 0.04;
    rack = rackMode ? createRack(audio, audio.destination, patch, mixer, time) : undefined;
    const active = rack?.acid ?? createAcid(audio, audio.destination, patch, time);
    const instrument = rack ?? active;
    let barDuration = sixteenth(value("bpm"));
    voice = active;
    stopClock = stepClock(audio, time, 16, index => {
      if (index === 0 || !rackMode) barDuration = sixteenth(value("bpm"));
      return barDuration;
    }, (index, at, duration) => {
      instrument.schedule(steps, index, patch, at, duration);
    });
    monitor();
    status.textContent = "Playing";
    void audio.resume().catch(() => {
      if (voice !== active) return;
      stop();
      status.textContent = "Audio unavailable";
    });
  };
  $("stop").onclick = stop;
  $("acid-reset").onclick = () => {
    stop();
    for (const [id] of ranges) $<HTMLInputElement>(id).value = String(initialPatch[id]);
    $<HTMLInputElement>("bpm").value = String(initialTempo);
    $<HTMLSelectElement>("acid-wave").value = initialPatch.wave;
    for (const id of ["filter", "accents", "slides"]) $<HTMLInputElement>(id).checked = initialPatch[id as "filter" | "accents" | "slides"];
    input.value = initialPattern;
    if (reconstruction) $<HTMLSelectElement>("comparison").value = "3";
    if (rackMode) {
      for (const id of ["acidLevel", "drumsLevel"] as const) $<HTMLInputElement>(id).value = String(initialMixer[id]);
      for (const id of ["acidMute", "drumsMute", "delay", "saturation"] as const)
        $<HTMLInputElement>(id).checked = initialMixer[id];
    }
    update();
  };
  const settings = (): Reconstruction => ({
    ...acidBass, bpm: value("bpm"), patch: { ...patch },
    sequence: input.value.trim(), mixer: { ...mixer },
  });
  if (reconstruction) {
    $<HTMLSelectElement>("comparison").onchange = event => {
      const stage = Number((event.target as HTMLSelectElement).value);
      const next = comparison(acidBass, stage);
      for (const id of ["filter", "accents", "slides"] as const)
        $<HTMLInputElement>(id).checked = next.patch[id];
      for (const id of ["depth", "drive"] as const)
        $<HTMLInputElement>(id).value = String(next.patch[id]);
      for (const id of ["saturation", "delay", "drumsMute"] as const)
        $<HTMLInputElement>(id).checked = next.mixer[id];
      update();
    };
    for (const [id, target] of [["acid-open-lab", "Acid"], ["acid-open-rack", "Rack"]]) {
      $(id).onclick = () => {
        if (!input.reportValidity()) return;
        transfer = settings();
        location.hash = target;
      };
    }
    $("acid-build-up").onclick = () => {
      if (input.reportValidity()) openInRack(settings(), true);
    };
    async function render(share: boolean) {
      if (!input.reportValidity()) return;
      const signal = routeSignal();
      const buttons = [$<HTMLButtonElement>("acid-render"), $<HTMLButtonElement>("acid-share")];
      for (const button of buttons) button.disabled = true;
      status.textContent = "Rendering";
      try {
        const { data, rate } = await renderReconstruction(settings());
        if (signal.aborted) return;
        const sound = soundAsset("Reconstruction 001 - Acid Bass", data, rate, "synthesis");
        if (share) handoff(sound, "Microscope");
        else exportSound(sound);
        status.textContent = "Render ready";
      } catch {
        if (!signal.aborted) status.textContent = "Unable to render this patch";
      } finally {
        for (const button of buttons) button.disabled = false;
      }
    }
    $("acid-render").onclick = () => void render(false);
    $("acid-share").onclick = () => void render(true);
  }
  if (rackMode) $("rack-settings").onclick = () => {
    if (!input.reportValidity()) return;
    const config = reconstruction ? settings() : { version: 1, bpm: value("bpm"), patch, sequence: input.value.trim(), mixer };
    const url = URL.createObjectURL(new Blob([JSON.stringify(config, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "fourier-rack.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  if (resume) {
    for (const [id] of ranges) $<HTMLInputElement>(id).value = String(resume.patch[id]);
    for (const id of ["filter", "accents", "slides"] as const) $<HTMLInputElement>(id).checked = resume.patch[id];
    $<HTMLSelectElement>("acid-wave").value = resume.patch.wave;
    $<HTMLInputElement>("bpm").value = String(resume.bpm);
    input.value = resume.sequence;
  }
  $("content").oninput = update;
  onRouteExit(stop);
  onRouteExit(() => {
    if (!reconstruction && input.validity.valid) savedAcid = settings();
  });
  window.addEventListener("pagehide", stop, { signal: routeSignal() });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); }, { signal: routeSignal() });
  update();
}
