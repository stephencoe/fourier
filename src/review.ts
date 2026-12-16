import { oscillator } from "./dsp.js";
import { $, player, plot } from "./ui.js";

const exhibit = new URLSearchParams(location.search).get("view") === "exhibit";
document.body.classList.toggle("exhibit", exhibit);
$(exhibit ? "exhibit" : "bench").setAttribute("aria-current", "page");
if (exhibit) {
  $("headline").textContent = "What makes a tone buzz?";
  $("tone").textContent = "Listen, then look";
}

const shape = $<HTMLSelectElement>("shape");
const pitch = $<HTMLInputElement>("hz");
const rate = 48000;
const windowMs = 18;
let samples: Float32Array;
const audio = player(() => samples, () => rate, true);

function update() {
  const hz = pitch.valueAsNumber;
  samples = oscillator(shape.value, hz, [], rate);
  $("hzOut").textContent = `${hz} Hz`;
  $("window-size").textContent = `0–${windowMs} ms`;
  $("signal").textContent = `${shape.selectedOptions[0].text} · ${(hz * windowMs / 1000).toFixed(1)} cycles in view`;
  plot("wave", samples.subarray(0, rate * windowMs / 1000));
  audio.refresh();
}

shape.addEventListener("change", update);
pitch.addEventListener("input", update);
$("reset").addEventListener("click", () => {
  audio.stop();
  shape.value = "Sine";
  pitch.value = "220";
  update();
  $("status").textContent = "Reset · ready to play";
});
update();
