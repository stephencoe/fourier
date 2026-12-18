import { comparisonLevels } from "./reference-analysis.js";

export interface ComparisonClip {
  rate: number;
  data: Float32Array;
  level: Parameters<typeof comparisonLevels>[0][number];
}

export function comparisonTransport(audio: AudioContext, selection: [ComparisonClip, ComparisonClip], loop: boolean,
  match: boolean, initial: number, ended: () => void) {
  const { gains, matched } = comparisonLevels(selection.map(clip => clip.level), match);
  const duration = Math.max(...selection.map(clip => clip.data.length / clip.rate));
  const start = audio.currentTime + .015;
  let active = true;
  const voices = selection.map((clip, i) => {
    const buffer = audio.createBuffer(1, Math.ceil(duration * clip.rate), clip.rate);
    const data = buffer.getChannelData(0);
    data.set(clip.data);
    const fade = Math.max(1, Math.min(Math.floor(clip.rate * .005), Math.floor(clip.data.length / 2)));
    for (let j = 0; j < fade; j++) {
      data[j] *= j / fade;
      data[clip.data.length - j - 1] *= j / fade;
    }
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.loop = loop;
    source.loopEnd = duration;
    const gain = audio.createGain();
    gain.gain.value = initial === i ? gains[i] : 0;
    source.connect(gain).connect(audio.destination);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      if (i === 0 && active) { active = false; ended(); }
    };
    source.start(start);
    return { source, gain };
  });
  return {
    matched,
    select(side: number) {
      for (const [i, { gain }] of voices.entries()) {
        gain.gain.setTargetAtTime(i === side ? gains[i] : 0, audio.currentTime, .004);
      }
    },
    stop() {
      if (!active) return;
      active = false;
      for (const { source, gain } of voices) {
        gain.gain.setTargetAtTime(0, audio.currentTime, .003);
        source.stop(audio.currentTime + .016);
      }
    },
  };
}
