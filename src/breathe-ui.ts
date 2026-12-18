import { breatheCandidates, breatheRack, breatheRate, breatheReference, breatheScore, matchBreathe, renderBreathe } from "./breathe.js";
import { pitchName, scorePhrase } from "./music-score.js";
import { openNative } from "./native-patch-ui.js";
import { previewQueue } from "./preview-queue.js";
import { openArrangement } from "./rack-ui.js";
import { riffEffectsPath, riffPaths } from "./riff.js";
import { playScore } from "./score-player.js";
import { scorePractice } from "./score-practice.js";
import { bindStudyStages, studyLayout, type Checkpoint } from "./study-layout.js";
import { $, context, player, routeSignal } from "./ui.js";
import { handoff, soundAsset } from "./workspace.js";

let candidates: ReturnType<typeof breatheCandidates> | undefined;
let selected = 0;
let processed = false;

export function breatheStudy() {
  const voices = candidates ??= breatheCandidates();
  const signal = routeSignal();
  const queue = previewQueue(signal, 0);
  let revision = 0;
  let takes: ReturnType<typeof matchBreathe> | undefined;

  let stage: Checkpoint = "Timbre";
  let guide: AbortController | undefined;
  let live: ReturnType<typeof playScore> | undefined;
  const panel = studyLayout("005 · Breathe", '<a href="#Instruments">Saved patches</a>');
  const status = $("study-status");
  const audio = player(() => new Float32Array(0), () => breatheRate, false, {
    controls: false, level: 1, statusElement: status,
  });
  const letters = "ABC";
  const patch = () => voices[selected];

  function stop() {
    revision++;
    audio.stop();
    live?.dispose();
    live = undefined;
    status.textContent = "";
  }

  function play(wet: boolean) {
    stop();
    processed = wet;
    void context().resume().catch(() => {});
    prepare((take, label) => {
      audio.play(take.data);
      if (status.textContent === "Playing") status.textContent = `Playing ${label}`;
    });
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

  $("study-stop").onclick = () => { stop(); $("quiet")?.click(); };
  $("edit").onclick = () => {
    const index = selected;
    const draft = structuredClone(patch());
    draft.settings.processed = processed;
    openNative(draft, next => {
      if (next.instrument !== "riff") return;
      voices[index] = next;
      processed = next.settings.processed;
    }, `Breathe/${stage}`, "Apply to listening candidate");
  };

  function inspect() {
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
  }

  function showReference() {
    panel.innerHTML = `<h2>Reference</h2>
      <p>Follow the guitar-like riff from the opening into the first full groove of the 5:36 album version.</p>
      <p><a href="${breatheReference}" target="_blank" rel="noopener">The Prodigy · Breathe · licensed player</a></p>
      <dl>
        <dt>Documented</dt><dd>Spotify identifies the recording on <i>The Fat of the Land</i> and its runtime.</dd>
        <dt>Listening hypothesis</dt><dd>A directly excited string, a transposed one-shot or inharmonic FM could account for the relationship between scrape and pitched rasp.</dd>
        <dt>Original study</dt><dd>One original test phrase isolates pick strength, hold time and register across three sources.</dd>
        <dt>Unverified</dt><dd>The riff source, exact edits and recording chain remain open.</dd>
      </dl>
      <ol>
        <li>Compare the opening scrape and pitched decay with the dry candidates.</li>
        <li>As the groove fills in, compare the edge between drum hits with the processed takes.</li>
        <li>On repetitions, listen for pitch movement, pick strength and abrupt damping. Record observations in <a href="https://github.com/stephencoe/fourier/issues/83">#83</a>.</li>
      </ol>`;
  }

  const part = scorePhrase(breatheScore.document, breatheScore.phrase);
  function showScore() {
    const { ppq } = breatheScore.document;
    panel.innerHTML = `<h2>Score</h2>
      <p>One bar at 120 BPM. The first three notes compare two pick strengths and a longer hold. The last two change register.</p>
      <div class="study-timeline"><table>
        <caption>Neutral test phrase shared by all candidates</caption>
        <thead><tr><th scope="col">Note</th><th scope="col">Beat</th><th scope="col">Length (beats)</th><th scope="col">Velocity</th></tr></thead>
        <tbody>${part.notes.map(note => `<tr><th scope="row">${pitchName(note.pitch)}</th><td>${1 + note.tick / ppq}</td>
          <td>${Number((note.duration / ppq).toFixed(3))}</td><td>${note.velocity}</td></tr>`).join("")}</tbody>
      </table></div>`;
  }

  function showTimbre() {
    processed = false;
    panel.innerHTML = `<h2>Timbre</h2>
      <p>Compare the three dry sources on the same phrase. All six dry and processed takes share a quiet RMS target.</p>
      <div class="row" id="study-candidates" role="group" aria-label="Play candidate"></div>
      <details><summary>Synthesis parameters</summary><p id="study-path"></p></details>
      <button id="breathe-micro">Inspect in Microscope</button>`;
    const buttons = voices.map((voice, index) => {
      const button = document.createElement("button");
      button.textContent = `${letters[index]} · ${voice.name}`;
      button.onclick = () => { selected = index; update(); play(false); };
      return button;
    });
    function update() {
      buttons.forEach((button, index) => button.setAttribute("aria-pressed", String(selected === index)));
      $("study-path").textContent = riffPaths[patch().settings.source];
    }
    $("study-candidates").append(...buttons);
    $("breathe-micro").onclick = inspect;
    update();
  }

  function showPerformance() {
    panel.innerHTML = `<h2>Performance</h2>
      <p>Compare the written pick strengths with equal velocity on the selected candidate, then practise the phrase.</p>
      <div class="row"><button id="study-uniform">Hear uniform phrase</button><button id="study-expressive">Hear written expression</button></div>
      <div id="study-guided"></div>`;
    guide = new AbortController();
    const config = breatheRack(patch(), processed);
    scorePractice($("study-guided"), breatheScore, config.tracks[0].native!, guide.signal);
    for (const id of ["hear", "perform"]) $(id).addEventListener("click", stop, { capture: true, signal: guide.signal });
    $("study-uniform").onclick = () => {
      $("quiet").click();
      stop();
      config.tracks[0].score = { ...breatheScore, uniform: true };
      live = playScore(config, () => {}, { loop: false, onEnd: stop });
      status.textContent = "Playing with uniform velocity";
    };
    $("study-expressive").onclick = () => { $("quiet").click(); play(processed); };
  }

  function showProduction() {
    panel.innerHTML = `<h2>Production</h2>
      <p>Compare dry and processed playback at matched levels.</p>
      <div class="row"><label for="breathe-candidate">Candidate</label><select id="breathe-candidate"></select>
        <button id="study-dry">Hear dry</button><button id="study-wet">Hear processed</button></div>
      <p>${riffEffectsPath}</p>
      <button id="breathe-micro">Inspect in Microscope</button>`;
    const choice = $<HTMLSelectElement>("breathe-candidate");
    voices.forEach((voice, index) => choice.add(new Option(`${letters[index]} · ${voice.name}`, String(index))));
    choice.value = String(selected);
    choice.onchange = () => { stop(); selected = Number(choice.value); };
    $("study-dry").onclick = () => play(false);
    $("study-wet").onclick = () => play(true);
    $("breathe-micro").onclick = inspect;
  }

  function showArrangement() {
    panel.innerHTML = `<h2>Arrangement</h2>
      <p>Take the selected sound and its original phrase into one Rack lane.</p>
      <div class="row"><button id="mix">Play phrase</button><button id="send">Open in Rack</button></div>
      <div class="study-timeline"><table>
        <thead><tr><th scope="col">Layer</th><th scope="col">Bar 1</th></tr></thead>
        <tbody><tr><th scope="row" id="breathe-lane"></th><td>${part.notes.map(note => pitchName(note.pitch)).join(" ")}</td></tr></tbody>
      </table></div>`;
    $("breathe-lane").textContent = patch().name;
    $("mix").onclick = () => play(processed);
    $("send").onclick = () => openArrangement(breatheRack(patch(), processed));
  }

  const panels = {
    Reference: showReference, Score: showScore, Timbre: showTimbre,
    Performance: showPerformance, Production: showProduction, Arrangement: showArrangement,
  };
  function release() {
    stop();
    guide?.abort();
    guide = undefined;
  }
  signal.addEventListener("abort", release, { once: true });
  for (const name of ["pagehide", "blur"]) window.addEventListener(name, stop, { signal });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); }, { signal });
  bindStudyStages(next => {
    release();
    stage = next;
    panels[stage]();
  });
}
