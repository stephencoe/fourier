import { makeInstrument } from "./patch-ui.js";
import { grains, wav } from "./grains.js";
import { library, librarySound } from "./library.js";
import { forgetSound, handoff, soundAsset, workspace, type SoundAsset } from "./workspace.js";
import { audioFileInput, fixture, importAudio } from "./source.js";
import {
  $,
  value,
  labels,
  slider,
  player,
  transport,
  decodeAudio,
  onRouteExit,
  routeSignal,
  chart,
  plot,
} from "./ui.js";
import { recorder } from "./record.js";
import {
  initial,
  drums,
  effects,
  hit,
  slices,
  remix,
  sequence,
  transform,
} from "./kit.js";

const names = [...drums, "Bass", "Chipmunk", "Robot", "Grains"];
const pattern = [...initial, "1000000010000000", "0000000000100000", "0001000000010000", "0000000000000001"];
const descriptions = [
  "Slow the slice and keep low frequencies.",
  "Remove lows and shorten the burst.",
  "Read very fast and keep only the highs.",
  "Shape the slice with a short falling envelope.",
  "Pitch a slice down and soften the highs.",
  "Read the clip faster for a higher voice.",
  "Flip the sign at 55 Hz to add sidebands.",
  "Overlap short Hann-windowed grains.",
];
const defaults = () => [...drums.map(() => effects[0]), "Monster", "Chipmunk", "Robot", "Clean"];
function banana() {
  const sound = librarySound(0);
  return soundAsset(sound.name, sound.data, sound.rate, "library");
}

let loop: { sourceId: string; rows: string[]; voices: string[]; selected: number; controls: [string, number][] } | undefined;

export function factory() {
  const main = document.querySelector("main")!;
  main.className = "factory";
  main.innerHTML = `<small>EXPERIMENT / 004</small><h1>Sound Factory</h1>
<p>Tap a pad, then turn your favourite hits into a loop.</p>
<div class="row"><button id="record">● Record</button><button id="cancel-recording" style="display:none">Cancel recording</button><button id="delete">Delete & reset</button></div>
<p id="notice" role="status"></p>
<label>Library <select id="factory-library"><option value="">Choose a sound</option>${library.map((item, i) => `<option value="${i}">${item.name}</option>`).join("")}</select></label>
<fieldset id="desk">
<div class="factory-pads"><h2>Sample Pads</h2>
<p>Playing from <strong id="source-name"></strong></p>
<div id="pads">${names.map((name, i) => `<button data-drum="${i}">${name}<span></span></button>`).join("")}</div>
</div>
${audioFileInput("factory-file")}
<div class="row"><button id="listen">Play original</button><button id="patch-raw">Play source as an instrument</button><button id="bells">Plucks</button><button id="chirp">Chirp</button></div>
<h2>Loop Machine</h2><div class="deck">${transport}${slider("tempo", "Tempo · BPM", 60, 180, 112)}</div>
<div class="row"><button id="surprise">✦ Surprise me</button><button id="random">Shuffle beat</button><button id="reset-loop">Reset loop</button><button id="save">↓ Song WAV</button></div>

<p>Tap a pad to hear it and select its rhythm. Tap squares to change the beat.</p>
<div id="steps">${[0, 8].map((start) => `<section><small>STEPS ${start + 1} – ${start + 8}</small>${names.map((name, r) => `<div class="lane" data-drum="${r}"><span class="lane-name">${name}</span>${Array.from({ length: 8 }, (_, i) => `<button aria-label="${name} step ${i + start + 1}" data-step="${start + i}"></button>`).join("")}</div>`).join("")}</section>`).join("")}</div>
<details id="learn"><summary>How the pads are made</summary><h2 id="target"></h2><p id="pad-explanation"></p><button id="patch-pad">Play selected pad as an instrument</button><div id="effects">${effects.map((f) => `<button>${f}</button>`).join("")}</div>
<p>Hear the whole sound with an effect. Its drum changes too.</p>

<p>Each drum starts near a loud peak in a different quarter of the sound. Boom and Pop keep low frequencies. Snap and Tick subtract the lows. The envelope quickly turns each hit down.</p>
${chart("raw", "ORIGINAL")}${chart("cooked", "SELECTED HIT")}
<div class="grid">${slider("tune", "Kit pitch · semitones", -12, 12, 0)}${slider("decay", "Decay · %", 30, 175, 100)}${slider("tone", "Filter cutoff · %", 20, 200, 100)}${slider("seed", "Remix seed", 1, 9999, 42)}</div>
<button id="repeat">Apply seed</button>
<p>At +12 semitones we read twice as fast, doubling pitch and halving duration. Robot flips the sign 110 times a second. Alien multiplies by a 171 Hz cosine. Echo adds one copy 160 ms later. Reverse reads samples backwards.</p>
<p>Four steps per beat means 15 / BPM seconds per step. All eight rows add together. We scale peaks down before playing or saving at 12% gain. Song WAV contains four repeats.</p></details>
<div class="row"><button id="original">Original WAV</button><button id="inspect-source">Inspect source</button><button id="grain-source">Granular source</button><button id="send-loop">Inspect loop</button></div></fieldset>`;
  let asset = banana();
  let rate = asset.rate,
    x = asset.data,
    rows = pattern.slice(),
    voices = defaults(),
    selected = 0;
  let kit: Float32Array[] = [],
    bar: Float32Array;
  const audio = player(
    () => bar,
    () => rate,
    true,
    { level: 0.075 },
  );
  const audition = player(() => x, () => rate, false, { controls: false, level: 0.045 });
  function stopAll() {
    audio.stop();
    audition.stop();
  }
  $("stop").onclick = stopAll;
  const pads = Array.from(
    document.querySelectorAll<HTMLButtonElement>("#pads button"),
  );
  const lanes = document.querySelectorAll<HTMLElement>(".lane");
  const cells = Array.from(
    document.querySelectorAll<HTMLButtonElement>(".lane button"),
  );
  const fx = Array.from(
    document.querySelectorAll<HTMLButtonElement>("#effects button"),
  );
  const learn = $<HTMLDetailsElement>("learn");
  function inspect() {
    if (!learn.open) return;
    plot("raw", x);
    plot("cooked", kit[selected]);
  }
  learn.ontoggle = inspect;
  function mark() {
    lanes.forEach(lane => lane.classList.toggle("selected", Number(lane.dataset.drum) === selected));
    pads.forEach((pad, r) => {
      pad.setAttribute("aria-pressed", String(selected === r));
      pad.querySelector("span")!.textContent = voices[r];
    });
    $("target").textContent = names[selected];
    $("pad-explanation").textContent = descriptions[selected];
    fx.forEach((btn) =>
      btn.setAttribute(
        "aria-pressed",
        String(btn.textContent === voices[selected]),
      ),
    );
    inspect();
  }
  function mix() {
    bar = sequence(kit, rows, rate, value("tempo"));
    cells.forEach((btn) =>
      btn.setAttribute(
        "aria-pressed",
        String(
          rows[Number(btn.parentElement!.dataset.drum)][
            Number(btn.dataset.step)
          ] === "1",
        ),
      ),
    );
    if (audio.phase() >= 0) audio.refresh();
  }
  function rebuild() {
    labels();
    const starts = slices(x, rate);
    kit = starts.map((start, r) =>
      hit(
        x,
        rate,
        start,
        r,
        voices[r],
        value("tune"),
        value("decay"),
        value("tone"),
      ),
    );
    const clip = x.subarray(0, Math.round(rate * 1.2));
    kit.push(
      hit(x, rate, starts[0], 0, voices[4], value("tune"), 150, 90),
      transform(clip, rate, voices[5]),
      transform(clip, rate, voices[6]),
      grains(transform(clip, rate, voices[7]), rate, {
        duration: 95, density: 17, position: 0, scatter: 8, pitch: -7,
        seed: value("seed"), reverse: false, freeze: false, triangle: false,
      }).output.slice(0, rate),
    );
    mark();
    mix();
  }
  let frame = 0,
    last = -1;
  function tick() {
    const phase = audio.phase(),
      now = phase < 0 ? -1 : Math.floor(phase * 16);
    if (last !== now) {
      for (const cell of cells)
        cell.classList.toggle("now", Number(cell.dataset.step) === now);
      last = now;
    }
    if (now >= 0) frame = requestAnimationFrame(tick);
  }
  onRouteExit(() => cancelAnimationFrame(frame));
  function play() {
    cancelAnimationFrame(frame);
    audio.play();
    tick();
  }
  $("play").onclick = play;
  cells.forEach(
    (btn) =>
      (btn.onclick = () => {
        const r = Number(btn.parentElement!.dataset.drum),
          i = Number(btn.dataset.step);
        const row = rows[r];
        rows[r] =
          row.slice(0, i) + (row[i] === "1" ? "0" : "1") + row.slice(i + 1);
        mix();
      }),
  );
  pads.forEach(
    (btn, r) =>
      (btn.onclick = () => {
        selected = r;
        mark();
        audition.play(kit[r]);
      }),
  );
  fx.forEach(
    (btn, i) =>
      (btn.onclick = () => {
        audio.stop();
        voices[selected] = effects[i];
        rebuild();
        audition.play(transform(x, rate, effects[i]));
      }),
  );
  $("listen").onclick = () => {
    audition.stop();
    audio.play(x);
  };
  $("tempo").oninput = () => {
    labels();
    mix();
  };
  for (const id of ["tune", "decay", "tone"]) $(id).oninput = labels;
  for (const id of ["tune", "decay", "tone"]) $(id).onchange = rebuild;
  $("seed").oninput = labels;
  function set(id: string, v: number) {
    $<HTMLInputElement>(id).value = String(v);
  }
  function surprise() {
    audio.stop();
    const result = remix(value("seed"));
    rows = [...result.rows, ...remix(value("seed") + 113).rows];
    voices = [...result.voices, ...remix(value("seed") + 113).voices];
    set("tempo", result.tempo);
    rebuild();
    play();
  }
  $("repeat").onclick = surprise;
  $("surprise").onclick = () => {
    set("seed", 1 + Math.floor(Math.random() * 9999));
    surprise();
  };
  $("random").onclick = () => {
    const seed = Math.floor(Math.random() * 2 ** 32);
    rows = [...remix(seed).rows, ...remix(seed + 113).rows];
    mix();
  };
  $("reset-loop").onclick = () => {
    stopAll();
    rows = pattern.slice();
    set("tempo", 112);
    labels();
    mix();
  };
  function save(data: Float32Array, name: string) {
    const link = document.createElement("a");
    link.download = name + ".wav";
    link.href = URL.createObjectURL(
      new Blob([wav(data, rate)], { type: "audio/wav" }),
    );
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  $("save").onclick = () => {
    const song = new Float32Array(bar.length * 4);
    for (let i = 0; i < 4; i++) song.set(bar, i * bar.length);
    save(song, "sound-factory");
  };
  $("original").onclick = () => save(x, "original");
  function load(sound: SoundAsset) {
    stopAll();
    asset = sound;
    x = sound.data;
    rate = sound.rate;
    $("source-name").textContent = sound.name;
    rows = pattern.slice();
    voices = defaults();
    selected = 0;
    set("tempo", 112);
    set("tune", 0);
    set("tone", 100);
    set("decay", 100);
    set("seed", 42);
    rebuild();
  }
  let phase = "idle";
  let importRevision = 0;
  const mic = recorder(
    decodeAudio,
    (data, rate) => load(soundAsset("Microphone recording", data, rate, "microphone")),
    (next, message) => {
      phase = next;
      $("cancel-recording").style.display = next === "recording" ? "" : "none";
      $("notice").textContent = message;
      $<HTMLFieldSetElement>("desk").disabled = next !== "idle";
      $("record").textContent =
        next === "idle"
          ? "● Record"
          : next === "recording"
            ? "■ Finish recording"
            : "Cancel";
    },
  );
  $("cancel-recording").onclick = () => mic.cancel();
  $("record").onclick = () => {
    stopAll();
    importRevision++;
    if (phase === "recording") mic.finish();
    else if (phase === "idle") void mic.start();
    else mic.cancel();
  };
  const file = $<HTMLInputElement>("factory-file");
  const signal = routeSignal();
  file.onchange = async () => {
    const input = file.files?.[0];
    file.value = "";
    if (!input) return;
    const id = ++importRevision;
    $("notice").textContent = "Decoding locally…";
    try {
      const { data, rate } = await importAudio(input);
      if (!signal.aborted && id === importRevision && phase === "idle") {
        load(soundAsset(input.name, data, rate, "file"));
        $("notice").textContent = "File ready. Try Original or tap a pad.";
      }
    } catch (error) {
      if (!signal.aborted && id === importRevision && phase === "idle")
        $("notice").textContent = error instanceof Error ? error.message : "Could not open this file.";
    }
  };
  const librarySelect = $<HTMLSelectElement>("factory-library");
  librarySelect.onchange = () => {
    if (!librarySelect.value) return;
    importRevision++;
    const sound = librarySound(Number(librarySelect.value));
    load(soundAsset(sound.name, sound.data, sound.rate, "library"));
    $("notice").textContent = sound.description;
  };
  $("patch-raw").onclick = () => makeInstrument(asset);
  $("patch-pad").onclick = () => makeInstrument(soundAsset(names[selected], kit[selected], rate,
    "experiment", asset, `Sample Pads: ${names[selected]}, ${voices[selected]}, pitch ${value("tune")} st, decay ${value("decay")}%, cutoff ${value("tone")}%, seed ${value("seed")}`), asset);
  $("inspect-source").onclick = () => handoff(asset, "Microscope");
  $("grain-source").onclick = () => handoff(asset, "Granular");
  $("send-loop").onclick = () => handoff(
    soundAsset("Loop Machine render", bar, rate, "experiment", asset,
      `Loop Machine: ${value("tempo")} BPM; rows ${rows.join("/")}; effects ${voices.join("/")}; pitch ${value("tune")} st, decay ${value("decay")}%, cutoff ${value("tone")}%, seed ${value("seed")}`),
    "Microscope", asset,
  );
  for (const id of ["delete", "bells", "chirp"])
    $(id).onclick = () => {
      importRevision++;
      mic.cancel("Demo ready. Tap Play!");
      if (id === "delete") {
        if (workspace()?.sound.originId === asset.originId) {
          forgetSound();
          $("shared-actions")?.remove();
        }
        librarySelect.value = "";
        load(banana());
      } else {
        const chirp = id === "chirp";
        load(soundAsset(chirp ? "Rising chirp" : "Six plucks", fixture(chirp), 48000, "synthesis"));
      }
    };
  function interrupt() {
    if (phase !== "idle") mic.cancel();
  }
  onRouteExit(interrupt);
  window.addEventListener("pagehide", interrupt, { signal });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) interrupt();
  }, { signal });
  const transfer = workspace();
  const previous = transfer && [transfer.sound, transfer.original].find(sound => sound.id === loop?.sourceId);
  load(transfer?.target === "Factory" ? transfer.sound : previous ?? asset);
  if (loop) {
    ({ rows, voices, selected } = loop);
    for (const [id, setting] of loop.controls) set(id, setting);
    rebuild();
  }
  onRouteExit(() => {
    loop = { sourceId: asset.id, rows, voices, selected, controls: ["tempo", "tune", "tone", "decay", "seed"].map(id => [id, value(id)]) };
  });
}
