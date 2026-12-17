import { comparisonBiquad, discreteResponse, filterRC, idealResponse, rcCharging, rcCoefficient, rcCutoff,
  rcLimits, rcPresets, rcTime, type RCValues } from "./rc-filter.js";
import { previewQueue } from "./preview-queue.js";
import { builtinSound, soundPicker, soundSelector } from "./sound-selector.js";
import { $, chart, context, onRouteExit, player, plot, plotColour, routeSignal, transport, value } from "./ui.js";
import { findSound, handoff, soundAsset, workspace } from "./workspace.js";

function drawSchematic(values: RCValues) {
  const canvas = $<HTMLCanvasElement>("rc-circuit");
  const c = canvas.getContext("2d")!;
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.strokeStyle = c.fillStyle = plotColour("trace");
  c.lineWidth = 4;
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(45, 102);
  c.lineTo(166, 102);
  for (let i = 0; i < 8; i++) c.lineTo(176 + i * 17, 102 + (i % 2 ? 13 : -13));
  c.lineTo(315, 102);
  c.lineTo(480, 102);
  c.moveTo(370, 102);
  c.lineTo(370, 155);
  c.moveTo(338, 155);
  c.lineTo(402, 155);
  c.moveTo(338, 170);
  c.lineTo(402, 170);
  c.moveTo(370, 170);
  c.lineTo(370, 218);
  for (let i = 0; i < 3; i++) {
    c.moveTo(340 + 9 * i, 218 + 10 * i);
    c.lineTo(400 - 9 * i, 218 + 10 * i);
  }
  c.stroke();
  c.beginPath();
  c.arc(370, 102, 6, 0, 2 * Math.PI);
  c.fill();
  c.font = "24px system-ui";
  c.fillText("In", 45, 84);
  c.fillText(`R · ${values.ohms} Ω`, 135, 70, 210);
  c.fillText(`C · ${values.nanofarads} nF`, 152, 169, 167);
  c.fillText("Out", 439, 84);
  c.fillText("Ground", 257, 241);
}

function responsePlot(id: string, traces: Float32Array[], min: number, max: number,
  ticks: readonly number[], unit: string, nyquist: number) {
  const canvas = $<HTMLCanvasElement>(id);
  const ctx = canvas.getContext("2d")!;
  const left = 112, right = canvas.width - 22, top = 20, bottom = canvas.height - 48;
  const y = (number: number) => bottom - (Math.min(max, Math.max(min, number)) - min) * (bottom - top) / (max - min);
  const x = (freq: number) => left + Math.log(freq / 10) / Math.log(nyquist / 10) * (right - left);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = ctx.strokeStyle = plotColour("trace");
  ctx.font = "22px system-ui";
  ctx.textAlign = "right";
  for (const tick of ticks) {
    ctx.globalAlpha = .23;
    ctx.fillRect(left, y(tick), right - left, 1);
    ctx.globalAlpha = 1;
    ctx.fillText(`${tick} ${unit}`, left - 10, y(tick) + 8);
  }
  ctx.textAlign = "center";
  for (const freq of [10, 100, 1000, 10000]) {
    if (freq >= nyquist) continue;
    ctx.globalAlpha = .23;
    ctx.fillRect(x(freq), top, 1, bottom - top);
    ctx.globalAlpha = 1;
    ctx.fillText(freq >= 1000 ? freq / 1000 + " kHz" : freq + " Hz", x(freq), bottom + 34);
  }
  for (const [index, trace] of traces.entries()) {
    ctx.strokeStyle = plotColour(index === 1 ? "trace-accent" : "trace");
    ctx.lineWidth = 4;
    ctx.setLineDash(index === 0 ? [] : index === 1 ? [13, 9] : [3, 8]);
    ctx.beginPath();
    trace.forEach((v, i) => {
      const px = left + (right - left) * i / (trace.length - 1);
      if (i === 0) ctx.moveTo(px, y(v));
      else ctx.lineTo(px, y(v));
    });
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

async function digitalCompare(input: Float32Array, rate: number, cutoff: number) {
  const audio = new OfflineAudioContext(1, input.length, rate);
  const source = audio.createBufferSource();
  source.buffer = audio.createBuffer(1, input.length, rate);
  source.buffer.getChannelData(0).set(input);
  source.connect(comparisonBiquad(audio, cutoff)).connect(audio.destination);
  source.start();
  return (await audio.startRendering()).getChannelData(0);
}

export function rcWorkbench() {
  let sound = workspace()?.sound ?? builtinSound(2);
  let values: RCValues = rcPresets[0];
  $("content").innerHTML = `
    <h1>Circuit 01 · Passive RC low-pass</h1>
    ${transport}
    <p>Play the sound, then raise resistance or capacitance and replay it. Where does the bright edge go?</p>
    <div class="row">
      <label>Listen to <select id="rc-compare"><option value="dry">Dry input</option><option value="rc" selected>RC one-pole approximation</option><option value="biquad">Synth 01 low-pass biquad</option></select></label>
      <button id="rc-inspect">Inspect filtered sound</button><button id="rc-reset">Reset</button>
    </div>
    <div class="synth-controls">
      <figure><figcaption id="rc-schematic-title">Tap the series resistor (R) or the capacitor to ground (C) to edit its value.</figcaption>
        <canvas id="rc-circuit" aria-labelledby="rc-schematic-title" width="520" height="265"></canvas></figure>
      <div>
        <div class="row">
          <label>Resistor (Ω) <input id="rc-ohms" type="number" min="${rcLimits.ohms[0]}" max="${rcLimits.ohms[1]}" step="any" value="${values.ohms}" required></label>
          <label>Capacitor (nF) <input id="rc-farads" type="number" min="${rcLimits.nanofarads[0]}" max="${rcLimits.nanofarads[1]}" step="any" value="${values.nanofarads}" required></label>
        </div>
        <label>Component values <select id="rc-preset"><option value="">Custom</option>
          ${rcPresets.map((item,i) => `<option value="${i}" ${i === 0 ? "selected" : ""}>${item.label}</option>`).join("")}</select></label>
        <p id="rc-summary" role="status"></p>
      </div>
    </div>
    <p>Solid · ideal RC. Dashed · RC one-pole approximation. Dotted · Synth 01 biquad at the same nominal cutoff.</p>
    <div class="synth-controls">
      ${chart("rc-magnitude", "Magnitude response")}
      ${chart("rc-phase", "Phase response")}
      ${chart("rc-step", "Ideal capacitor charging · 0 to 5 time constants")}
    </div>
    <details><summary>Sound source and storage</summary>${soundPicker}</details>
    <p><a href="#CircuitLab">Try the high-pass and other virtual circuits</a></p>
    <details open><summary>Intuition</summary><p>Choose Dry input and play the same sound again. With more resistance or capacitance, quick voltage changes reach the output less strongly. Slow changes pass through.</p></details>
    <details><summary>Science</summary><p>Current through the resistor charges the capacitor. The time constant RC is the time for a step to reach 63.2% of its final voltage. Capacitor impedance has magnitude 1/(2πfC). At higher frequencies the capacitor's impedance falls, leaving less voltage at the output.</p></details>
    <details><summary>Engineering</summary>
      <p>For an ideal zero-impedance source and infinite load impedance, H(jω) = 1/(1 + jωRC), with ω = 2πf, R in ohms and C in farads. At fᶜ = 1/(2πRC), the gain is 1/√2 (−3.01 dB) and phase is −45°. The charging curve is 1 − exp(−t/RC).</p>
      <p>The audio approximation uses y[n] = y[n−1] + α(x[n] − y[n−1]), with α = 1 − exp(−1/(FₛRC)). The plot evaluates that discrete-time response up to the sound’s Nyquist frequency. The biquad has two poles and its cutoff is limited to the digital frequency range. The ideal circuit assumes ideal components. Real tolerances, source and load impedances change the measured response.</p>
    </details>
    <details><summary>Future bench comparison</summary><p>Use a 10 kΩ resistor, a 10 nF capacitor, a breadboard, a low-voltage signal generator and a high-impedance oscilloscope probe. Measure the generator and output against the same reference ground. Expect about 1.59 kHz cutoff, −3.01 dB and −45° there, and about 100 µs to reach 63% of a step. Include source resistance and the probe’s resistance and capacitance in the comparison. Check instrument ratings and use a protected, level-matched interface for any audio recording. Keep raw circuit signals away from computer or phone audio inputs.</p></details>`;

  const signal = routeSignal();
  const queue = previewQueue(signal, 0);
  let revision = 0;
  let response: Float32Array | undefined;
  let reference: BiquadFilterNode | undefined;
  const mode = $<HTMLSelectElement>("rc-compare");
  const playback = player(() => response ?? sound.data, () => sound.rate, false, { controls: false, statusElement: $("status") });
  const source = soundSelector(sound, selected => { sound = selected; draw(); }, playback.stop);
  function draw() {
    revision++;
    playback.stop();
    response = undefined;
    const { rate } = sound, tau = rcTime(values), cutoff = rcCutoff(values);
    const end = rate / 2 * .999;
    const frequencies = Float32Array.from({ length: 301 }, (_, i) => 10 * (end / 10) ** (i / 300));
    if (reference?.context.sampleRate !== rate)
      reference = comparisonBiquad(new OfflineAudioContext(1, 1, rate), cutoff);
    reference.frequency.value = Math.min(rate * .499, cutoff);
    const gain = new Float32Array(frequencies.length), phase = new Float32Array(frequencies.length);
    reference.getFrequencyResponse(frequencies, gain, phase);
    const alpha = rcCoefficient(rate, tau);
    const analog = Array.from(frequencies, hz => idealResponse(hz, tau));
    const discrete = Array.from(frequencies, hz => discreteResponse(hz, rate, alpha));
    const db = (n: number) => 20 * Math.log10(Math.max(1e-12, n));
    const degrees = (n: number) => n * 180 / Math.PI;
    responsePlot("rc-magnitude", [Float32Array.from(analog, x => db(x.gain)),
      Float32Array.from(discrete, x => db(x.gain)), gain.map(db)], -72, 12, [-72, -48, -24, 0], "dB", end);
    responsePlot("rc-phase", [Float32Array.from(analog, x => degrees(x.phase)),
      Float32Array.from(discrete, x => degrees(x.phase)), phase.map(degrees)], -180, 0, [-180, -135, -90, -45, 0], "°", end);
    drawSchematic(values);
    $("rc-stepTitle").textContent = `Ideal charging · 0 to ${(5000*tau).toPrecision(3)} ms · 63% at ${(1000*tau).toPrecision(3)} ms`;
    plot("rc-step", Float32Array.from({ length: 960 }, (_, i) => rcCharging(5 * tau * i / 959, tau)), true);
    $("rc-summary").textContent = `Cutoff ${cutoff.toLocaleString(undefined, { maximumFractionDigits: 2 })} Hz · RC ${(tau * 1000).toPrecision(3)} ms. With ±5% R and ±10% C: ${Math.round(cutoff / 1.155)}–${Math.round(cutoff / .855)} Hz.`;
    $<HTMLButtonElement>("rc-inspect").disabled = mode.value === "dry";
  }
  function update() {
    const ohms = $<HTMLInputElement>("rc-ohms"), capacitance = $<HTMLInputElement>("rc-farads");
    if (!ohms.validity.valid || !capacitance.validity.valid) {
      $("rc-summary").textContent = "Use 100 Ω–1 MΩ and 0.1 nF–10 µF. The last valid values remain active.";
      return;
    }
    values = { ohms: value("rc-ohms"), nanofarads: value("rc-farads") };
    draw();
  }
  $("rc-ohms").oninput = $("rc-farads").oninput = () => {
    $<HTMLSelectElement>("rc-preset").value = "";
    update();
  };
  $<HTMLSelectElement>("rc-preset").onchange = event => {
    const field = event.currentTarget as HTMLSelectElement;
    if (field.value === "") return;
    const preset = rcPresets[Number(field.value)];
    $<HTMLInputElement>("rc-ohms").value = String(preset.ohms);
    $<HTMLInputElement>("rc-farads").value = String(preset.nanofarads);
    update();
  };
  mode.onchange = draw;
  $("rc-reset").onclick = () => {
    const preset = $<HTMLSelectElement>("rc-preset");
    preset.value = "0";
    preset.dispatchEvent(new Event("change"));
    mode.value = "rc";
    draw();
  };
  function run(inspect: boolean) {
    source.stop();
    playback.stop();
    const request = ++revision;
    const current = () => !signal.aborted && request === revision;
    function apply(samples: Float32Array) {
      response = samples;
      if (inspect) {
        const name = mode.value === "rc" ? "RC one-pole" : "Low-pass biquad";
        const filtered = soundAsset(`${sound.name} · ${name}`, samples, sound.rate, "experiment", sound,
          `${name} · cutoff ${rcCutoff(values).toFixed(2)} Hz`);
        handoff(filtered, "Microscope", findSound(sound.originId) ?? sound);
      } else playback.play(samples);
    }
    if (mode.value === "biquad" && !response) {
      if (!inspect) void context().resume().catch(() => {
        if (current()) $("status").textContent = "Audio unavailable.";
      });
      queue(async latest => {
        if (!current()) return;
        try {
          const samples = await digitalCompare(sound.data, sound.rate, rcCutoff(values));
          if (current() && latest()) apply(samples);
        } catch (error) {
          if (current() && latest()) $("status").textContent = (error as Error).message;
        }
      });
      return;
    }
    apply(response ?? (mode.value === "dry" ? sound.data : filterRC(sound.data, sound.rate, rcTime(values))));
  }
  $("play").onclick = () => run(false);
  $("rc-inspect").onclick = () => run(true);
  $("stop").onclick = () => { revision++; playback.stop(); source.stop(); };
  onRouteExit(() => { revision++; playback.stop(); });
  const circuit = $<HTMLCanvasElement>("rc-circuit");
  circuit.onclick = event => {
    const rect = circuit.getBoundingClientRect();
    const x = (event.clientX - rect.left) * circuit.width / rect.width;
    const y = (event.clientY - rect.top) * circuit.height / rect.height;
    const target = x >= 120 && x <= 345 && y >= 30 && y < 130 ? "rc-ohms"
      : x >= 120 && x <= 438 && y >= 130 && y <= 210 ? "rc-farads" : undefined;
    if (!target) return;
    const field = $<HTMLInputElement>(target);
    field.focus();
    field.select();
  };
  draw();
}
