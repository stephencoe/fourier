import { referenceComparison } from "./reference-comparison.js";
import { source, picker } from "./source.js";
import { spectrum } from "./dsp.js";
import { makeInstrument } from "./patch-ui.js";
import { spectralFixture, spectralHeight, spectralLimit, spectralSizes, spectralWidth,
  type SpectralRegion, type SpectralResult, type SpectralSize } from "./spectral.js";
import type { SpectralReply, SpectralRequest } from "./spectral-worker.js";
import { $, chart, transport, player, plot, routeSignal } from "./ui.js";
import { handoff, exportSound, findSound, rememberSound, saveSound, soundAsset, workspace, type SoundAsset } from "./workspace.js";

const clamp = (x: number, max: number) => Math.min(max, Math.max(0, x));
const operations = { attenuate: "Attenuate", isolate: "Isolate", freeze: "Freeze", shift: "Shift bins" };

export function microscope() {
  if (location.hash === "#Microscope/Compare") return referenceComparison();
  $("content").innerHTML = `
    <h1>Audio microscope</h1>
    ${transport}
    <div class="row"><a href="#Microscope/Compare">Compare local audio</a><button id="spectral-compare">Compare source selection</button></div>
    <p>Find a band in the spectrogram and change what you hear. Drag a rectangle or tap two opposite corners.</p>
    <div class="row"><label>Example <select id="spectral-fixture"><option value="">Current sound</option>
      <option value="chord">Original chord</option><option value="chirp">Rising chirp</option><option value="voice">Synthetic vowels</option></select></label>
      <label>Audition <select id="spectral-audition"><option value="dry">Dry selection</option><option value="wet">Processed selection</option></select></label>
      <button id="spectral-reset">Reset edits</button>
    </div>
    <div class="synth-controls" id="spectral-signals">
      <figure><figcaption id="mapTitle">Spectrogram</figcaption><div id="spectral-surface">
        <canvas id="map" aria-labelledby="mapTitle" width="${spectralWidth}" height="${spectralHeight}"></canvas>
        <div id="spectral-boxes" aria-hidden="true"></div>
      </div></figure>
      ${chart("bins", "Spectrum at selection start")}
    </div>
    <div class="row">
      <label>Display <select id="spectral-display"><option value="dry">Dry spectrogram</option><option value="wet">Processed spectrogram</option></select></label>
      <label>Top of display <select id="spectral-top"><option value="2000">2 kHz</option><option value="6000" selected>6 kHz</option>
        <option value="nyquist">Nyquist</option></select></label>
      <label>FFT size <select id="spectral-size">${spectralSizes.map(size =>
        `<option value="${size}" ${size === 2048 ? "selected" : ""}>${size}</option>`).join("")}</select></label>
    </div>
    <p id="spectral-resolution"></p>
    <div class="row"><button id="spectral-add">Add region</button><button id="spectral-remove" disabled>Remove region</button>
      <label>Region <select id="spectral-region" disabled></select></label></div>
    <div id="spectral-editor" class="synth-controls" hidden>
      <label>Start (s) <input type="number" step="any" id="spectral-from"></label>
      <label>End (s) <input type="number" step="any" id="spectral-to"></label>
      <label>Lowest frequency (Hz) <input type="number" step="any" id="spectral-low"></label>
      <label>Highest frequency (Hz) <input type="number" step="any" id="spectral-high"></label>
      <label>Operation <select id="spectral-operation">${Object.entries(operations).map(([id, label]) =>
        `<option value="${id}">${label}</option>`).join("")}</select></label>
      <label id="spectral-amount-label">Attenuation (dB) <input type="number" id="spectral-amount" min="-90" max="0" step="1"></label>
      <label id="spectral-shift-label" hidden>Shift (Hz) <input type="number" id="spectral-shift" step="1"></label>
    </div>
    <p id="spectral-message" role="status"></p>
    <div class="row"><button id="spectral-save">Save processed sound</button>
      <button id="spectral-patch">Play processed sound as an instrument</button>
      <button id="spectral-compare-processed">Compare processed sound</button>
      <button id="spectral-export">Export processed WAV</button></div>
    <details><summary>Source sound, recording and waveform selection</summary>${picker}</details>
    <details><summary>How spectral editing works</summary>
      <p>Each FFT bin represents a frequency k × sample rate / FFT size. Its magnitude is the strength and its phase describes where that oscillation is in its cycle. The inverse FFT combines the oscillations again. Keeping phase preserves timing and waveform shape.</p>
      <p>A finite frame cuts through waves and spreads their energy into neighbouring bins. A tapered window reduces this leakage and widens peaks. Longer windows separate nearby pitches but blur fast changes. Shorter windows show when an event happened with less pitch detail.</p>
      <p>Half-overlapped sine windows fade frames into one another. Overlap-add divides the sum by the total squared window weights, including at the padded edges. Edits act on frames by centre time in the order shown. Listen for changes extending about half a window beyond a time edge.</p>
      <p>Attenuation turns down the selected frequencies. Isolation keeps that band and removes other bins during its time range. Freeze holds the first frame’s magnitudes and advances phase using the preceding frame. Shift moves complex bins by the nearest whole-bin offset and drops frequencies past Nyquist or DC.</p>
      <p>Editing preserves the dry source. The saved version includes the selected source range and edit settings in its history. A playable sample captures the rendered sound. Edit the source and regions again here to make another version.</p>
    </details>`;

  const signal = routeSignal();
  const select = (id: string) => $<HTMLSelectElement>(id);
  const number = (id: string) => $<HTMLInputElement>(id);
  const message = $("spectral-message");
  const map = $<HTMLCanvasElement>("map");
  const surface = $("spectral-surface");
  const actions = ["spectral-save", "spectral-patch", "spectral-export", "spectral-compare-processed"].map(id => $<HTMLButtonElement>(id));
  const worker = new Worker(new URL("./spectral-worker.js", import.meta.url), { type: "module" });
  let input: Float32Array, rate: number, originalInput: SoundAsset;
  let result: SpectralResult | undefined, printed: SoundAsset | undefined;
  let regions: SpectralRegion[] = [], active = -1;
  let delay: ReturnType<typeof setTimeout>;
  let running = false, pending = false, stopRequested = false;
  let startAt: { t: number; hz: number } | undefined;
  let tapAt: typeof startAt;
  let originPointer: number | undefined;
  let rectangle: SpectralRegion | undefined;
  const playback = player(() => input, () => rate, false, { controls: false, statusElement: $("status") });
  const upper = () => select("spectral-top").value === "nyquist" ? rate / 2 : Math.min(rate / 2, Number(select("spectral-top").value));
  const size = () => Number(select("spectral-size").value) as SpectralSize;
  const length = () => input.length / rate;

  function boxes() {
    const matches = rectangle ? [...regions, rectangle] : regions;
    $("spectral-boxes").replaceChildren(...matches.map((region, i) => {
      const box = document.createElement("span");
      box.classList.toggle("selected", i === active || region === rectangle);
      box.style.left = `${100 * region.from / length()}%`;
      box.style.width = `${100 * (region.to - region.from) / length()}%`;
      box.style.top = `${100 - 100 * clamp(region.high, upper()) / upper()}%`;
      box.style.height = `${100 * (clamp(region.high, upper()) - clamp(region.low, upper())) / upper()}%`;
      return box;
    }));
  }
  function drawMap() {
    const ctx = map.getContext("2d")!;
    const data = select("spectral-display").value === "wet" ? result?.wetMap : result?.dryMap;
    if (!data) { ctx.clearRect(0, 0, spectralWidth, spectralHeight); return; }
    const pixels = ctx.createImageData(spectralWidth, spectralHeight);
    for (let y = 0; y < spectralHeight; y++) for (let x = 0; x < spectralWidth; x++) {
      const value = clamp(1 + Math.log10(data[y * spectralWidth + x]) / 4, 1);
      const offset = ((spectralHeight - 1 - y) * spectralWidth + x) * 4;
      pixels.data[offset] = 10 + 240 * value ** 2;
      pixels.data[offset + 1] = 22 + 180 * value;
      pixels.data[offset + 2] = 24 + 130 * value;
      pixels.data[offset + 3] = 255;
    }
    ctx.putImageData(pixels, 0, 0);
    const measured = select("spectral-display").value === "wet" ? result!.data : input;
    plot("bins", spectrum(measured, size()).slice(0, Math.ceil(upper() * size() / rate)).map(x =>
      clamp(1 + Math.log10(x) / 4, 1)), true);
  }
  function schedule() {
    clearTimeout(delay);
    if (!pending || running || signal.aborted) return;
    delay = setTimeout(() => {
      pending = false;
      stopRequested = false;
      running = true;
      const snapshot = input.slice();
      const request: SpectralRequest = { type: "render", input: snapshot, rate,
        config: { size: size(), upper: upper(), regions: structuredClone(regions) } };
      worker.postMessage(request, [snapshot.buffer]);
    }, 75);
  }
  function render() {
    pending = true;
    if (running && !stopRequested) {
      worker.postMessage({ type: "cancel" } satisfies SpectralRequest);
      stopRequested = true;
    }
    result = printed = undefined;
    for (const action of actions) action.disabled = true;
    message.textContent = "Updating spectrum…";
    $("mapTitle").textContent = `Spectrogram · 0–${upper()} Hz · 0–${length().toFixed(3)} s`;
    $("binsTitle").textContent = `Spectrum at selection start · 0–${upper()} Hz`;
    $("spectral-resolution").textContent = `${(rate / size()).toFixed(2)} Hz per bin · ${(1000 * size() / rate).toFixed(1)} ms per window · 50% overlap`;
    boxes();
    schedule();
  }
  worker.onmessage = ({ data }: MessageEvent<SpectralReply>) => {
    running = false;
    if (!pending && !stopRequested && !signal.aborted) {
      result = data.result;
      message.textContent = data.error ?? (result?.clipped ? `Processed output ready. Limited ${result.clipped} samples at full scale.` : "Processed output ready.");
      if (result) {
        for (const action of actions) action.disabled = false;
        drawMap();
      }
    }
    schedule();
  };
  worker.onerror = event => {
    running = false;
    message.textContent = event.message || "Spectral worker unavailable.";
  };
  signal.addEventListener("abort", () => { clearTimeout(delay); worker.terminate(); }, { once: true });

  function showEditor() {
    const region = regions[active];
    const menu = select("spectral-region");
    menu.replaceChildren(...regions.map((item, index) => new Option(`${index + 1} · ${operations[item.operation]}`, String(index))));
    menu.value = String(active);
    menu.disabled = !region;
    $<HTMLButtonElement>("spectral-remove").disabled = !region;
    $<HTMLButtonElement>("spectral-add").disabled = regions.length >= spectralLimit;
    $("spectral-editor").hidden = !region;
    if (!region) return;
    for (const key of ["from", "to", "low", "high", "amount", "shift"] as const) {
      const precision = key === "from" || key === "to" ? 4 : 2;
      number("spectral-" + key).value = String(Number(region[key].toFixed(precision)));
    }
    select("spectral-operation").value = region.operation;
    $("spectral-amount-label").hidden = region.operation !== "attenuate";
    $("spectral-shift-label").hidden = region.operation !== "shift";
  }
  function changeRegions() {
    playback.stop();
    showEditor();
    render();
  }
  function reset() {
    regions = [];
    active = -1;
    tapAt = startAt = rectangle = undefined;
    originPointer = undefined;
    changeRegions();
  }
  function normalized(region: SpectralRegion) {
    const dt = Math.min(length(), size() / (2 * rate)), df = rate / size();
    region.from = clamp(region.from, length() - dt);
    region.to = Math.max(region.from + dt, clamp(region.to, length()));
    region.low = clamp(region.low, rate / 2 - df);
    region.high = Math.max(region.low + df, clamp(region.high, rate / 2));
    region.shift = Math.max(-rate / 2, Math.min(rate / 2, region.shift));
    region.amount = Math.max(-90, Math.min(0, region.amount));
    return region;
  }
  function defaultRegion(): SpectralRegion {
    return { from: 0, to: length(), low: upper() * .1, high: upper() * .3, operation: "attenuate", amount: -36, shift: 300 };
  }
  $("spectral-add").onclick = () => {
    if (regions.length >= spectralLimit) return;
    active = regions.push(normalized(defaultRegion())) - 1;
    changeRegions();
  };
  $("spectral-remove").onclick = () => {
    if (active < 0) return;
    regions.splice(active, 1);
    active = Math.min(active, regions.length - 1);
    changeRegions();
  };
  select("spectral-region").onchange = () => { active = Number(select("spectral-region").value); showEditor(); boxes(); };
  for (const key of ["from", "to", "low", "high", "amount", "shift"] as const) {
    const field = number("spectral-" + key);
    field.onchange = () => {
      if (Number.isFinite(field.valueAsNumber)) {
        const updated = { ...regions[active], [key]: field.valueAsNumber };
        if (key === "to" && updated.to < updated.from) updated.from = updated.to;
        if (key === "high" && updated.high < updated.low) updated.low = updated.high;
        regions[active] = normalized(updated);
        changeRegions();
      } else showEditor();
    };
  }
  select("spectral-operation").onchange = () => {
    regions[active].operation = select("spectral-operation").value as SpectralRegion["operation"];
    changeRegions();
  };
  select("spectral-size").onchange = changeRegions;
  select("spectral-top").onchange = render;
  select("spectral-display").onchange = drawMap;
  select("spectral-audition").onchange = playback.stop;
  $("spectral-reset").onclick = reset;

  function point(event: PointerEvent) {
    const rect = surface.getBoundingClientRect();
    return { t: length() * clamp((event.clientX - rect.left) / rect.width, 1),
      hz: upper() * clamp((rect.bottom - event.clientY) / rect.height, 1) };
  }
  function drag(from: NonNullable<typeof startAt>, to: typeof from) {
    return normalized({ ...(regions[active] ?? defaultRegion()),
      from: Math.min(from.t, to.t), to: Math.max(from.t, to.t),
      low: Math.min(from.hz, to.hz), high: Math.max(from.hz, to.hz) });
  }
  surface.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    startAt = point(event);
    originPointer = event.pointerId;
    surface.setPointerCapture(event.pointerId);
  };
  surface.onpointermove = event => {
    if (!startAt || event.pointerId !== originPointer) return;
    rectangle = drag(startAt, point(event));
    boxes();
  };
  surface.onpointerup = event => {
    if (!startAt || event.pointerId !== originPointer) return;
    const end = point(event);
    const tapped = Math.abs(startAt.t - end.t) < length() * .016 && Math.abs(startAt.hz - end.hz) < upper() * .035;
    rectangle = undefined;
    if (tapped && !tapAt) {
      tapAt = end;
      message.textContent = "Tap the opposite corner.";
      boxes();
    } else {
      const region = drag(tapped && tapAt ? tapAt : startAt, end);
      tapAt = undefined;
      if (active < 0) active = regions.push(region) - 1;
      else regions[active] = region;
      changeRegions();
    }
    startAt = undefined;
    originPointer = undefined;
  };
  surface.onpointercancel = () => { startAt = rectangle = undefined; originPointer = undefined; boxes(); };

  const selector = source((samples, hz, asset) => {
    input = samples;
    rate = hz;
    originalInput = asset;
    reset();
  }, false, playback.stop);
  $("spectral-compare").onclick = () => handoff(selector.selection(), "Microscope/Compare");
  if (workspace()?.target !== "Microscope") {
    select("spectral-fixture").value = "chord";
    selector.load(soundAsset("Original chord", spectralFixture("chord"), 24000, "synthesis"));
  }
  select("spectral-fixture").onchange = () => {
    const kind = select("spectral-fixture").value as "" | "chord" | "chirp" | "voice";
    if (kind) selector.load(soundAsset({ chord: "Original chord", chirp: "Rising chirp", voice: "Synthetic vowels" }[kind],
      spectralFixture(kind), 24000, "synthesis"));
  };
  $("play").onclick = () => {
    selector.stop();
    const wet = select("spectral-audition").value === "wet";
    if (wet && !result) { $("status").textContent = "Waiting for processed audio."; return; }
    playback.play(wet ? result!.data : input);
  };
  $("stop").onclick = () => { selector.stop(); playback.stop(); };
  function print() {
    if (!result) return;
    const [start, end] = selector.frames();
    const original = findSound(originalInput.originId) ?? originalInput;
    rememberSound(original);
    printed ??= soundAsset(originalInput.name + " · spectral edit", result.data, rate, "experiment", originalInput,
      `STFT ${size()} samples · 50% overlap · source ${start}–${end} frames · edits ${JSON.stringify(regions)}`);
    return { sound: printed, original };
  }
  $("spectral-save").onclick = async () => {
    const pair = print();
    if (!pair) return;
    actions[0].disabled = true;
    try {
      await saveSound(pair.sound);
      if (!signal.aborted && pair.sound === printed) message.textContent = "Processed sound saved locally.";
    } catch (error) {
      if (!signal.aborted && pair.sound === printed) {
        message.textContent = (error as Error).message;
        actions[0].disabled = false;
      }
    }
  };
  $("spectral-compare-processed").onclick = () => {
    const pair = print();
    if (pair) handoff(pair.sound, "Microscope/Compare", pair.original);
  };
  $("spectral-export").onclick = () => { const pair = print(); if (pair) exportSound(pair.sound); };
  $("spectral-patch").onclick = () => {
    const pair = print();
    if (!pair) return;
    try { makeInstrument(pair.sound, pair.original); }
    catch (error) { message.textContent = (error as Error).message; }
  };
}
