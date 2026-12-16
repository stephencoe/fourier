import { oscillator } from "./dsp.js";
import { $, player } from "./ui.js";

const requested = new URLSearchParams(location.search).get("view");
const concept = requested === "press" || requested === "sheet" ? requested : "scope";
document.body.dataset.concept = concept;
$(concept).setAttribute("aria-current", "page");

const shapes = [
  ["Sine", "Sine"],
  ["Square", "Square"],
  ["Triangle", "Triangle"],
  ["Saw", "Sawtooth"],
];
const transport = `
  <div class="transport" aria-label="Playback">
    <button id="play" type="button"><span aria-hidden="true"></span> Play</button>
    <button id="stop" type="button"><span aria-hidden="true"></span> Stop</button>
    <button id="reset" type="button">Reset</button>
  </div>
  <p id="status" role="status">Ready</p>`;
const pitch = `
  <div class="pitch">
    <label for="hz">Pitch</label>
    <output id="hzOut" for="hz" aria-live="off"></output>
    <div class="wheel" aria-hidden="true"></div>
    <input id="hz" type="range" min="110" max="880" step="1" value="220" aria-valuetext="220 Hz">
    <div class="pitch-scale" aria-hidden="true"><span>110</span><span>880 Hz</span></div>
  </div>`;
const waveSelect = `
  <fieldset class="shapes">
    <legend>Wave shape</legend>
    <div class="shape-bank">${shapes.map(([shape, label], index) => `
      <label class="shape">
        <input type="radio" name="shape" value="${shape}" ${index === 0 ? "checked" : ""}>
        <span class="key"><canvas class="glyph" data-shape="${shape}" width="96" height="48" aria-hidden="true"></canvas><span>${label}</span></span>
      </label>`).join("")}
    </div>
  </fieldset>`;
const waveform = `
  <figure class="waveform" aria-labelledby="trace-title">
    <figcaption id="trace-title"><span>Waveform</span><span>18 ms window</span></figcaption>
    <div class="trace">
      <canvas id="wave" aria-describedby="signal" role="img" aria-label="Oscillator amplitude over time"></canvas>
      <i class="sweep" aria-hidden="true"></i>
    </div>
    <div class="time-scale" aria-hidden="true"><span>0</span><span>6</span><span>12</span><span>18 ms</span></div>
    <p id="signal"></p>
  </figure>`;

const views = {
  scope: `
    <section class="chassis instrument" aria-labelledby="instrument">
      <header class="faceplate"><h1 id="instrument">Field Scope</h1><span>Fourier / Oscillator</span></header>
      <div class="scope-layout">
        ${waveform}
        <div class="scope-transport">${transport}</div>
        <div class="sidecar">${pitch}${waveSelect}</div>
      </div>
    </section>`,
  press: `
    <section class="press instrument" aria-labelledby="instrument">
      <header class="press-head"><h1 id="instrument">Wave<br> Press</h1><div class="press-transport">${transport}</div></header>
      ${waveSelect}
      <div class="press-strip">${pitch}${waveform}</div>
    </section>`,
  sheet: `
    <article class="sheet instrument" aria-labelledby="instrument">
      <header class="sheet-head"><div><span>Fourier / Oscillator</span><h1 id="instrument">Wave Sheet</h1></div>
        <dl><div><dt>Period</dt><dd id="period"></dd></div><div><dt>Cycles / window</dt><dd id="cycles"></dd></div></dl>
      </header>
      <div class="sheet-workspace">
        <div class="sheet-controls">${transport}${pitch}${waveSelect}</div>
        ${waveform}
      </div>
    </article>`,
};
$("study").innerHTML = views[concept];

const slider = $<HTMLInputElement>("hz");
const canvas = $<HTMLCanvasElement>("wave");
const keys = Array.from(document.querySelectorAll<HTMLInputElement>("[name=shape]"));
const rate = 48000;
const windowMs = 18;
let samples: Float32Array;
const audio = player(() => samples, () => rate, true);

// The transport also stops on visibility changes and page departure.
const status = $("status");
const instrument = document.querySelector(".instrument") as HTMLElement;
function syncTransport() {
  const playing = status.textContent === "Playing";
  instrument.dataset.playing = String(playing);
  $<HTMLButtonElement>("stop").setAttribute("aria-disabled", String(!playing));
}
new MutationObserver(syncTransport).observe(status, { childList: true });
syncTransport();

function drawLine(
  ctx: CanvasRenderingContext2D,
  signal: Float32Array,
  width: number,
  height: number,
  margin: number,
) {
  ctx.beginPath();
  for (let i = 0; i < signal.length; i++) {
    const x = margin + i * (width - 2 * margin) / (signal.length - 1);
    const y = height / 2 - signal[i] * height * 0.34;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function draw() {
  const { width, height } = canvas.getBoundingClientRect();
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(ratio, ratio);
  const palette = getComputedStyle(canvas);
  const margin = 6;
  ctx.strokeStyle = palette.getPropertyValue("--grid-line");
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= 12; i++) {
    const x = margin + (width - 2 * margin) * i / 12;
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let i = 1; i < 8; i++) {
    const y = height * i / 8;
    ctx.moveTo(margin, y);
    ctx.lineTo(width - margin, y);
  }
  ctx.stroke();
  ctx.strokeStyle = palette.getPropertyValue("--axis-line");
  ctx.beginPath();
  ctx.moveTo(margin, height / 2);
  ctx.lineTo(width - margin, height / 2);
  ctx.stroke();

  if (concept === "sheet") {
    const period = (width - 2 * margin) * 1000 / (slider.valueAsNumber * windowMs);
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(margin + period, 0);
    ctx.lineTo(margin + period, height);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.lineWidth = concept === "press" ? 3 : 2;
  ctx.strokeStyle = palette.getPropertyValue("--trace-line");
  drawLine(ctx, samples.subarray(0, rate * windowMs / 1000), width, height, margin);
}

function drawGlyphs() {
  document.querySelectorAll<HTMLCanvasElement>(".glyph").forEach(glyph => {
    const context = glyph.getContext("2d")!;
    context.strokeStyle = getComputedStyle(glyph).color;
    context.lineWidth = 4;
    const cycle = oscillator(glyph.dataset.shape!, 1, [], 96).subarray(0, 96);
    drawLine(context, cycle, glyph.width, glyph.height, 4);
  });
}

function update() {
  const hz = slider.valueAsNumber;
  const activeShape = keys.find(key => key.checked)!.value;
  samples = oscillator(activeShape, hz, [], rate);
  $("hzOut").textContent = `${hz} Hz`;
  slider.setAttribute("aria-valuetext", `${hz} hertz`);
  instrument.style.setProperty("--rotation", `${-135 + (hz - 110) / 770 * 270}deg`);
  const cycles = (hz * windowMs / 1000).toFixed(1);
  $("signal").textContent = `${shapes.find(([id]) => id === activeShape)![1]} · ${cycles} cycles in view`;
  if (concept === "sheet") {
    $("period").textContent = `${(1000 / hz).toFixed(2)} ms`;
    $("cycles").textContent = cycles;
  }
  draw();
  audio.refresh();
}

keys.forEach(key => key.addEventListener("change", update));
slider.addEventListener("input", update);
if (concept === "scope") {
  const wheel = document.querySelector<HTMLElement>(".wheel")!;
  let drag: { y: number; hz: number } | undefined;
  wheel.addEventListener("pointerdown", event => {
    if (event.button !== 0 || !event.isPrimary) return;
    wheel.setPointerCapture(event.pointerId);
    drag = { y: event.clientY, hz: slider.valueAsNumber };
  });
  wheel.addEventListener("pointermove", event => {
    if (!drag || !wheel.hasPointerCapture(event.pointerId)) return;
    slider.value = String(drag.hz + (drag.y - event.clientY) * 4);
    update();
  });
  wheel.addEventListener("lostpointercapture", () => { drag = undefined; });
}
$("reset").addEventListener("click", () => {
  audio.stop();
  keys[0].checked = true;
  slider.value = "220";
  update();
  status.textContent = "Reset · ready";
});
update();
drawGlyphs();
new ResizeObserver(draw).observe(canvas);
