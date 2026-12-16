import { decodeAudio } from "./ui.js";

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
export async function importAudio(file: File) {
  if (!file.size) throw Error("This file is empty. Export the recording from your recorder and try again.");
  if (file.size > 8 * 1024 ** 2) throw Error("Choose an audio file up to 8 MiB.");
  const unsupported = "This browser could not read the audio in that file. Export it as PCM WAV or MP3 and try again.";
  const probe = new Audio();
  const url = URL.createObjectURL(file);
  try {
    let timeout: ReturnType<typeof setTimeout>;
    await new Promise<void>((resolve, reject) => {
      probe.onloadedmetadata = () => resolve();
      const error = () => reject(Error(unsupported));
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
    throw Error(unsupported);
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

