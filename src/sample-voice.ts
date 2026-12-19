import { sampleEnvelope, sampleFilters, type SampleShape } from "./sample-shape.js";

export const sampleMonitorLevel = .12;
export const sampleCeiling = .14;

export function stopSampleVoice(source: AudioBufferSourceNode, gain: GainNode, at: number, interruptedLevel?: number) {
  gain.gain.cancelScheduledValues(at);
  if (interruptedLevel !== undefined) gain.gain.linearRampToValueAtTime(interruptedLevel, at);
  gain.gain.setTargetAtTime(0, at, .005);
  source.stop(at + .03);
}

export function startSampleVoice(audio: BaseAudioContext, data: Float32Array, rate: number, {
  speed = 1, offset = 0, level = sampleMonitorLevel, loop = false, shape,
}: { speed?: number; offset?: number; level?: number; loop?: boolean; shape?: SampleShape }) {
  const buffer = audio.createBuffer(1, data.length, rate);
  buffer.getChannelData(0).set(data);
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = speed;
  source.loop = loop;
  const gain = audio.createGain();
  gain.gain.value = 0;
  const time = audio.currentTime;
  const duration = (buffer.duration - offset) / speed;
  const fade = Math.min(.02, duration / 3);
  gain.gain.linearRampToValueAtTime(level, time + fade);
  if (!loop) {
    gain.gain.setValueAtTime(level, time + duration - fade);
    gain.gain.linearRampToValueAtTime(0, time + duration);
  }
  let release: ((at: number) => void) | undefined;
  const filter = shape && audio.createBiquadFilter();
  const ceiling = shape && audio.createWaveShaper();
  if (shape && filter && ceiling) {
    filter.type = sampleFilters[shape.mode];
    filter.frequency.value = shape.cutoff;
    filter.Q.value = shape.resonance;
    const tail = Math.min(shape.release, duration / 3);
    const gate = duration - tail;
    gain.gain.cancelScheduledValues(time);
    sampleEnvelope(gain.gain, { ...shape, release: tail }, time, gate, level * .65);
    source.connect(filter).connect(gain);
    ceiling.curve = Float32Array.from({ length: 257 }, (_, i) => Math.min(sampleCeiling, Math.max(-sampleCeiling, i / 128 - 1)));
    gain.connect(ceiling).connect(audio.destination);
    release = at => {
      if (at >= time + gate) return;
      const elapsed = Math.max(0, at - time);
      const { attack, decay, sustain } = shape;
      const atRelease = elapsed < attack ? elapsed / attack :
        1 - (1 - sustain) * Math.min(1, (elapsed - attack) / decay);
      gain.gain.cancelScheduledValues(at);
      gain.gain.linearRampToValueAtTime(level * .65 * atRelease, at);
      const end = Math.min(time + duration, at + shape.release);
      gain.gain.linearRampToValueAtTime(0, end);
      source.stop(end);
    };
  } else source.connect(gain).connect(audio.destination);
  source.start(0, offset);
  return {
    source, gain, time, release,
    renderStop(at: number) {
      if (release) { release(at); return; }
      // Restore the interrupted fade before scheduling the existing stop fade offline.
      const interruptedLevel = at < fade ? level * at / fade :
        at > duration - fade ? level * (duration - at) / fade : undefined;
      stopSampleVoice(source, gain, at, interruptedLevel);
    },
    disconnect() { source.disconnect(); gain.disconnect(); filter?.disconnect(); ceiling?.disconnect(); },
  };
}
