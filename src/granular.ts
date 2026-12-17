import { grainSound } from "./grain-provenance.js";
import { journeyGrains, journeyToneIndex } from "./journey-score.js";
import { makeInstrument } from "./patch-ui.js";
import { handoff, workspace, type SoundAsset } from "./workspace.js";
import { grains, wav, type Settings } from "./grains.js";
import { source, picker } from "./source.js";
import {
  $,
  value,
  slider,
  labels,
  chart,
  plot,
  plotColour,
  transport,
  player,
  onRouteExit,
} from "./ui.js";
export function granular() {
  document.querySelector("main")!.innerHTML =
    `<small>EXPERIMENT / 003</small><h1>Granular resampling</h1>${transport}${picker}
<div class="grid">${chart("marks", "GRAINS · WITHIN SELECTION")}${chart("result", "OUTPUT · 3 s")}</div>
<div id="controls"><div class="row"><button id="firefly-grains">Firefly tone</button><button id="cloud">Pluck cloud</button><button id="ice">Frozen chirp</button><button id="patch-grains">Play grain output as an instrument</button><button id="send-grains">Make a kit with grain output</button><button id="download">↓ Save WAV</button></div>
<div class="grid">
${slider("duration", "Duration · ms", 10, 300, 100)}
${slider("density", "Grains / s", 1, 60, 20)}
${slider("position", "Scrub · %", 0, 99, 0)}
${slider("scatter", "Scatter · ±%", 0, 50, 5)}
${slider("pitch", "Pitch · st", -24, 24, 0)}
${slider("seed", "Seed", 1, 999, 42)}
</div><div class="row">
<select id="envelope" aria-label="Grain envelope"><option>Hann</option><option>Triangle</option></select>
<button id="freeze" aria-pressed="false">Freeze</button><button id="reverse" aria-pressed="false">Reverse</button></div></div>
<details open><summary>Follow a grain</summary>Coral lines show source spans, earliest at the top. Each grain reads 2^(semitones / 12) samples per output sample. +12 doubles pitch and source distance while the output stays three seconds. Reverse reads each grain backwards. Scrub moves the scan origin. Freeze holds it while seeded scatter still moves individual starts. Reads wrap within the selection.<p>Density × duration in seconds estimates overlap. Hann and triangle windows soften edges. Try 100 ms at 20 grains/s for half-window spacing, then reduce density until you hear gaps. Peaks above unity are scaled down before quiet playback and export.</p></details>`;
  let x: Float32Array, hz: number, y: Float32Array, origin: SoundAsset;
  const audio = player(
    () => y,
    () => hz,
  );
  const active = (id: string) => $(id).getAttribute("aria-pressed") === "true";
  function settings() {
    return {
      duration: value("duration"),
      density: value("density"),
      position: value("position"),
      scatter: value("scatter"),
      pitch: value("pitch"),
      seed: value("seed"),
      reverse: active("reverse"),
      freeze: active("freeze"),
      triangle: $<HTMLSelectElement>("envelope").selectedIndex === 1,
    };
  }
  let drawTimer = 0;
  function draw() {
    clearTimeout(drawTimer);
    drawTimer = 0;
    labels();
    const result = grains(x, hz, settings());
    y = result.output;
    plot("result", y);
    plot("marks", x);
    const c = $<HTMLCanvasElement>("marks").getContext("2d")!;
    c.fillStyle = plotColour("trace-accent");
    result.starts.forEach((start, i) => {
      const width = (960 * result.span) / x.length;
      const row = (i * 346) / result.starts.length;
      if (Math.abs(width) >= 960) c.fillRect(0, row, 960, 3);
      else
        for (const shift of [-960, 0, 960])
          c.fillRect((960 * start) / x.length + shift, row, width, 3);
    });
    audio.refresh();
  }
  for (const id of ["freeze", "reverse"])
    $(id).onclick = () => {
      $(id).setAttribute("aria-pressed", String(!active(id)));
      draw();
    };
  $("controls").oninput = () => {
    labels();
    clearTimeout(drawTimer);
    drawTimer = window.setTimeout(draw, 100);
  };
  function flush() {
    if (drawTimer) draw();
  }
  onRouteExit(() => clearTimeout(drawTimer));
  function preset(ice: boolean) {
    for (const [key, v] of Object.entries({
      duration: ice ? 180 : 100,
      density: ice ? 28 : 20,
      position: ice ? 35 : 0,
      scatter: ice ? 1 : 5,
      pitch: ice ? -12 : 0,
      seed: 42,
    }))
      $<HTMLInputElement>(key).value = String(v);
    $("freeze").setAttribute("aria-pressed", String(ice));
    $("reverse").setAttribute("aria-pressed", "false");
    $<HTMLSelectElement>("envelope").selectedIndex = 0;
    choose.preset(ice);
  }
  $("cloud").onclick = () => preset(false);
  $("ice").onclick = () => preset(true);
  $("download").onclick = () => {
    flush();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([wav(y, hz)], { type: "audio/wav" }));
    a.download = "fourier.wav";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
  const output = () => {
    flush();
    const [start, end] = choose.frames();
    return grainSound(y, origin, start / hz, end / hz, settings(), true);
  };
  $("send-grains").onclick = () => handoff(output(), "Factory", origin);
  $("patch-grains").onclick = () => makeInstrument(output(), origin);
  function apply(settings: Settings) {
    for (const id of ["duration", "density", "position", "scatter", "pitch", "seed"] as const)
      $<HTMLInputElement>(id).value = String(settings[id]);
    for (const id of ["freeze", "reverse"] as const) $(id).setAttribute("aria-pressed", String(settings[id]));
    $<HTMLSelectElement>("envelope").selectedIndex = Number(settings.triangle);
  }
  $("firefly-grains").onclick = () => {
    apply(journeyGrains);
    choose.library(journeyToneIndex);
  };
  const replay = workspace()?.target === "Granular" ? workspace()?.grains : undefined;
  if (replay) apply(replay.settings);
  const choose = source((samples, rate, asset) => {
    origin = asset;
    x = samples;
    hz = rate;
    draw();
  }, true, audio.stop);
  if (replay) {
    if (replay.seconds) choose.setSeconds(replay.from, replay.to);
    else choose.setFractions(replay.from, replay.to);
  }
  $("play").addEventListener("click", () => {
    choose.stop();
    flush();
  }, { capture: true });
}
