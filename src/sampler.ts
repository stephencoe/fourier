import { zoneSelector, type SamplerRecording, type SamplerSettings } from "./sampler-settings.js";

const buffers = new WeakMap<SamplerRecording, AudioBuffer>();
function bufferFor(audio: BaseAudioContext, recording: SamplerRecording) {
  let buffer = buffers.get(recording);
  if (!buffer) {
    buffer = audio.createBuffer(1, recording.data.length, recording.rate);
    buffer.getChannelData(0).set(recording.data);
    buffers.set(recording, buffer);
  }
  return buffer;
}

interface Voice {
  source: AudioBufferSourceNode;
  amp: GainNode;
  start: number;
  end: number;
  token?: string;
  release(time: number): void;
}

export function createSampler(audio: BaseAudioContext, destination: AudioNode, settings: SamplerSettings) {
  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = settings.filter.cutoff;
  filter.Q.value = settings.filter.resonance;
  if (!settings.filter.bypass) filter.connect(destination);
  const output = settings.filter.bypass ? destination : filter;
  let zoneAt = zoneSelector(settings.zones);
  const voices = new Set<Voice>();
  const sources = new Set<Voice>();
  let disposed = false;

  function trigger(note: number, velocity: number, time: number, duration?: number, token?: string, ended?: () => void) {
    if (disposed || velocity <= 0) return;
    const zone = zoneAt(note, Math.max(1, Math.min(127, Math.round(velocity * 127))));
    if (!zone) return;
    for (const voice of voices) if (voice.end <= time) voices.delete(voice);
    if (voices.size >= settings.polyphony) {
      // Keep already queued notes and bound allocations for dense simultaneous chords.
      const oldest = [...voices].find(voice => voice.start < time);
      if (!oldest) return;
      oldest.source.stop(time);
      voices.delete(oldest);
    }
    const recording = settings.recordings[zone.recording];
    const source = audio.createBufferSource();
    source.buffer = bufferFor(audio, recording);
    const speed = 2 ** ((note - zone.root + (zone.tune ?? 0) / 100) / 12);
    source.playbackRate.value = speed;
    if (zone.loop) {
      source.loop = true;
      source.loopStart = zone.loop.start / recording.rate;
      source.loopEnd = zone.loop.end / recording.rate;
    }
    const amp = audio.createGain();
    source.connect(amp).connect(output);
    const level = Math.min(1, velocity) * .28 * (zone.gain ?? 1);
    const { attack, decay, sustain, release } = settings.envelope;
    const naturalEnd = zone.loop ? Infinity : time + (zone.end - zone.start) / (recording.rate * speed);
    const gain = amp.gain;
    gain.setValueAtTime(zone.oneShot ? level : 0, time);
    if (!zone.oneShot) {
      gain.linearRampToValueAtTime(level, time + attack);
      gain.linearRampToValueAtTime(level * sustain, time + attack + decay);
    }

    const voice: Voice = {
      source, amp, start: time, end: naturalEnd, token,
      release(at) {
        if (zone.oneShot || at >= voice.end || voice.token === undefined && duration === undefined) return;
        voice.token = undefined;
        const elapsed = Math.max(0, at - time);
        const current = elapsed < attack ? elapsed / attack :
          1 - (1 - sustain) * Math.min(1, (elapsed - attack) / decay);
        gain.cancelScheduledValues(at);
        // Keep the part of any interrupted gain ramp that precedes note-off.
        gain.linearRampToValueAtTime(level * current, at);
        voice.end = Math.min(naturalEnd, at + release);
        gain.linearRampToValueAtTime(0, voice.end);
        source.stop(voice.end);
      },
    };
    voices.add(voice);
    sources.add(voice);
    source.onended = () => { voices.delete(voice); sources.delete(voice); source.disconnect(); amp.disconnect(); ended?.(); };
    source.start(time, zone.start / recording.rate);
    if (zone.oneShot) {
      const fade = Math.min(.005, (naturalEnd - time) * .1);
      gain.setValueAtTime(level, naturalEnd - fade);
      gain.linearRampToValueAtTime(0, naturalEnd);
      source.stop(naturalEnd);
    }
    else if (duration !== undefined && time + duration < naturalEnd) voice.release(time + duration);
    else if (!zone.loop) {
      const fade = Math.max(time, naturalEnd - .005);
      if (fade < time + attack + decay) {
        const elapsed = fade - time;
        const current = elapsed < attack ? elapsed / attack :
          1 - (1 - sustain) * (elapsed - attack) / decay;
        gain.cancelScheduledValues(fade);
        gain.linearRampToValueAtTime(level * current, fade);
      } else gain.setValueAtTime(level * sustain, fade);
      gain.linearRampToValueAtTime(0, naturalEnd);
      source.stop(naturalEnd);
    }
  }

  function noteOff(token: string) {
    for (const voice of voices) if (voice.token === token) voice.release(audio.currentTime);
  }

  return {
    setZones(zones: SamplerSettings["zones"]) { zoneAt = zoneSelector(zones); },
    noteOn(token: string, note: number, velocity = .7) {
      noteOff(token);
      trigger(note, velocity, audio.currentTime, undefined, token);
    },
    noteOff,
    scheduleNote(note: number, time: number, duration: number, velocity: number, ended?: () => void) {
      trigger(note, velocity, time, duration, undefined, ended);
    },
    dispose(time = audio.currentTime) {
      disposed = true;
      for (const voice of sources) {
        voice.source.stop(time);
        voice.amp.disconnect();
      }
      voices.clear();
      sources.clear();
      filter.disconnect();
    },
  };
}
