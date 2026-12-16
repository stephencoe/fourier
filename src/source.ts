import { library, librarySound } from "./library.js";
import { handoff, soundAsset, workspace, type SoundAsset } from "./workspace.js";
import { routeSignal } from "./ui.js";
import { $, value, slider, labels, chart, plot, plotColour, decodeAudio } from "./ui.js";
export function fixture(sweep: boolean, rate = 48000) {
  return Float32Array.from({ length: rate * 3 }, (_, i) => {
    const t = i / rate;
    return sweep
      ? 0.8 * Math.sin(2 * Math.PI * (110 * t + 330 * t * t))
      : 0.85 *
          Math.exp(-6 * (t % 0.5)) *
          Math.sin(
            2 * Math.PI * t * [220, 330, 440, 550, 660, 880][Math.floor(2 * t)],
          );
  });
}
export function bounds(length: number, a: number, b: number) {
  const start = Math.floor((length * a) / 1000);
  return [
    start,
    Math.min(length, Math.max(start + 1, Math.ceil((length * b) / 1000))),
  ];
}
export const picker = `<div class="row"><button id="sweep">Rising chirp</button><button id="bells">Six plucks</button></div>
<label>Local WAV / MP3 · ≤ 8 MiB · ≤ 30 seconds<input type="file" id="file" accept=".wav,.mp3,audio/wav,audio/mpeg"></label>
<label>Library <select id="source-library"><option value="">Choose a sound</option>${library.map((item, i) => `<option value="${i}">${item.name}</option>`).join("")}</select></label>
<div class="row"><button id="send-source">Make a kit with selection</button></div><p role="status" id="message"></p>
${chart("source", "SOURCE")}<div class="grid">${slider("from", "Start · ‰", 0, 999, 0)}${slider("to", "End · ‰", 1, 1000, 1000)}</div>`;
export async function importAudio(file: File) {
  if (!/\.(wav|mp3)$/i.test(file.name) || file.size > 8 * 1024 ** 2)
    throw Error("Choose a WAV or MP3 file up to 8 MiB.");
  const probe = new Audio();
  const url = URL.createObjectURL(file);
  try {
    let timeout: ReturnType<typeof setTimeout>;
    await new Promise<void>((resolve, reject) => {
      probe.onloadedmetadata = () => resolve();
      const error = () => reject(Error("Could not read this file. Try PCM WAV or MP3."));
      timeout = setTimeout(error, 5000);
      probe.onerror = error;
      probe.preload = "metadata";
      probe.src = url;
    }).finally(() => clearTimeout(timeout));
    if (!(probe.duration > 0 && probe.duration <= 30)) throw Error("Choose an audio file no longer than 30 seconds.");
  } finally {
    probe.removeAttribute("src");
    probe.load();
    URL.revokeObjectURL(url);
  }
  const buffer = await decodeAudio(await file.arrayBuffer()).catch(() => {
    throw Error("Could not decode this file. Try PCM WAV or MP3.");
  });
  if (!(buffer.duration > 0 && buffer.duration <= 30) || buffer.numberOfChannels > 8)
    throw Error("Choose audio up to 30 seconds with eight channels or fewer.");
  const data = new Float32Array(buffer.length);
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const samples = buffer.getChannelData(ch);
    for (let i = 0; i < data.length; i++)
      data[i] += samples[i] / buffer.numberOfChannels;
  }
  return {
    data: data.map((x) =>
      Number.isFinite(x) ? Math.min(1, Math.max(-1, x)) : 0,
    ),
    rate: buffer.sampleRate,
  };
}
export function source(
  update: (selection: Float32Array, rate: number, asset: SoundAsset) => void,
  plucks = false,
) {
  let data: Float32Array,
    rate: number,
    name: string,
    revision = 0;
  let asset: SoundAsset;
  const signal = routeSignal();
  const from = $<HTMLInputElement>("from"),
    to = $<HTMLInputElement>("to"),
    file = $<HTMLInputElement>("file");
  function draw() {
    labels();
    const [a, b] = bounds(data.length, value("from"), value("to"));
    $("sourceTitle").textContent =
      `${name} · ${rate} Hz · ${(a / rate).toFixed(3)} – ${(b / rate).toFixed(3)} s`;
    plot("source", data);
    const c = $<HTMLCanvasElement>("source").getContext("2d")!;
    c.fillStyle = plotColour("trace-accent");
    c.globalAlpha = 0.24;
    c.fillRect((960 * a) / data.length, 0, (960 * (b - a)) / data.length, 350);
    c.globalAlpha = 1;
    update(data.subarray(a, b), rate, asset);
  }
  from.oninput = () => {
    if (+from.value >= +to.value) to.value = String(+from.value + 1);
    draw();
  };
  to.oninput = () => {
    if (+to.value <= +from.value) from.value = String(+to.value - 1);
    draw();
  };
  function load(sound: SoundAsset) {
    asset = sound;
    data = sound.data;
    rate = sound.rate;
    name = sound.name;
    from.value = "0";
    to.value = "1000";
    $("message").textContent = "";
    draw();
  }
  function preset(sweep: boolean) {
    revision++;
    load(soundAsset(sweep ? "Rising chirp" : "Six plucks", fixture(sweep), 48000, "synthesis"));
  }
  $("sweep").onclick = () => preset(true);
  $("bells").onclick = () => preset(false);
  const librarySelect = $<HTMLSelectElement>("source-library");
  librarySelect.onchange = () => {
    if (!librarySelect.value) return;
    revision++;
    const sound = librarySound(Number(librarySelect.value));
    load(soundAsset(sound.name, sound.data, sound.rate, "library"));
    $("message").textContent = sound.description;
  };
  $("send-source").onclick = () => {
    const [a, b] = bounds(data.length, value("from"), value("to"));
    const sound = a === 0 && b === data.length ? asset
      : soundAsset(asset.name + " selection", data.slice(a, b), rate, "experiment", asset, "Trim selection");
    handoff(sound, "Factory", asset);
  };
  file.onchange = async () => {
    const f = file.files?.[0];
    if (!f) return;
    const id = ++revision;
    file.value = "";
    file.disabled = true;
    $("message").textContent = "Decoding locally…";
    try {
      const result = await importAudio(f);
      if (!signal.aborted && id === revision) load(soundAsset(f.name, result.data, result.rate, "file"));
    } catch (error) {
      if (!signal.aborted && id === revision)
        $("message").textContent =
          `${error instanceof Error ? error.message : "Could not read this file."} Previous sound retained.`;
    } finally {
      file.disabled = false;
    }
  };
  const transfer = workspace();
  if (transfer?.target === (plucks ? "Granular" : "Microscope")) load(transfer.sound);
  else preset(!plucks);
}
