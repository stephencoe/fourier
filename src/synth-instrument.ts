import { bindKeyboard, keyboardMarkup } from "./synth-keys.js";
import { presetPatch, presets } from "./synth-presets.js";
import { createSynth, filterModes, renderSynthNote, type Stage, type SynthPatch } from "./synth.js";
import { waveforms } from "./synth-voice.js";
import { $, chart, context, onRouteExit, plot, routeSignal, slider } from "./ui.js";
import { handoff, soundAsset } from "./workspace.js";

export function synthInstrument() {
  let patch = presetPatch(0);
  let engine: ReturnType<typeof createSynth> | undefined;
  let ac: AudioContext | undefined;
  let scope: Stage = "Output";
  let lastNote = 60;
  let lastPreset = 0;
  let frame = 0;
  let drawing = false;
  let rendering = false;
  const signal = routeSignal();
  const bindings: (() => void)[] = [];

  function apply(next: SynthPatch) {
    if (patch.mono !== next.mono) clearKeys();
    patch = next;
    engine?.update(next);
    for (const binding of bindings) binding();
  }
  function edit(change: (next: SynthPatch) => void) {
    const next = structuredClone(patch);
    change(next);
    // Keep envelope automation intact when another section changes.
    if (Object.keys(patch.envelope).every(key => {
      const field = key as keyof SynthPatch["envelope"];
      return patch.envelope[field] === next.envelope[field];
    })) next.envelope = patch.envelope;
    apply(next);
    $<HTMLSelectElement>("synth-preset").value = "custom";
    $("synth-listen").textContent = "Play a note to hear your patch.";
  }

  function range(id: string, label: string, min: number, max: number, step: number, unit: string,
    get: (p: SynthPatch) => number, set: (p: SynthPatch, n: number) => void) {
    bindings.push(() => {
      const input = $<HTMLInputElement>(id);
      input.value = String(get(patch));
      $(id + "Out").textContent = input.value + unit;
      input.oninput = () => edit(p => set(p, input.valueAsNumber));
    });
    return slider(id, label, min, max, get(patch), step);
  }
  function choice<T extends string>(id: string, title: string, items: readonly T[],
    get: (p: SynthPatch) => T, set: (p: SynthPatch, value: T) => void) {
    bindings.push(() => {
      const input = $<HTMLSelectElement>(id);
      input.value = get(patch);
      input.onchange = () => edit(p => set(p, input.value as T));
    });
    return `<label>${title}<select id="${id}">${items.map(item => `<option value="${item}">${item}</option>`).join("")}</select></label>`;
  }
  const oscillator = (index: 0 | 1) => {
    const id = `osc-${index + 1}`;
    return `
      <fieldset class="synth-section"><legend>Oscillator ${index + 1}</legend>
        ${choice(id + "-wave", "Waveform", waveforms, p => p.oscillators[index].wave, (p, v) => p.oscillators[index].wave = v)}
        ${range(id + "-oct", "Octave", -2, 2, 1, "", p => p.oscillators[index].octave, (p, v) => p.oscillators[index].octave = v)}
        ${range(id + "-semi", "Semitones", -12, 12, 1, "", p => p.oscillators[index].semitone, (p, v) => p.oscillators[index].semitone = v)}
        ${range(id + "-fine", "Fine tune", -50, 50, 1, " ¢", p => p.oscillators[index].fine, (p, v) => p.oscillators[index].fine = v)}
      </fieldset>`;
  };

  $("content").innerHTML = `
    <h1>Synth 01</h1>
    <div class="row synth-top">
      <label>Preset <select id="synth-preset">
        ${presets.map(({ name }, index) => `<option value="${index}">${name}</option>`).join("")}
        <option value="custom" disabled>Custom</option>
      </select></label>
      <label>Keyboard octave <select id="synth-octave">
        ${[2, 3, 4, 5, 6].map(n => `<option ${n === 4 ? "selected" : ""}>${n}</option>`).join("")}
      </select></label>
      ${choice("synth-mode", "Voice mode", ["Polyphonic", "Monophonic"] as const,
        p => p.mono ? "Monophonic" : "Polyphonic", (p, v) => p.mono = v === "Monophonic")}
      <button id="synth-panic">All notes off</button>
    </div>
    <div class="synth-keys" id="synth-keys" role="group" aria-label="Synth keyboard">${keyboardMarkup()}</div>
    <p id="synth-listen">${presets[0].listen}</p>
    <p id="synth-status" role="status"></p>
    <div class="synth-deck">
      <div class="synth-controls">
        ${oscillator(0)}${oscillator(1)}
        <fieldset class="synth-section"><legend>Mixer</legend>
          ${([0, 1] as const).map(i => range("synth-mix-" + i, "Oscillator " + (i + 1), 0, 1, 0.01, "",
            p => p.oscillators[i].level, (p, v) => p.oscillators[i].level = v)).join("")}
          ${range("synth-detune", "Oscillator 2 detune", -80, 80, 1, " ¢", p => p.detune, (p, v) => p.detune = v)}
        </fieldset>
        <fieldset class="synth-section"><legend>Filter</legend>
          ${choice("synth-filter", "Mode", filterModes, p => p.filter.mode, (p, v) => p.filter.mode = v)}
          ${range("synth-cutoff", "Cutoff", 80, 12000, 1, " Hz", p => p.filter.cutoff, (p, v) => p.filter.cutoff = v)}
          ${range("synth-resonance", "Resonance", 0.3, 14, 0.1, "", p => p.filter.resonance, (p, v) => p.filter.resonance = v)}
          ${range("synth-filter-env", "Envelope depth", -3600, 3600, 10, " ¢", p => p.filter.envelope, (p, v) => p.filter.envelope = v)}
        </fieldset>
        <fieldset class="synth-section"><legend>Envelope</legend>
          ${(["attack", "decay", "sustain", "release"] as const).map(key => range("synth-" + key,
            key[0].toUpperCase() + key.slice(1), key === "sustain" ? 0 : 0.008,
            key === "sustain" ? 1 : 2, key === "sustain" ? 0.01 : 0.001, key === "sustain" ? "" : " s",
            p => p.envelope[key], (p, v) => p.envelope[key] = v)).join("")}
        </fieldset>
        <fieldset class="synth-section"><legend>Modulation</legend>
          ${choice("synth-lfo", "LFO waveform", waveforms, p => p.lfo.wave, (p, v) => p.lfo.wave = v)}
          ${range("synth-rate", "Rate", 0.1, 24, 0.01, " Hz", p => p.lfo.rate, (p, v) => p.lfo.rate = v)}
          ${range("synth-vibrato", "Pitch depth", 0, 600, 1, " ¢", p => p.lfo.pitch, (p, v) => p.lfo.pitch = v)}
          ${range("synth-wobble", "Filter depth", 0, 2400, 10, " ¢", p => p.lfo.filter, (p, v) => p.lfo.filter = v)}
          ${range("synth-tremolo", "Amplitude depth", 0, 1, 0.01, "", p => p.lfo.amplitude, (p, v) => p.lfo.amplitude = v)}
        </fieldset>
      </div>
      <section class="synth-monitor" aria-label="Output">
        ${chart("synth-wave", "Output waveform")}
        ${chart("synth-spectrum", "Output spectrum")}
        ${range("synth-volume", "Master volume", 0, 1, 0.01, "", p => p.volume, (p, v) => p.volume = v)}
        <div class="row"><button id="synth-reset">Reset patch</button><button id="synth-random">Randomise</button></div>
      </section>
    </div>
    <div class="row synth-capture">
      <label>Send a rendered note to <select id="synth-target"><option value="Microscope">Microscope</option><option value="Granular">Granular</option><option value="Factory">Sound Factory</option></select></label>
      <button id="synth-send">Send note</button>
    </div>`;

  const preset = $<HTMLSelectElement>("synth-preset");
  const octave = $<HTMLSelectElement>("synth-octave");
  const status = $("synth-status");
  const wave = new Float32Array(2048);
  const spectrum = new Float32Array(1024);
  const bins = new Uint8Array(1024);
  function draw() {
    const analyzer = engine?.analyzers.get(scope);
    if (analyzer) {
      analyzer.getFloatTimeDomainData(wave);
      analyzer.getByteFrequencyData(bins);
      for (let i = 0; i < bins.length; i++) spectrum[i] = bins[i] / 255;
    }
    plot("synth-wave", wave);
    plot("synth-spectrum", spectrum, true);
    if (drawing) frame = requestAnimationFrame(draw);
  }
  function noteOn(token: string, note: number) {
    try {
      if (!engine) {
        ac = context();
        engine = createSynth(ac, patch);
        ac.addEventListener("statechange", () => {
          if (ac?.state !== "running") clearKeys();
        }, { signal });
      }
      if (ac?.state !== "running") void ac?.resume().catch(() => {
        if (signal.aborted) return;
        clearKeys();
        status.textContent = "Audio paused. Try another key.";
      });
      lastNote = note;
      engine.noteOn(token, note);
      if (!drawing) {
        drawing = true;
        draw();
      }
      status.textContent = "";
    } catch {
      clearKeys();
      status.textContent = "Audio could not start.";
    }
  }
  const clearKeys = bindKeyboard($("synth-keys"), () => Number(octave.value), signal, noteOn,
    token => engine?.noteOff(token), () => engine?.panic());
  $("synth-panic").onclick = clearKeys;
  preset.onchange = () => {
    lastPreset = Number(preset.value);
    apply(presetPatch(lastPreset));
    $("synth-listen").textContent = presets[lastPreset].listen;
  };
  $("synth-reset").onclick = () => {
    preset.value = String(lastPreset);
    preset.dispatchEvent(new Event("change"));
  };
  $("synth-random").onclick = () => edit(p => {
    const between = (min: number, max: number) => min + Math.random() * (max - min);
    for (const osc of p.oscillators) {
      osc.wave = waveforms[Math.floor(between(0, waveforms.length))];
      osc.level = Number(between(0.25, 0.8).toFixed(2));
    }
    p.oscillators[1].octave = Math.floor(between(-1, 2));
    p.detune = Math.round(between(-30, 30));
    p.filter.bypass = false;
    p.filter.cutoff = Math.round(between(350, 2700));
    p.filter.resonance = Number(between(0.7, 6).toFixed(1));
    p.envelope.attack = Number(between(0.01, 0.45).toFixed(3));
    p.envelope.sustain = Number(between(0.3, 0.85).toFixed(2));
    p.lfo.rate = Number(between(0.3, 9).toFixed(2));
    p.lfo.filter = 10 * Math.round(between(0, 95));
  });

  const send = $<HTMLButtonElement>("synth-send");
  send.onclick = async () => {
    if (rendering) return;
    rendering = send.disabled = true;
    const target = $<HTMLSelectElement>("synth-target").value as "Microscope" | "Granular" | "Factory";
    const name = "Synth 01 · " + (preset.value === "custom" ? "Custom" : presets[lastPreset].name);
    status.textContent = "Rendering note…";
    try {
      const { data, rate } = await renderSynthNote(patch, lastNote);
      if (!signal.aborted) {
        if (!data.some(sample => Math.abs(sample) > 0.00001))
          throw new Error("This patch is silent. Raise an oscillator and the master volume.");
        handoff(soundAsset(name, data, rate, "synthesis", undefined, "Rendered Synth 01 note"), target);
      }
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : "The note could not be rendered.";
    } finally {
      rendering = send.disabled = false;
    }
  };
  onRouteExit(() => {
    drawing = false;
    cancelAnimationFrame(frame);
    engine?.dispose();
  });
  for (const binding of bindings) binding();
  draw();
}
