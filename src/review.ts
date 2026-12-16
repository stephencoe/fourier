import { oscillator } from "./dsp.js";
import { drums, hit, initial, sequence, slices } from "./kit.js";
import { setupTheme } from "./review-theme.js";
import { fixture } from "./source.js";
import { $, player } from "./ui.js";

const beat = new URLSearchParams(location.search).get("view") === "drums";
$(beat ? "drums-link" : "oscillator-link").setAttribute("aria-current", "page");
const title = beat ? "Drum machine" : "Oscillator";
const shapes = ["Sine", "Square", "Triangle", "Saw"];
const waveName = (shape: string) => shape === "Saw" ? "Sawtooth" : shape;
const rate = 48000;
const windowMs = 18;
const transport = `
  <div class="transport" role="group" aria-label="Playback">
    <button id="play"><span aria-hidden="true"></span>Play</button>
    <button id="stop"><span aria-hidden="true"></span>Stop</button>
    <button id="reset">Reset</button>
  </div>
  <p id="status" role="status">Ready</p>`;
const range = `
  <div class="range">
    <label for="setting">${beat ? "Tempo" : "Pitch"}</label>
    <output id="reading" for="setting" aria-live="off"></output>
    <input id="setting" type="range" ${beat ? 'min="60" max="180" value="112"' : 'min="110" max="880" value="220"'}>
  </div>`;
const keys = (label: string, options: string[]) => `
  <fieldset class="bank">
    <legend>${label}</legend>
    <div class="keys">${options.map((name, index) => `
      <label class="key">
        <input type="radio" name="voice" value="${index}" ${index === 0 ? "checked" : ""}>
        <span><canvas class="glyph" width="96" height="48" aria-hidden="true"></canvas>${name}</span>
      </label>`).join("")}</div>
  </fieldset>`;
const scope = `
  <figure class="scope">
    <figcaption><span>${beat ? "Mixed waveform" : "Waveform"}</span><span id="measurement"></span></figcaption>
    <div class="trace"><canvas id="wave" role="img" aria-label="${beat ? "One bar of the mixed beat" : "Oscillator amplitude over time"}" aria-describedby="signal"></canvas><i aria-hidden="true" id="cursor" hidden></i></div>
    <div class="axis" aria-hidden="true">${(beat ? ["Beat 1", "2", "3", "4", "End"] : ["0", "6", "12", "18 ms"]).map(tick => `<span>${tick}</span>`).join("")}</div>
    <p id="signal"></p>
  </figure>`;

$("study").innerHTML = `
  <section class="instrument" aria-labelledby="instrument-title">
    <header class="plate"><h1 id="instrument-title">${title}</h1></header>
    <div class="console">
      <div class="controls">${transport}${range}</div>
      ${scope}
      ${beat ? keys("Edit track", drums) : keys("Wave shape", shapes.map(waveName))}
    </div>
    ${beat ? `<fieldset class="sequencer">
      <legend id="track">Boom steps</legend>
      <div class="beats">${Array.from({ length: 4 }, (_, group) => `
        <div class="beat-group" role="group" aria-label="Beat ${group + 1}">
          <span aria-hidden="true">Beat ${group + 1}</span>
          <div class="steps">${Array.from({ length: 4 }, (_, offset) => {
            const step = group * 4 + offset + 1;
            return `<button type="button" data-step="${step - 1}">${step}</button>`;
          }).join("")}</div>
        </div>`).join("")}</div>
    </fieldset>` : ""}
  </section>
  <article class="notes" aria-labelledby="notes-title">
    <header><p class="eyebrow">Listening notes</p><h2 id="notes-title">${beat ? "What gives a beat its shape?" : "Why does a square wave buzz?"}</h2></header>
    <div>
      <p>${beat
        ? "Play the loop. Choose Snap, then switch off step 5. What changes when the playhead passes the gap? Try adding that hit one step later."
        : "Hold the pitch at 220 Hz and switch from Sine to Square. Which sounds brighter? Double the pitch and count how many cycles fit in the same window."}</p>
      <details><summary>Science</summary><p>${beat
        ? "A drum hit starts with a short transient. Repeating and layering these transients gives you a pulse. Moving one hit changes its relationship to the other tracks."
        : "The pitch comes from the rate at which the signal repeats. Square waves also contain odd harmonics. Those higher frequencies give the sound its buzz."}</p></details>
      <details><summary>Maths</summary><p>${beat
        ? "Each beat holds four steps. At 120 beats per minute, one step is 15 / 120 = 0.125 seconds."
        : "A sine at frequency f is sin(2πft). Its period is 1/f. A 220 Hz wave repeats every 4.55 ms."}</p></details>
      <details><summary>Engineering</summary><p>${beat
        ? 'The sequencer renders one bar into a buffer and wraps hit tails around its boundary. The same kit and sequencer are used in <a href="./#Factory">Sound Factory</a>.'
        : 'The oscillator is sampled at 48 kHz. Harmonics above 24 kHz can fold back into the audible band. Compare harmonics in the <a href="./#Oscillators">full oscillator lab</a>.'}</p></details>
    </div>
  </article>`;

const input = $<HTMLInputElement>("setting");
const keysInput = Array.from(document.querySelectorAll<HTMLInputElement>("[name=voice]"));
const stepButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-step]"));
const glyphs = Array.from(document.querySelectorAll<HTMLCanvasElement>(".glyph"));
const wave = $<HTMLCanvasElement>("wave");
const status = $("status");
const cursor = $("cursor");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
let track = 0;
let pattern = initial.slice();
let samples: Float32Array;
const audio = player(() => samples, () => rate, true);
const kit = beat ? makeKit() : [];
let frame = 0;

function makeKit() {
  const source = fixture(false, rate);
  return slices(source, rate).map((start, index) =>
    hit(source, rate, start, index, "Clean", 0, 100, 100));
}

function drawTrace(
  ctx: CanvasRenderingContext2D,
  data: Float32Array,
  width: number,
  height: number,
  envelope = false,
) {
  ctx.beginPath();
  if (envelope) {
    const columns = Math.ceil(width);
    for (let i = 0; i < columns; i++) {
      let low = 0, high = 0;
      const end = Math.floor((i + 1) * data.length / columns);
      for (let j = Math.floor(i * data.length / columns); j < end; j++) {
        low = Math.min(low, data[j]);
        high = Math.max(high, data[j]);
      }
      ctx.moveTo(i, height * (0.5 - 0.44 * high));
      ctx.lineTo(i, height * (0.5 - 0.44 * low));
    }
  } else {
    data.forEach((sample, i) => {
      const x = i * width / (data.length - 1);
      const y = height * (0.5 - 0.38 * sample);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
  }
  ctx.stroke();
}

function draw() {
  const { width, height } = wave.getBoundingClientRect();
  const scale = Math.min(devicePixelRatio || 1, 2);
  wave.width = Math.round(width * scale);
  wave.height = Math.round(height * scale);
  const ctx = wave.getContext("2d")!;
  ctx.scale(scale, scale);
  ctx.strokeStyle = getComputedStyle(wave).color;
  ctx.globalAlpha = 0.24;
  ctx.beginPath();
  const divisions = beat ? 16 : 12;
  for (let i = 0; i <= divisions; i++) {
    const x = width * i / divisions;
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (const i of [0.25, 0.5, 0.75]) {
    ctx.moveTo(0, height * i);
    ctx.lineTo(width, height * i);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
  if (!beat) {
    const period = width * 1000 / (input.valueAsNumber * windowMs);
    ctx.setLineDash([3, 5]);
    ctx.beginPath();
    ctx.moveTo(period, 0);
    ctx.lineTo(period, height);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.lineWidth = beat ? 1 : 2;
  drawTrace(ctx, beat ? samples : samples.subarray(0, rate * windowMs / 1000), width, height, beat);
}

const glyphSignals = beat ? kit : shapes.map(shape => oscillator(shape, 1, [], 96).subarray(0, 96));
function drawGlyphs() {
  glyphs.forEach((glyph, index) => {
    const ctx = glyph.getContext("2d")!;
    ctx.clearRect(0, 0, glyph.width, glyph.height);
    ctx.strokeStyle = getComputedStyle(glyph).color;
    ctx.lineWidth = beat ? 1 : 4;
    drawTrace(ctx, glyphSignals[index], glyph.width, glyph.height, beat);
  });
}

function showSteps() {
  $("track").textContent = `${drums[track]} steps`;
  stepButtons.forEach((button, index) => {
    button.setAttribute("aria-label", `${drums[track]} step ${index + 1}`);
    button.setAttribute("aria-pressed", String(pattern[track][index] === "1"));
  });
}

function update() {
  const setting = input.valueAsNumber;
  const shape = shapes[track];
  samples = beat ? sequence(kit, pattern, rate, setting) : oscillator(shape, setting, [], rate);
  const unit = beat ? "BPM" : "Hz";
  $("reading").textContent = `${setting} ${unit}`;
  input.setAttribute("aria-valuetext", `${setting} ${unit}`);
  $("measurement").textContent = beat ? `${(samples.length / rate).toFixed(2)} s / bar` : `${(1000 / setting).toFixed(2)} ms / cycle`;
  $("signal").textContent = beat
    ? `${pattern.join("").split("1").length - 1} hits across four tracks`
    : `${waveName(shape)} · ${(setting * windowMs / 1000).toFixed(1)} cycles in view`;
  if (beat) showSteps();
  draw();
  audio.refresh();
}

function moveCursor() {
  const phase = audio.phase();
  cursor.hidden = !beat || phase < 0 || reduceMotion.matches;
  if (cursor.hidden) return;
  cursor.style.left = `${phase * 100}%`;
  frame = requestAnimationFrame(moveCursor);
}

new MutationObserver(() => {
  $("study").dataset.playing = String(status.textContent === "Playing");
  cancelAnimationFrame(frame);
  moveCursor();
}).observe(status, { childList: true });
reduceMotion.addEventListener("change", () => {
  cancelAnimationFrame(frame);
  moveCursor();
});

keysInput.forEach(key => key.addEventListener("change", () => {
  track = Number(key.value);
  if (beat) showSteps();
  else update();
  drawGlyphs();
}));
stepButtons.forEach((button, index) => button.addEventListener("click", () => {
  const row = pattern[track];
  pattern[track] = row.slice(0, index) + (row[index] === "1" ? "0" : "1") + row.slice(index + 1);
  update();
}));
input.addEventListener("input", update);
$("reset").addEventListener("click", () => {
  audio.stop();
  track = 0;
  pattern = initial.slice();
  keysInput[0].checked = true;
  input.value = input.defaultValue;
  update();
  drawGlyphs();
  status.textContent = "Reset · ready";
});

update();
setupTheme($<HTMLSelectElement>("theme"), () => {
  draw();
  drawGlyphs();
});
new ResizeObserver(draw).observe(wave);
