import { drumNames } from "./drum-kit.js";
import type { AcidStep } from "./acid.js";
import { instruments, parseRackPattern, type InstrumentType } from "./rack-instruments.js";

const notes = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const pitchName = (midi: number) => notes[midi % 12] + (Math.floor(midi / 12) - 1);
const rest = (): AcidStep => ({ note: null, accent: false, slide: false });

function serialize(type: InstrumentType, steps: AcidStep[]) {
  const pitched = instruments[type].pitched;
  const drums = type === "drums";
  const bars: string[] = [];
  for (let i = 0; i < steps.length; i += 16) {
    bars.push(steps.slice(i, i + 16).map(({ note, accent, slide }) =>
      drums ? (note ?? 0).toString(16).padStart(2, "0") + (accent && note !== null ? "!" : "") :
      pitched ? note === null ? "." : `${note}${accent ? "!" : ""}${slide ? "~" : ""}` : note === null ? "0" : "1",
    ).join(pitched || drums ? " " : ""));
  }
  return bars.join(" | ");
}

export function patternEditor(element: HTMLElement, type: InstrumentType, initial: string, change: (text: string) => void, oneBar = false, padRows?: ReadonlyArray<{ note: number; name: string }>) {
  const { pitched } = instruments[type];
  const acid = type === "acid";
  const drums = type === "drums";
  let steps = parseRackPattern(type, initial);
  let bar = 0;
  let selected = 0;
  let octave = Math.floor((steps.find(step => step.note !== null)?.note ?? 60) / 12) - 1;
  octave = Math.min(6, octave);
  element.innerHTML = `
    <div class="row">
      ${oneBar ? "" : '<label>Pattern length <select data-length><option>1</option><option>2</option><option>3</option><option>4</option></select> bars</label><label>Edit bar <select data-bar></select></label>'}
      ${pitched && !padRows ? `<label>Piano roll octave <select data-octave>${[1,2,3,4,5,6].map(n => `<option>${n}</option>`).join("")}</select></label>` : ""}
    </div>
    <div class="pattern-scroll" tabindex="0" aria-label="Pattern grid">
      <div class="pattern-grid${(drums || padRows) ? " drum-pattern-grid" : ""}" data-grid></div>
    </div>
    ${pitched || drums ? `<div class="row">
      <label>Step <select data-step>${Array.from({ length: 16 }, (_, i) => `<option value="${i}">${i + 1}</option>`).join("")}</select></label>
      ${pitched && !padRows ? `<label>Note <select data-note><option value="">Rest</option>${Array.from({ length: 61 }, (_, i) => `<option value="${i + 24}">${pitchName(i + 24)}</option>`).join("")}</select></label>` : ""}
      ${acid || drums ? '<label><input data-accent type="checkbox"> Accent</label>' : ""}
      ${acid ? '<label><input data-slide type="checkbox"> Slide to next step</label>' : ""}
    </div>` : ""}`;
  const find = <T extends HTMLElement>(key: string) => element.querySelector<T>("[data-" + key + "]");
  const grid = find<HTMLElement>("grid")!;
  const length = find<HTMLSelectElement>("length");
  const bars = find<HTMLSelectElement>("bar");
  const octaves = find<HTMLSelectElement>("octave");
  const stepField = find<HTMLSelectElement>("step");
  const noteField = find<HTMLSelectElement>("note");
  const accent = find<HTMLInputElement>("accent");
  const slide = find<HTMLInputElement>("slide");
  const stepAt = (index: number) => steps[bar * 16 + index];
  if (octaves) octaves.value = String(octave);
  const row = (label: string, note: number) => `<span aria-hidden="true">${label}</span>` +
    Array.from({ length: 16 }, (_, index) => `<button type="button" data-cell="${index}" data-midi="${note}" aria-label="${pitched || drums ? label + ", " : ""}step ${index + 1}"></button>`).join("");
  function drawGrid() {
    if (padRows) {
      grid.innerHTML = padRows.map(({ note }) => row("", note)).join("");
      grid.querySelectorAll("span").forEach((label, index) => { label.textContent = padRows[index].name; });
      grid.querySelectorAll("button").forEach(button => {
        const name = padRows.find(pad => pad.note === Number(button.dataset.midi))!.name;
        button.setAttribute("aria-label", `${name}, step ${Number(button.dataset.cell) + 1}`);
      });
      return;
    }
    grid.innerHTML = drums ? drumNames.map((name, i) => row(name, 1 << i)).join("") : pitched ? Array.from({ length: octave === 6 ? 1 : 12 }, (_, i) => {
      const note = (octave + 1) * 12 + (octave === 6 ? 0 : 11 - i);
      return row(pitchName(note), note);
    }).join("") : row("Beat", 0);
  }
  function refresh() {
    if (length) length.value = String(steps.length / 16);
    if (bars && bars.length !== steps.length / 16) {
      bars.replaceChildren(...Array.from({ length: steps.length / 16 }, (_, i) => new Option(String(i + 1), String(i))));
    }
    if (bars) bars.value = String(bar);
    for (const button of grid.querySelectorAll<HTMLButtonElement>("button")) {
      const step = stepAt(Number(button.dataset.cell));
      const note = Number(button.dataset.midi);
      const active = drums ? Boolean((step.note ?? 0) & note) : step.note === note;
      button.setAttribute("aria-pressed", String(active));
      button.textContent = active ? (step.accent ? "!" : "") + (step.slide ? "↗" : "") : "";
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
    const buttons = [...grid.querySelectorAll("button")];
    const next = buttons[buttons.indexOf(button) + [-1, 1, -16, 16][index]];
    next?.focus();
  };
  if (stepField) stepField.onchange = () => { selected = Number(stepField.value); refresh(); };
  if (noteField) noteField.onchange = () => {
    Object.assign(stepAt(selected), noteField.value ? { note: Number(noteField.value) } : rest());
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
