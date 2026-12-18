import { studies } from "./studies.js";
import { $ } from "./ui.js";

const checkpoints = ["Reference", "Score", "Timbre", "Performance", "Production", "Arrangement"] as const;
export type Checkpoint = typeof checkpoints[number];

export function studyLayout(title: string, tools: string) {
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
    <details><summary>Original study and connected tools</summary><div class="row">${tools}</div></details>`;
  return $("study-panel");
}

export function bindStudyStages(render: (stage: Checkpoint) => void) {
  const buttons = Array.from($("content").querySelectorAll<HTMLButtonElement>("[data-checkpoint]"));
  function show(stage: Checkpoint) {
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.checkpoint === stage));
    render(stage);
  }
  for (const [index, button] of buttons.entries()) button.onclick = () => show(checkpoints[index]);
  const linked = location.hash.split("/")[1]?.toLowerCase();
  show(checkpoints.find(name => name.toLowerCase() === linked) ?? "Timbre");
}
