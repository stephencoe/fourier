import {
  $,
  value,
  labels,
  slider,
  player,
  transport,
  decodeAudio,
  chart,
  plot,
} from "./ui.js";
import { fixture } from "./source.js";
import { wav } from "./grains.js";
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

export function factory() {
  const main = document.querySelector("main")!;
  main.className = "factory";
  main.innerHTML = `<small>EXPERIMENT / 004</small><h1>The Sound Factory</h1>
<p>Clap, squeak or say something silly. One sound makes four drums!</p>
<div class="row"><button id="record">● Record</button><button id="cancel-recording" style="display:none">Cancel recording</button><button id="delete">Delete & reset</button></div>
<p id="notice" role="status">Try the demo or record up to 6 seconds. Only on this device.</p>
<fieldset id="desk">
<div class="row"><button id="listen">Play original</button><button id="bells">Plucks</button><button id="chirp">Chirp</button></div>
<div class="deck">${transport}${slider("tempo", "Tempo · BPM", 60, 180, 112)}</div>
<div class="row"><button id="surprise">✦ Surprise me</button><button id="random">Shuffle beat</button><button id="save">↓ Song WAV</button></div>
<div id="pads">${drums.map((name, i) => `<button data-drum="${i}">${name}<span></span></button>`).join("")}</div>
<p>Tap a drum to hear it. Tap squares to change its beat.</p>
<div id="steps">${[0, 8].map((start) => `<section><small>STEPS ${start + 1} – ${start + 8}</small>${drums.map((name, r) => `<div class="lane" data-drum="${r}">${Array.from({ length: 8 }, (_, i) => `<button aria-label="${name} step ${i + start + 1}" data-step="${start + i}"></button>`).join("")}</div>`).join("")}</section>`).join("")}</div>
<h2 id="target"></h2><div id="effects">${effects.map((f) => `<button>${f}</button>`).join("")}</div>
<p>Hear the whole sound with an effect. Its drum changes too.</p>
<button id="original">↓ Original WAV</button>
<details id="learn"><summary>How does it work?</summary>
<p>Each drum starts near a loud peak in a different quarter of the sound. Boom and Pop keep low frequencies. Snap and Tick subtract the lows. The envelope quickly turns each hit down.</p>
${chart("raw", "ORIGINAL")}${chart("cooked", "SELECTED HIT")}
<div class="grid">${slider("tune", "Kit pitch · semitones", -12, 12, 0)}${slider("decay", "Decay · %", 30, 175, 100)}${slider("tone", "Filter cutoff · %", 20, 200, 100)}${slider("seed", "Remix seed", 1, 9999, 42)}</div>
<button id="repeat">Apply seed</button>
<p>At +12 semitones we read twice as fast, doubling pitch and halving duration. Robot flips the sign 110 times a second. Alien multiplies by a 171 Hz cosine. Echo adds one copy 160 ms later. Reverse reads samples backwards.</p>
<p>Four steps per beat means 15 / BPM seconds per step. The four rows add together. We scale peaks down before playing or saving at 12% gain. Song WAV contains four repeats.</p></details></fieldset>`;
  let rate = 48000,
    x: Float32Array = fixture(false),
    rows = initial.slice(),
    voices = drums.map(() => effects[0]),
    selected = 0;
  let kit: Float32Array[] = [],
    bar: Float32Array;
  const audio = player(
    () => bar,
    () => rate,
    true,
  );
  const pads = Array.from(
    document.querySelectorAll<HTMLButtonElement>("#pads button"),
  );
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
    pads.forEach((pad, r) => {
      pad.setAttribute("aria-pressed", String(selected === r));
      pad.querySelector("span")!.textContent = voices[r];
    });
    $("target").textContent = "Change " + drums[selected];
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
        audio.play(kit[r]);
      }),
  );
  fx.forEach(
    (btn, i) =>
      (btn.onclick = () => {
        audio.stop();
        voices[selected] = effects[i];
        rebuild();
        audio.play(transform(x, rate, effects[i]));
      }),
  );
  $("listen").onclick = () => audio.play(x);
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
    rows = result.rows;
    voices = result.voices;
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
    rows = remix(Math.floor(Math.random() * 2 ** 32)).rows;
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
  function load(data: Float32Array, hz: number) {
    audio.stop();
    x = data;
    rate = hz;
    rows = initial.slice();
    voices = drums.map(() => effects[0]);
    selected = 0;
    set("tempo", 112);
    set("tune", 0);
    set("tone", 100);
    set("decay", 100);
    set("seed", 42);
    rebuild();
  }
  let phase = "idle";
  const mic = recorder(
    decodeAudio,
    load,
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
    audio.stop();
    if (phase === "recording") mic.finish();
    else if (phase === "idle") void mic.start();
    else mic.cancel();
  };
  for (const id of ["delete", "bells", "chirp"])
    $(id).onclick = () => {
      mic.cancel("Demo ready. Tap Play!");
      load(fixture(id === "chirp"), 48000);
    };
  function interrupt() {
    if (phase !== "idle") mic.cancel();
  }
  window.addEventListener("pagehide", interrupt);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) interrupt();
  });
  rebuild();
}
