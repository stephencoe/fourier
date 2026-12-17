import { circuitChain, circuitTransfer, envelopeTimes, envelopeVoltages, processCircuit, timerAudio, timerTiming, timerVoltage,
  type Circuit, type CircuitStage } from "./circuits.js";
import { idealResponse, rcCutoff, rcPresets, rcTime } from "./rc-filter.js";
import { builtinSound, soundPicker, soundSelector } from "./sound-selector.js";
import { $, chart, player, plot, plotColour, routeSignal, transport, value } from "./ui.js";
import { findSound, handoff, soundAsset, workspace } from "./workspace.js";

type Kind = Circuit["kind"];
type Component = { symbol: string; label: string; unit: string; values: readonly number[]; x: number; y: number };
const resistor = (symbol: string, label: string, x: number, y: number): Component =>
  ({ symbol, label, unit: "Ω", values: [1000, 4700, 10000, 22000, 47000, 100000], x, y });
const capacitor = (x: number, y: number): Component =>
  ({ symbol: "C", label: "Capacitor", unit: "nF", values: [1, 4.7, 10, 47, 100, 470, 1000], x, y });
const components = {
  lowpass: [resistor("R", "Series resistance", 32, 34), capacitor(65, 66)],
  highpass: [resistor("R", "Shunt resistance", 65, 66), capacitor(32, 34)],
  diode: [resistor("R", "Series resistance", 32, 34),
    { symbol: "D↔D", label: "Diode forward voltage", unit: "V", values: [.24, .38, .62, .78], x: 65, y: 66 },
    resistor("rᴅ", "Diode dynamic resistance", 85, 66)],
  amplifier: [resistor("Rɢ", "Gain resistance", 25, 68), resistor("Rꜰ", "Feedback resistance", 75, 68),
    { symbol: "±V", label: "Headroom (each rail)", unit: "V", values: [.25, .48, .7, 1], x: 59, y: 15 }],
  envelope: [resistor("Rᴀ", "Attack resistance", 30, 20), resistor("Rᴅ", "Decay resistance", 30, 52), capacitor(66, 66)],
  timer: [resistor("Rᴀ", "Charge resistance", 25, 16), resistor("Rʙ", "Discharge resistance", 25, 45), capacitor(25, 74),
    { symbol: "Vcc", label: "Supply voltage", unit: "V", values: [3, 5, 9, 12], x: 59, y: 19 }],
} satisfies Record<Kind, Component[]>;
const descriptions = {
  lowpass: "Tap the resistance or capacitance. The ideal cutoff tells you which frequencies the output starts losing.",
  highpass: "Move the output across the resistor by swapping the positions of R and C. Low frequencies now fade first.",
  diode: "Tap either diode to change the bend in the transfer curve. Peaks beyond its forward voltage increase more slowly.",
  amplifier: "Increase feedback resistance for more gain. Lower headroom to see the tops flatten against the rails.",
  envelope: "The gate repeats. One resistance charges the capacitor and the other lets it discharge. Listen to the capacitor voltage control the source’s volume.",
  timer: "The capacitor cycles from one-third to two-thirds of the supply. Compare the capacitor voltage with the output switching at each threshold.",
};
const assumptions = {
  lowpass: "Ideal components and zero source impedance. The audible single-pole approximation uses the input sample rate and no load.",
  highpass: "The ideal curve is the magnitude across R with an unloaded output. The audible approximation subtracts a sampled one-pole low-pass from the input. Fast voltage steps are bounded at the audio interface.",
  diode: "The model uses symmetric piecewise-linear conductance with a forward threshold and simplified dynamic resistance. Real diodes transition gradually, can be mismatched and change with temperature.",
  amplifier: "An ideal non-inverting stage uses gain 1 + Rꜰ/Rɢ, with hard, symmetric output rails. Real amplifiers also have bandwidth, slew-rate and load limits.",
  envelope: "The gate is on for 320 ms of every 800 ms. Each segment approaches its target exponentially. Ideal switching and buffering keep the charge and discharge paths independent. The plotted control voltage runs from 0 to 1 V.",
  timer: "An ideal astable 555 uses thresholds Vcc/3 and 2Vcc/3, ideal discharge and an unloaded output. The normalized pulse uses rounded sample edges. Frequencies at or above 40% of sample rate are silent.",
};
const names = { lowpass: "RC low-pass", highpass: "RC high-pass", diode: "Diode clipping", amplifier: "Bounded amplifier",
  envelope: "RC attack and decay", timer: "555-style oscillator", chain: "Serial signal chain" };
const equivalents = {
  lowpass: ["#CircuitRC", "Circuit 01 low-pass comparison"], highpass: ["#Synth", "Synth 01 filter"],
  diode: ["#Effects", "Effects saturation"], amplifier: ["#Effects", "Effects dynamics"],
  envelope: ["#InstrumentSynth", "Synth 01 envelope"], timer: ["#Oscillators", "Oscillator waveforms"],
};

function model(kind: Kind, v: number[]): Circuit {
  switch (kind) {
    case "lowpass":
    case "highpass": return { kind, rc: { ohms: v[0], nanofarads: v[1] } };
    case "diode": return { kind, series: v[0], forward: v[1], dynamic: v[2] };
    case "amplifier": return { kind, input: v[0], feedback: v[1], headroom: v[2] };
    case "envelope": return { kind, attack: v[0], decay: v[1], capacitance: v[2] };
    case "timer": return { kind, a: v[0], b: v[1], capacitance: v[2], supply: v[3] };
  }
}

function schematic(kind: Kind) {
  const canvas = $<HTMLCanvasElement>("circuit-wires"), c = canvas.getContext("2d")!;
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.strokeStyle = c.fillStyle = plotColour("trace");
  c.lineWidth = 3;
  c.lineJoin = "round";
  function wire(...points: number[]) {
    c.beginPath();
    for (let n = 0; n < points.length; n += 2) {
      const x = points[n] * 5.2, y = points[n + 1] * 2.2;
      if (n === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.stroke();
  }
  function text(label: string, x: number, y: number) {
    c.font = "21px system-ui";
    c.fillText(label, x * 5.2, y * 2.2);
  }
  function ground(x: number, y: number) {
    for (let i = 0; i < 3; i++) wire(x - 5 + i, y + 3*i, x + 5 - i, y + 3*i);
  }
  if (kind === "timer") {
    wire(25, 7, 25, 92); ground(25, 92);
    wire(25, 60, 53, 60, 53, 52, 66, 52, 66, 33, 53, 33, 53, 45, 25, 45);
    wire(59, 19, 59, 33);
    wire(66, 43, 91, 43);
    text("555", 55.5, 46); text("Out", 85, 35);
  } else if (kind === "amplifier") {
    wire(52, 26, 52, 61, 76, 44, 52, 26);
    wire(8, 35, 52, 35);
    wire(52, 51, 39, 51, 39, 68, 11, 68, 11, 89); ground(11, 89);
    wire(39, 68, 88, 68, 88, 44);
    wire(76, 44, 94, 44); wire(59, 15, 59, 31);
    text("+", 53, 38); text("−", 53, 54); text("Out", 85, 36); text("In", 8, 27);
  } else if (kind === "envelope") {
    wire(8, 36, 16, 36, 16, 20, 52, 20, 52, 52, 16, 52, 16, 36);
    wire(52, 36, 91, 36); wire(66, 36, 66, 91); ground(66, 91);
    text("Gate", 7, 28); text("CV", 87, 28);
  } else {
    wire(8, 34, 91, 34); wire(65, 34, 65, 91); ground(65, 91);
    if (kind === "diode") { wire(65, 49, 85, 49, 85, 81, 65, 81); }
    text("In", 8, 26); text("Out", 85, 26);
  }
}

export function circuitLab() {
  const incoming = workspace()?.target === "CircuitLab" ? workspace()?.sound : undefined;
  let sound = incoming ?? builtinSound(2);
  let experiment: Kind | "chain" = incoming ? "chain" : "highpass";
  let stage: 0 | 1 | 2 = 0;
  let filter: "lowpass" | "highpass" = "lowpass";
  let selected = 0;
  const settings: Record<Kind, number[]> = {
    lowpass: [10000, 10], highpass: [10000, 47], diode: [4700, .38, 100],
    amplifier: [10000, 10000, .7], envelope: [47000, 100000, 1000], timer: [22000, 47000, 47, 5],
  };
  const enabled = [true, true, true];
  let useTimer = !incoming;
  let mode = "after";
  let timer: ReturnType<typeof setTimeout>;
  const stageKind = () => ([filter, "diode", "amplifier"] as const)[stage];
  const kind = () => experiment === "chain" ? stageKind() : experiment;
  const stages = () => ([filter, "diode", "amplifier"] as const).map((id, i) =>
    ({ circuit: model(id, settings[id]) as CircuitStage["circuit"], bypass: !enabled[i] }));
  $("content").innerHTML = `
    <h1>Virtual Circuit Lab</h1>
    ${transport}
    <p>Change a component, then compare the input and output.</p>
    <div class="row"><label>Experiment <select id="circuit-experiment">${Object.entries(names).filter(([id]) => id !== "lowpass")
      .map(([id, name]) => `<option value="${id}">${name}</option>`).join("")}</select></label>
      <button id="circuit-reset">Reset</button><a href="#CircuitRC">Circuit 01 · RC low-pass</a></div>
    <div id="circuit-chain" hidden>
      <div class="row"><label>Chain input <select id="circuit-chain-source"><option value="timer">555 oscillator</option><option value="sound">Selected sound</option></select></label>
      <label>RC filter <select id="circuit-filter"><option value="lowpass">Low-pass</option><option value="highpass">High-pass</option></select></label></div>
      <div class="row">${["RC filter", "Diodes", "Amplifier"].map((name, i) => `<span><button id="circuit-stage-${i}">${name}</button>
        <label><input id="circuit-enable-${i}" type="checkbox" checked> Active</label></span>`).join("")}</div>
    </div>
    <p id="circuit-prompt"></p>
    <div class="synth-controls">
      <figure><figcaption>Tap a component to edit it</figcaption><div class="circuit-diagram"><canvas id="circuit-wires" width="520" height="220" aria-hidden="true"></canvas>
        <div id="circuit-components"></div></div></figure>
      <div id="circuit-values"></div>
    </div>
    <p id="circuit-summary" role="status"></p>
    <div class="synth-controls">
      ${chart("circuit-response", "Calculated response")}
      ${chart("circuit-before", "Before · audio signal")}
      ${chart("circuit-after", "After · audio signal")}
    </div>
    <div class="row"><label>Play <select id="circuit-compare"></select></label>
      <button id="circuit-inspect">Inspect output in Microscope</button></div>
    <details><summary>Sound source and storage</summary>${soundPicker}</details>
    <details><summary>Model assumptions</summary><p id="circuit-assumptions"></p>
      <p>Audio is mono and ±1 normalized sample represents ±1 virtual volt. Three compatible stages run in order. The first six seconds of a selected source are processed. These plots describe the simulation.</p>
      <a id="circuit-equivalent"></a></details>`;
  const initial = structuredClone(settings);
  const signal = routeSignal();
  const select = (id: string) => $<HTMLSelectElement>(id);
  const status = $("status");
  let playbackRate = sound.rate;
  const playback = player(() => sound.data, () => playbackRate, false, { controls: false, statusElement: status });
  const source = soundSelector(sound, next => { sound = next; queueDraw(); }, playback.stop);

  function input() {
    if (experiment === "timer" || (experiment === "chain" && useTimer)) {
      const rate = 24000;
      const timer = model("timer", settings.timer) as Extract<Circuit, { kind: "timer" }>;
      return { samples: timerAudio(timer, rate, 2 * rate), rate };
    }
    return { samples: sound.data.subarray(0, 6 * sound.rate), rate: sound.rate };
  }
  function compare() {
    const { samples, rate } = input();
    const current = model(kind(), settings[kind()]);
    if (experiment === "chain") {
      const preceding = circuitChain(samples, rate, stages(), stage);
      return { before: preceding, after: enabled[stage] ? processCircuit(stages()[stage].circuit, preceding, rate) : preceding, rate };
    }
    if (current.kind === "timer") return { before: timerAudio(current, rate, samples.length, true), after: samples, rate };
    return { before: samples, after: processCircuit(current, samples, rate), rate };
  }
  function queueDraw() {
    clearTimeout(timer);
    timer = setTimeout(() => { if (!signal.aborted) draw(); }, 65);
  }
  function draw() {
    const c = model(kind(), settings[kind()]);
    const { before, after, rate } = compare();
    const displayed = Math.min(before.length, Math.ceil(rate * (c.kind === "envelope" ? 1.6 : .045)));
    plot("circuit-before", before.subarray(0, displayed));
    plot("circuit-after", after.subarray(0, displayed));
    $("circuit-beforeTitle").textContent = c.kind === "timer" ? "Capacitor waveform (normalized)" :
      `Before ${experiment === "chain" ? names[c.kind] : "processing"} · ${(displayed * 1000 / rate).toFixed(0)} ms`;
    $("circuit-afterTitle").textContent = c.kind === "timer" ? "555 output pulse (normalized)" :
      `After ${experiment === "chain" ? names[c.kind] : "processing"} · ${(displayed * 1000 / rate).toFixed(0)} ms`;
    let response: Float32Array, label: string, summary: string;
    if (c.kind === "highpass" || c.kind === "lowpass") {
      const cutoff = rcCutoff(c.rc), tau = rcTime(c.rc);
      label = "Ideal magnitude · logarithmic 10 Hz–20 kHz · 0 to 1 gain";
      response = Float32Array.from({ length: 360 }, (_, i) => {
        const hz = 10 * 2000 ** (i / 359);
        return idealResponse(hz, tau).gain * (c.kind === "highpass" ? 2 * Math.PI * hz * tau : 1);
      });
      summary = `Cutoff ${cutoff.toFixed(1)} Hz · time constant ${(tau * 1000).toPrecision(3)} ms`;
    } else if (c.kind === "envelope") {
      const times = envelopeTimes(c);
      label = "Envelope voltage · 1.6 s · 0 to 1 V";
      response = envelopeVoltages(c, 1600, 1000);
      summary = `Attack ${(times.attack * 1000).toPrecision(3)} ms · decay ${(times.decay * 1000).toPrecision(3)} ms time constants`;
    } else if (c.kind === "timer") {
      const timing = timerTiming(c);
      label = "Capacitor voltage · two cycles · 0 to Vcc";
      response = Float32Array.from({ length: 500 }, (_, i) => timerVoltage(c, i * timing.period / 250) / c.supply);
      summary = `${timing.hz.toPrecision(4)} Hz · ${(timing.duty * 100).toFixed(1)}% duty · ${(c.supply/3).toFixed(2)}–${(2*c.supply/3).toFixed(2)} V`;
      if (timing.hz >= .4 * rate) summary += " · above the audition band";
    } else {
      const transfer = circuitTransfer(c);
      label = "Transfer curve · −1 to +1 V in and out";
      response = Float32Array.from({ length: 500 }, (_, i) => transfer(2 * i / 499 - 1));
      summary = c.kind === "diode" ? `Bend at ±${c.forward} V · upper slope ${(c.dynamic / (c.dynamic + c.series)).toPrecision(3)}` :
        `Gain ${(1 + c.feedback / c.input).toPrecision(3)}× · rails ±${c.headroom} V`;
    }
    $("circuit-responseTitle").textContent = label;
    $("circuit-summary").textContent = summary + (experiment === "chain" && !enabled[stage] ? " · stage bypassed" : "");
    plot("circuit-response", response, c.kind !== "diode" && c.kind !== "amplifier");
  }

  function editComponent() {
    const c = components[kind()][selected];
    const current = settings[kind()][selected];
    const [min, max] = c.unit === "Ω" ? [100, 1_000_000] : c.unit === "nF" ? [.1, 10000] :
      kind() === "timer" ? [3, 12] : kind() === "diode" ? [.12, .95] : [.15, 1];
    $("circuit-values").innerHTML = `<p id="circuit-all-values"></p><label>${c.label} (${c.unit}) <input id="circuit-value" type="number" step="any" min="${min}" max="${max}" value="${current}" required></label>
      <label>Common values <select id="circuit-value-preset"><option value="">Custom</option>${c.values.map(v =>
        `<option value="${v}" ${v === current ? "selected" : ""}>${v} ${c.unit}</option>`).join("")}</select></label>
      ${kind() === "lowpass" || kind() === "highpass" ? `<label>RC pairs <select id="circuit-pair"><option value="">Custom</option>${rcPresets.map((p, i) =>
        `<option value="${i}">${p.label}</option>`).join("")}</select></label>` : ""}`;
    const field = $<HTMLInputElement>("circuit-value");
    const preset = select("circuit-value-preset");
    function showValues() {
      $("circuit-all-values").textContent = components[kind()].map((component, i) =>
        `${component.symbol} ${settings[kind()][i]} ${component.unit}`).join(" · ");
    }
    showValues();
    function change() {
      if (!field.validity.valid) return;
      playback.stop();
      settings[kind()][selected] = value("circuit-value");
      showValues();
      queueDraw();
    }
    field.oninput = () => { preset.value = ""; if (select("circuit-pair")) select("circuit-pair").value = ""; change(); };
    preset.onchange = () => {
      if (preset.value) { field.value = preset.value; change(); }
    };
    const pair = select("circuit-pair");
    if (pair) pair.onchange = () => {
      if (!pair.value) return;
      const chosen = rcPresets[Number(pair.value)];
      settings[kind()] = [chosen.ohms, chosen.nanofarads];
      show();
    };
  }
  function show() {
    playback.stop();
    const active = kind();
    $("circuit-chain").hidden = experiment !== "chain";
    $("circuit-prompt").textContent = descriptions[active];
    $("circuit-assumptions").textContent = assumptions[active];
    const [link, label] = equivalents[active];
    $<HTMLAnchorElement>("circuit-equivalent").href = link;
    $("circuit-equivalent").textContent = label;
    schematic(active);
    $("circuit-components").innerHTML = components[active].map((c, i) =>
      `<button id="circuit-component-${i}" style="left:${c.x}%;top:${c.y}%" aria-label="${c.label}" aria-pressed="${i === selected}">${c.symbol}</button>`).join("");
    for (let i = 0; i < components[active].length; i++) {
      $("circuit-component-" + i).onclick = () => {
        $("circuit-component-" + selected).setAttribute("aria-pressed", "false");
        selected = i;
        $("circuit-component-" + selected).setAttribute("aria-pressed", "true");
        editComponent();
      };
    }
    enabled.forEach((value, i) => {
      $("circuit-stage-" + i).setAttribute("aria-pressed", String(stage === i));
      $<HTMLInputElement>("circuit-enable-" + i).checked = value;
    });
    select("circuit-chain-source").value = useTimer ? "timer" : "sound";
    select("circuit-filter").value = filter;
    select("circuit-experiment").value = experiment;
    select("circuit-compare").innerHTML = `<option value="before">${active === "timer" ? "Capacitor voltage" : "Before"}</option>
      <option value="after">${active === "timer" ? "Output pulse" : "After"}</option>${experiment === "chain" ? '<option value="end">Full chain output</option>' : ""}`;
    select("circuit-compare").value = mode;
    editComponent();
    queueDraw();
  }
  function choose(stageIndex: typeof stage) { stage = stageIndex; selected = 0; show(); }
  for (const i of [0, 1, 2] as const) {
    $("circuit-stage-" + i).onclick = () => choose(i);
    $("circuit-enable-" + i).onchange = () => {
      enabled[i] = $<HTMLInputElement>("circuit-enable-" + i).checked;
      playback.stop();
      queueDraw();
    };
  }
  select("circuit-filter").onchange = () => {
    filter = select("circuit-filter").value === "highpass" ? "highpass" : "lowpass";
    choose(0);
  };
  select("circuit-chain-source").onchange = () => { useTimer = select("circuit-chain-source").value === "timer"; show(); };
  select("circuit-experiment").onchange = () => {
    experiment = select("circuit-experiment").value as typeof experiment;
    mode = "after";
    choose(0);
  };
  select("circuit-compare").onchange = () => { mode = select("circuit-compare").value; playback.stop(); };
  $("circuit-reset").onclick = () => {
    Object.assign(settings, structuredClone(initial));
    enabled.fill(true);
    filter = "lowpass";
    mode = "after";
    useTimer = !incoming;
    choose(0);
  };
  function render() {
    if (mode === "end" && experiment === "chain") {
      const { samples, rate } = input();
      return { data: circuitChain(samples, rate, stages()), rate };
    }
    const { before, after, rate } = compare();
    return { data: mode === "before" ? before : after, rate };
  }
  $("play").onclick = () => { source.stop(); const result = render(); playbackRate = result.rate; playback.play(result.data); };
  $("stop").onclick = () => { playback.stop(); source.stop(); };
  $("circuit-inspect").onclick = () => {
    const { data, rate } = render();
    const synthetic = experiment === "timer" || (experiment === "chain" && useTimer);
    const original = synthetic ? soundAsset("555 oscillator", input().samples, rate, "synthesis", undefined,
      `555 · ${JSON.stringify(model("timer", settings.timer))}`) : sound;
    const steps = experiment === "chain" ? stages().slice(0, mode === "end" ? 3 : stage + (mode === "before" ? 0 : 1)) :
      [model(kind(), settings[kind()])];
    handoff(soundAsset(`${original.name} · ${names[experiment]} ${mode}`, data, rate, "experiment",
      original, `Circuit Lab · ${mode} · ${JSON.stringify(steps)}`), "Microscope", findSound(original.originId) ?? original);
  };
  signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
  show();
}
