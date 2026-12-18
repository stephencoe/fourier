import { makeInstrument } from "./patch-ui.js";
import { builtinSound, generatedSound, soundPicker, soundSelector } from "./sound-selector.js";
import { connectRegion, waveformRegion } from "./waveform-region.js";
import { handoff, soundAsset, workspace, type SoundAsset } from "./workspace.js";
import { $ } from "./ui.js";

export { fixture, importAudio } from "./audio-source.js";
export function bounds(length: number, a: number, b: number) {
  const start = Math.floor((length * a) / 1000);
  return [
    start,
    Math.min(length, Math.max(start + 1, Math.ceil((length * b) / 1000))),
  ];
}
export const picker = `${soundPicker}${waveformRegion}
<details><summary>Use selection</summary><div class="row">
<button id="send-source">Make a kit</button><button id="patch-selection">Play as an instrument</button>
<button id="sampler-selection">Map in Sampler 01</button><button id="shape-selection">Shape with grains</button></div></details>`;

export function source(
  update: (selection: Float32Array, rate: number, asset: SoundAsset) => void,
  plucks = false,
  interrupt = () => {},
) {
  let asset: SoundAsset;
  const region = connectRegion((start, end) => update(asset.data.subarray(start, end), asset.rate, asset));
  const transfer = workspace();
  const selector = soundSelector(
    transfer?.target === (plucks ? "Granular" : "Microscope") ? transfer.sound : generatedSound(!plucks),
    sound => { asset = sound; region.load(asset); }, interrupt,
  );
  function selection() {
    const [a, b] = region.frames();
    return a === 0 && b === asset.data.length ? asset
      : soundAsset(asset.name + " selection", asset.data.slice(a, b), asset.rate, "experiment", asset,
        `Trim selection: ${(a / asset.rate).toFixed(3)}–${(b / asset.rate).toFixed(3)} s`);
  }
  $("send-source").onclick = () => handoff(selection(), "Factory", asset);
  $("patch-selection").onclick = () => makeInstrument(selection(), asset);
  $("sampler-selection").onclick = () => handoff(selection(), "InstrumentSampler", asset);
  $("shape-selection").hidden = plucks;
  $("shape-selection").onclick = () => handoff(selection(), "Granular", asset);
  return { ...region, ...selector, selection, preset: (sweep: boolean) => selector.load(generatedSound(sweep)),
    library: (index: number) => selector.load(builtinSound(index)) };
}
