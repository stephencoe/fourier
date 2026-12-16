import { $, chart, plot } from "./ui.js";
import type { SoundAsset } from "./workspace.js";

export const waveformRegion = `<div class="waveform-region">
  ${chart("source", "Source waveform")}
  <div class="waveform-handles" id="waveform-handles">
    <span id="waveform-highlight"></span>
    <button id="region-start" aria-label="Drag selection start" tabindex="-1"></button>
    <button id="region-end" aria-label="Drag selection end" tabindex="-1"></button>
  </div>
</div>
<div class="row">
  <label>Start · seconds <input id="from" type="number" min="0" step="any"></label>
  <label>End · seconds <input id="to" type="number" min="0" step="any"></label>
</div>`;

export function connectRegion(update: (start: number, end: number) => void) {
  const start = $<HTMLInputElement>("from");
  const end = $<HTMLInputElement>("to");
  const edges = [$("region-start"), $("region-end")];
  const highlight = $("waveform-highlight");
  const track = $("waveform-handles");
  let rate: number, length: number;
  let range = [0, 1];
  function set(a: number, b: number) {
    range = [Math.max(0, Math.min(length - 1, a)), Math.min(length, Math.max(a + 1, b))];
    [start.value, end.value] = range.map(frame => Number((frame / rate).toFixed(6)).toString());
    const [left, right] = range.map(frame => 100 * frame / length);
    edges[0].style.left = left + "%";
    edges[1].style.left = right + "%";
    highlight.style.left = left + "%";
    highlight.style.width = right - left + "%";
    $("sourceTitle").textContent = `Source waveform · ${start.value}–${end.value} s`;
    update(range[0], range[1]);
  }
  [start, end].forEach((input, edge) => {
    function move(frame: number) {
      if (edge === 0) set(Math.min(range[1] - 1, frame), range[1]);
      else set(range[0], Math.max(range[0] + 1, frame));
    }
    input.onchange = () => {
      if (Number.isFinite(input.valueAsNumber)) move(Math.round(input.valueAsNumber * rate));
      else set(range[0], range[1]);
    };
    input.onkeydown = event => {
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
      event.preventDefault();
      const delta = Math.max(1, Math.round(rate * (event.shiftKey ? 0.1 : 0.01)));
      move(range[edge] + (event.key === "ArrowUp" ? delta : -delta));
    };
    const handle = edges[edge];
    function drag(event: PointerEvent) {
      const rect = track.getBoundingClientRect();
      move(Math.round(length * (event.clientX - rect.left) / rect.width));
    }
    handle.onpointerdown = event => { handle.setPointerCapture(event.pointerId); };
    handle.onpointermove = event => { if (handle.hasPointerCapture(event.pointerId)) drag(event); };
    handle.onpointerup = event => { if (handle.hasPointerCapture(event.pointerId)) drag(event); };
  });
  return {
    load(sound: SoundAsset) {
      rate = sound.rate;
      length = sound.data.length;
      start.max = end.max = String(sound.duration);
      plot("source", sound.data);
      set(0, length);
    },
    setFractions(from: number, to: number) {
      set(Math.floor(length * from / 1000), Math.ceil(length * to / 1000));
    },
    setSeconds(from: number, to: number) { set(Math.round(from * rate), Math.round(to * rate)); },
    frames: () => range,
  };
}
