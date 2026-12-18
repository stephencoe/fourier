import { arrangement, arrangements } from "./arrangements.js";
import { defaultDelay, defaultSaturation, type EffectSettings } from "./effects.js";
import { pitchName, scoreGrid, scorePhrase, upperBound } from "./music-score.js";
import { openNative } from "./native-patch-ui.js";
import type { NativePatch } from "./native-patch.js";
import { previewQueue } from "./preview-queue.js";
import { instruments, parseRackPattern } from "./rack-instruments.js";
import { openArrangement } from "./rack-ui.js";
import type { RackConfig } from "./rack-session.js";
import { room } from "./room.js";
import { scoreAuditionPatches, scoreEditor } from "./score-editor.js";
import { playScore, scoreRack, type ScoreSelection } from "./score-player.js";
import { scorePractice } from "./score-practice.js";
import { dryMetrics, matchedMonitor } from "./study-audition.js";
import { listeningCandidates, studies, studyArrangement, studyScores, type Study } from "./studies.js";
import { referenceNotes } from "./study-references.js";
import { $, context, routeSignal } from "./ui.js";

const checkpoints = ["Reference", "Score", "Timbre", "Performance", "Production", "Arrangement"] as const;
type Checkpoint = typeof checkpoints[number];
const sessions = new Map<Study, { score: ScoreSelection; patches: NativePatch[]; chosen: number }>();

function signalPath(patch: NativePatch) {
  switch (patch.instrument) {
    case "acid": {
      const p = patch.settings;
      return `${p.wave} → low-pass · ${p.cutoff} Hz · resonance ${p.resonance} dB · envelope ${p.depth} cents · decay ${Math.round(p.decay * 1000)} ms · glide ${Math.round(p.glide * 1000)} ms · drive ${p.drive}`;
    }
    case "synth": {
      const p = patch.settings;
      return `${p.oscillators[0].wave} + ${p.oscillators[1].wave} → ${p.filter.mode} ${p.filter.cutoff} Hz · attack ${Math.round(p.envelope.attack * 1000)} ms · decay ${Math.round(p.envelope.decay * 1000)} ms · release ${Math.round(p.envelope.release * 1000)} ms`;
    }
    case "physical": {
      const p = patch.settings;
      return `Hammer and ${p.strings.filter(Boolean).length} strings → body · hardness ${p.hardness} · brightness ${p.brightness} · decay ${p.decay} s · detune ${p.detune} cents`;
    }
    case "fm": {
      const p = patch.settings;
      return `${p.modulatorWave} modulator → ${p.carrierWave} carrier · ratio ${p.ratio} · index ${p.index} · modulation decay ${Math.round(p.modulation.decay * 1000)} ms · amplitude decay ${Math.round(p.amplitude.decay * 1000)} ms`;
    }
    default: return "Percussion";
  }
}

export function study(id: Study) {
  const item = studies[id];
  const initial = studyScores[id];
  const state = sessions.get(id) ?? { score: { document: structuredClone(initial), phrase: initial.phrases[0].id },
    patches: listeningCandidates(id), chosen: 0 };
  sessions.set(id, state);
  const title = item.title;
  const signal = routeSignal();
  const compare = previewQueue(signal, 0);
  const linked = location.hash.split("/")[1];
  let stage: Checkpoint = checkpoints.find(name => name.toLowerCase() === linked?.toLowerCase()) ?? "Timbre";
  let listening: ReturnType<typeof playScore> | undefined;
  let editor: ReturnType<typeof scoreEditor> | undefined;
  let guide: AbortController | undefined;
  let arrangementPlay: RackConfig | undefined;
  let request = 0;
  type DryLevel = Awaited<ReturnType<typeof dryMetrics>>;
  let levels: DryLevel[] | undefined;
  const patch = () => state.patches[state.chosen];
  const tell = (message: string) => { $("study-status").textContent = message; };

  $("content").innerHTML = `
    <h1>${title}</h1>
    <p>Original production study · human reference review pending</p>
    <nav class="row study-links" aria-label="Production studies">${Object.values(studies).map(s =>
      `<a href="#${s.route}">${s.title}</a>`).join("")}<a href="#Breathe">005 · Breathe</a></nav>
    <div class="row transport" role="group" aria-label="Study playback">
      <button id="study-stop">Stop</button><button id="edit">Edit lead patch</button>
      <span id="study-status" role="status"></span>
    </div>
    <nav class="row study-stages" aria-label="Reconstruction stages">${checkpoints.map(name =>
      `<button data-checkpoint="${name}" type="button">${name}</button>`).join("")}</nav>
    <section id="study-panel" aria-live="off"></section>
    <details><summary>Original study and connected tools</summary>
      <div class="row"><button id="original-study">Open original in Rack</button>
      ${id === "acid" ? '<a href="#AcidStudy">Acid spectrum study and WAV</a>' : ""}
      ${id === "canopy" ? '<a href="#Breaks">Slice the break</a><a href="#Bass">Shape the sub</a>' : ""}
      <a href="#Effects">Effects Workbench</a><a href="#MIDI${id === "dream" ? "/dream" : ""}">Import a local MIDI part</a>
      <a href="#Instruments">Saved patches</a></div>
    </details>`;
  const panel = $("study-panel");

  function stop() {
    request++;
    listening?.dispose();
    listening = undefined;
    arrangementPlay = undefined;
    if (stage === "Arrangement" && $("study-position")) {
      $("study-position").textContent = "Stopped";
      panel.querySelectorAll(".current").forEach(cell => cell.classList.remove("current"));
    }
    tell("");
  }
  function release() {
    stop();
    editor?.dispose();
    editor = undefined;
    guide?.abort();
    guide = undefined;
  }
  signal.addEventListener("abort", release, { once: true });
  for (const name of ["pagehide", "blur"]) window.addEventListener(name, stop, { signal });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); }, { signal });
  $("study-stop").onclick = () => { stop(); $("quiet")?.click(); };
  $("edit").onclick = () => {
    const index = state.chosen;
    openNative(patch(), next => { state.patches[index] = next; }, `${item.route}/Timbre`, "Apply to listening candidate");
  };
  $("original-study").onclick = () => openArrangement(arrangement(id));

  function audition(uniform = false, effect?: EffectSettings) {
    stop();
    $("quiet")?.click();
    const rack = scoreRack({ ...state.score, uniform }, patch());
    if (effect) Object.assign(rack.tracks[0], { insert: effect.kind, effect });
    listening = playScore(rack, () => {});
    tell(effect ? `Playing with ${effect.kind.toLowerCase()}` : uniform ? "Playing with uniform velocity" : "Playing phrase");
  }

  function showReference() {
    const notes = referenceNotes[id];
    panel.innerHTML = `<h2>Reference</h2>
      <p>${notes.passage}</p>
      <p><a href="${item.url}" rel="noopener" target="_blank">${item.reference} · licensed player</a></p>
      <dl>
        <dt>Documented</dt><dd>${notes.documented}${notes.evidence ?
          ` <a href="${notes.evidence.url}" rel="noopener" target="_blank">${notes.evidence.label}</a>` : ""}</dd>
        ${notes.ownerListening ? `<dt>Owner listening</dt><dd>${notes.ownerListening}</dd>` : ""}
        <dt>Listening hypothesis</dt><dd>${notes.hypothesis}</dd>
        <dt>Original study</dt><dd>${notes.difference}</dd>
        <dt>Unverified</dt><dd>${notes.uncertainty}</dd>
      </dl>
      <p>${notes.cue}</p>`;
  }

  function showScore() {
    panel.innerHTML = '<h2>Score</h2><p>Use the original practice phrase or open your own local MIDI or score.</p><div id="study-editor"></div>';
    editor = scoreEditor($("study-editor"), {
      score: state.score.document, phrase: state.score.phrase,
      instruments: [...scoreAuditionPatches(), ...state.patches],
      change(selection) { state.score = selection; levels = undefined; },
      apply(selection, instrument, effect) {
        const rack = scoreRack(selection, instrument);
        if (effect) Object.assign(rack.tracks[0], { insert: effect.kind, effect });
        openArrangement(rack);
      },
      applyLabel: "Open phrase in Rack",
    });
  }

  function showTimbre() {
    panel.innerHTML = `<h2>Timbre</h2>
      <p>Compare the candidates with the same phrase and written note lengths. Level matching uses the first six seconds of dry audio.</p>
      <div class="row" id="study-candidates"></div>
      <details><summary>Synthesis parameters</summary><p id="study-path"></p></details>`;
    const buttons = state.patches.map((item, i) => {
      const button = document.createElement("button");
      button.textContent = `${String.fromCharCode(65 + i)} · ${item.name}`;
      button.setAttribute("aria-pressed", String(state.chosen === i));
      button.onclick = () => {
        stop();
        void context().resume().catch(() => {});
        state.chosen = i;
        buttons.forEach((b, index) => b.setAttribute("aria-pressed", String(index === i)));
        $("study-path").textContent = signalPath(patch());
        const ticket = request;
        const selected = state.score;
        function play(values: DryLevel[]) {
          const rack = scoreRack(selected, patch());
          listening = playScore(rack, () => {}, { monitor: matchedMonitor(values, i) });
          tell(`Playing ${String.fromCharCode(65 + i)} · dry`);
        }
        if (levels) { play(levels); return; }
        tell("Matching candidate levels…");
        compare(async current => {
          try {
            const values: DryLevel[] = [];
            for (const voice of state.patches) {
              if (ticket !== request || !current()) return;
              values.push(await dryMetrics(selected, voice));
            }
            if (ticket !== request || !current()) return;
            levels = values;
            play(values);
          } catch (error) { if (ticket === request && current()) tell((error as Error).message); }
        });
      };
      return button;
    });
    $("study-candidates").append(...buttons);
    $("study-path").textContent = signalPath(patch());
  }

  function showPerformance() {
    panel.innerHTML = `<h2>Performance</h2>
      <p>Compare the written velocity, sustain and articulation with equal-velocity playback on the selected candidate.</p>
      <div class="row"><button id="study-uniform">Hear uniform phrase</button><button id="study-expressive">Hear written expression</button></div>
      <div id="study-guided"></div>`;
    guide = new AbortController();
    scorePractice($("study-guided"), state.score, patch(), guide.signal);
    for (const id of ["hear", "perform"]) {
      const button = $(id);
      if (button) button.addEventListener("click", stop, { capture: true, signal: guide.signal });
    }
    $("study-uniform").onclick = () => audition(true);
    $("study-expressive").onclick = () => audition();
  }

  function showProduction() {
    const effects = id === "acid" ? [defaultSaturation, defaultDelay] : [room, defaultDelay];
    panel.innerHTML = `<h2>Production</h2>
      <div class="row"><label>One insert <select id="study-effects">${effects.map(effect => `<option>${effect.kind}</option>`).join("")}</select></label>
      <button id="study-dry">Hear dry</button><button id="study-wet">Hear with insert</button></div>
      <p id="study-effect-info"></p><a href="#Effects">Inspect processing in Effects Workbench</a>`;
    const control = $<HTMLSelectElement>("study-effects");
    const chosen = () => effects[control.selectedIndex];
    function effectInfo() {
      const effect = chosen();
      $("study-effect-info").textContent = effect.kind === "Reverb" ?
        `Room · ${effect.decay} s decay · ${Math.round(effect.mix * 100)}% wet` : effect.kind === "Delay" ?
        `Delay · ${effect.steps} sixteenths · ${Math.round(effect.feedback * 100)}% feedback` : `Saturation · drive ${effect.drive}`;
    }
    control.onchange = () => { stop(); effectInfo(); };
    $("study-dry").onclick = () => audition();
    $("study-wet").onclick = () => audition(false, chosen());
    effectInfo();
  }

  function showArrangement() {
    let legacy: RackConfig;
    let backingPatch = patch();
    let fallback = false;
    try { legacy = studyArrangement(id, state.score, backingPatch); }
    catch (error) {
      if (!(error instanceof RangeError)) throw error;
      backingPatch = state.patches[0];
      legacy = studyArrangement(id, state.score, backingPatch);
      fallback = true;
    }
    const selected = legacy.tracks[item.lead].score!;
    panel.innerHTML = `<h2>Arrangement</h2>
      <p id="study-backing-note" ${fallback ? "" : "hidden"}></p>
      <div class="row"><label>Build-up <select id="layers">${[...arrangements[id].stages, "Effects"].map((name, i) =>
        `<option value="${i + 1}">${name}</option>`).join("")}</select></label>
      <button id="mix">Play layers</button><button id="send">Open in Rack</button></div>
      <p id="study-position">Stopped</p>
      <div class="study-timeline"><table id="study-timeline"></table></div>`;
    if (fallback) $("study-backing-note").textContent =
      `${backingPatch.name} plays this arrangement. The backing already uses all Rack lanes for ${patch().name}.`;
    const clock = legacy.scoreClock!;
    const marks = scoreGrid(clock, clock.to);
    const bars = marks.filter(mark => mark.beat === 1).slice(0, 16);
    const table = $<HTMLTableElement>("study-timeline");
    table.innerHTML = "<thead><tr><th>Layer</th><th>Mute</th><th>Solo</th>" +
      bars.map(bar => `<th scope="col">Bar ${bar.bar}</th>`).join("") + "</tr></thead>";
    const body = table.createTBody();
    const part = scorePhrase(selected.document, selected.phrase);
    const rows = legacy.tracks.map((track, i) => {
      const row = body.insertRow();
      const name = i === item.lead ? backingPatch.name : track.native?.name ?? track.patch?.name ?? instruments[track.type].name;
      const heading = document.createElement("th");
      heading.scope = "row";
      heading.textContent = name;
      row.append(heading);
      const controls = ["Mute", "Solo"].map(label => {
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.setAttribute("aria-label", `${label} ${name}`);
        row.insertCell().append(checkbox);
        return checkbox;
      });
      const grid = i === item.lead ? [] : parseRackPattern(track.type, track.pattern);
      bars.forEach((bar, index) => {
        const end = bars[index + 1]?.tick ?? (marks.find(m => m.bar > bar.bar)?.tick ?? clock.to);
        const attacks = i === item.lead ? part.notes.filter(note => note.tick >= bar.tick && note.tick < end).map(n => pitchName(n.pitch)) :
          Array.from({ length: Math.ceil((end - bar.tick) * 4 / clock.ppq) }, (_, n) =>
            grid[(Math.ceil(bar.tick * 4 / clock.ppq) + n) % grid.length]).filter(e => e?.note !== null).map(() => "●");
        const cell = row.insertCell();
        cell.textContent = attacks.slice(0, 16).join(" ") || "·";
        cell.title = `${attacks.length} attacks`;
      });
      return { row, controls };
    });
    const layers = $<HTMLSelectElement>("layers");
    layers.selectedIndex = 0;
    function update() {
      legacy.stage = +layers.value;
      legacy.tracks.forEach((track, i) => {
        track.mute = rows[i].controls[0].checked;
        track.solo = rows[i].controls[1].checked;
        rows[i].row.classList.toggle("inactive", track.mute || track.layer > legacy.stage);
      });
      if (arrangementPlay) listening?.sync();
    }
    layers.onchange = update;
    rows.forEach(({ controls }) => controls.forEach(control => { control.onchange = update; }));
    $("mix").onclick = () => {
      stop();
      arrangementPlay = legacy;
      let previous = -1;
      listening = playScore(legacy, tick => {
        const mark = marks[upperBound(marks, tick, item => item.tick) - 1];
        if (!mark) return;
        $("study-position").textContent = `Bar ${mark.bar} · Beat ${mark.beat}`;
        if (mark.bar === previous) return;
        for (const row of table.rows) {
          if (previous > 0) row.cells[previous + 2]?.classList.remove("current");
          row.cells[mark.bar + 2]?.classList.add("current");
        }
        previous = mark.bar;
      });
    };
    $("send").onclick = () => openArrangement(legacy);
    update();
  }

  function show(next: Checkpoint) {
    release();
    stage = next;
    for (const button of $("content").querySelectorAll<HTMLButtonElement>("[data-checkpoint]"))
      button.setAttribute("aria-pressed", String(button.dataset.checkpoint === stage));
    switch (stage) {
      case "Reference": showReference(); break;
      case "Score": showScore(); break;
      case "Timbre": showTimbre(); break;
      case "Performance": showPerformance(); break;
      case "Production": showProduction(); break;
      case "Arrangement": showArrangement();
    }
  }
  for (const button of $("content").querySelectorAll<HTMLButtonElement>("[data-checkpoint]"))
    button.onclick = () => show(button.dataset.checkpoint as Checkpoint);
  show(stage);
}
