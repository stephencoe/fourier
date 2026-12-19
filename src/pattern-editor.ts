import { clearPatternRow, emptyStep, rotatePatternBar } from "./pattern-actions.js";
import { icon } from "./instrument-surface.js";
import { drumNames } from "./drum-kit.js";
import type { AcidStep } from "./acid.js";
import { instruments, parseRackPattern, samplerHitsPerStep, type RackStep, type InstrumentType } from "./rack-instruments.js";

const notes = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const pitchName = (midi: number) => notes[midi % 12] + (Math.floor(midi / 12) - 1);
const rest = emptyStep;

function noteToken({ note, accent, slide }: AcidStep) {
  return note === null ? "." : `${note}${accent ? "!" : ""}${slide ? "~" : ""}`;
}

function serialize(type: InstrumentType, steps: RackStep[]) {
  const pitched = instruments[type].pitched;
  const drums = type === "drums";
  const bars: string[] = [];
  for (let i = 0; i < steps.length; i += 16) {
    bars.push(steps.slice(i, i + 16).map(step => {
      const { note, accent } = step;
      if (drums) return (note ?? 0).toString(16).padStart(2, "0") + (accent && note !== null ? "!" : "");
      if (pitched) return [step, ...(step.additional ?? [])].map(noteToken).join("+");
      return note === null ? "0" : "1";
    }).join(pitched || drums ? " " : ""));
  }
  return bars.join(" | ");
}

export interface PatternView {
  bar?: number;
  octave?: number;
  zoom?: string;
  left?: number;
  top?: number;
  undo?: string[];
  row?: number;
}

export interface PatternActions {
  readBar: (type: InstrumentType) => RackStep[] | undefined;
  copyBar: (type: InstrumentType, steps: RackStep[]) => void;
  loopBar: () => number | undefined;
  setLoopBar: (bar?: number) => void;
  arrangementBars: () => number;
}

export function patternEditor(element: HTMLElement, type: InstrumentType, initial: string, change: (text: string) => void, oneBar = false, padRows?: ReadonlyArray<{ note: number; name: string; source?: string; family?: string; edit?: (trigger: HTMLButtonElement) => void; audition?: (trigger: HTMLButtonElement) => void }>, rack?: PatternView, actions?: PatternActions) {
  const { pitched } = instruments[type];
  const acid = type === "acid";
  const drums = type === "drums";
  let steps = parseRackPattern(type, initial);
  let committed = serialize(type, steps);
  const undo = rack && (rack.undo ??= []);
  let bar = Math.min(rack?.bar ?? 0, steps.length / 16 - 1);
  let selected = 0;
  let octave = Math.floor((steps.find(step => step.note !== null)?.note ?? 60) / 12) - 1;
  octave = rack?.octave ?? Math.min(6, octave);
  if (rack) element.classList.add("rack-pattern");
  element.innerHTML = `
    <div class="row">
      ${oneBar ? "" : '<label>Pattern length <select data-length><option>1</option><option>2</option><option>3</option><option>4</option></select> bars</label><label>Edit bar <select data-bar></select></label>'}
      ${pitched && !padRows ? `<label>Octave <select data-octave>${[1,2,3,4,5,6].map(n => `<option>${n}</option>`).join("")}</select></label>` : ""}
      ${actions ? '<div class="row pattern-navigation" data-navigation><button type="button" data-previous aria-label="Previous bar">‹</button><button type="button" data-next aria-label="Next bar">›</button></div><button type="button" data-loop-bar>Loop this bar</button>' : ""}
      ${rack ? '<label>Grid zoom <select data-grid-zoom><option value="fit">Fit bar</option><option value="step" selected>Steps</option><option value="wide">Wide</option></select></label>' : ""}
    </div>
    <div class="pattern-scroll" tabindex="0" aria-label="Pattern grid">
      <div class="pattern-grid${(drums || padRows) ? " drum-pattern-grid" : ""}" data-grid></div>
    </div>
    ${actions ? `<details class="pattern-actions"><summary>Bar actions</summary>
      <div class="row">
        <button type="button" data-copy>Copy bar</button><button type="button" data-paste>Paste bar</button>
        <button type="button" data-duplicate>Duplicate bar</button>
        <button type="button" data-left>Rotate left</button><button type="button" data-right>Rotate right</button>
        <button type="button" data-clear>Clear bar</button>
      </div>
      <div class="row">
        <label>Row <select data-row></select></label>
        <button type="button" data-clear-row>Clear row in this bar</button>
        <button type="button" data-undo>Undo pattern edit</button>
      </div><p data-feedback role="status"></p>
    </details>` : ""}
    ${(pitched && !padRows) || drums ? `<div class="row">
      <label>Step <select data-step>${Array.from({ length: 16 }, (_, i) => `<option value="${i}">${i + 1}</option>`).join("")}</select></label>
      ${pitched && !padRows ? `<label>Note <select data-note><option value="">Rest</option>${Array.from({ length: 61 }, (_, i) => `<option value="${i + 24}">${pitchName(i + 24)}</option>`).join("")}</select></label>` : ""}
      ${acid || drums ? '<label><input data-accent type="checkbox"> Accent</label>' : ""}
      ${acid ? '<label><input data-slide type="checkbox"> Slide to next step</label>' : ""}
    </div>` : ""}`;
  const find = <T extends HTMLElement>(key: string) => element.querySelector<T>("[data-" + key + "]");
  const grid = find<HTMLElement>("grid")!;
  if (rack) {
    const scroll = grid.parentElement!;
    scroll.onscroll = () => {
      if (!scroll.clientWidth) return;
      rack.left = scroll.scrollLeft;
      rack.top = scroll.scrollTop;
    };
    element.addEventListener("pattern-show", () => {
      scroll.scrollLeft = rack.left ?? 0;
      scroll.scrollTop = rack.top ?? 0;
      refreshActions();
    });
  }
  const zoom = find<HTMLSelectElement>("grid-zoom");
  if (zoom && rack) {
    zoom.value = rack.zoom ?? "step";
    grid.dataset.zoom = zoom.value;
    zoom.onchange = () => {
      const scroll = grid.parentElement!;
      const cell = grid.querySelector<HTMLElement>("[data-cell]")!;
      const offset = scroll.scrollLeft / (cell.offsetWidth + 2);
      grid.dataset.zoom = rack.zoom = zoom.value;
      scroll.scrollLeft = offset * (cell.offsetWidth + 2);
      rack.left = scroll.scrollLeft;
    };
  }
  const length = find<HTMLSelectElement>("length");
  const bars = find<HTMLSelectElement>("bar");
  const octaves = find<HTMLSelectElement>("octave");
  const stepField = find<HTMLSelectElement>("step");
  const noteField = find<HTMLSelectElement>("note");
  const accent = find<HTMLInputElement>("accent");
  const slide = find<HTMLInputElement>("slide");
  const stepAt = (index: number) => steps[bar * 16 + index];
  if (octaves) octaves.value = String(octave);
  const row = (label: string, note: number) => `<span class="pattern-label${pitched && !padRows && label.includes("♯") ? " sharp" : ""}" aria-hidden="true">${label}</span>` +
    Array.from({ length: 16 }, (_, index) => `<button type="button" data-cell="${index}" data-midi="${note}" aria-label="${pitched || drums ? label + ", " : ""}step ${index + 1}"></button>`).join("");
  function drawRows() {
    if (padRows) {
      grid.innerHTML = padRows.map(({ note }) => row("", note)).join("");
      grid.querySelectorAll<HTMLElement>(".pattern-label").forEach((label, index) => {
        const { name, edit, audition, source, family } = padRows[index];
        const text = document.createElement("span");
        text.textContent = name;
        text.title = source && source !== name ? `${name} · ${source}` : name;
        label.classList.add("pattern-sound-label");
        if (family) label.dataset.family = family;
        label.append(text);
        if (!edit || !audition) return;
        label.removeAttribute("aria-hidden");
        const tools = document.createElement("div");
        tools.className = "pattern-sound-tools";
        for (const [action, perform] of [["play", audition], ["edit", edit]] as const) {
          const button = document.createElement("button");
          button.type = "button";
          button.className = `pattern-sound-${action}`;
          button.innerHTML = icon(action);
          button.setAttribute("aria-label", `${action === "play" ? "Audition" : "Edit"} ${name}`);
          button.title = button.getAttribute("aria-label")!;
          button.onclick = () => perform(button);
          tools.append(button);
        }
        label.append(tools);
      });
      grid.querySelectorAll<HTMLButtonElement>("[data-cell]").forEach(button => {
        const name = padRows.find(pad => pad.note === Number(button.dataset.midi))!.name;
        button.setAttribute("aria-label", `${name}, step ${Number(button.dataset.cell) + 1}`);
      });
      return;
    }
    grid.innerHTML = drums ? drumNames.map((name, i) => row(name, 1 << i)).join("") : pitched ? Array.from({ length: octave === 6 ? 1 : 12 }, (_, i) => {
      const note = (octave + 1) * 12 + (octave === 6 ? 0 : 11 - i);
      return row(pitchName(note), note);
    }).join("") : row(rack ? instruments[type].name : "Beat", 0);
  }
  function drawGrid() {
    drawRows();
    if (!rack) return;
    grid.insertAdjacentHTML("afterbegin", '<div class="pattern-beats" aria-hidden="true"><span>Beat</span>' +
      Array.from({ length: 16 }, (_, index) =>
        `<span data-beat="${index}">${index % 4 === 0 ? index / 4 + 1 : "·"}</span>`).join("") + "</div>");
  }
  function paint() {
    if (!rack) return;
    const step = Number(element.dataset.playStep ?? -1) - 16 * bar;
    grid.style.setProperty("--playing-step", step >= 0 && step < 16 ? String(step) : "-20");
  }
  element.addEventListener("pattern-playhead", paint);
  const rowChoice = find<HTMLSelectElement>("row");
  const button = (key: string) => find<HTMLButtonElement>(key);
  function refreshActions() {
    if (!actions || !rowChoice) return;
    const barCount = steps.length / 16;
    find("navigation")!.hidden = barCount < 2;
    button("previous")!.disabled = bar === 0;
    button("next")!.disabled = bar === barCount - 1;
    button("paste")!.disabled = !actions.readBar(type);
    button("duplicate")!.disabled = barCount >= 4;
    button("undo")!.disabled = !undo?.length;
    const loop = button("loop-bar")!;
    loop.hidden = actions.arrangementBars() < 2;
    loop.disabled = bar >= actions.arrangementBars();
    const active = actions.loopBar() === bar;
    loop.setAttribute("aria-pressed", String(active));
    loop.textContent = active ? `Stop looping bar ${bar + 1}` : `Loop bar ${bar + 1}`;
    const rows = padRows ?? (drums ? drumNames.map((name, i) => ({ note: 1 << i, name })) :
      pitched ? Array.from(new Set(steps.slice(bar * 16, (bar + 1) * 16).flatMap(step =>
        [step, ...(step.additional ?? [])].flatMap(hit => hit.note === null ? [] : [hit.note]))))
        .sort((a, b) => b - a).map(note => ({ note, name: pitchName(note) })) : [{ note: 0, name: instruments[type].name }]);
    if (rows.length !== rowChoice.options.length ||
        rows.some(({ note }, index) => Number(rowChoice.options[index]?.value) !== note)) {
      rowChoice.replaceChildren(...rows.map(({ name, note }) => new Option(name, String(note))));
    }
    if (rows.some(row => row.note === rack?.row)) rowChoice.value = String(rack?.row);
    rowChoice.disabled = button("clear-row")!.disabled = !rows.length;
  }

  function refresh() {
    refreshActions();
    if (rack) { rack.bar = bar; rack.octave = octave; }
    paint();
    if (length) length.value = String(steps.length / 16);
    if (bars && bars.length !== steps.length / 16) {
      bars.replaceChildren(...Array.from({ length: steps.length / 16 }, (_, i) => new Option(String(i + 1), String(i))));
    }
    if (bars) {
      bars.value = String(bar);
      bars.closest("label")!.hidden = steps.length === 16;
    }
    for (const button of grid.querySelectorAll<HTMLButtonElement>("[data-cell]")) {
      const step = stepAt(Number(button.dataset.cell));
      const note = Number(button.dataset.midi);
      const hit = [step, ...(step.additional ?? [])].find(hit => hit.note === note);
      const active = drums ? Boolean((step.note ?? 0) & note) : !!hit;
      button.setAttribute("aria-pressed", String(active));
      const accentMark = active && (hit ?? step).accent ? "!" : "";
      const slideMark = active && (hit ?? step).slide ? rack ? icon("slide") : "↗" : "";
      button.innerHTML = accentMark + slideMark;
      if (rack) button.title = button.getAttribute("aria-label")! + (accentMark ? " · Accent" : "") + (slideMark ? " · Slide" : "");
    }
    if (!stepField) return;
    const step = stepAt(selected);
    stepField.value = String(selected);
    if (noteField) noteField.value = step.note === null ? "" : String(step.note);
    for (const [field, checked] of [[accent, step.accent], [slide, step.slide]] as const) {
      if (field) { field.checked = checked; field.disabled = step.note === null; }
    }
  }
  function remember(text: string) {
    if (!undo || text === committed) return;
    undo.push(committed);
    if (undo.length > 24) undo.shift();
  }
  function apply() {
    const text = serialize(type, steps);
    remember(text);
    committed = text;
    refresh();
    change(text);
  }
  if (actions && rowChoice) {
    const activeBar = () => steps.slice(bar * 16, (bar + 1) * 16);
    const feedback = find("feedback")!;
    const replaceBar = (replacement: RackStep[]) => {
      steps.splice(bar * 16, 16, ...replacement);
      apply();
    };
    rowChoice.onchange = () => { if (rack) rack.row = Number(rowChoice.value); };
    button("copy")!.onclick = () => {
      actions.copyBar(type, structuredClone(activeBar()));
      feedback.textContent = `Bar ${bar + 1} copied.`;
      refreshActions();
    };
    button("paste")!.onclick = () => {
      const copied = actions.readBar(type);
      if (copied) replaceBar(structuredClone(copied));
    };
    button("duplicate")!.onclick = () => {
      if (steps.length >= 64) return;
      steps.splice((bar + 1) * 16, 0, ...structuredClone(activeBar()));
      bar++;
      apply();
    };
    button("left")!.onclick = () => replaceBar(rotatePatternBar(activeBar(), -1));
    button("right")!.onclick = () => replaceBar(rotatePatternBar(activeBar(), 1));
    button("clear")!.onclick = () => replaceBar(Array.from({ length: 16 }, emptyStep));
    button("clear-row")!.onclick = () => replaceBar(clearPatternRow(type, activeBar(), Number(rowChoice.value)));
    button("undo")!.onclick = () => {
      const text = undo?.pop();
      if (text === undefined) return;
      steps = parseRackPattern(type, text);
      committed = text;
      bar = Math.min(bar, steps.length / 16 - 1);
      refresh();
      change(text);
    };
    button("previous")!.onclick = () => { if (bar > 0) { bar--; refresh(); } };
    button("next")!.onclick = () => { if (bar + 1 < steps.length / 16) { bar++; refresh(); } };
    button("loop-bar")!.onclick = () => {
      actions.setLoopBar(actions.loopBar() === bar ? undefined : bar);
      refreshActions();
    };
  }
  grid.onclick = event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-cell]");
    if (!button) return;
    selected = Number(button.dataset.cell);
    const step = stepAt(selected);
    const note = Number(button.dataset.midi);
    if (rack) rack.row = note;
    if (drums) {
      const mask = (step.note ?? 0) ^ note;
      Object.assign(step, mask ? { note: mask } : rest());
    } else if (padRows || step.additional) {
      const hits = [step, ...(step.additional ?? [])].filter(hit => hit.note !== null);
      const old = hits.findIndex(hit => hit.note === note);
      if (old >= 0) hits.splice(old, 1);
      else if (hits.length < samplerHitsPerStep) hits.push({ ...rest(), note });
      const [first, ...additional] = hits;
      steps[bar * 16 + selected] = { ...(first ?? rest()), additional: additional.length ? additional : undefined };
    } else {
      Object.assign(step, step.note === note ? rest() : { note });
    }
    apply();
  };
  grid.onkeydown = event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-cell]");
    if (!button) return;
    const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
    const index = keys.indexOf(event.key);
    if (index < 0) return;
    event.preventDefault();
    const buttons = [...grid.querySelectorAll<HTMLButtonElement>("[data-cell]")];
    const column = Number(button.dataset.cell);
    if ((index === 0 && column === 0) || (index === 1 && column === 15)) return;
    const next = buttons[buttons.indexOf(button) + [-1, 1, -16, 16][index]];
    next?.focus();
  };
  if (stepField) stepField.onchange = () => { selected = Number(stepField.value); refresh(); };
  if (noteField) noteField.onchange = () => {
    const step = stepAt(selected);
    steps[bar * 16 + selected] = noteField.value ? { ...step, note: Number(noteField.value), additional: undefined } : rest();
    apply();
  };
  if (accent) accent.onchange = () => { stepAt(selected).accent = accent.checked; apply(); };
  if (slide) slide.onchange = () => { stepAt(selected).slide = slide.checked; apply(); };
  if (octaves) octaves.onchange = () => { octave = Number(octaves.value); drawGrid(); refresh(); };
  if (bars) bars.onchange = () => { bar = Number(bars.value); refresh(); };
  if (length) length.onchange = () => {
    const limit = 16 * Number(length.value);
    if (limit < steps.length && steps.slice(limit).some(step => step.note !== null) &&
      !confirm("Remove the notes in the last bars?")) { refresh(); return; }
    steps = Array.from({ length: limit }, (_, i) => steps[i] ?? rest());
    bar = Math.min(bar, limit / 16 - 1);
    apply();
  };
  element.addEventListener("input", event => event.stopPropagation());
  drawGrid();
  refresh();
  return (text: string) => {
    steps = parseRackPattern(type, text);
    const canonical = serialize(type, steps);
    remember(canonical);
    committed = canonical;
    bar = Math.min(bar, steps.length / 16 - 1);
    refresh();
  };
}
