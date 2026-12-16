import { onRouteExit } from "./ui.js";
import {
  $,
  labels,
  value,
  slider,
  chart,
  plot,
  player,
  transport,
} from "./ui.js";
import { spectrum } from "./dsp.js";
import {
  bar,
  rate,
  step,
  parts,
  sections,
  scale,
  frequency,
  score,
  render,
  synth,
  mix,
} from "./score.js";

export function anatomy() {
  const main = document.querySelector("main")!;
  main.className = "song";
  main.innerHTML = `<small>EXPERIMENT / 005 · 120 BPM · D DORIAN</small><h1>Anatomy of a song</h1>
<p><strong>After Hours</strong> · An original funk-pop loop. Listen for each new voice, then hear what disappears in the break.</p>
${transport}
<div id="position"></div><div id="matrix"></div>
<p>Pick a square to inspect that part and bar. Lit squares contain notes. M mutes a part. S plays it alone.</p>
<div class="row"><button id="seek">Play from bar</button><button id="reset">Reset song</button></div>
${slider("human", "Humanise · %", 0, 100, 0)}
<h2 id="part"></h2><p id="lesson"></p>
<div id="notes"></div>
<p>Pick a sixteenth note, then change it below. Edits affect this bar only.</p>
<div class="row"><select id="pitch" aria-label="Change selected note"></select><button id="hear">Hear note</button></div>
${slider("tail", "Sustain for this part · %", 0, 100, 100)}
<div class="grid">${chart("trace", "Wave")}${chart("bins", "Spectrum")}</div>
<details open><summary>From a beat to a sample</summary><p id="math"></p>At 120 BPM a beat lasts 0.5 seconds. Each square lasts 0.125 seconds, or 3,000 samples at 24 kHz. Humanise moves each onset by up to 12 ms and varies its strength by up to 15%. Lowering sustain multiplies each sound by a faster exponential decay. The plots follow the selected part during playback. Stop to inspect the selected step.</details>`;
  $("play").textContent = "Build the song";
  let notes = score(),
    r = 0,
    b = 0,
    k = 0,
    solo = -1;
  const muted = parts.map(() => false),
    tails = parts.map(() => 100);
  const make = (i: number) => render(i, notes[i], value("human"), tails[i]);
  const tracks = parts.map((_, i) => make(i));
  let song = mix(tracks, muted, solo);
  const audio = player(
    () => song,
    () => rate,
    true,
  );
  const pitch = $<HTMLSelectElement>("pitch");
  function button(id: string, text: string, title: string, click: () => void) {
    const el = document.createElement("button");
    el.textContent = text;
    el.ariaLabel = title;
    el.title = title;
    el.onclick = click;
    $(id).append(el);
    return el;
  }
  const controls = parts.map(([name], i) => {
    const mute = button("matrix", "M", "Mute " + name, () => {
      muted[i] = !muted[i];
      if (solo === i) solo = -1;
      update();
    });
    const isolate = button("matrix", "S", "Solo " + name, () => {
      solo = solo === i ? -1 : i;
      update();
    });
    const title = document.createElement("strong");
    title.textContent = name;
    $("matrix").append(title);
    const cells = sections.map((section, j) =>
      button("matrix", "", "Inspect " + name + " · " + section, () => {
        r = i;
        b = j;
        k = Math.max(0, notes[r][b].findIndex(Boolean));
        inspect();
      }),
    );
    return { mute, isolate, cells };
  });
  const steps = Array.from({ length: 16 }, (_, i) =>
    button("notes", "", "Step " + (i + 1), () => {
      k = i;
      inspect();
    }),
  );
  function charts(index: number, live: boolean) {
    const x = tracks[r].subarray(index, index + 2048);
    $("traceTitle").textContent =
      parts[r][0] + (live ? " · LIVE" : " · STEP " + (k + 1)) + " · 40 ms";
    $("binsTitle").textContent = "FFT · 0 – 12 kHz · 11.7 Hz/bin";
    plot("trace", x.subarray(0, 960));
    plot("bins", spectrum(x, 2048), true);
  }
  function inspect() {
    controls.forEach(({ mute, isolate, cells }, i) => {
      mute.ariaPressed = String(muted[i]);
      isolate.ariaPressed = String(solo === i);
      cells.forEach((cell, j) => {
        cell.classList.toggle("filled", notes[i][j].some(Boolean));
        cell.classList.toggle("quiet", solo >= 0 ? i !== solo : muted[i]);
        cell.ariaPressed = String(i === r && j === b);
        cell.textContent = i === r && j === b ? "◆" : "";
      });
    });
    $("part").textContent =
      parts[r][0] + " · " + sections[b] + " / bar " + (b + 1);
    $("lesson").textContent = parts[r][1];
    const options = ["Rest", ...(r < 3 ? ["Hit"] : scale)];
    pitch.replaceChildren(
      ...options.map((name, i) => new Option(name, String(i))),
    );
    const n = notes[r][b][k];
    pitch.value = String(n);
    steps.forEach((el, i) => {
      el.textContent = notes[r][b][i] ? options[notes[r][b][i]] : "–";
      el.ariaLabel =
        "Beat " +
        (1 + Math.floor(i / 4)) +
        " step " +
        (1 + (i % 4)) +
        " " +
        options[notes[r][b][i]];
      el.ariaPressed = String(i === k);
    });
    $<HTMLButtonElement>("hear").disabled = !n;
    $<HTMLInputElement>("tail").value = String(tails[r]);
    labels();
    $("math").textContent =
      "Beat " +
      (1 + Math.floor(k / 4)) +
      " · step " +
      (k + 1) +
      " · grid sample " +
      (b * bar + k * step) +
      ". " +
      (r >= 3 && n
        ? "Pitch reference " +
          frequency(r, n).toFixed(2) +
          " Hz. A sine at frequency f has sample sin(2πf × index / 24000)."
        : "");
    charts(b * bar + k * step, false);
  }
  function update() {
    song = mix(tracks, muted, solo);
    const phase = audio.phase();
    if (phase >= 0) audio.play(undefined, (phase * song.length) / rate);
    inspect();
  }
  let frame = 0,
    last = -1;
  onRouteExit(() => cancelAnimationFrame(frame));
  function tick() {
    const phase = audio.phase();
    if (phase < 0) {
      $("position").textContent = "8 bars · 16 seconds";
      last = -1;
      charts(b * bar + k * step, false);
      document
        .querySelectorAll(".song .current")
        .forEach((el) => el.classList.remove("current"));
      return;
    }
    const pos = Math.floor(phase * 128);
    if (pos !== last) {
      last = pos;
      const j = Math.floor(pos / 16);
      $("position").textContent =
        `Bar ${j + 1} / 8 · ${sections[j]} · Beat ${1 + Math.floor((pos % 16) / 4)}`;
      controls.forEach(({ cells }) =>
        cells.forEach((el, i) => el.classList.toggle("current", i === j)),
      );
      charts(pos * step, true);
    }
    frame = requestAnimationFrame(tick);
  }
  function start(offset: number) {
    cancelAnimationFrame(frame);
    audio.play(undefined, offset);
    last = -1;
    tick();
  }
  $("play").onclick = () => start(0);
  $("seek").onclick = () => start((b * bar) / rate);
  $("hear").onclick = () => audio.play(synth(r, notes[r][b][k], tails[r]));
  pitch.onchange = () => {
    notes[r][b][k] = Number(pitch.value);
    tracks[r] = make(r);
    update();
  };
  $("tail").oninput = labels;
  $("tail").onchange = () => {
    tails[r] = value("tail");
    tracks[r] = make(r);
    update();
  };
  $("human").oninput = labels;
  function rebuild() {
    tracks.forEach((_, i) => (tracks[i] = make(i)));
    update();
  }
  $("human").onchange = rebuild;
  $("reset").onclick = () => {
    audio.stop();
    notes = score();
    muted.fill(false);
    tails.fill(100);
    solo = -1;
    r = b = k = 0;
    $<HTMLInputElement>("human").value = "0";
    rebuild();
    tick();
  };
  inspect();
  tick();
}
