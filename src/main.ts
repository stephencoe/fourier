import { builderReturn, instrumentBuilder } from "./instrument-builder.js";
import { samplerInstrument } from "./sampler-instrument.js";
import { breatheStudy } from "./breathe-ui.js";
import { riffInstrument } from "./riff-instrument.js";
import { scoreWorkbench } from "./score-workbench.js";
import { guide, invitations } from "./paths.js";
import { circuitLab } from "./circuit-lab.js";
import { rcWorkbench } from "./rc-workbench.js";
import { bindHeadphones } from "./listening.js";
import { effectsWorkbench } from "./effects-workbench.js";
import { drumWorkbench } from "./drum-workbench.js";
import { bassLab } from "./bass-lab.js";
import { physicalInstrument } from "./physical-instrument.js";
import { fmInstrument } from "./fm-instrument.js";
import { journeyWorkbench } from "./journey-ui.js";
import { instrumentLibrary, makeInstrument, patchWorkbench, sampleWorkspaceReturn } from "./patch-ui.js";
import { rackWorkbench } from "./rack-ui.js";
import { study } from "./study-ui.js";
import { acidLab } from "./acid-lab.js";
import { synthInstrument } from "./synth-instrument.js";
import { genres } from "./genres.js";
import { anatomy } from "./anatomy.js";
import { factory } from "./factory.js";
import { midiLab } from "./midi-ui.js";
import { breakLab } from "./break-lab.js";
import { granular } from "./granular.js";
import { microscope } from "./micro.js";
import { oscillators } from "./osc.js";
import "./retired-preferences.js";
import { builtinSound, soundPicker, soundSelector } from "./sound-selector.js";
import { $, releaseRoute } from "./ui.js";
import { exportSound, forgetSound, handoff, workspace } from "./workspace.js";

const labs = {
  Synth: () => synthInstrument(),
  CircuitRC: rcWorkbench,
  CircuitLab: circuitLab,
  Effects: effectsWorkbench,
  InstrumentSampler: samplerInstrument,
  InstrumentBuilder: () => instrumentBuilder(location.hash === "#InstrumentBuilder/new"),
  InstrumentDrums: drumWorkbench,
  InstrumentFM: fmInstrument,
  InstrumentPhysical: physicalInstrument,
  InstrumentRiff: riffInstrument,
  InstrumentSynth: () => synthInstrument(true),
  InstrumentAcid: () => acidLab("workbench"),
  Acid: () => acidLab(),
  Bass: bassLab,
  Rack: rackWorkbench,
  Instruments: instrumentLibrary,
  InstrumentSample: patchWorkbench,
  Firefly: journeyWorkbench,
  Night: () => study("night"),
  Canopy: () => study("canopy"),
  Dream: () => study("dream"),
  Reconstructions: () => study("acid"),
  Breathe: breatheStudy,
  AcidStudy: () => acidLab("reconstruction"),
  Oscillators: oscillators,
  Microscope: microscope,
  Granular: granular,
  Breaks: breakLab,
  Factory: factory,
  MIDI: midiLab,
  Score: scoreWorkbench,
  Anatomy: anatomy,
  Genres: genres,
};
const main = $("content");
bindHeadphones($<HTMLButtonElement>("headphones"));

function render() {
  releaseRoute();
  main.className = "";
  main.oninput = null;
  const route = location.hash.slice(1).split("/")[0];
  const lab = Object.hasOwn(labs, route) ? labs[route as keyof typeof labs] : undefined;
  const explore = route === "Explore";
  const playground = !lab && !explore && route !== "Laboratory";
  const reference = route === "Rack" || route.startsWith("Instrument");
  document.body.classList.toggle("instrument-page", reference);
  $("playground-link").removeAttribute("aria-current");
  $("laboratory-link").removeAttribute("aria-current");
  $("instruments-link").removeAttribute("aria-current");
  $("rack-link").removeAttribute("aria-current");

  const current = route === "Rack" ? "rack-link" : (explore || route === "AcidStudy" || route === "Reconstructions" || route === "Night" || route === "Canopy" || route === "Dream" || route === "Breathe") ? "laboratory-link" :
    (route.startsWith("Instrument") || route === "MIDI" || route === "Score") ? "instruments-link" : playground ? "playground-link" : "laboratory-link";
  $(current).setAttribute("aria-current", "page");

  document.querySelector<HTMLAnchorElement>(".skip")!.onclick = event => {
    event.preventDefault();
    main.focus();
  };

  if (lab) {
    lab();
    // Keep interaction on the instrument surface and its top-level reading below.
    const instrument = document.createElement("section");
    instrument.className = reference ? "workbench instrument-surface" : "workbench";
    const heading = main.querySelector("h1")!;
    const back = builderReturn(route) ?? sampleWorkspaceReturn(route);
    if (back) heading.after(back);
    const playback = main.querySelector(".transport");
    if (playback?.parentElement === main) heading.after(playback);
    const panic = main.querySelector("#synth-panic");
    if (panic) {
      const strip = document.createElement("div");
      strip.className = "transport";
      strip.append(panic);
      heading.after(strip);
    }
    heading.id ||= "experiment-title";
    instrument.setAttribute("aria-labelledby", heading.id);
    for (const element of Array.from(main.childNodes)) {
      if (!(element instanceof HTMLDetailsElement)) instrument.append(element);
    }
    main.prepend(instrument);
    guide(route);
  } else if (playground) {
    main.innerHTML = `
      <section class="workbench landing">
        <h1>Play with sound.</h1>
        <div class="invitations">
          <a class="primary" href="#Factory">Make a sound</a>
          <a href="#Oscillators/0/0">Learn synthesis</a>
          <a href="#Rack">Build a track</a>
          <a href="#Reconstructions">Reconstruct a classic</a>
        </div>
        <div class="row"><a href="#Laboratory">Laboratory</a><a href="#Instruments">Instruments</a><a href="#Rack">Rack</a></div>
        <h2>Try a sound</h2>
        ${soundPicker}
        <details><summary>Use this sound</summary><div class="row">
        <button id="library-handoff">Make a kit</button>
        <button id="library-instrument">Make a playable patch</button>
        <button id="library-inspect">Inspect sound</button></div></details>
        <h2>Follow a path</h2>
        <div class="invitations">${invitations()}</div>
        <p>Jump out at any step. Resume remembers the step only. Save sounds and patches separately.</p>
      </section>
      <section class="reading">
        <h2>Follow the sound</h2>
        <p>See the frequencies in a recording, build a tone from harmonics, or take apart a song.</p>
        <a href="#Laboratory">Explore the Laboratory</a>
      </section>`;
    let sound = workspace()?.sound ?? builtinSound(0);
    soundSelector(sound, selected => { sound = selected; });
    $("library-handoff").onclick = () => handoff(sound, "Factory");
    $("library-instrument").onclick = () => makeInstrument(sound);
    $("library-inspect").onclick = () => handoff(sound, "Microscope");
  } else if (explore) {
    main.innerHTML = `
      <section class="workbench landing">
        <h1>Explore</h1>
        <div class="invitations">
          <a href="#Laboratory">Laboratory</a>
          <a href="#Reconstructions">Rebuild a classic</a>
          <a href="#Anatomy">Anatomy of a song</a>
          <a href="#Genres">The Genre Machine</a>
        </div>
      </section>`;
  } else {
    main.innerHTML = `
      <h1>Laboratory</h1><p>Experiment with one sound technique at a time.</p>
      <dl class="catalogue">
        <div><dt>Science of sound</dt><dd><a href="#Microscope">Audio microscope</a></dd></div>
        <div><dt>Sound Factory</dt><dd><a href="#Factory">Record, remix and sequence</a></dd></div>
        <div><dt>Sound to track</dt><dd><a href="#Firefly">Firefly beat</a><a href="#Breaks">Breakbeat slicing</a></dd></div>
        <div><dt>Saved creations</dt><dd><a href="#Instruments">Instrument library</a></dd></div>
        <div><dt>Synthesiser</dt><dd><a href="#Bass">Bass Laboratory</a><a href="#Synth">Synth 01</a><a href="#InstrumentFM">Synth 02 · FM</a><a href="#InstrumentPhysical">Physical Modelling</a><a href="#Acid">Acid Laboratory</a><a href="#Oscillators">Oscillators and harmonics</a></dd></div>
        <div><dt>Rhythm</dt><dd><a href="#InstrumentDrums">Drum Workbench</a><a href="#Anatomy">Anatomy of a song</a><a href="#Genres">The Genre Machine</a></dd></div>
        <div><dt>Circuits</dt><dd><a href="#CircuitRC">Passive RC low-pass</a><a href="#CircuitLab">Virtual Circuit Lab</a></dd></div>
        <div><dt>Effects</dt><dd><a href="#Effects">Effects Workbench</a><a href="#Granular">Granular resampling</a></dd></div>
      </dl>`;
  }

  const transfer = workspace();
  if (transfer && !main.querySelector(".sound-picker")) {
    const actions = document.createElement("div");
    actions.className = "row";
    actions.id = "shared-actions";
    const name = document.createElement("span");
    name.textContent = `Shared sound · ${transfer.sound.name}`;
    actions.append(name);
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = "Sound details";
    const metadata = document.createElement("p");
    const { sound, original } = transfer;
    metadata.textContent = `${sound.rate} Hz · mono · ${sound.duration.toFixed(2)} s · source: ${original.provenance}`;
    details.append(summary, metadata);
    if (sound.history.length) {
      const history = document.createElement("ol");
      for (const step of sound.history) {
        const item = document.createElement("li");
        item.textContent = step;
        history.append(item);
      }
      details.append(history);
    }
    actions.append(details);
    function action(label: string, click: () => void) {
      const button = document.createElement("button");
      button.textContent = label;
      button.onclick = click;
      actions.append(button);
    }
    if (route !== "Instruments") action("Make a playable patch", () => makeInstrument(sound, original));
    action("Export shared WAV", () => exportSound(transfer.sound));
    if (transfer.original !== transfer.sound)
      action("Export original WAV", () => exportSound(transfer.original));
    action("Delete shared sound", () => {
      forgetSound();
      render();
      main.focus();
    });
    main.append(actions);
  }
}

window.onhashchange = () => {
  render();
  main.focus();
};
render();
