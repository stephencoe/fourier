import { genres } from "./genres.js";
import { anatomy } from "./anatomy.js";
import { factory } from "./factory.js";
import { granular } from "./granular.js";
import { microscope } from "./micro.js";
import { oscillators } from "./osc.js";
const labs: Record<string, () => void> = {
  Oscillators: oscillators,
  Microscope: microscope,
  Granular: granular,
  Factory: factory,
  Anatomy: anatomy,
  Genres: genres,
};
const main = document.querySelector("main")!;
const nav = document.querySelector("nav")!;
for (const name of Object.keys(labs)) {
  const a = document.createElement("a");
  a.href = "#" + name;
  a.textContent = name;
  if (location.hash.slice(1) === name) a.setAttribute("aria-current", "page");
  nav.append(a);
}
window.onhashchange = () => location.reload();
const selected = labs[location.hash.slice(1)];
if (Object.hasOwn(labs, location.hash.slice(1))) selected();
else
  main.innerHTML =
    "<small>FIELD NOTES / 00</small><h1>Sound laboratory</h1><p><a href='./review.html'>Try the Fourier design prototype</a></p><p><a href='#Genres'>▶ Genre Machine · Experiment 006</a></p><p><a href='#Anatomy'>▶ Build a song · Experiment 005</a></p><p>Start with a quiet volume. Change one parameter and compare what you hear with what you see.</p><details open><summary>From time to samples</summary>At 48,000 samples per second, a 440 Hz tone repeats every 48,000 / 440 ≈ 109.09 samples. Where will the next peak land?</details>";
