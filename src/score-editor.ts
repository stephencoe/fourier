import { renderScoreCandidate } from "./score-render.js";
import { handoff } from "./workspace.js";
import { midiLimit, readMidi, scoreFromMidi, writeMidi } from "./midi.js";
import { emptyScore, pitchName, readScore, scoreGrid, scoreLimit, scorePhrase, type MusicScore, type ScoreNote } from "./music-score.js";
import type { NativePatch } from "./native-patch.js";
import { downloadJSON, savedSamplers } from "./patch-library.js";
import { defaultDelay, type EffectSettings } from "./effects.js";
import { room } from "./room.js";
import { physicalPresets } from "./physical.js";
import { fmPresets } from "./fm.js";
import { startingPatch } from "./synth.js";
import { localScores, saveLocalScore } from "./score-library.js";
import { playScore, scoreRack, type ScoreSelection } from "./score-player.js";
import { scorePractice } from "./score-practice.js";
import { routeSignal } from "./ui.js";

export function scoreAuditionPatches(): NativePatch[] {
  const clean = startingPatch();
  clean.oscillators[0].wave = "sine";
  clean.oscillators[1].level = 0;
  clean.filter.bypass = true;
  clean.volume = .65;
  Object.assign(clean.envelope, { attack: .008, decay: .12, sustain: .7, release: .08 });
  const patch = <T extends "synth" | "physical" | "fm">(instrument: T, name: string) =>
    ({ version: 2 as const, id: crypto.randomUUID(), instrument, name });
  return [
    { ...patch("synth", "Neutral sine"), settings: clean },
    { ...patch("physical", "Felt piano · physical"), settings: structuredClone(physicalPresets[7].settings) },
    { ...patch("fm", "Glass keys · FM"), settings: structuredClone(fmPresets[3].settings) },
  ];
}

interface ScoreEditorOptions {
  score?: MusicScore;
  phrase?: string;
  instruments?: NativePatch[];
  preferred?: number;
  apply?: (selection: ScoreSelection, patch: NativePatch, effect?: EffectSettings) => void;
  applyLabel?: string;
  change?: (selection: ScoreSelection) => void;
}

export function scoreEditor(root: HTMLElement, options: ScoreEditorOptions = {}) {
  let score = readScore(options.score ?? emptyScore());
  let phraseId = options.phrase ?? score.phrases[0].id;
  let selected = -1;
  let noteMode: "add" | "move" | undefined;
  let start = 0, end = scorePhrase(score, phraseId).length;
  let player: ReturnType<typeof playScore> | undefined;
  let guide: AbortController | undefined;
  let fileRevision = 0;
  let saved: MusicScore[] = [];
  const undo: MusicScore[] = [], redo: MusicScore[] = [];
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, routeSignal()]);
  const patches = [...(options.instruments ?? scoreAuditionPatches())];
  const rowHeight = 28, pitchHeight = 25;
  let topPitch = 77;
  const get = <T extends HTMLElement = HTMLElement>(key: string) => root.querySelector<T>(`[data-score="${key}"]`)!;
  const input = (key: string) => get<HTMLInputElement>(key);
  const select = (key: string) => get<HTMLSelectElement>(key);
  const phrase = () => scorePhrase(score, phraseId);
  const selection = (): ScoreSelection => ({ document: score, phrase: phraseId });
  const patch = () => patches[select("instrument").selectedIndex];
  const effect = () => select("effect").value === "room" ? room : select("effect").value === "delay" ? defaultDelay : undefined;
  const say = (message: string) => { get("message").textContent = message; };
  const display = (ticks: number) => String(+((ticks / score.ppq).toFixed(6)));
  root.classList.add("score-editor");
  root.innerHTML = `
    <div class="row score-actions">
      <button data-score="play">Play phrase</button><button data-score="stop">Stop</button>
      <label>Instrument <select data-score="instrument"></select></label>
      <label>Speed <select data-score="speed"><option value=".5">50%</option><option value=".75">75%</option><option value="1" selected>100%</option><option value="1.25">125%</option></select></label>
    </div>
    <div class="row score-actions">
      <label>Phrase <select data-score="phrase"></select></label>
      <button data-score="add">Add note</button><button data-score="move">Move note</button>
      <button data-score="undo">Undo</button><button data-score="redo">Redo</button>
    </div>
    <div class="row score-actions">
      <button data-score="lower" aria-label="Show lower octave">Octave −</button>
      <button data-score="higher" aria-label="Show higher octave">Octave +</button>
      <span data-score="range"></span>
    </div>
    <div class="score-scroll" data-score="scroll" tabindex="0" role="region" aria-label="Piano roll, scroll for more beats or pitches">
      <div class="score-paper" data-score="paper"></div>
    </div>
    <p data-score="message" role="status" aria-live="polite"></p>
    <details data-score="note-details">
      <summary data-score="note-label">Selected note</summary>
      <div class="row score-actions">
        <label>Event <select data-score="note-index"></select></label>
        <label>Pitch <select data-score="pitch"></select></label>
        <label>Octave <input data-score="octave" type="number" min="-1" max="9" step="1"></label>
        <label>Onset (quarters) <input data-score="onset" type="number" min="0" step="any"></label>
        <label>Length (quarters) <input data-score="duration" type="number" min="0" step="any"></label>
        <label>Velocity <input data-score="velocity" type="number" min="1" max="127"></label>
        <label>Articulation <select data-score="articulation"><option value="">Normal</option><option value="staccato">Staccato</option><option value="legato">Legato</option></select></label>
        <label><input data-score="accent" type="checkbox"> Accent</label>
        <label><input data-score="glide" type="checkbox"> Glide to next note</label>
        <button data-score="apply-note">Apply note</button><button data-score="delete">Delete note</button>
      </div>
    </details>
    <details data-score="timing-details">
      <summary>Loop, grid and timing</summary>
      <p data-score="timing"></p>
      <div class="row score-actions">
        <label>Loop from (quarters) <input data-score="from" type="number" min="0" step="any"></label>
        <label>Loop to (quarters) <input data-score="to" type="number" min="0" step="any"></label>
        <button data-score="apply-loop">Set loop</button><button data-score="whole">Whole phrase</button>
        <label>Snap <select data-score="snap"><option value="0">Off</option><option value="2">Eighth</option><option value="4" selected>Sixteenth</option><option value="3">Triplet</option></select></label>
        <button data-score="quantise">Quantise onsets</button>
      </div>
    </details>
    <details>
      <summary>Pedal, expression and effects</summary>
      <p data-score="pedal-summary"></p>
      <p data-score="expression-summary"></p>
      <div class="row score-actions">
        <label>At (quarters) <input data-score="control-time" type="number" min="0" value="0" step="any"></label>
        <label>Control <select data-score="control"><option value="down">Pedal down</option><option value="up">Pedal up</option><option value="value">Expression</option></select></label>
        <label>Expression <input data-score="expression" type="number" min="0" max="127" value="127"></label>
        <button data-score="set-control">Set event</button><button data-score="remove-control">Remove event</button>
        <label>Audition effect <select data-score="effect"><option value="">Dry</option><option value="room">Room</option><option value="delay">Delay</option></select></label>
      </div>
    </details>
    <details>
      <summary>Save and exchange scores</summary>
      <div class="row score-actions">
        <label>Score title <input data-score="title" maxlength="100"></label>
        <label>Phrase name <input data-score="name" maxlength="100"></label>
        <button data-score="save">Save locally</button>
        <label>Saved score <select data-score="saved"></select></label><button data-score="recall">Recall</button>
        <button data-score="new-phrase">Add phrase</button><button data-score="blank">New score</button>
      </div>
      <div class="row score-actions">
        <label>Open score or MIDI <input data-score="file" type="file" accept=".json,.mid,.midi,audio/midi,application/json"></label>
        <button data-score="json">Download score JSON</button><button data-score="midi">Download MIDI</button>
      </div>
      <p>MIDI carries notes, timing, velocity, pedal and expression. It leaves out Fourier articulation flags and names.</p>
    </details>
    <div class="row score-actions">
      <button data-score="practice">Guided performance</button>
      <button data-score="compare">Render phrase for comparison</button>
      ${options.apply ? '<button data-score="rack"></button>' : ''}
    </div>
    <div data-score="guide" hidden></div>`;
  select("instrument").replaceChildren(...patches.map(item => new Option(item.name)));
  select("instrument").selectedIndex = options.preferred ?? 0;
  void savedSamplers().then(saved => {
    if (signal.aborted) return;
    for (const sampler of saved) {
      if (patches.some(item => item.id === sampler.id)) continue;
      patches.push(sampler);
      select("instrument").add(new Option(sampler.name));
    }
  }).catch(() => { /* The built-in audition patches remain available. */ });
  select("pitch").replaceChildren(...Array.from({ length: 12 }, (_, i) => new Option(pitchName(i + 60).slice(0, -1), String(i))));
  const initialPitch = phrase().notes[0]?.pitch;
  if (initialPitch !== undefined) topPitch = Math.max(24, Math.min(127, initialPitch + 8));

  function closeGuide() {
    guide?.abort();
    guide = undefined;
    get("guide").replaceChildren();
    get("guide").hidden = true;
    get("practice").setAttribute("aria-expanded", "false");
  }
  function stop() {
    player?.dispose();
    player = undefined;
    get("paper").style.removeProperty("--score-playhead");
    get("play").setAttribute("aria-pressed", "false");
  }
  signal.addEventListener("abort", () => { stop(); closeGuide(); }, { once: true });
  function silence() { stop(); closeGuide(); }
  for (const event of ["pagehide", "blur"])
    window.addEventListener(event, silence, { signal });
  document.addEventListener("visibilitychange", () => { if (document.hidden) silence(); }, { signal });

  function error(action: () => void) {
    try { action(); } catch (e) { say((e as Error).message); }
  }
  function draw() {
    const part = phrase();
    const paper = get("paper");
    const width = Math.min(24000, Math.max(296, part.length / score.ppq * 64));
    const x = (tick: number) => 56 + tick * width / part.length;
    const bottom = topPitch - pitchHeight + 1;
    const format = document.createDocumentFragment();
    const loop = document.createElement("span");
    loop.className = "score-loop-line";
    const addMark = (className: string, left: number, label?: string) => {
      const mark = document.createElement("span");
      mark.className = className;
      mark.style.left = `${left}px`;
      if (label) mark.textContent = label;
      format.append(mark);
    };
    paper.style.width = `${width + 56}px`;
    paper.style.height = `${pitchHeight * rowHeight + 26}px`;
    paper.style.setProperty("--score-loop-from", `${x(start)}px`);
    paper.style.setProperty("--score-loop-width", `${x(end) - x(start)}px`);
    for (let pitch = topPitch; pitch >= bottom; pitch--) {
      const row = document.createElement("span");
      row.className = "score-pitch";
      row.classList.toggle("sharp", pitchName(pitch).includes("♯"));
      row.textContent = pitchName(pitch);
      format.append(row);
    }
    format.append(loop);
    const marks = scoreGrid(score, part.length);
    const stride = Math.max(1, Math.ceil(marks.length / 128));
    for (const [i, mark] of marks.entries()) {
      if (i % stride && (mark.beat !== 1 || i + 1 < marks.length && marks[i + 1].tick - mark.tick < score.ppq / 8)) continue;
      if (marks.length > 256 && i % stride) continue;
      addMark(mark.beat === 1 ? "score-grid-line bar" : "score-grid-line", x(mark.tick),
        mark.beat === 1 ? String(mark.bar) : mark.beat.toString());
    }
    part.notes.forEach((note, i) => {
      if (note.pitch < bottom || note.pitch > topPitch) return;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "score-note";
      button.dataset.note = String(i);
      button.style.left = `${x(note.tick)}px`;
      button.style.top = `${27 + (topPitch - note.pitch) * rowHeight}px`;
      button.style.width = `${Math.max(14, note.duration * width / part.length)}px`;
      button.style.setProperty("--note-opacity", String(.55 + note.velocity / 285));
      button.setAttribute("aria-label", `${pitchName(note.pitch)}, onset ${display(note.tick)}, duration ${display(note.duration)}, velocity ${note.velocity}`);
      button.setAttribute("aria-pressed", String(selected === i));
      button.textContent = pitchName(note.pitch);
      format.append(button);
    });
    paper.replaceChildren(format);
    get("range").textContent = `${pitchName(bottom)}–${pitchName(topPitch)}`;
  }

  function showNote() {
    const note = phrase().notes[selected];
    const panel = get<HTMLDetailsElement>("note-details");
    panel.hidden = !note;
    const move = get<HTMLButtonElement>("move");
    move.disabled = !note;
    if (!note) return;
    if (select("note-index").length !== phrase().notes.length)
      select("note-index").replaceChildren(...phrase().notes.map((item, index) =>
        new Option(`${index + 1} · ${pitchName(item.pitch)} at ${display(item.tick)}`, String(index))));
    select("note-index").value = String(selected);
    get("note-label").textContent = `Edit ${pitchName(note.pitch)} · velocity ${note.velocity}`;
    select("pitch").value = String(note.pitch % 12);
    input("octave").value = String(Math.floor(note.pitch / 12) - 1);
    input("onset").value = display(note.tick);
    input("duration").value = display(note.duration);
    input("velocity").value = String(note.velocity);
    select("articulation").value = note.articulation ?? "";
    input("accent").checked = !!note.accent;
    input("glide").checked = !!note.glide;
  }

  function render() {
    if (!score.phrases.some(p => p.id === phraseId)) phraseId = score.phrases[0].id;
    const part = phrase();
    start = Math.max(0, Math.min(start, part.length - 1));
    end = Math.min(Math.max(end, start + 1), part.length);
    input("from").value = display(start);
    input("to").value = display(end);
    select("phrase").replaceChildren(...score.phrases.map(p => new Option(p.name, p.id, false, p.id === phraseId)));
    input("title").value = score.title;
    input("name").value = part.name;
    get("timing").textContent = `${(60e6 / score.tempos[0].us).toFixed(1)} BPM at start · ${score.meters[0].beats}/${score.meters[0].unit} · ${score.tempos.length} tempo event(s) · ${score.meters.length} meter event(s) · ${score.ppq} ticks per quarter`;
    get("pedal-summary").textContent = "Sustain pedal · " + (part.pedal?.map(e => `${display(e.tick)} ${e.down ? "down" : "up"}`).slice(0, 24).join(" · ") || "no events");
    get("expression-summary").textContent = "Expression · " + (part.expression?.map(e => `${display(e.tick)} → ${e.value}`).slice(0, 24).join(" · ") || "no events");
    get<HTMLButtonElement>("undo").disabled = !undo.length;
    get<HTMLButtonElement>("redo").disabled = !redo.length;
    get<HTMLButtonElement>("practice").disabled = !part.notes.length;
    draw();
    select("note-index").replaceChildren();
    showNote();
  }
  function publish() {
    options.change?.(selection());
    render();
  }
  function commit(next: MusicScore, index = -1) {
    const validated = readScore(next);
    silence();
    undo.push(score);
    if (undo.length > 24) undo.shift();
    redo.length = 0;
    score = validated;
    selected = index;
    publish();
  }
  function changePhrase(update: (part: MusicScore["phrases"][number]) => number | void) {
    const next = structuredClone(score);
    commit(next, update(scorePhrase(next, phraseId)) ?? selected);
  }
  function setNote(note: ScoreNote, index = selected) {
    changePhrase(part => {
      if (index < 0) part.notes.push(note);
      else part.notes[index] = note;
      part.notes.sort((a, b) => a.tick - b.tick || a.pitch - b.pitch);
      return part.notes.indexOf(note);
    });
    get<HTMLDetailsElement>("note-details").open = true;
  }
  function snap(tick: number) {
    const division = +select("snap").value;
    const step = division ? score.ppq / division : 1;
    return Math.round(Math.round(tick / step) * step);
  }
  function mode(value?: typeof noteMode) {
    noteMode = value;
    get("add").setAttribute("aria-pressed", String(value === "add"));
    get("move").setAttribute("aria-pressed", String(value === "move"));
    if (value === "add") get("scroll").focus({ preventScroll: true });
    if (value) say(value === "move" ? "Tap the destination on the roll." : "Tap a pitch and time on the roll.");
  }

  get("add").onclick = () => mode(noteMode === "add" ? undefined : "add");
  get("move").onclick = () => mode(noteMode === "move" ? undefined : "move");
  get("paper").onclick = event => error(() => {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-note]");
    if (target && !noteMode) {
      selected = Number(target.dataset.note);
      showNote();
      get<HTMLDetailsElement>("note-details").open = true;
      for (const note of get("paper").querySelectorAll("[data-note]")) note.setAttribute("aria-pressed", String(note === target));
      return;
    }
    if (!noteMode) return;
    const rect = get("paper").getBoundingClientRect();
    const horizontal = event.clientX - rect.left - 56;
    const vertical = event.clientY - rect.top - 26;
    if (horizontal < 0 || vertical < 0) return;
    const part = phrase();
    const tick = Math.max(0, Math.min(part.length - 1, snap(horizontal * part.length / (rect.width - 56))));
    const pitch = Math.max(0, topPitch - Math.floor(vertical / rowHeight));
    const original = noteMode === "move" ? part.notes[selected] : undefined;
    const duration = Math.min(part.length - tick, original?.duration ?? Math.max(1, Math.round(score.ppq / 2)));
    setNote({ ...original, tick, pitch, duration, velocity: original?.velocity ?? 80 }, original ? selected : -1);
    say(`${original ? "Moved" : "Added"} ${pitchName(pitch)} at quarter ${display(tick)}.`);
    mode();
  });
  select("note-index").onchange = () => {
    selected = +select("note-index").value;
    showNote();
    const pitch = phrase().notes[selected].pitch;
    if (pitch < topPitch - pitchHeight + 1 || pitch > topPitch)
      topPitch = Math.max(24, Math.min(127, pitch + 8));
    draw();
  };
  get("paper").onkeydown = event => {
    if (noteMode !== "add" || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    error(() => {
      const part = phrase();
      const last = part.notes.at(-1);
      const tick = Math.min(part.length - 1, (last?.tick ?? -score.ppq) + score.ppq);
      setNote({ pitch: last?.pitch ?? 60, tick, duration: Math.min(part.length - tick, Math.max(1, Math.round(score.ppq / 2))), velocity: 80 }, -1);
      mode();
    });
  };
  get("scroll").onkeydown = get("paper").onkeydown;
  get("lower").onclick = () => { topPitch = Math.max(24, topPitch - 12); draw(); };
  get("higher").onclick = () => { topPitch = Math.min(127, topPitch + 12); draw(); };
  const ticks = (key: string) => Math.round(input(key).valueAsNumber * score.ppq);
  get("apply-note").onclick = () => error(() => {
    const articulation = select("articulation").value as ScoreNote["articulation"];
    const pitch = (input("octave").valueAsNumber + 1) * 12 + +select("pitch").value;
    setNote({ tick: ticks("onset"), duration: ticks("duration"), pitch,
      velocity: input("velocity").valueAsNumber, ...(articulation && { articulation }),
      ...(input("accent").checked && { accent: true }), ...(input("glide").checked && { glide: true }) });
    if (pitch < topPitch - pitchHeight + 1 || pitch > topPitch) {
      topPitch = Math.max(24, Math.min(127, pitch + 8));
      draw();
    }
    say(`Updated ${pitchName(pitch)}.`);
  });
  get("delete").onclick = () => error(() => {
    if (selected < 0) return;
    changePhrase(part => { part.notes.splice(selected, 1); return -1; });
    mode();
    say("Note deleted.");
  });
  function history(from: MusicScore[], to: MusicScore[]) {
    const next = from.pop();
    if (!next) return;
    silence();
    to.push(score);
    score = next;
    selected = -1;
    mode();
    publish();
  }
  get("undo").onclick = () => history(undo, redo);
  get("redo").onclick = () => history(redo, undo);
  select("phrase").onchange = () => {
    silence();
    phraseId = select("phrase").value;
    selected = -1;
    mode();
    start = 0; end = phrase().length;
    publish();
  };
  get("quantise").onclick = () => error(() => changePhrase(part => {
    if (!+select("snap").value) throw Error("Choose a snap interval first.");
    for (const note of part.notes) note.tick = Math.max(0, Math.min(part.length - note.duration, snap(note.tick)));
    say("Note onsets quantised.");
    return -1;
  }));
  function setLoop(from: number, to: number) {
    if (!(from >= 0 && to > from && to <= phrase().length)) throw Error("Choose a loop inside the phrase.");
    scoreRack(selection(), patch(), from, to, +select("speed").value);
    stop();
    start = from; end = to;
    render();
  }
  get("apply-loop").onclick = () => error(() => setLoop(ticks("from"), ticks("to")));
  get("whole").onclick = () => error(() => setLoop(0, phrase().length));
  function setControl(remove: boolean) {
    const tick = ticks("control-time");
    if (!Number.isInteger(tick) || tick < 0 || tick > phrase().length) throw Error("Choose a position inside the phrase.");
    changePhrase(part => {
      const control = select("control").value;
      if (control === "value") {
        part.expression = (part.expression ?? []).filter(e => e.tick !== tick);
        if (!remove) part.expression.push({ tick, value: input("expression").valueAsNumber });
        part.expression.sort((a, b) => a.tick - b.tick);
      } else {
        part.pedal = (part.pedal ?? []).filter(e => e.tick !== tick);
        if (!remove) part.pedal.push({ tick, down: control === "down" });
        part.pedal.sort((a, b) => a.tick - b.tick);
      }
    });
    say(remove ? "Event removed." : "Event updated.");
  }
  get("set-control").onclick = () => error(() => setControl(false));
  get("remove-control").onclick = () => error(() => setControl(true));

  function play() {
    closeGuide();
    stop();
    const rack = scoreRack(selection(), patch(), start, end, +select("speed").value);
    const insert = effect();
    if (insert) Object.assign(rack.tracks[0], { insert: insert.kind, effect: insert });
    player = playScore(rack, tick => {
      const width = get("paper").clientWidth - 56;
      get("paper").style.setProperty("--score-playhead", `${56 + tick * width / phrase().length}px`);
    });
    get("play").setAttribute("aria-pressed", "true");
  }
  get("play").onclick = () => error(play);
  const compare = get<HTMLButtonElement>("compare");
  compare.onclick = async () => {
    silence();
    compare.disabled = true;
    say("Rendering phrase…");
    try {
      const voice = patch();
      const rack = scoreRack(selection(), voice, start, end, +select("speed").value);
      const insert = effect();
      if (insert) Object.assign(rack.tracks[0], { insert: insert.kind, effect: insert });
      const sound = await renderScoreCandidate(rack, voice.name + " · " + phrase().name);
      if (!signal.aborted) handoff(sound, "Microscope/Compare");
    } catch (problem) {
      if (!signal.aborted) say((problem as Error).message);
    } finally { compare.disabled = false; }
  };
  get("stop").onclick = silence;
  for (const key of ["instrument", "effect", "speed"]) select(key).onchange = () => error(() => {
    if (player) play(); else closeGuide();
  });
  get("practice").setAttribute("aria-expanded", "false");
  get("practice").onclick = () => error(() => {
    stop();
    if (guide) { closeGuide(); return; }
    guide = new AbortController();
    get("guide").hidden = false;
    get("practice").setAttribute("aria-expanded", "true");
    scorePractice(get("guide"), selection(), patch(), guide.signal);
  });
  if (options.apply) {
    get("rack").textContent = options.applyLabel ?? "Add to Rack";
    get("rack").onclick = () => error(() => options.apply!(selection(), patch(), effect()));
  }

  function recallOptions() {
    saved = localScores();
    select("saved").replaceChildren(...saved.map((doc, index) => new Option(doc.title, String(index))));
    get<HTMLButtonElement>("recall").disabled = !saved.length;
  }
  function names() {
    const next = structuredClone(score);
    next.title = input("title").value.trim();
    scorePhrase(next, phraseId).name = input("name").value.trim();
    return next;
  }
  function openDocument(next: MusicScore) {
    phraseId = next.phrases[0].id; start = 0; end = next.phrases[0].length;
    topPitch = Math.max(24, Math.min(127, (next.phrases[0].notes[0]?.pitch ?? 69) + 8));
    get("scroll").scrollTo(0, 0);
    commit(next);
    mode();
  }
  get("save").onclick = () => error(() => {
    const next = names();
    saveLocalScore(next);
    commit(next);
    recallOptions();
    say(`Saved “${score.title}” on this device.`);
  });
  get("recall").onclick = () => error(() => {
    const next = saved[select("saved").selectedIndex];
    if (next) { openDocument(next); say(`Recalled “${score.title}”.`); }
  });
  get("new-phrase").onclick = () => error(() => {
    const next = names();
    const id = crypto.randomUUID();
    next.phrases.push({ id, name: `Phrase ${next.phrases.length + 1}`, length: score.ppq * 8, notes: [] });
    const checked = readScore(next);
    phraseId = id; start = 0; end = score.ppq * 8;
    commit(checked);
  });
  get("blank").onclick = () => openDocument(emptyScore());
  get("json").onclick = () => error(() => downloadJSON("fourier-score", readScore(names())));
  get("midi").onclick = () => error(() => {
    const bytes = writeMidi(score, phraseId);
    const url = URL.createObjectURL(new Blob([bytes.buffer], { type: "audio/midi" }));
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = "fourier-phrase.mid"; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  input("file").onchange = async () => {
    const file = input("file").files?.[0];
    const revision = ++fileRevision;
    input("file").value = "";
    if (!file) return;
    try {
      const json = file.name.toLowerCase().endsWith(".json");
      if (file.size > (json ? scoreLimit : midiLimit)) throw Error("Choose a file up to 1 MiB.");
      const next = json ? readScore(JSON.parse(await file.text())) :
        scoreFromMidi(readMidi(new Uint8Array(await file.arrayBuffer())), file.name);
      if (signal.aborted || revision !== fileRevision) return;
      openDocument(next);
      say(`Opened “${next.title}”.`);
    } catch (e) {
      if (!signal.aborted && revision === fileRevision) say((e as Error).message);
    }
  };
  error(recallOptions);
  render();
  return { dispose() { controller.abort(); }, selection };
}
