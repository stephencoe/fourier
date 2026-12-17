import { arrangement } from "./arrangements.js";
import { journeyTone } from "./journey-score.js";
import { openArrangement } from "./rack-ui.js";
import { $, player } from "./ui.js";
import { handoff } from "./workspace.js";

export function journeyWorkbench() {
  $("content").innerHTML = `
    <h1>Firefly beat</h1>
    <p>Turn one steady note into a flickering melody, then give it a beat.</p>
    <div class="row">
      <button id="journey-listen">Play steady tone</button><button id="journey-stop">Stop</button>
      <button id="journey-inspect">See the waveform and spectrum</button>
      <button id="journey-shape">Shape the tone</button>
      <button id="journey-rack">Open the finished beat in Rack</button>
    </div>
    <details>
      <summary>Make your own Firefly beat</summary>
      <ol>
        <li>Open the waveform and spectrum. Listen for one steady note. Can you find the three peaks?</li>
        <li>Open Shape the tone and choose Firefly tone. Play the grain output. Try making the grains shorter.</li>
        <li>Choose Play grain output as an instrument. Try A, C and E, name your patch and choose Save locally.</li>
        <li>Choose Add to Rack. Try a two-bar pattern and add a Kick or Hi-hat. Download your arrangement to keep it.</li>
      </ol>
    </details>
    <details>
      <summary>Take the beat apart</summary>
      <p>Open the finished beat and press Play. Solo Firefly tone, then bring back the kick, hats and bass. Open its Patch inspector and choose Inspect sample and original. Compare them, inspect either in the Microscope, or reopen the grain settings.</p>
    </details>
    <details>
      <summary>Where do the peaks come from?</summary>
      <p>The tone uses 220, 440 and 660 Hz. Short windowed pieces of that tone overlap at eleven grains per second. The Rack sample player changes speed to play the melody. Try an octave up and listen for how the grain rhythm speeds up too.</p>
      <a href="#Oscillators">Build a tone from harmonics</a>
    </details>`;
  const sound = journeyTone();
  const audio = player(() => sound.data, () => sound.rate, false, { controls: false });
  $("journey-listen").onclick = () => audio.play();
  $("journey-stop").onclick = audio.stop;
  $("journey-inspect").onclick = () => handoff(sound, "Microscope");
  $("journey-shape").onclick = () => handoff(sound, "Granular");
  $("journey-rack").onclick = () => openArrangement(arrangement("firefly"));
}
