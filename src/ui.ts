export const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
export const value = (id: string) => $<HTMLInputElement>(id).valueAsNumber;
export function slider(
  id: string,
  title: string,
  min: number,
  max: number,
  current: number,
  step = 1,
) {
  return `<label>${title}<output id="${id}Out"></output><input id="${id}" type="range" min="${min}" max="${max}" value="${current}" step="${step}"></label>`;
}
export function labels() {
  document
    .querySelectorAll<HTMLInputElement>("input[type=range]")
    .forEach((el) => ($(el.id + "Out").textContent = el.value));
}
export function chart(id: string, title: string) {
  return `<figure><figcaption id="${id}Title">${title}</figcaption><canvas id="${id}" aria-labelledby="${id}Title" width="960" height="350"></canvas></figure>`;
}
export function plotColour(role: "trace" | "trace-accent") {
  return getComputedStyle(document.documentElement).getPropertyValue(`--${role}`).trim();
}
export function plot(id: string, x: Float32Array, bars = false) {
  const c = $<HTMLCanvasElement>(id).getContext("2d")!;
  c.clearRect(0, 0, 960, 350);
  c.fillStyle = plotColour("trace");
  c.globalAlpha = 0.22;
  for (let i = 0; i < 960; i += 60) c.fillRect(i, 0, 1, 350);
  for (let i = 25; i < 350; i += 50) c.fillRect(0, i, 960, 1);
  c.globalAlpha = 1;
  c.strokeStyle = plotColour(bars ? "trace-accent" : "trace");
  c.lineWidth = 3;
  c.beginPath();
  for (let i = 0; i < 960; i++) {
    const start = Math.floor((x.length * i) / 960),
      end = Math.max(start + 1, Math.floor((x.length * (i + 1)) / 960));
    let low = x[start],
      high = low;
    for (let j = start + 1; j < end; j++) {
      low = Math.min(low, x[j]);
      high = Math.max(high, x[j]);
    }
    if (bars) {
      c.moveTo(i, 350);
      c.lineTo(i, 350 - 320 * high);
    } else {
      c.lineTo(i, 175 - 155 * low);
      c.lineTo(i, 175 - 155 * high);
    }
  }
  c.stroke();
}
let ctx: AudioContext;
export function context() {
  if (!ctx || ctx.state === "closed") ctx = new AudioContext();
  return ctx;
}
// Decoding does not need an unlocked output device. Use a fixed sample rate
// so decoded memory and downstream DSP do not depend on the audio hardware.
export function decodeAudio(bytes: ArrayBuffer) {
  return new OfflineAudioContext(1, 1, 48000).decodeAudioData(bytes);
}
export const transport =
  '<div class="row transport" role="group" aria-label="Playback"><button id="play">Play</button><button id="stop">Stop</button><span role="status" id="status"></span></div>';
export function player(
  data: () => Float32Array,
  rate: () => number,
  loop = false,
) {
  let current: AudioBufferSourceNode | undefined, volume: GainNode;
  function stop() {
    if (!current) return;
    const t = ctx.currentTime;
    volume.gain.cancelScheduledValues(t);
    volume.gain.setTargetAtTime(0, t, 0.005);
    current.stop(t + 0.03);
    current = undefined;
    $("status").textContent = "Stopped";
  }
  let started = 0;
  function play(preview?: Float32Array, offset = 0) {
    stop();
    try {
      const ac = context();
      void ac.resume().catch(() => {
        stop();
        $("status").textContent = "Audio unavailable";
      });
      const samples = preview ?? data(),
        buf = ac.createBuffer(1, samples.length, rate());
      buf.getChannelData(0).set(samples);
      const source = ac.createBufferSource();
      source.buffer = buf;
      source.loop = loop && !preview;
      volume = ac.createGain();
      volume.gain.value = 0;
      const t = ac.currentTime,
        fade = Math.min(0.02, buf.duration / 3);
      volume.gain.linearRampToValueAtTime(0.12, t + fade);
      if (!source.loop) {
        volume.gain.setValueAtTime(0.12, t + buf.duration - fade);
        volume.gain.linearRampToValueAtTime(0, t + buf.duration);
      }
      const gain = volume;
      source.connect(gain).connect(ac.destination);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        if (current === source) {
          current = undefined;
          $("status").textContent = "Finished";
        }
      };
      started = ac.currentTime - offset;
      source.start(0, offset);
      current = source;
      $("status").textContent = "Playing";
    } catch {
      $("status").textContent = "Unable to play this sound";
    }
  }
  $("play").onclick = () => play();
  window.addEventListener("pagehide", stop);
  $("stop").onclick = stop;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
  });
  return {
    stop,
    play,
    phase: () =>
      current?.loop && current.buffer
        ? ((ctx.currentTime - started) / current.buffer.duration) % 1
        : -1,
    refresh: () => {
      if (current) play();
    },
  };
}
