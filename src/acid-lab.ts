import { bindFilterLesson, filterLesson } from "./sound-lessons.js";
import { patternEditor } from "./pattern-editor.js";
import { bindKeyboard, keyboardMarkup } from "./synth-keys.js";
import { bindNativeActions, nativeActions, takeNative } from "./native-patch-ui.js";
import { acidDecayTime, acidPatch, acidPattern, articulation, createAcid, parseAcidPattern, sixteenth, type AcidPatch } from "./acid.js";
import { createRack, rackSettings, type RackSettings } from "./rack.js";
import { acidBass, comparison, comparisons, renderReconstruction, type Reconstruction } from "./reconstruction.js";
import { exportSound, handoff, soundAsset } from "./workspace.js";
import { openInRack } from "./rack-ui.js";
import { stepClock } from "./step-clock.js";
import { $, chart, context, labels, onRouteExit, plot, routeSignal, slider, transport, value } from "./ui.js";

let listening: { stage: number; bpm: number; cutoff: number; resonance: number } | undefined;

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

export function acidLab(mode: "acid" | "reconstruction" | "workbench" = "acid") {
  const reconstruction = mode === "reconstruction";
  const rackMode = reconstruction;
  const recalled = mode === "workbench" ? takeNative("acid") : undefined;
  if (transfer) resetAcid = transfer;
  const preset = reconstruction ? acidBass : resetAcid;
  const resume = !reconstruction && !transfer && !recalled ? savedAcid : undefined;
  transfer = undefined;
  const initialPatch = recalled?.instrument === "acid" ? recalled.settings : preset?.patch ?? acidPatch;
  const initialPattern = preset?.sequence ?? acidPattern;
  const initialTempo = preset?.bpm ?? 138;
  const initialMixer = preset?.mixer ?? rackSettings;
  let rack: ReturnType<typeof createRack> | undefined;
  let mixer: RackSettings = { ...initialMixer };
  $("content").innerHTML = `
    <h1>${reconstruction ? acidBass.title : mode === "workbench" ? "Acid instrument" : "Acid Laboratory"}</h1>
    ${reconstruction ? `<p><a href="#Night">002 · Dance pluck and guided keyboard →</a> · <a href="#Canopy">003 · Jungle production →</a></p><p>${acidBass.reference.artist} · <a href="${acidBass.reference.url}" target="_blank" rel="noopener">${acidBass.reference.title} ↗</a></p>
      <p>Hear how a bright saw becomes a sliding, squelching bass on an original phrase.</p>
      ${transport}
      <div class="listening">
        ${chart("acid-spectrum", "Live acid spectrum · before mixer")}
        <div>${slider("bpm", "Tempo (BPM)", 60, 180, initialTempo)}
        ${ranges.slice(0,2).map(([id,label,min,max,step]) => slider(id,label,min,max,initialPatch[id],step)).join("")}</div>
      </div>
      <h2>Build the sound</h2>
      <div class="row" id="stages">${comparisons.map((name,i) => `<button>${i+1} · ${name}</button>`).join("")}</div>
      <p id="contribution" aria-live="polite"></p>
      <h2>Explore further</h2>
      <div class="row">
        <button id="acid-open-lab">Edit in Acid Laboratory</button>
        <button id="acid-open-rack">Explore in Rack</button>
        <button id="acid-share">Inspect in Microscope</button>
      </div>
      <details><summary>Export, reset &amp; arrangement options</summary>
        <button id="acid-render">Download WAV</button>
        <button id="rack-settings">Download settings</button>
        <button id="acid-build-up">Build up layers in Rack</button>
        <button id="acid-reset">Reset</button>
      </details>` : `<p>Start the loop, then sweep cutoff and resonance.</p>
      ${transport}<button id="acid-reset">Reset</button>
    ${mode === "workbench" ? `<label>Keyboard octave <select id="acid-octave">${[2, 3, 4, 5].map(n => `<option ${n === 3 ? "selected" : ""}>${n}</option>`).join("")}</select></label>
      <div class="synth-keys" id="acid-keys" role="group" aria-label="Acid keyboard">${keyboardMarkup()}</div>` : ""}
    <div class="row">
      <label>Oscillator <select id="acid-wave"><option value="sawtooth" ${initialPatch.wave === "sawtooth" ? "selected" : ""}>Sawtooth</option><option value="square" ${initialPatch.wave === "square" ? "selected" : ""}>Square</option></select></label>
      ${slider("bpm", "Tempo (BPM)", 60, 180, initialTempo)}
      ${ranges.map(([id, label, min, max, step]) => slider(id, label, min, max, initialPatch[id], step)).join("")}
    </div>
    <div class="row">
      ${(["filter", "accents", "slides"] as const).map(id => `<label><input id="${id}" type="checkbox" ${initialPatch[id] ? "checked" : ""}> ${id}</label>`).join("")}
    </div>
    <details><summary>Pattern</summary><div id="acid-pattern-editor"></div><details><summary>Precise pattern text</summary>
    <label>16 steps (MIDI notes)<textarea id="acid-pattern" rows="2" aria-describedby="acid-help">${initialPattern}</textarea></label>
    <p id="acid-help">Use a dot for a rest, ! for an accent and ~ to slide into the next note. Valid edits apply to upcoming steps. Invalid edits keep the last playable pattern.</p>
    </details></details>${filterLesson}<div class="synth-controls">
      ${chart("acid-pitch", "Pitch · one bar, rests at bottom")}
      ${chart("acid-gate", "Gate · one bar")}
      ${chart("acid-cutoff", "Estimated cutoff · one bar")}
      ${chart("acid-spectrum", "Output spectrum · 0 to Nyquist")}
    </div>`}
    ${mode === "workbench" ? nativeActions : reconstruction ? "" : '<a href="#InstrumentAcid">Open in Instruments</a>'}
    <details><summary>Why do slides and accents change the groove?</summary>
      <p>A fresh note opens the gate and kicks the cutoff envelope up. An accent increases gain and sends a stronger, faster pulse into the resonant filter. A slide holds the gate into the following step and changes pitch continuously, with no new filter pulse unless that step carries an accent. Rests close the gate and break ties. The bar boundary breaks ties too.</p>
      <p>The cutoff moves by 2 raised to envelope cents divided by 1200. This uses a digital biquad, independent gain and filter controls, and a static soft clipper. A TB-303’s analogue filter and accent circuit couple these behaviours and can accumulate accent charge across notes.</p>
    </details>`;
  const input = reconstruction ? document.createElement("textarea") : $<HTMLTextAreaElement>("acid-pattern");
  if (reconstruction) input.value = initialPattern;
  let stage = 4;
  const contributions = [
    "A gated saw plays the phrase with a bright, buzzy edge.",
    "A low-pass filter softens the buzz and emphasises a narrow band near cutoff.",
    "Each fresh note pushes cutoff up, then lets it fall. Listen for the vowel sound.",
    "Accents punch through. Slides connect pitches without reopening the gate.",
    "Drive clips the peaks and adds harmonics. Master saturation rounds the mix.",
  ];
  const status = $("status");
  let steps = parseAcidPattern(initialPattern);
  let patch: AcidPatch = { ...initialPatch };
  if (mode === "workbench") {
    bindNativeActions(recalled?.name ?? "Acid", (id, name) =>
      ({ id, name, version: 2, instrument: "acid", settings: patch }), recalled?.id);
    let keyVoice: ReturnType<typeof createAcid> | undefined;
    let output: GainNode | undefined;
    let active = "";
    function silence() {
      if (!keyVoice || !output) return;
      const audio = context();
      keyVoice.dispose(audio.currentTime);
      output.disconnect();
      keyVoice = undefined;
    }
    bindKeyboard($("acid-keys"), () => Number($<HTMLSelectElement>("acid-octave").value), routeSignal(),
      (token, note) => {
        stop();
        silence();
        const audio = context();
        void audio.resume().catch(silence);
        output = audio.createGain();
        output.gain.value = .28;
        output.connect(audio.destination);
        keyVoice = createAcid(audio, output, patch, audio.currentTime);
        keyVoice.schedule([{ note, accent: false, slide: false }], 0, patch, audio.currentTime, 1.5);
        active = token;
      }, token => { if (token === active) silence(); }, silence);
    onRouteExit(silence);
  }
  let voice: ReturnType<typeof createAcid> | undefined;
  let stopClock: (() => void) | undefined;
  let frame = 0;
  const bins = new Uint8Array(1024);
  function update() {
    labels();
    if (reconstruction) {
      const next = comparison(acidBass, stage);
      patch = { ...next.patch, cutoff: value("cutoff"), resonance: value("resonance") };
      mixer = next.mixer;
      rack?.update(mixer);
      for (const id of ["cutoff", "resonance"]) $<HTMLInputElement>(id).disabled = !stage;
      $("stages").querySelectorAll("button").forEach((button, i) => button.setAttribute("aria-pressed", String(i === stage)));
      $("contribution").textContent = contributions[stage];
    } else {
      patch.wave = $<HTMLSelectElement>("acid-wave").value as AcidPatch["wave"];
      for (const id of ["filter", "accents", "slides"] as const) patch[id] = $<HTMLInputElement>(id).checked;
      for (const [id] of ranges) patch[id] = value(id);
    }
    voice?.update(patch);
    filterDemo?.draw();
    if (reconstruction) return;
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
    let pulseAccent = false;
    for (let i = 0; i < pitch.length; i++) {
      const index = Math.floor(i / 60);
      const step = steps[index];
      const elapsed = (i % 60) * sixteenth(value("bpm")) / 60;
      const { legato, tie, accent } = articulation(steps, index, patch);
      if (i % 60 === 0 && step.note !== null && (!legato || accent)) {
        lastPulse = accent ? 1.33 : 1;
        pulseAccent = accent;
      }
      const note = step.note ?? 24;
      const from = legato ? steps[index - 1].note! : note;
      const glide = Math.min(patch.glide, sixteenth(value("bpm")) * 0.85);
      pitch[i] = (from + (note - from) * Math.min(1, elapsed / glide) - 24) / 30 - 1;
      const hold = legato ? Math.max(0.85, patch.gate) : patch.gate;
      gate[i] = step.note !== null && (tie || i % 60 < hold * 60) ? (accent ? 0.95 : 0.5) : -0.95;
      cutoff[i] = Math.min(1, Math.log2(patch.cutoff * 2 ** (patch.depth * lastPulse / 1200) / 90) / 4 - 1);
      lastPulse *= Math.exp(-sixteenth(value("bpm")) / (60 * acidDecayTime(patch.decay, pulseAccent)));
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
    for (const [id] of reconstruction ? ranges.slice(0,2) : ranges) $<HTMLInputElement>(id).value = String(initialPatch[id]);
    $<HTMLInputElement>("bpm").value = String(initialTempo);
    if (reconstruction) stage = 4;
    else {
      $<HTMLSelectElement>("acid-wave").value = initialPatch.wave;
      for (const id of ["filter", "accents", "slides"] as const) $<HTMLInputElement>(id).checked = initialPatch[id];
      input.value = initialPattern;
    }
    update();
  };
  const settings = (): Reconstruction => ({
    ...acidBass, bpm: value("bpm"), patch: { ...patch },
    sequence: input.value.trim(), mixer: { ...mixer },
  });
  if (reconstruction) {
    if (listening) {
      stage = listening.stage;
      for (const key of ["bpm", "cutoff", "resonance"] as const) $<HTMLInputElement>(key).value = String(listening[key]);
    }
    onRouteExit(() => {
      listening = { stage, bpm: value("bpm"), cutoff: patch.cutoff, resonance: patch.resonance };
    });
    $("stages").querySelectorAll("button").forEach((button, i) => {
      button.onclick = () => {
        stage = i;
        update();
      };
    });
    $("acid-open-lab").onclick = () => {
      transfer = settings();
      location.hash = "Acid";
    };
    $("acid-open-rack").onclick = () => openInRack(settings());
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
  const filterDemo = reconstruction ? undefined : bindFilterLesson(() => ({ ...patch, mode: "lowpass", bypass: !patch.filter }), stop);
  $("play").addEventListener("click", () => filterDemo?.stop(), { capture: true });
  if (!reconstruction) {
    const refreshPattern = patternEditor($("acid-pattern-editor"), "acid", input.value, text => {
      input.value = text;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }, true);
    input.addEventListener("input", () => {
      try { refreshPattern(input.value); } catch { /* The text field reports incomplete edits. */ }
    });
    $("acid-reset").addEventListener("click", () => refreshPattern(input.value));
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
