import { icon } from "./instrument-surface.js";
import { drumNames } from "./drum-kit.js";
import type { AcidStep } from "./acid.js";
import { instruments, parseRackPattern, samplerHitsPerStep, type RackStep, type InstrumentType } from "./rack-instruments.js";

const notes = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const pitchName = (midi: number) => notes[midi % 12] + (Math.floor(midi / 12) - 1);
const rest = (): AcidStep => ({ note: null, accent: false, slide: false });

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
}

export function patternEditor(element: HTMLElement, type: InstrumentType, initial: string, change: (text: string) => void, oneBar = false, padRows?: ReadonlyArray<{ note: number; name: string; edit?: (trigger: HTMLButtonElement) => void }>, rack?: PatternView) {
  const { pitched } = instruments[type];
  const acid = type === "acid";
  const drums = type === "drums";
  let steps = parseRackPattern(type, initial);
  let bar = Math.min(rack?.bar ?? 0, steps.length / 16 - 1);
  let selected = 0;
  let octave = Math.floor((steps.find(step => step.note !== null)?.note ?? 60) / 12) - 1;
  octave = rack?.octave ?? Math.min(6, octave);
  if (rack) element.classList.add("rack-pattern");
  element.innerHTML = `
    <div class="row">
      ${oneBar ? "" : '<label>Pattern length <select data-length><option>1</option><option>2</option><option>3</option><option>4</option></select> bars</label><label>Edit bar <select data-bar></select></label>'}
      ${pitched && !padRows ? `<label>Octave <select data-octave>${[1,2,3,4,5,6].map(n => `<option>${n}</option>`).join("")}</select></label>` : ""}
      ${rack ? '<label>Grid zoom <select data-grid-zoom><option value="fit">Fit bar</option><option value="step" selected>Steps</option><option value="wide">Wide</option></select></label>' : ""}
    </div>
    <div class="pattern-scroll" tabindex="0" aria-label="Pattern grid">
      <div class="pattern-grid${(drums || padRows) ? " drum-pattern-grid" : ""}" data-grid></div>
    </div>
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
    });
  }
  const zoom = find<HTMLSelectElement>("grid-zoom");
  if (zoom && rack) {
    zoom.value = rack.zoom ?? "step";
    grid.dataset.zoom = zoom.value;
    zoom.onchange = () => { grid.dataset.zoom = rack.zoom = zoom.value; };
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
      grid.querySelectorAll(".pattern-label").forEach((label, index) => {
        const { name, edit } = padRows[index];
        label.textContent = name;
        if (!edit) return;
        label.removeAttribute("aria-hidden");
        const button = document.createElement("button");
        button.type = "button";
        button.className = "pattern-sound-edit";
        button.innerHTML = icon("edit");
        button.setAttribute("aria-label", `Edit ${name}`);
        button.title = `Edit ${name}`;
        button.onclick = () => edit(button);
        label.append(button);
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
  function refresh() {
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
  function apply() { refresh(); change(serialize(type, steps)); }
  grid.onclick = event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-cell]");
    if (!button) return;
    selected = Number(button.dataset.cell);
    const step = stepAt(selected);
    const note = Number(button.dataset.midi);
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
    bar = Math.min(bar, steps.length / 16 - 1);
    refresh();
  };
}
