import { genres } from "./genres.js";
import { anatomy } from "./anatomy.js";
import { factory } from "./factory.js";
import { granular } from "./granular.js";
import { microscope } from "./micro.js";
import { oscillators } from "./osc.js";
import { setupTheme } from "./theme.js";
import { library, librarySound } from "./library.js";
import { $, player, transport } from "./ui.js";

const labs = {
  Oscillators: oscillators,
  Microscope: microscope,
  Granular: granular,
  Factory: factory,
  Anatomy: anatomy,
  Genres: genres,
};
const main = $("content");
const route = location.hash.slice(1);
const lab = Object.hasOwn(labs, route) ? labs[route as keyof typeof labs] : undefined;
const playground = !lab && route !== "Laboratory";
$(playground ? "playground-link" : "laboratory-link").setAttribute("aria-current", "page");
setupTheme($<HTMLSelectElement>("theme"));

document.querySelector<HTMLAnchorElement>(".skip")!.onclick = event => {
  event.preventDefault();
  main.focus();
};
// A full navigation releases each experiment's audio, handlers and local buffers.
window.onhashchange = () => location.reload();

if (lab) {
  lab();
  // Keep interaction on the instrument surface and its top-level reading below.
  const instrument = document.createElement("section");
  instrument.className = "workbench";
  const heading = main.querySelector("h1")!;
  heading.id = "experiment-title";
  instrument.setAttribute("aria-labelledby", heading.id);
  for (const element of Array.from(main.childNodes)) {
    if (!(element instanceof HTMLDetailsElement)) instrument.append(element);
  }
  main.prepend(instrument);
} else if (playground) {
  main.innerHTML = `
    <section class="workbench landing">
      <h1>Play with sound.</h1>
      <p>Discover how it works.</p>
      <label>Sound library <select id="library">${library.map(({ name }, index) => `<option value="${index}">${name}</option>`).join("")}</select></label>
      <p id="sound-description"></p>
      ${transport}
      <div class="invitations">
        <a class="primary" href="#Factory">Record a sound or build a beat</a>
        <a href="#Oscillators">Shape a tone</a>
        <a href="#Genres">Play five grooves</a>
      </div>
    </section>
    <section class="reading">
      <h2>Follow the sound</h2>
      <p>See the frequencies in a recording, build a tone from harmonics, or take apart a song.</p>
      <a href="#Laboratory">Explore the Laboratory</a>
    </section>`;
  let sound = librarySound(0);
  const preview = player(() => sound.data, () => sound.rate);
  const select = $<HTMLSelectElement>("library");
  function selectSound() {
    preview.stop();
    sound = librarySound(select.selectedIndex);
    $("sound-description").textContent = sound.description;
  }
  select.onchange = selectSound;
  selectSound();
} else {
  main.innerHTML = `
    <h1>Laboratory</h1>
    <dl class="catalogue">
      <div><dt>Science of sound</dt><dd><a href="#Microscope">Audio microscope</a></dd></div>
      <div><dt>Sound Factory</dt><dd><a href="#Factory">Record, remix and sequence</a></dd></div>
      <div><dt>Synthesiser</dt><dd><a href="#Oscillators">Oscillators and harmonics</a></dd></div>
      <div><dt>Rhythm</dt><dd><a href="#Anatomy">Anatomy of a song</a><a href="#Genres">The Genre Machine</a></dd></div>
      <div><dt>Effects</dt><dd><a href="#Granular">Granular resampling</a></dd></div>
    </dl>`;
}
