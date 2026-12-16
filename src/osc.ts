import { makeInstrument } from "./patch-ui.js";
import { handoff, soundAsset } from "./workspace.js";
import { oscillator, spectrum } from "./dsp.js";
import {
  $,
  slider,
  value,
  player,
  transport,
  chart,
  plot,
  labels,
} from "./ui.js";
export function oscillators() {
  document.querySelector("main")!.innerHTML =
    `<small>EXPERIMENT / 001</small><h1>Oscillators</h1>
<div class="osc-console"><div>${transport}<button id="patch-tone">Play tone as an instrument</button><button id="send-tone">Make a kit with this tone</button><div class="row"><select aria-label="Wave preset" id="shape">${["Sine", "Square", "Triangle", "Saw", "Additive"].map((x) => "<option>" + x + "</option>").join("")}</select></div>
<div class="grid">${slider("hz", "Frequency · Hz", 40, 2000, 220)}${slider("gain", "Gain · %", 0, 100, 35)}</div></div>
<div class="grid">${chart("wave", "WAVEFORM · 3 CYCLES")}${chart("fft", "AMPLITUDE · 0 – 12 kHz")}</div></div>
<section id="mix"><h2>Harmonic weights</h2><div class="grid">${[100, 0, 33, 0, 20, 0].map((v, i) => slider("h" + i, i + 1 + " × f", 0, 100, v)).join("")}</div></section>
<details><summary>Why does a square sound brighter?</summary>
<p>Play a sine, then switch to square at the same frequency. The sharp edges you see go with the brighter sound you hear.</p>
<details><summary>Science</summary><p>Try Additive to approximate a square with odd harmonics weighted by 1/k.</p></details>
<details><summary>Maths</summary><p>For phase p = ft mod 1, sine is sin(2πp), saw is 2p − 1 and triangle is 1 − 4|p − ½|. Square switches from +1 to −1 halfway through.</p></details>
<details><summary>Engineering</summary><p>We divide the sum by total weight to bound peaks. Sharp edges imply harmonics above 24 kHz that fold back as aliases at 48 kHz sampling. Output is capped at 12% before device volume.</p></details></details>`;
  let x: Float32Array;
  const audio = player(
    () => x,
    () => 48000,
    true,
  );
  function draw() {
    labels();
    const valueGain = value("gain") / 100;
    const shape = $<HTMLSelectElement>("shape").value;
    $("mix").hidden = shape !== "Additive";
    x = oscillator(
      shape,
      value("hz"),
      Array.from({ length: 6 }, (_, i) => value("h" + i)),
    ).map((v) => v * valueGain);
    plot("wave", x.subarray(0, 144000 / value("hz")));
    plot("fft", spectrum(x).subarray(0, 1024), true);
    audio.refresh();
  }
  const tone = () => soundAsset("Oscillator tone", x, 48000, "synthesis", undefined,
    `Oscillator: ${$<HTMLSelectElement>("shape").value}, ${value("hz")} Hz, gain ${value("gain")}%, harmonics ${Array.from({ length: 6 }, (_, i) => value("h" + i)).join(", ")}`);
  $("send-tone").onclick = () => handoff(tone(), "Factory");
  $("patch-tone").onclick = () => makeInstrument(tone(), undefined,
    Math.max(36, Math.min(84, Math.round(69 + 12 * Math.log2(value("hz") / 440)))));
  document.querySelector("main")!.oninput = draw;
  draw();
}
