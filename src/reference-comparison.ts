import { importAudio } from "./audio-source.js";
import { audioLevel, pitchMaximum, pitchMinimum, referenceAnalysis, spectrumTop } from "./reference-analysis.js";
import { comparisonTransport, type ComparisonClip } from "./reference-transport.js";
import { $, chart, context, plotColour, routeSignal } from "./ui.js";
import { connectRegion, waveformRegionMarkup } from "./waveform-region.js";
import { handoff, soundAsset, workspace, type SoundAsset } from "./workspace.js";

const sides = ["Reference", "Candidate"];
const keys = ["reference-", "candidate-"];
type Point = { x: number; y: number };

function traces(id: string, lines: Point[][]) {
  const canvas = $<HTMLCanvasElement>(id);
  const c = canvas.getContext("2d")!;
  const { width, height } = canvas;
  c.clearRect(0, 0, width, height);
  c.strokeStyle = plotColour("trace");
  c.globalAlpha = .2;
  c.lineWidth = 1;
  for (let i = 1; i < 8; i++) {
    c.beginPath(); c.moveTo(i * width / 8, 0); c.lineTo(i * width / 8, height); c.stroke();
  }
  for (let i = 1; i < 4; i++) {
    c.beginPath(); c.moveTo(0, i * height / 4); c.lineTo(width, i * height / 4); c.stroke();
  }
  c.globalAlpha = 1;
  lines.forEach((line, i) => {
    c.strokeStyle = plotColour(i === 0 ? "trace" : "trace-accent");
    c.lineWidth = 2.5;
    c.setLineDash(i === 0 ? [] : [7, 4]);
    c.beginPath();
    let continuous = false;
    for (const { x, y } of line) {
      if (!Number.isFinite(y)) { continuous = false; continue; }
      const horizontal = x * width, vertical = height * (1 - y);
      if (continuous) c.lineTo(horizontal, vertical);
      else { c.moveTo(horizontal, vertical); c.lineTo(horizontal + .6, vertical); }
      continuous = true;
    }
    c.stroke();
  });
  c.setLineDash([]);
}

export function referenceComparison() {
  const signal = routeSignal();
  const transfer = workspace();
  const candidate = transfer?.target === "Microscope/Compare" ? transfer : undefined;
  $("content").innerHTML = `
    <h1>Reference comparison</h1>
    <div class="row transport" role="group" aria-label="Comparison playback">
      <button id="compare-a" disabled aria-pressed="false">Play A · Reference</button>
      <button id="compare-b" disabled aria-pressed="false">Play B · Candidate</button>
      <button id="compare-stop">Stop</button>
      <label><input id="compare-loop" type="checkbox" checked> Loop</label>
      <label><input id="compare-match" type="checkbox" checked> Match RMS level</label>
    </div>
    <a href="#Microscope">Back to Audio microscope</a>
    <p id="compare-status" role="status">Choose both audio sources, then switch between A and B.</p>
    <div class="synth-controls">
      ${sides.map((side, i) => `<section aria-label="${side}">
        <h2>${side}</h2><label>Open local audio <input id="${keys[i]}file" type="file" accept="audio/*,.wav,.mp3,.flac,.ogg"></label>
        ${i === 0 && candidate && candidate.sound.id !== candidate.original.id &&
          candidate.sound.originId === candidate.original.id
          ? '<button id="compare-original">Use candidate’s original as reference</button>' : ''}
        <p id="${keys[i]}name"></p><div class="row"><button id="${keys[i]}clear" hidden>Clear ${side.toLowerCase()}</button>
        <button id="${keys[i]}inspect" hidden>Inspect ${side.toLowerCase()} selection</button></div>
        <div id="${keys[i]}region" hidden>${waveformRegionMarkup(keys[i])}</div>
      </section>`).join("")}
    </div>
    <p>Trim each take to the same event. A and B share a playback clock. A shorter selection leaves silence at the end of the loop.</p>
    <div id="compare-plots" hidden>
      <p>Solid line · A reference. Dashed line · B candidate. Charts show the original selection levels.</p>
      <div class="synth-controls">
        ${chart("compare-wave", "Waveform")}${chart("compare-spectrum", "Harmonic spectrum")}
        ${chart("compare-envelope", "Amplitude envelope")}${chart("compare-pitch", "Pitch contour")}
      </div>
      <p id="compare-confidence"></p>
    </div>
    <details><summary>Read the measurements</summary>
      <p>Waveform shows min and max per time bin. Envelope shows RMS per bin. Spectrum averages up to 16 Hann-windowed FFTs across the selection; peaks show spectral energy at harmonics, partials and noise. The pitch trace shows periodicity estimates from 55 to 1,000 Hz. Gaps mark insufficient signal or periodicity. Confidence is a periodicity score, so chords, drums and mixed music can show ambiguous pitches or strong estimates from another instrument.</p>
      <p>RMS matching uses the selected audio and peak headroom. It measures signal energy and can sound unequal with different spectra, silences or transients. Recordings stay on this device. Local files are limited to 8 MiB and 30 seconds and compared in mono.</p>
    </details>`;
  const status = $("compare-status");
  const controls = ["compare-a", "compare-b"].map(id => $<HTMLButtonElement>(id));
  const check = (id: string) => $<HTMLInputElement>("compare-" + id).checked;
  const assets: (SoundAsset | undefined)[] = [undefined, undefined];
  const selections: (ComparisonClip | undefined)[] = [undefined, undefined];
  const revisions = [0, 0];
  let playback: ReturnType<typeof comparisonTransport> | undefined;
  let analysisTimer: ReturnType<typeof setTimeout>;
  function mark(side = -1) {
    controls.forEach((button, i) => button.setAttribute("aria-pressed", String(side === i)));
  }
  function stop() {
    playback?.stop();
    playback = undefined;
    mark();
  }
  signal.addEventListener("abort", () => { clearTimeout(analysisTimer); stop(); }, { once: true });
  window.addEventListener("pagehide", stop, { signal });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); }, { signal });
  $("compare-stop").onclick = () => { stop(); status.textContent = "Stopped."; };

  function updatePlots() {
    const ready = selections.filter(clip => clip !== undefined);
    const duration = Math.max(0, ...ready.map(clip => clip.data.length / clip.rate));
    const maxPeak = Math.max(.001, ...ready.map(clip => clip.level.peak));
    const results = selections.map(clip => clip && referenceAnalysis(clip.data, clip.rate));
    if (!duration) return;
    $("compare-waveTitle").textContent = `Waveform · ±${maxPeak.toFixed(3)} · 0–${duration.toFixed(2)} s`;
    $("compare-spectrumTitle").textContent = `Harmonic spectrum · 0–${spectrumTop / 1000} kHz · −90 to 0 dBFS`;
    $("compare-envelopeTitle").textContent = `RMS envelope · 0–${maxPeak.toFixed(3)} · 0–${duration.toFixed(2)} s`;
    $("compare-pitchTitle").textContent = `Pitch contour · ${pitchMinimum}–${pitchMaximum} Hz (log) · 0–${duration.toFixed(2)} s`;
    traces("compare-wave", results.map(result => result?.waveform.flatMap(({ time, low, high }) => [
      { x: time / duration, y: .5 + low / (2 * maxPeak) }, { x: time / duration, y: .5 + high / (2 * maxPeak) },
    ]) ?? []));
    traces("compare-spectrum", results.map(result => result ? Array.from(result.spectrum, (db, i) =>
      ({ x: (i + .5) / result.spectrum.length, y: 1 + Math.min(0, db) / 90 })) : []));
    traces("compare-envelope", results.map(result => result?.envelope.map(point =>
      ({ x: point.time / duration, y: point.rms / maxPeak })) ?? []));
    traces("compare-pitch", results.map(result => result?.pitch.map(point =>
      ({ x: point.time / duration, y: point.hz ? Math.log(point.hz / pitchMinimum) / Math.log(pitchMaximum / pitchMinimum) : NaN })) ?? []));
    $("compare-confidence").textContent = results.flatMap((result, i) => {
      if (!result) return [];
      const pitched = result.pitch.filter(point => point.hz);
      return pitched.length ? [`${sides[i]} · ${pitched.length}/${result.pitch.length} windows with pitch · mean confidence ${Math.round(
        100 * pitched.reduce((sum, point) => sum + point.confidence, 0) / pitched.length)}%`]
        : [`${sides[i]} · no confident pitch in the selected region`];
    }).join(" • ");
  }

  function update() {
    stop();
    const ready = selections.every(clip => clip && clip.data.length / clip.rate >= .02);
    controls.forEach(control => { control.disabled = !ready; });
    $("compare-plots").hidden = !selections.some(Boolean);
    status.textContent = ready ? "Ready. Choose A or B."
      : selections.every(Boolean) ? "Select at least 20 ms of each recording." : "Choose both audio sources to compare.";
    clearTimeout(analysisTimer);
    analysisTimer = setTimeout(updatePlots, 90);
  }

  const regions = keys.map((prefix, i) => connectRegion((first, last) => {
    const asset = assets[i]!;
    const data = asset.data.subarray(first, last);
    selections[i] = { rate: asset.rate, data, level: audioLevel(data) };
    update();
  }, prefix));

  function load(i: number, asset: SoundAsset) {
    assets[i] = asset;
    $(keys[i] + "region").hidden = false;
    $(keys[i] + "clear").hidden = $(keys[i] + "inspect").hidden = false;
    regions[i].load(asset);
    $(keys[i] + "name").textContent = `${asset.name} · ${asset.duration.toFixed(2)} s`;
  }

  keys.forEach((key, i) => {
    const file = $<HTMLInputElement>(key + "file");
    file.onchange = async () => {
      const picked = file.files?.[0];
      file.value = "";
      if (!picked) return;
      const request = ++revisions[i];
      file.disabled = true;
      status.textContent = "Reading audio…";
      try {
        const { data, rate } = await importAudio(picked);
        if (!signal.aborted && request === revisions[i]) load(i, soundAsset(picked.name, data, rate, "file"));
      } catch (error) {
        if (!signal.aborted && request === revisions[i]) status.textContent = (error as Error).message;
      } finally { file.disabled = false; }
    };
    $(key + "inspect").onclick = () => {
      const asset = assets[i]!;
      const [first, last] = regions[i].frames();
      const selected = first === 0 && last === asset.data.length ? asset : soundAsset(
        asset.name + " selection", asset.data.slice(first, last), asset.rate, "experiment", asset,
        `Comparison selection: ${(first / asset.rate).toFixed(3)}–${(last / asset.rate).toFixed(3)} s`);
      handoff(selected, "Microscope", asset);
    };
    $(key + "clear").onclick = () => {
      revisions[i]++;
      assets[i] = selections[i] = undefined;
      $(key + "region").hidden = $(key + "clear").hidden = $(key + "inspect").hidden = true;
      $(key + "name").textContent = "";
      update();
    };
  });

  function play(side: number) {
    if (controls[side].disabled) return;
    try {
      if (playback) playback.select(side);
      else {
        const audio = context();
        const current = comparisonTransport(audio, [selections[0]!, selections[1]!], check("loop"), check("match"), side, () => {
          playback = undefined;
          mark();
          status.textContent = "Finished.";
        });
        playback = current;
        void audio.resume().catch(() => {
          if (current !== playback) return;
          stop();
          status.textContent = "Audio unavailable.";
        });
      }
      mark(side);
      status.textContent = `Playing ${side === 0 ? "A" : "B"} · ${sides[side]}${playback.matched ? " · RMS matched" :
        check("match") ? " · level match unavailable for a silent selection" : ""}.`;
    } catch (error) { stop(); status.textContent = (error as Error).message; }
  }
  controls.forEach((button, i) => { button.onclick = () => play(i); });
  $("compare-loop").onchange = $("compare-match").onchange = update;
  if (candidate) {
    load(1, candidate.sound);
    const original = $("compare-original");
    if (original) original.onclick = () => load(0, candidate.original);
  }
}
