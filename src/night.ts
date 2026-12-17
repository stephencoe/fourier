import { glass, nightRack, spark } from "./dance.js";
import { connectEffect, defaultDelay } from "./effects.js";
import { openNative } from "./native-patch-ui.js";
import { guideMarkup, performanceGuide } from "./performance.js";
import { openArrangement } from "./rack-ui.js";
import { createSynth } from "./synth.js";
import { $, value } from "./ui.js";

export function night() {
  $("content").innerHTML = `
    <h1>002 · Night glass</h1>
    <p>How can a tiny tap fill the gaps between beats? Try the whole sound, then peel back a layer.</p>
    ${guideMarkup}
    <div class="row"><label>Build the pluck<select id="glass">
      <option>1 · Bright saw</option><option>2 · Add a high square</option>
      <option>3 · Shorten the sound</option><option>4 · Darken the tail</option>
      <option selected>5 · Add echoes</option></select></label>
      <button id="shape">Edit dry patch in Synth 01</button>
      <button id="arrange">Open in Rack</button></div>
    <p>Inspired by <a href="https://open.spotify.com/track/3XTefle3zvDkjgS1Fiq14A">Faithless · Insomnia ↗</a>.
    Our own sound and tune. The original studio settings are unknown.</p>
    <details><summary>Intuition · Leave a gap</summary>Turn off the backing and listen again. Try holding D instead of tapping it. Can you leave enough space for the echo to sound like another player?</details>
    <details><summary>Science · A bright edge</summary>The saw has a ladder of harmonics. A square one octave higher adds odd multiples of twice the base frequency. Tuning it nine cents sharp makes nearby harmonics drift against each other. The filter quickly hides the highs as the volume falls.</details>
    <details><summary>Engineering · Follow the signal</summary>Synth 01 shares a 8 ms attack and 190 ms decay between volume and cutoff. The filter starts at 680 Hz and sweeps up by 3500 cents. Rack gates each note for 70% of a sixteenth. The delay insert repeats after three sixteenths and stays separate from the patch.</details>`;
  const stage = () => $<HTMLSelectElement>("glass").selectedIndex;
  const clear = performanceGuide(spark,4,(tempo,listen,band) => {
    const rack = nightRack(stage(),tempo);
    for (const track of rack.tracks) track.mute = track.id === 5 ? !listen : !band;
    return rack;
  }, (audio,tempo) => {
    const input = audio.createGain();
    input.gain.value = .23;
    const fx = connectEffect(audio,input,audio.destination,stage() === 4 ? defaultDelay : undefined);
    fx.tempo(audio.currentTime,15/tempo);
    const synth = createSynth(audio,glass(stage(),"live").settings,input,false);
    return { ...synth, dispose() { synth.dispose(); fx.dispose(); input.disconnect(); } };
  });
  $("glass").onchange = clear;
  $("shape").onclick = () => openNative(glass(stage(),crypto.randomUUID()));
  $("arrange").onclick = () => openArrangement(nightRack(stage(),value("pace")));
}
