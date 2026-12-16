import { source, picker } from "./source.js";
import { spectrum } from "./dsp.js";
import { $, chart, transport, player, plot } from "./ui.js";
export function microscope() {
  document.querySelector("main")!.innerHTML =
    `<small>EXPERIMENT / 002</small><h1>Audio microscope</h1>${transport}${picker}
<div class="grid">${chart("bins", "FFT")}${chart("map", "SPECTROGRAM")}</div>
<details open><summary>Reading the selection</summary>Move the waveform handles or enter the start and end time in seconds. The FFT measures the first 4096 selected samples. Bin k represents k × sample rate / 4096 Hz. A Hann window tapers frame edges to reduce leakage but widens peaks. The map takes 120 snapshots across the selection using shorter 1024-sample windows for finer timing and coarser frequency resolution. Brighter means louder (−80 to 0 dB). Short frames are padded with silence.</details>`;
  let x: Float32Array, hz: number;
  const audio = player(
    () => x,
    () => hz,
  );
  const selector = source((samples, rate) => {
    audio.stop();
    x = samples;
    hz = rate;
    $("binsTitle").textContent =
      `FFT · 0 – ${rate / 2} Hz · Δ ${(rate / 4096).toFixed(2)} Hz`;
    plot("bins", spectrum(x), true);
    $("mapTitle").textContent =
      `↑ 0 – ${rate / 2} Hz · → ${(x.length / rate).toFixed(3)} s`;
    const c = $<HTMLCanvasElement>("map").getContext("2d")!;
    const pixels = c.createImageData(120, 512);
    for (let i = 0; i < 120; i++) {
      const bins = spectrum(
        x.subarray(Math.floor((i * Math.max(0, x.length - 1024)) / 119)),
        1024,
      );
      bins.forEach((v, j) => {
        const level = Math.max(0, 1 + Math.log10(v) / 4);
        pixels.data.set(
          [10 + 240 * level ** 2, 22 + 180 * level, 24 + 130 * level, 255],
          4 * ((511 - j) * 120 + i),
        );
      });
    }
    c.canvas.width = 120;
    c.canvas.height = 512;
    c.putImageData(pixels, 0, 0);
  }, false, audio.stop);
  $("play").addEventListener("click", selector.stop, { capture: true });
}
