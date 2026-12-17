import { envelopeValue, renderSynthNote, startingPatch, type Envelope } from "./synth.js";
import { sampleFilters } from "./sample-shape.js";
import { $, player, routeSignal } from "./ui.js";

type Filter = { mode: typeof sampleFilters[number]; cutoff: number; resonance: number; bypass?: boolean };
type Shape = Envelope & { bypass?: boolean };
const held = .8;
const piano = { attack: .008, decay: .34, sustain: .13, release: .21 };
const organ = { attack: .015, decay: .048, sustain: 1, release: .04 };
const bowed = { attack: .58, decay: .24, sustain: .78, release: .55 };

export const envelopeLesson = `
  <details id="envelope-lesson"><summary>Why does the same note feel different?</summary>
    <p>How quickly does your sound wake up? How quickly does it settle down?
    How loud does it stay while you hold a key? How long does it take to disappear?</p>
    <canvas id="envelope-curve" width="640" height="180" role="img" aria-label="Amplitude envelope"></canvas>
    <p id="envelope-timing"></p>
    <div class="row"><button data-envelope="piano">Piano-like</button><button data-envelope="organ">Organ-like</button>
      <button data-envelope="bowed">Bowed</button><button data-envelope="current">Hear my shape</button><button id="envelope-stop">Stop comparison</button></div>
    <p>Make a sharp sound into a spooky ghost. Let it wake up slowly and linger after you let go.</p>
    <details><summary>Science · Why the sound changes</summary>
      <p>Attack is the time to rise. Decay is how long it takes to settle from that peak. Sustain is a level held
      while the key stays down. Release is the time to fade from the level at key-up. The comparisons use
      the same repeating oscillator so you can hear the effect of the shape.</p></details>
    <details><summary>Engineering · Gain over time</summary>
      <p>The engine multiplies the signal by a time-varying gain, y[n] = g[n] × x[n].
      Each linear segment interpolates between two scheduled gain values. Key-up starts the release from
      the gain reached at that instant. In the comparison the key is released after 0.8 seconds.</p></details>
    <p id="envelope-status" role="status"></p>
  </details>`;

export const filterLesson = `
  <details id="filter-lesson"><summary>Where did the bright sounds go?</summary>
    <p>Low-pass can sound like music through a wall. High-pass can make a sound thin like a small speaker.
    Band-pass can give it an old telephone sound. Resonance makes a band near the cutoff stand out.
    These are listening analogies. The digital filter models a frequency response.</p>
    <p>In <a href="#CircuitRC">Circuit 01</a>, a resistor slows the flow of charge into a capacitor.
    Increasing either value makes the output slower to follow fast changes and lowers the cutoff.
    Compare that gentle roll-off with the steeper Synth 01 filter.</p>
    <canvas id="filter-curve" width="640" height="180" role="img" aria-label="Filter frequency response"></canvas>
    <p id="filter-legend"></p>
    <div class="row"><button data-filter="dry">A · Original</button><button data-filter="current">B · My filter</button>
      <button data-filter="wall">Through the wall</button><button data-filter="door">Open the door</button><button id="filter-stop">Stop comparison</button></div>
    <p>Imagine this loop playing inside a nightclub. Try a low cutoff, then raise it slowly as you open the door.
    In <a href="#Rack">Rack</a>, give the cutoff two automation points and choose Linear to open it over several beats.</p>
    <details><summary>Science · Which frequencies get through?</summary>
      <p>Low-pass reduces high frequencies. High-pass reduces low frequencies. Band-pass keeps a range between the two.
      Resonance changes how strongly frequencies near the cutoff are emphasized. The sound source determines which of
      those frequencies you can hear.</p></details>
    <details><summary>Engineering · Frequency response</summary>
      <p>A biquad adds weighted current and past input samples and feeds back two past output samples.
      The response uses the browser's BiquadFilterNode at the current base settings, with magnitude shown as
      20 log₁₀ |H(f)|. It describes the stationary filter before envelope or LFO movement, drive and output processing.</p></details>
    <p id="filter-status" role="status"></p>
  </details>`;

function curve(id: string, x: (i: number) => number, y: (i: number) => number, guides: number[]) {
  const canvas = $<HTMLCanvasElement>(id);
  const ctx = canvas.getContext("2d")!;
  const { width, height } = canvas;
  const px = (value: number) => 16 + value * (width - 32);
  const py = (value: number) => 12 + (1 - value) * (height - 24);
  ctx.fillStyle = "#231b18";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "#77605a";
  for (const value of guides) {
    ctx.beginPath();
    ctx.moveTo(16, py(value));
    ctx.lineTo(width - 16, py(value));
    ctx.stroke();
  }
  ctx.strokeStyle = "#ff9a82";
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i <= 256; i++) ctx.lineTo(px(x(i)), py(y(i)));
  ctx.stroke();
}

function comparison(id: string, render: (example: string) => Promise<Float32Array>, stopOther: () => void) {
  const signal = routeSignal();
  const status = $(id + "-status");
  const audio = player(() => new Float32Array(1), () => 48000, false, { controls: false, level: .1, statusElement: status });
  let revision = 0;
  function stop() { revision++; audio.stop(); }
  $(id + "-stop").onclick = stop;
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); }, { signal });
  window.addEventListener("pagehide", stop, { signal });
  for (const button of $(id + "-lesson").querySelectorAll<HTMLButtonElement>(`[data-${id}]`)) {
    button.onclick = async () => {
      stop();
      stopOther();
      const token = revision;
      status.textContent = "Preparing comparison…";
      try {
        const samples = await render(button.dataset[id]!);
        if (!signal.aborted && token === revision) audio.play(samples);
      } catch {
        if (!signal.aborted && token === revision) status.textContent = "Audio comparison unavailable.";
      }
    };
  }
  return stop;
}

export function bindEnvelopeLesson(settings: () => Shape, stopOther = () => {}) {
  const stop = comparison("envelope", async example => {
    const patch = startingPatch();
    patch.oscillators[0].wave = "triangle";
    patch.volume = .85;
    const shapes = { piano, organ, bowed, current: settings() };
    patch.envelope = { bypass: false, ...shapes[example as keyof typeof shapes] };
    const { data } = await renderSynthNote(patch, 57);
    return data.map(sample => sample * 2);
  }, stopOther);
  function draw() {
    if (!$<HTMLDetailsElement>("envelope-lesson").open) return;
    const { attack, decay, sustain, release, bypass } = settings();
    const points: [number, number][] = bypass ? [[0, 0], [.008, 1]] :
      [[0, 0], [attack, 1], [attack + decay, sustain]];
    const end = held + (bypass ? .008 : release);
    const shape: [number, number][] = [...points.filter(([time]) => time < held),
      [held, envelopeValue(points, held)], [end, 0]];
    curve("envelope-curve", i => i / 256, i => envelopeValue(shape, i / 256 * end), [0, .5, 1]);
    $("envelope-timing").textContent = bypass ? "Amplitude envelope bypassed." :
      `Attack ${attack} s · decay ${decay} s · sustain ${Math.round(sustain * 100)}% · release ${release} s. Key-up at 0.8 s.`;
  }
  $("envelope-lesson").ontoggle = draw;
  return { draw, stop };
}

const rate = 48000;
const compareLength = 2.4;
function comparisonPhrase() {
  const pitches = [110, 110, 130.81, 146.83, 110, 164.81, 146.83, 130.81];
  return Float32Array.from({ length: rate * compareLength }, (_, i) => {
    const time = i / rate, index = Math.min(7, Math.floor(time / .3));
    const local = time - index * .3;
    const phase = 2 * Math.PI * local * pitches[index];
    let tone = 0;
    for (let harmonic = 1; harmonic <= 26; harmonic++) tone += Math.sin(harmonic * phase) / harmonic;
    return .38 * tone * Math.min(1, local / .01) * Math.min(1, (.3 - local) / .035);
  });
}
function configure(node: BiquadFilterNode, filter: Filter) {
  node.type = filter.mode;
  node.frequency.value = Math.min(filter.cutoff, node.context.sampleRate * .45);
  node.Q.value = filter.resonance;
}
export function bindFilterLesson(settings: () => Filter, stopOther = () => {}) {
  const stop = comparison("filter", async example => {
    const phrase = comparisonPhrase();
    const params = example === "current" ? settings() : { mode: "lowpass", cutoff: 240, resonance: .7 } as const;
    if (example === "dry" || ("bypass" in params && params.bypass)) return phrase;
    const audio = new OfflineAudioContext(1, phrase.length, rate);
    const filter = audio.createBiquadFilter();
    configure(filter, params);
    if (example === "door") filter.frequency.exponentialRampToValueAtTime(10000, compareLength);
    const source = audio.createBufferSource();
    source.buffer = audio.createBuffer(1, phrase.length, rate);
    source.buffer.getChannelData(0).set(phrase);
    source.connect(filter).connect(audio.destination);
    source.start();
    return (await audio.startRendering()).getChannelData(0);
  }, stopOther);
  let node: BiquadFilterNode | undefined;
  function draw() {
    if (!$<HTMLDetailsElement>("filter-lesson").open) return;
    const filter = settings();
    node ??= new OfflineAudioContext(1, 1, rate).createBiquadFilter();
    configure(node, filter);
    const frequencies = Float32Array.from({ length: 257 }, (_, i) => 20 * 1000 ** (i / 256));
    const magnitude = new Float32Array(frequencies.length);
    node.getFrequencyResponse(frequencies, magnitude, new Float32Array(frequencies.length));
    const scale = (db: number) => (Math.max(-60, Math.min(30, db)) + 60) / 90;
    curve("filter-curve", i => i / 256, i => scale(filter.bypass ? 0 : 20 * Math.log10(magnitude[i])), [0, scale(0), 1]);
    $("filter-legend").textContent = `20 Hz to 20 kHz · −60 to +30 dB · guide marks 0 dB · ${filter.bypass ? "bypassed" : filter.mode + " at " + filter.cutoff + " Hz"}`;
  }
  $("filter-lesson").ontoggle = draw;
  return { draw, stop };
}
