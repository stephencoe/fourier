import { breatheCandidates, breatheRack, breatheRate, breatheReference, matchBreathe, renderBreathe } from "./breathe.js";
import { openNative } from "./native-patch-ui.js";
import { previewQueue } from "./preview-queue.js";
import { openArrangement } from "./rack-ui.js";
import { riffEffectsPath, riffPaths } from "./riff.js";
import { studies } from "./studies.js";
import { $, context, player, routeSignal } from "./ui.js";
import { handoff, soundAsset } from "./workspace.js";

let candidates: ReturnType<typeof breatheCandidates> | undefined;
let selected = 0;
let processed = true;

export function breatheStudy() {
  const voices = candidates ??= breatheCandidates();
  const signal = routeSignal();
  const queue = previewQueue(signal, 0);
  let revision = 0;
  let takes: ReturnType<typeof matchBreathe> | undefined;

  $("content").innerHTML = `
    <h1>005 · Breathe</h1>
    <p>Compare the pick attack, metallic ring and note cutoff on the same original phrase.</p>
    <h2>Audition</h2>
    <div class="row" role="group" aria-label="Processing">
      <button id="breathe-dry">Dry</button><button id="breathe-wet">Processed</button>
    </div>
    <div class="row" id="breathe-candidates" role="group" aria-label="Play candidate"></div>
    <div class="row"><button id="breathe-stop">Stop</button><span id="breathe-status" role="status"></span></div>
    <p>One phrase at 120 BPM. The first three notes compare two pick strengths and a longer hold. The last two change register. All six takes share a quiet RMS target.</p>
    <details><summary>Signal chain</summary>
      <p id="breathe-source"></p><p id="breathe-effects"></p>
      <p>Score velocity and key-up shape each note. Monitor gain is applied after rendering.</p>
    </details>
    <div class="row">
      <button id="edit">Play and edit patch</button><button id="breathe-rack">Open phrase in Rack</button>
      <button id="breathe-micro">Inspect in Microscope</button>
    </div>
    <details><summary>Reference listening checkpoints</summary>
      <p>Use the 5:36 album version from <i>The Fat of the Land</i>.
        <a href="${breatheReference}" target="_blank" rel="noopener">The Prodigy · Breathe</a></p>
      <ol>
        <li>Near the opening, listen for a short scraping attack followed by a pitched, raspy body. Compare the attack and decay dry.</li>
        <li>As the groove fills in, focus on the edge that remains audible between drum hits. Compare processed takes at matched level.</li>
        <li>On repetitions, listen for changes in pitch, pick strength and abrupt damping. Check whether each candidate changes character with velocity and across registers.</li>
      </ol>
      <p>Spotify documents the version and runtime. The exact riff source and recording chain remain unverified. A directly excited string, a transposed one-shot and inharmonic FM are three production hypotheses. Human fidelity review is tracked in <a href="https://github.com/stephencoe/fourier/issues/83">#83</a>.</p>
    </details>
    <nav class="row study-links" aria-label="Production studies">${Object.values(studies).map(s =>
      `<a href="#${s.route}">${s.title}</a>`).join("")}</nav>`;

  const status = $("breathe-status");
  const audio = player(() => new Float32Array(0), () => breatheRate, false, {
    controls: false, level: 1, statusElement: status,
  });
  const letters = "ABC";
  const buttons = voices.map((voice, index) => {
    const button = document.createElement("button");
    button.textContent = `${letters[index]} · ${voice.name}`;
    button.onclick = () => {
      stop();
      selected = index;
      update();
      // Unlock during the gesture before waiting on any offline render.
      void context().resume().catch(() => {});
      prepare((take, label) => {
        audio.play(take.data);
        if (status.textContent === "Playing") status.textContent = `Playing ${label}`;
      });
    };
    return button;
  });
  $("breathe-candidates").append(...buttons);

  function stop() {
    revision++;
    audio.stop();
    status.textContent = "Stopped";
  }
  function update() {
    $("breathe-dry").setAttribute("aria-pressed", String(!processed));
    $("breathe-wet").setAttribute("aria-pressed", String(processed));
    buttons.forEach((button, index) => button.setAttribute("aria-pressed", String(selected === index)));
    $("breathe-source").textContent = riffPaths[voices[selected].settings.source];
    $("breathe-effects").textContent = processed ? riffEffectsPath : "Processing bypassed.";
  }
  function prepare(use: (take: NonNullable<typeof takes>[number], label: string, index: number) => void) {
    const index = selected * 2 + Number(processed);
    const label = `${letters[selected]} · ${processed ? "processed" : "dry"}`;
    if (takes) { use(takes[index], label, index); return; }
    const ticket = revision;
    status.textContent = "Rendering level-matched takes…";
    queue(async current => {
      try {
        const rendered: Awaited<ReturnType<typeof renderBreathe>>[] = [];
        for (const voice of voices) {
          for (const wet of [false, true]) {
            if (ticket !== revision || !current()) return;
            rendered.push(await renderBreathe(voice, wet));
          }
        }
        if (ticket !== revision || !current()) return;
        takes = matchBreathe(rendered);
        use(takes[index], label, index);
      } catch (error) {
        if (ticket === revision && current()) status.textContent = (error as Error).message;
      }
    });
  }

  $("breathe-dry").onclick = () => { stop(); processed = false; update(); };
  $("breathe-wet").onclick = () => { stop(); processed = true; update(); };
  $("breathe-stop").onclick = stop;
  $("edit").onclick = () => {
    const index = selected;
    const patch = structuredClone(voices[index]);
    patch.settings.processed = processed;
    openNative(patch, next => {
      if (next.instrument !== "riff") return;
      voices[index] = next;
      processed = next.settings.processed;
    }, "Breathe", "Apply to listening candidate");
  };
  $("breathe-rack").onclick = () => openArrangement(breatheRack(voices[selected], processed));
  $("breathe-micro").onclick = () => {
    stop();
    prepare((take, _label, index) => {
      const patch = voices[selected];
      const dry = takes![index - Number(processed)];
      const original = soundAsset(`${patch.name} · dry phrase`, dry.data, breatheRate, "synthesis",
        undefined, `${riffPaths[patch.settings.source]} · matched gain ${dry.gain.toFixed(3)}×`);
      const result = processed ? soundAsset(`${patch.name} · processed phrase`, take.data, breatheRate,
        "experiment", original, `${riffEffectsPath} · matched gain ${take.gain.toFixed(3)}×`) : original;
      handoff(result, "Microscope", original);
    });
  };
  window.addEventListener("pagehide", stop, { signal });
  window.addEventListener("blur", stop, { signal });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); }, { signal });
  update();
}
