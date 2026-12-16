import { onRouteExit } from "./ui.js";
import { rate, scale } from "./score.js";
import {
  names,
  lessons,
  preset,
  roots,
  pattern,
  groove,
  rows,
  timing,
} from "./groove.js";
import { $, labels, player, slider, transport, value } from "./ui.js";

const controls = [
  ["bpm", "Tempo · BPM", 90, 190],
  ["swing", "Swing · %", 50, 67],
  ["human", "Humanise · %", 0, 100],
  ["density", "Density · %", 0, 100],
  ["electric", "Electronic tone · %", 0, 100],
  ["extension", "Seventh · %", 0, 100],
  ["drive", "Saturation · %", 0, 100],
] as const;
const sources = ["drums", "bass", "harmony"] as const;
export function genres() {
  const main = document.querySelector("main")!;
  main.className = "genres";
  let p = preset(0);
  main.innerHTML = `<small>EXPERIMENT / 006 · FOUR BARS</small><h1>The Genre Machine</h1>
<p>One hook, five grooves. Follow the same Dm · G · C · Am progression from the disco floor to Detroit.</p>
${transport}
<div class="row"><button id="tour">▶ Tour all five</button><button id="quiz">Guess the groove</button><button id="compare">What changed?</button></div>
<p id="answer" role="status">Choose a style while playing to keep your place in the bar.</p>
<div class="row" id="styles">${names.map((name) => "<button>" + name + "</button>").join("")}</div>
<div id="ab" hidden><div class="row"><button id="a">Play A</button><button id="b">Play B</button></div><div class="row" id="guesses"><button>Tempo</button><button>Swing</button><button>Snare</button></div></div><section id="studio">
<div id="readout"></div><div id="groove"></div>
<p>Each column is a sixteenth. Dots mark quiet ghost notes. The grid shows the rhythm shared by all four bars.</p>
<div class="row"><button id="cross">Crossbreed</button><button id="back">Reset style</button></div>
<div class="grid">${sources.map((key) => `<label>${key === "harmony" ? "Harmony & hook" : key === "bass" ? "Bass" : "Drums"} <select id="${key}">${names.map((name, i) => `<option value="${i}">${name}</option>`).join("")}</select></label>`).join("")}</div>
<div class="grid">${controls.map(([id, title, min, max]) => slider(id, title, min, max, p[id])).join("")}</div>
<details open><summary>What changed?</summary><p id="lesson"></p><p id="delay"></p>
Humanise adds up to 9 ms of timing variation and 15% of velocity variation. Density thins the offbeats or adds ghost hits. Electronic tone shifts the harmonic mix. Seventh fades in a fourth chord tone. Saturation rounds peaks with tanh.</details>
</section>`;
  let samples = groove(p);
  const audio = player(
    () => samples,
    () => rate,
    true,
  );
  const styles = Array.from(
    document.querySelectorAll<HTMLButtonElement>("#styles button"),
  );
  const columns = Array.from({ length: 16 }, () => [] as HTMLElement[]);
  const cells = rows.map((name) => {
    const title = document.createElement("span");
    title.textContent = name;
    $("groove").append(title);
    return columns.map((column) => {
      const cell = document.createElement("i");
      column.push(cell);
      $("groove").append(cell);
      return cell;
    });
  });
  let comparison = -1;
  let last = -1,
    frame = 0,
    mystery = -1;
  let tour: Float32Array[] = [],
    tourIndex = -1;
  function display() {
    for (const key of sources) $<HTMLSelectElement>(key).value = String(p[key]);
    for (const [id] of controls) $<HTMLInputElement>(id).value = String(p[id]);
    labels();
    styles.forEach(
      (button, i) =>
        (button.ariaPressed = String(sources.every((key) => p[key] === i))),
    );
    pattern(p).forEach((row, r) =>
      row.forEach((token, i) => {
        const el = cells[r][i];
        el.className = token === "." ? "" : token === "g" ? "ghost" : "hit";
        el.title =
          rows[r] +
          " · " +
          (i + 1) +
          " · " +
          (token === "." ? "Rest" : token === "g" ? "Ghost" : "Accent");
      }),
    );
    $("lesson").textContent = [
      ...new Set(sources.map((key) => lessons[p[key]])),
    ].join(" ");
    const unit = p.drums === 3 ? 2 : 1;
    $("delay").textContent =
      `Each beat lasts ${(60000 / p.bpm).toFixed(1)} ms. At ${p.swing}% swing, the second ${unit === 2 ? "eighth" : "sixteenth"} in each pair arrives ${((timing(unit, p) - (unit * 15) / p.bpm) * 1000).toFixed(1)} ms late. Compare 50% (straight) with 67% (roughly 2:1).`;
    last = -1;
  }
  onRouteExit(() => cancelAnimationFrame(frame));
  function tick() {
    const phase = audio.phase();
    if (phase < 0) {
      columns.flat().forEach((el) => el.classList.remove("cursor"));
      $("readout").textContent = names[p.drums] + " drums · " + p.bpm + " BPM";
      return;
    }
    let pos = phase;
    if (tour.length) {
      let sample = phase * samples.length,
        i = 0;
      while (i < tour.length - 1 && sample >= tour[i].length)
        sample -= tour[i++].length;
      pos = sample / tour[i].length;
      if (i !== tourIndex) {
        tourIndex = i;
        p = preset(i);
        display();
        $("answer").textContent =
          "Tour " + (i + 1) + " / 5 · " + names[i] + " — " + lessons[i];
      }
    }
    let k = 0;
    while (k < 63 && timing(k + 1, p) <= (pos * 960) / p.bpm) k++;
    if (k !== last) {
      last = k;
      columns.forEach((col, i) =>
        col.forEach((el) => el.classList.toggle("cursor", i === k % 16)),
      );
      const b = Math.floor(k / 16);
      $("readout").textContent =
        `${p.bpm} BPM · Bar ${b + 1} · Root ${scale[roots[b] - 1]} · Beat ${1 + Math.floor((k % 16) / 4)}`;
    }
    frame = requestAnimationFrame(tick);
  }
  function start(phase = 0) {
    cancelAnimationFrame(frame);
    last = -1;
    audio.play(undefined, (phase * samples.length) / rate);
    tick();
  }
  function change(message: string, force = false) {
    const touring = tour.length > 0;
    tour = [];
    tourIndex = -1;
    samples = groove(p);
    const phase = audio.phase();
    $("answer").textContent = message;
    display();
    if (force || phase >= 0) start(force || touring ? 0 : phase);
    else tick();
  }
  $("play").onclick = () => start();
  styles.forEach(
    (btn, i) =>
      (btn.onclick = () => {
        if (mystery >= 0) {
          const correct = mystery;
          mystery = -1;
          $("studio").hidden = false;
          $("answer").textContent =
            (correct === i
              ? "Correct! "
              : "That was " + names[correct] + ". ") + lessons[correct];
          display();
          return;
        }
        choose();
        p = preset(i);
        change(lessons[i]);
      }),
  );
  function choose() {
    comparison = -1;
    $("ab").hidden = true;
    mystery = -1;
    $("studio").hidden = false;
  }
  $("tour").onclick = () => {
    choose();
    tour = names.map((_, i) => groove(preset(i)));
    samples = new Float32Array(tour.reduce((sum, x) => sum + x.length, 0));
    let offset = 0;
    for (const x of tour) {
      for (let i = 0; i < 240; i++) {
        x[i] *= i / 240;
        x[x.length - 1 - i] *= i / 240;
      }
      samples.set(x, offset);
      offset += x.length;
    }
    tourIndex = -1;
    start();
  };
  $("quiz").onclick = () => {
    choose();
    mystery = Math.floor(Math.random() * names.length);
    p = preset(mystery);
    $("studio").hidden = true;
    change(
      "Which style? Estimate the BPM, locate the snare and listen for swing. Pick a style to reveal the grid.",
      true,
    );
    styles.forEach((btn) => (btn.ariaPressed = "false"));
  };
  function example(second: boolean) {
    p = preset(0);
    p.swing = 50;
    p.human = 0;
    if (second) {
      if (comparison === 0) p.bpm += 20;
      if (comparison === 1) p.swing = 66;
      if (comparison === 2) p.snareShift = 1;
    }
    change("Compare A and B. Which element changed in B?", true);
  }
  $("compare").onclick = () => {
    choose();
    comparison = Math.floor(Math.random() * 3);
    $("ab").hidden = false;
    $("studio").hidden = true;
    example(false);
  };
  $("a").onclick = () => example(false);
  $("b").onclick = () => example(true);
  document.querySelectorAll<HTMLButtonElement>("#guesses button").forEach(
    (btn, i) =>
      (btn.onclick = () => {
        const result = [
          "Tempo rose from 118 to 138 BPM. Each beat is shorter.",
          "Swing rose from 50% to 66%. Odd sixteenths arrive later.",
          "The snare moved one sixteenth later, from steps 5 and 13 to 6 and 14.",
        ][comparison];
        example(true);
        $("answer").textContent =
          (i === comparison ? "Correct! " : "Listen again. ") + result;
        choose();
      }),
  );
  $("cross").onclick = () => {
    const order = sources.map((_, i) => (p.drums + i + 1) % names.length);
    p = preset(order[0]);
    p.bass = order[1];
    p.harmony = order[2];
    change(
      "Hybrid · " +
        order.map((n, i) => names[n] + " " + sources[i]).join(" / "),
    );
  };
  $("back").onclick = () => {
    p = preset(p.drums);
    change(lessons[p.drums]);
  };
  for (const key of sources)
    $(key).onchange = () => {
      const i = Number($<HTMLSelectElement>(key).value);
      p[key] = i;
      if (key === "drums") {
        p.bpm = preset(i).bpm;
        p.swing = preset(i).swing;
      }
      change("Listen for the new " + key + ". " + lessons[i]);
    };
  for (const [id, title] of controls) {
    $(id).oninput = labels;
    $(id).onchange = () => {
      p[id] = value(id);
      change(title + " · " + p[id]);
    };
  }
  display();
  tick();
}
