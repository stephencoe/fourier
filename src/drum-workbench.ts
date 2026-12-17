import { sixteenth } from "./acid.js";
import { createDrums, defaultDrumKit, drumAmplitude, drumFilters, drumFrequency, drumNames, drumPatterns,
  drumRanges, drumRate, drumWaves, renderDrum } from "./drum-kit.js";
import { bindNativeActions, nativeActions, takeNative } from "./native-patch-ui.js";
import { patternEditor } from "./pattern-editor.js";
import { parseRackPattern } from "./rack-instruments.js";
import { stepClock } from "./step-clock.js";
import { $, chart, context, labels, onRouteExit, plot, routeSignal, slider, transport, value } from "./ui.js";
import { handoff, soundAsset } from "./workspace.js";

export function drumWorkbench() {
  const recalled = takeNative("drums");
  let kit = structuredClone(recalled?.instrument === "drums" ? recalled.settings : defaultDrumKit);
  let selected = 0;
  let pattern = drumPatterns[0].text as string;
  let hits = parseRackPattern("drums", pattern);
  $("content").innerHTML = `
    <h1>Drum Workbench</h1>
    ${transport}
    <div id="drum-pads" class="row" role="group" aria-label="Audition and select drum">
      ${drumNames.map((name, i) => `<button data-drum="${i}" aria-pressed="${i === 0}">${name}</button>`).join("")}
    </div>
    <details open><summary>Shape <span id="drum-name">Kick</span></summary>
      <div class="synth-controls">
        <label>Oscillator <select id="drum-wave">${drumWaves.map(wave => `<option>${wave}</option>`).join("")}</select></label>
        <label>Filter <select id="drum-filter">${drumFilters.map(filter => `<option>${filter}</option>`).join("")}</select></label>
        <label><input type="checkbox" id="drum-bursts"> Clap bursts</label>
        ${drumRanges.map(([key,title,min,max,step]) => slider(key,title,min,max,kit.voices[0][key],step)).join("")}
      </div>
      <div class="row">
        <button id="drum-audition">Audition selected drum</button>
        <button id="drum-inspect">Inspect hit in Microscope</button>
        <button id="drum-reset">Reset selected drum</button>
      </div>
      <label>Copy settings from <select id="drum-copy"><option value="">Choose a drum</option>
        ${drumNames.map((name,i) => `<option value="${i}">${name}</option>`).join("")}</select></label>
      <div class="synth-controls">
        ${chart("drum-pitch", "Oscillator frequency")}
        ${chart("drum-amplitude", "Amplitude envelope · 0–100%")}
      </div>
      <p id="drum-envelope-range"></p>
    </details>
    <details open><summary>Pattern</summary>
      <div class="row">
        <label>Example <select id="drum-pattern">${drumPatterns.map((item,i) => `<option value="${i}">${item.name}</option>`).join("")}</select></label>
        ${slider("drum-bpm", "Tempo (BPM)", 60, 180, drumPatterns[0].bpm)}
        ${slider("drum-swing", "Off-step delay (fraction of a step)", 0, .45, kit.swing, .01)}
      </div>
      <div id="drum-pattern-editor"></div>
      <p>Add to Rack copies your kit and pattern. Rack uses one tempo for all tracks.</p>
    </details>
    ${nativeActions}
    <details open><summary>Intuition</summary><p>Tap the Kick, then raise Tuning until it sits higher like a tom. Try making the Snare from noise alone. Copy one starting voice to the other pads and make a whole kit by shaping each copy.</p></details>
    <details><summary>Science</summary><p>A pitched oscillator gives the drum a body. Noise supplies short, uneven energy across the spectrum. A filter picks which part of that energy survives. The amplitude envelope controls how the hit fades, while the pitch envelope gives the oscillator a falling attack.</p></details>
    <details><summary>Engineering</summary><p>Frequency starts at tuning + sweep and approaches tuning exponentially with a 32 ms time constant. The oscillator phase is the time integral of that frequency. The amplitude plot shows the same exponential decay and output taper used in the renderer. Clap bursts multiply the first 36 ms of that envelope. The metal source combines four sine frequencies. The noise generator uses a fixed seed per pad.</p></details>`;
  const signal = routeSignal();
  let engine: ReturnType<typeof createDrums> | undefined;
  let clock: (() => void) | undefined;
  let startedSteps = 0;
  function audio() {
    const ac = context();
    void ac.resume().catch(() => { if (!signal.aborted) $("status").textContent = "Audio unavailable."; });
    engine ??= createDrums(ac, ac.destination);
    return ac;
  }
  function light(mask: number) {
    $("drum-pads").querySelectorAll("button").forEach((pad,i) =>
      pad.classList.toggle("sounding", Boolean(mask & (1 << i))));
  }
  function stop() {
    light(0);
    ++startedSteps;
    clock?.();
    clock = undefined;
    if (engine) engine.dispose(context().currentTime);
    engine = undefined;
    $("status").textContent = "Stopped";
  }
  function audition() {
    const ac = audio();
    const token = ++startedSteps;
    light(1 << selected);
    window.setTimeout(() => { if (!signal.aborted && token === startedSteps) light(0); }, 140);
    engine!.trigger(kit, 1 << selected, 0, ac.currentTime, 0);
    $("status").textContent = `Auditioning ${drumNames[selected]}`;
  }
  function draw() {
    const voice = kit.voices[selected];
    $("drum-name").textContent = drumNames[selected];
    const steps = (i: number) => voice.decay * i / 959;
    const max = voice.tuning + voice.sweep;
    plot("drum-pitch", Float32Array.from({ length: 960 }, (_, i) => drumFrequency(voice, steps(i)) / max), true);
    plot("drum-amplitude", Float32Array.from({ length: 960 }, (_, i) => drumAmplitude(voice, steps(i))), true);
    $("drum-envelope-range").textContent =
      `0–${(voice.decay * 1000).toFixed(0)} ms · pitch axis 0–${max.toFixed(0)} Hz`;
  }
  function sync() {
    const voice = kit.voices[selected];
    for (const [key] of drumRanges) $<HTMLInputElement>(key).value = String(voice[key]);
    $<HTMLSelectElement>("drum-wave").value = voice.wave;
    $<HTMLSelectElement>("drum-filter").value = voice.filter;
    $<HTMLInputElement>("drum-bursts").checked = voice.bursts;
    $<HTMLInputElement>("drum-swing").value = String(kit.swing);
    labels();
    draw();
  }
  $("drum-pads").onclick = event => {
    const pad = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-drum]");
    if (!pad) return;
    selected = Number(pad.dataset.drum);
    for (const item of $("drum-pads").querySelectorAll("button")) item.setAttribute("aria-pressed", String(pad === item));
    sync();
    audition();
  };
  $("drum-audition").onclick = audition;
  $("drum-reset").onclick = () => { kit.voices[selected] = { ...defaultDrumKit.voices[selected] }; sync(); };
  const copy = $<HTMLSelectElement>("drum-copy");
  copy.onchange = () => {
    if (copy.value !== "") kit.voices[selected] = { ...kit.voices[Number(copy.value)] };
    copy.value = "";
    sync();
  };
  for (const [key] of drumRanges) $(key).oninput = () => {
    kit.voices[selected] = { ...kit.voices[selected], [key]: value(key) };
    sync();
  };
  $<HTMLSelectElement>("drum-wave").onchange = event => {
    const index = (event.currentTarget as HTMLSelectElement).selectedIndex;
    kit.voices[selected] = { ...kit.voices[selected], wave: drumWaves[index] };
    draw();
  };
  $<HTMLSelectElement>("drum-filter").onchange = event => {
    const index = (event.currentTarget as HTMLSelectElement).selectedIndex;
    kit.voices[selected] = { ...kit.voices[selected], filter: drumFilters[index] };
  };
  $("drum-bursts").onchange = () => {
    kit.voices[selected] = { ...kit.voices[selected], bursts: $<HTMLInputElement>("drum-bursts").checked };
    draw();
  };
  $("drum-inspect").onclick = () => handoff(soundAsset(drumNames[selected],
    renderDrum(kit.voices[selected], selected + 1), drumRate, "synthesis"), "Microscope");
  const refreshPattern = patternEditor($("drum-pattern-editor"), "drums", pattern, text => {
    pattern = text;
    hits = parseRackPattern("drums", text);
  }, true);
  $("drum-pattern").onchange = () => {
    const example = drumPatterns[$<HTMLSelectElement>("drum-pattern").selectedIndex];
    pattern = example.text;
    hits = parseRackPattern("drums", pattern);
    kit = { ...kit, swing: example.swing };
    $<HTMLInputElement>("drum-bpm").value = String(example.bpm);
    refreshPattern(pattern);
    sync();
  };
  $("drum-swing").oninput = () => {
    kit = { ...kit, swing: value("drum-swing") };
    labels();
  };
  $("drum-bpm").oninput = labels;
  $("stop").onclick = stop;
  $("play").onclick = () => {
    stop();
    const ac = audio();
    let duration = sixteenth(value("drum-bpm"));
    clock = stepClock(ac, ac.currentTime + .04, 16, step => {
      if (!step) duration = sixteenth(value("drum-bpm"));
      return duration;
    }, (step, time, length) => {
      const event = hits[step];
      engine?.trigger(kit, event.note ?? 0, step, time, length, event.accent);
      const request = startedSteps;
      window.setTimeout(() => {
        if (clock && !signal.aborted && request === startedSteps) {
          light(event.note ?? 0);
          $("status").textContent = `Playing · step ${step + 1}`;
        }
      }, Math.max(0, (time + (step % 2 ? length * kit.swing : 0) - ac.currentTime) * 1000));
    });
    $("status").textContent = "Playing";
  };
  onRouteExit(stop);
  bindNativeActions(recalled?.name ?? "Studio kit", (id, name) =>
    ({ version: 2, id, name, instrument: "drums", settings: structuredClone(kit) }), recalled?.id,
    () => ({ pattern, bpm: value("drum-bpm") }));
  sync();
}
