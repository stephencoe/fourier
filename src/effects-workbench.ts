import { compressor, duck, dynamics, dynamicsFields, type Dynamics } from "./dynamics.js";
import { room, roomFields } from "./room.js";
import { sixteenth } from "./acid.js";
import { spectrum } from "./dsp.js";
import { defaultDrumKit, drumPatterns, drumRate, renderDrum } from "./drum-kit.js";
import { connectEffect, defaultDelay, defaultSaturation, delayFields, delaySeconds, effectTail, safeFeedback,
  saturationCurve, saturationFields, type EffectSettings } from "./effects.js";
import { sequence } from "./kit.js";
import { applyRackEffect, rackEffectTargets, takeRackEffect } from "./rack-ui.js";
import { builtinSound, soundPicker, soundSelector } from "./sound-selector.js";
import { $, chart, context, labels, onRouteExit, player, plot, routeSignal, slider, transport } from "./ui.js";
import { findSound, handoff, soundAsset, workspace, type SoundAsset } from "./workspace.js";

const rate = 48000;
const demoNames = ["Clap", "Chord stab", "Percussion loop", "Sustained bass"];
function demonstration(index: number) {
  if (index === 0) return builtinSound(1);
  if (index === 2) {
    const drums = defaultDrumKit.voices.map((voice,i) => renderDrum(voice, i + 1));
    const masks = drumPatterns[0].text.split(" ").map(step => Number.parseInt(step, 16));
    const rows = drums.map((_,i) => masks.map(mask => Number(Boolean(mask & 1 << i))).join(""));
    return soundAsset(demoNames[index], sequence(drums, rows, drumRate, 116), drumRate, "synthesis");
  }
  const chord = index === 1;
  const duration = chord ? .55 : 1.8;
  const data = Float32Array.from({ length: duration * rate }, (_, i) => {
    const t = i / rate;
    const frequencies = chord ? [220, 261.626, 329.628, 392] : [55, 110, 165];
    const sample = frequencies.reduce((sum, frequency, n) => sum + Math.sin(2 * Math.PI * frequency * t) / (1 + n), 0);
    const envelope = Math.min(t / .008, 1, (duration - t) / .025) * (chord ? Math.exp(-7 * t) : 1);
    return sample * envelope * .25;
  });
  return soundAsset(demoNames[index], data, rate, "synthesis");
}

async function render(data: Float32Array, sourceRate: number, effect: EffectSettings | undefined, bpm: number) {
  const tail = effect?.kind === "Reverb" ? effect.decay : effect?.kind === "Delay" ? effectTail : .04;
  const offline = new OfflineAudioContext(1, Math.ceil(rate * (data.length / sourceRate + tail)), rate);
  const buffer = offline.createBuffer(1, data.length, sourceRate);
  buffer.getChannelData(0).set(data);
  const source = offline.createBufferSource();
  source.buffer = buffer;
  connectEffect(offline, source, offline.destination, effect).tempo(0, sixteenth(bpm));
  source.start();
  return (await offline.startRendering()).getChannelData(0);
}

async function measure(data: Float32Array, sourceRate: number, p: Dynamics, bpm: number) {
  const offline = new OfflineAudioContext(4, Math.ceil(rate * data.length / sourceRate), rate);
  const merge = offline.createChannelMerger(4);
  merge.connect(offline.destination);
  function buffer(x:Float32Array, hz:number) {
    const b = offline.createBuffer(1,x.length,hz);
    b.getChannelData(0).set(x);
    const node = offline.createBufferSource();
    node.buffer = b;
    return node;
  }
  const input = buffer(data,sourceRate);
  const key = offline.createGain();
  if (p.kind === "Sidechain") {
    const kick = renderDrum(defaultDrumKit.voices[0],1);
    for(let t=0;t<data.length/sourceRate;t+=60/bpm) {
      const node=buffer(kick,drumRate);
      node.connect(key);
      node.start(t);
    }
  }
  const output = offline.createGain();
  const {detector,control}=dynamics(offline,input,output,p,key);
  output.connect(merge,0,0);
  detector.connect(merge,0,1);
  control.connect(merge,0,2);
  key.connect(merge,0,3);
  input.start();
  const result=await offline.startRendering();
  return Array.from({length:4},(_,i)=>result.getChannelData(i));
}

function rms(samples: Float32Array) {
  return Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / Math.max(1, samples.length));
}

function alignLevel(dry: Float32Array, wet: Float32Array, frames: number) {
  const dryRms = rms(dry.subarray(0, frames));
  const wetRms = rms(wet.subarray(0, frames));
  const ratio = wetRms > .000001 ? Math.min(2, Math.max(.5, dryRms / wetRms)) : 1;
  const peak = Math.max(dry.reduce((p,x) => Math.max(p, Math.abs(x)), 0),
    wet.reduce((p,x) => Math.max(p, Math.abs(x) * ratio), 0));
  const gain = Math.min(1, .95 / Math.max(.001, peak));
  return { dry: dry.map(sample => sample * gain), wet: wet.map(sample => sample * ratio * gain) };
}

export function effectsWorkbench() {
  const cases = [defaultDelay, defaultSaturation, room, compressor, duck];
  const editing = takeRackEffect();
  let effect: EffectSettings = editing?.settings ?? { ...defaultDelay };
  let tempo = editing?.bpm ?? 120;
  let sound = workspace()?.sound ?? demonstration(0);
  const targets = rackEffectTargets();
  $("content").innerHTML = `
    <h1>Effects Workbench</h1>
    ${transport}
    <div class="row">
      <button id="effect-clear">Clear tail</button>
      <label><input id="effect-bypass" type="checkbox"> Bypass · hear dry</label>
      <label>Effect <select id="effect-kind"><option>Delay</option><option>Saturation</option><option>Reverb</option><option>Compression</option><option>Sidechain</option></select></label>
    </div>
    <label>Demonstration <select id="effect-demo"><option value="">Choose a source</option>
      ${demoNames.map((name,i) => `<option value="${i}">${name}</option>`).join("")}</select></label>
    ${soundPicker}
    <div id="effect-params" class="synth-controls"></div>
    <p id="effect-reading" role="status"></p>
    <div id="effect-plots" class="synth-controls"></div>
    <div class="row">
      <button id="effect-inspect" disabled>Inspect processed sound</button>
      <label>Rack track <select id="effect-track"></select></label>
      <button id="effect-rack">Apply to Rack track</button>
    </div>
    <details open><summary>Intuition</summary><p>Choose Sidechain and listen for the bass breathing around the kick. Toggle Bypass. Try Reverb on a clap. Can you hear the room grow behind it? Turn one clap into a rhythm. Move the delay to three sixteenths and add feedback. Compare the echoes with Bypass. With Saturation, try a sustained bass and listen for the bright edge as you raise Drive.</p></details>
    <details><summary>Science</summary><p>Compression turns the sound down above a threshold. Sidechain lets the kick turn another part down. Reverb spreads three early reflections into a dense fading tail. Feedback sends part of each echo back into the delay. Damping removes high frequencies on every trip. Moving the delay read position changes the spacing of adjacent samples, which bends the pitch. Saturation rounds off peaks and creates extra harmonics.</p></details>
    <details><summary>Engineering</summary><p>The detector smooths absolute amplitude. A second one-pole filter smooths gain changes. Both time constants affect attack and recovery. Rack takes its key from all Kick lanes before mute and inserts. Without a Kick lane there is no ducking. A finite convolution uses seeded noise falling 60 dB over the chosen decay. The tempo clock sets the base delay in sixteenths. Web Audio performs the fractional delay. The impulse plot is an offline render of the same graph used in Rack. Repeat levels and spacing are measured from that render. Saturation uses a tanh transfer curve. The comparison matches RMS over the source window with bounded gain, and the wet playback render extends up to four seconds beyond the source. Source previews use the first six seconds.</p></details>`;
  const signal = routeSignal();
  const target = $<HTMLSelectElement>("effect-track");
  target.replaceChildren(...targets.map(({ id, name }) => new Option(name, String(id))));
  if (editing) target.value = String(editing.id);
  $<HTMLSelectElement>("effect-kind").value = effect.kind;
  $<HTMLInputElement>("effect-bypass").checked = editing?.bypass ?? false;
  $<HTMLButtonElement>("effect-rack").disabled = !targets.length;
  let dry = new Float32Array(1), wet = dry;
  let busy = true, playing = false, start = 0, timer = 0, generation = 0, playRevision = 0;
  const bypass = () => $<HTMLInputElement>("effect-bypass").checked;
  const playback = player(() => bypass() ? dry : wet, () => rate, false, { controls: false, level: .18, statusElement: $("status") });
  const picker = soundSelector(sound, selected => {
    sound = selected;
    stop();
    queue();
  }, () => stop());

  function stop() {
    playback.stop();
    playing = false;
    playRevision++;
  }
  function begin(offset = 0, clean = bypass()) {
    if (busy) return;
    const buffer = clean ? dry : wet;
    if (offset >= buffer.length / rate) { stop(); return; }
    start = context().currentTime - offset;
    playback.play(buffer, offset);
    playing = true;
    const revision = ++playRevision;
    window.setTimeout(() => { if (revision === playRevision) playing = false; }, (buffer.length / rate - offset) * 1000 + 50);
  }
  function compare(clean: boolean) {
    if (!playing) { $("status").textContent = clean ? "Dry" : "Effect on"; return; }
    begin(context().currentTime - start, clean);
  }
  function queue() {
    const revision = ++generation;
    busy = true;
    $<HTMLButtonElement>("play").disabled = true;
    $<HTMLButtonElement>("effect-inspect").disabled = true;
    window.clearTimeout(timer);
    timer = window.setTimeout(async () => {
      const selected = effect;
      const bpm = tempo;
      const source = sound.data.slice(0, sound.rate * 6);
      const fadeFrames = Math.min(source.length, Math.round(.012 * sound.rate));
      for (let i = 0; i < fadeFrames; i++) source[source.length - 1 - i] *= i / fadeFrames;
      try {
        const signals = selected.kind === "Compression" || selected.kind === "Sidechain"
          ? await measure(source,sound.rate,selected,bpm) : undefined;
        const [original, processed, impulse] = await Promise.all([
          render(source, sound.rate, undefined, bpm), signals?.[0] ?? render(source, sound.rate, selected, bpm),
          selected.kind === "Delay" || selected.kind === "Reverb" ? render(Float32Array.of(.8), rate, selected, bpm) : undefined,
        ]);
        if (signal.aborted || revision !== generation) return;
        ({ dry, wet } = alignLevel(original, processed, Math.round(source.length * rate / sound.rate)));
        if (signals) {
          const [result,detector,control,key] = signals;
          const reduction = control.map(x=>-x);
          plot("dyn-in",original.subarray(0,result.length));
          plot("dyn-env",detector,true);
          plot("dyn-reduction",reduction,true);
          plot("dyn-out",result);
          const max = reduction.reduce((a,b)=>Math.max(a,b),0);
          $("effect-reading").textContent = `Peak reduction ${(-20*Math.log10(1-max)).toFixed(1)} dB · plots before level matching`;
          for(let i=0;i<key.length;i++) {
            dry[i]+=key[i];
            wet[i]+=key[i];
            dry[i]*=.7;
            wet[i]*=.7;
          }
        } else if (selected.kind === "Reverb" && impulse) {
          plot("effect-impulse", impulse.map(x=>Math.min(1,Math.abs(x)*28)), true);
          $("effect-reading").textContent = `Room impulse · ${selected.decay} seconds · magnitude ×28, clipped for display`;
        } else if (selected.kind === "Delay" && impulse) {
          const seconds = delaySeconds(selected, sixteenth(bpm));
          const peaks = [];
          for (let repeat = 1; repeat <= 4; repeat++) {
            const centre = repeat * seconds * rate;
            const radius = Math.min(seconds * .45, .02 + repeat * selected.modulation / 1000) * rate;
            let position = -1, peak = 0;
            const end = Math.min(impulse.length, Math.ceil(centre + radius));
            for (let i = Math.floor(centre - radius); i < end; i++) {
              if (Math.abs(impulse[i]) > peak) { peak = Math.abs(impulse[i]); position = i; }
            }
            if (peak > .000001) peaks.push(`${(position / rate * 1000).toFixed(0)} ms · ${(20 * Math.log10(peak / .8)).toFixed(1)} dB`);
          }
          plot("effect-impulse", impulse.map(Math.abs), true);
          const feedback = safeFeedback(selected.feedback, seconds + selected.modulation / 1000);
          $("effect-reading").textContent = `Base echo: ${(seconds * 1000).toFixed(0)} ms. Effective feedback: ${feedback.toFixed(2)}. ${peaks.length ? "Measured repeats: " + peaks.join("; ") : "No repeats above the measurement floor."}`;
        } else if (selected.kind === "Saturation") {
          const curve = saturationCurve(selected);
          plot("effect-transfer", curve.map((sample, i) => sample * selected.mix + (i / 512 - 1) * (1 - selected.mix)));
          const peak = Math.max(.0001, ...spectrum(wet).slice(0, 1024));
          const scale = (data: Float32Array) => spectrum(data).slice(0, 1024)
            .map(bin => Math.max(0, 1 + 20 * Math.log10(Math.max(1e-7, bin / peak)) / 80));
          plot("effect-spectrum-dry", scale(dry), true);
          plot("effect-spectrum", scale(wet), true);
          $("effect-reading").textContent = "Dry and saturated spectra share a dB scale and show the first 85 ms.";
        }
        busy = false;
        $<HTMLButtonElement>("play").disabled = false;
        $<HTMLButtonElement>("effect-inspect").disabled = false;
      } catch (error) {
        if (!signal.aborted && revision === generation) $("effect-reading").textContent = (error as Error).message;
      }
    }, 85);
  }
  function updateControls() {
    if (effect.kind === "Compression" || effect.kind === "Sidechain") {
      const settings = effect;
      $("effect-params").innerHTML = dynamicsFields.map(([key,title,min,max,step]) =>
        slider("effect-"+key,title,min,max,settings[key],step)).join("");
      $("effect-plots").innerHTML = chart("dyn-in","Input") + chart("dyn-env","Detector envelope") +
        chart("dyn-reduction","Gain removed · 0 to 100%") + chart("dyn-out","Output");
      labels();
      queue();
      return;
    }
    if (effect.kind === "Reverb") {
      const settings = effect;
      $("effect-params").innerHTML = roomFields.map(([key,title,min,max,step]) =>
        slider("effect-"+key,title,min,max,settings[key],step)).join("");
      $("effect-plots").innerHTML = chart("effect-impulse","Early reflections and decay");
      labels();
      queue();
      return;
    }
    const delay = effect.kind === "Delay";
    $("effect-params").innerHTML = delay
      ? slider("effect-bpm", "Tempo (BPM)", 60, 180, tempo) + delayFields.map(([key,title,min,max,step]) =>
        slider("effect-" + key, title, min, max, (effect as typeof defaultDelay)[key], step)).join("")
      : saturationFields.map(([key,title,min,max,step]) =>
        slider("effect-" + key, title, min, max, (effect as typeof defaultSaturation)[key], step)).join("");
    $("effect-plots").innerHTML = delay ? chart("effect-impulse", "Rendered impulse response · 0–4 s")
      : chart("effect-transfer", "Transfer curve · input −1 to +1") +
        chart("effect-spectrum-dry", "Dry spectrum · 0–12 kHz") + chart("effect-spectrum", "Saturated spectrum · 0–12 kHz");
    labels();
    queue();
  }
  $("effect-params").oninput = event => {
    const field = event.target as HTMLInputElement;
    const key = field.id.slice("effect-".length);
    if (key === "bpm") tempo = field.valueAsNumber;
    else effect = { ...effect, [key]: field.valueAsNumber };
    labels();
    stop();
    queue();
  };
  $("effect-demo").onchange = () => {
    const option = $<HTMLSelectElement>("effect-demo").value;
    if (option !== "") picker.load(demonstration(Number(option)));
  };
  $("effect-kind").onchange = () => {
    effect = { ...cases[$<HTMLSelectElement>("effect-kind").selectedIndex] };
    if (effect.kind === "Sidechain") {
      $<HTMLSelectElement>("effect-demo").value = "3";
      picker.load(demonstration(3));
    }
    stop();
    updateControls();
  };
  $("effect-bypass").onchange = () => compare(bypass());
  $("effect-clear").onclick = () => { compare(true); $("status").textContent = "Tail cleared"; };
  $("play").onclick = () => { picker.stop(); begin(); };
  $("stop").onclick = () => { picker.stop(); stop(); };
  $("effect-rack").onclick = () => applyRackEffect(Number(target.value), effect, bypass());
  $("effect-inspect").onclick = () => {
    const processed = soundAsset(`${sound.name} · ${effect.kind}`, wet, rate, "experiment", sound, effect.kind);
    handoff(processed, "Microscope", findSound(sound.originId) ?? sound);
  };
  onRouteExit(() => { stop(); window.clearTimeout(timer); });
  updateControls();
}
