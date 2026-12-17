export const waveforms = ["sine", "triangle", "sawtooth", "square"] as const;
export type Waveform = typeof waveforms[number];

export interface OscillatorSettings {
  wave: Waveform;
  level: number;
  octave: number;
  semitone: number;
  fine: number;
}

export interface VoiceSettings {
  oscillators: [OscillatorSettings, OscillatorSettings];
  detune: number;
  mono: boolean;
}

export const voiceCount = 8;
export const fade = 0.008;
export const noteFrequency = (note: number) => 440 * 2 ** ((note - 69) / 12);
export const tuning = (osc: OscillatorSettings) => 1200 * osc.octave + 100 * osc.semitone + osc.fine;

export interface VoiceGate {
  start(time: number, velocity?: number): void;
  release(time: number): number;
  silence(time: number): void;
  dispose(): void;
}

// Release tails yield first. Within each class, steal the oldest voice.
export function selectVoice<T extends { until: number; token?: string; order: number }>(
  voices: readonly T[], time: number,
): T {
  return voices.find(voice => !voice.token && voice.until <= time) ??
    voices.reduce((best, voice) => {
      if (Boolean(voice.token) !== Boolean(best.token)) return voice.token ? best : voice;
      return voice.order < best.order ? voice : best;
    });
}

export function createVoices(
  audio: BaseAudioContext,
  initial: VoiceSettings,
  connect: (mix: GainNode, pitch: readonly AudioParam[]) => VoiceGate,
) {
  let settings = initial;
  let order = 0;
  const held = new Map<string, number>();
  function makeVoice() {
    const mix = audio.createGain();
    const banks = [0, 1].map(() => {
      const pitch = audio.createConstantSource();
      const level = audio.createGain();
      level.connect(mix);
      const waves = waveforms.map(wave => {
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        oscillator.type = wave;
        oscillator.frequency.value = 0;
        gain.gain.value = 0;
        pitch.connect(oscillator.frequency);
        oscillator.connect(gain).connect(level);
        oscillator.start();
        return { oscillator, gain, wave };
      });
      pitch.start();
      return { pitch, level, waves };
    });
    return {
      banks, mix, gate: connect(mix, banks.flatMap(bank => bank.waves.map(wave => wave.oscillator.detune))),
      token: undefined as string | undefined,
      note: 69, order: 0, until: 0, starts: 0,
    };
  }
  const voices = Array.from({ length: voiceCount }, makeVoice);
  function tune(voice: typeof voices[number], time: number, immediate: boolean, cancelAt = audio.currentTime) {
    voice.banks.forEach(({ pitch, level, waves }, index) => {
      const osc = settings.oscillators[index];
      const hz = noteFrequency(voice.note + (tuning(osc) + index * settings.detune) / 100);
      pitch.offset.cancelScheduledValues(cancelAt);
      if (immediate) pitch.offset.setValueAtTime(hz, time);
      else pitch.offset.setTargetAtTime(hz, time, fade);
      level.gain.setTargetAtTime(osc.level / 2, time, fade);
      for (const wave of waves)
        wave.gain.gain.setTargetAtTime(Number(wave.wave === osc.wave), time, fade);
    });
  }
  function start(token: string, note: number) {
    const now = audio.currentTime;
    const pool = settings.mono ? voices.slice(0, 1) : voices;
    const voice = selectVoice(pool, now);
    const occupied = !!voice.token || voice.until > now;
    if (occupied) voice.gate.silence(now);
    const time = now + (occupied ? fade : 0);
    voice.token = token;
    voice.note = note;
    voice.order = ++order;
    voice.starts = time;
    tune(voice, time, true);
    voice.gate.start(time);
  }
  function noteOn(token: string, note: number) {
    if (held.has(token)) return;
    const oldest = held.keys().next().value;
    if (held.size >= 128 && oldest !== undefined) noteOff(oldest);
    held.set(token, note);
    start(token, note);
  }
  function noteOff(token: string) {
    held.delete(token);
    const voice = voices.find(candidate => candidate.token === token);
    if (!voice) return;
    const fallback = settings.mono ? [...held].at(-1) : undefined;
    if (fallback) {
      start(...fallback);
      return;
    }
    const time = audio.currentTime;
    voice.until = time < voice.starts ? time + fade : voice.gate.release(time);
    if (time < voice.starts) voice.gate.silence(time);
    voice.token = undefined;
  }
  function panic() {
    held.clear();
    for (const voice of voices) {
      voice.gate.silence(audio.currentTime);
      voice.token = undefined;
      voice.until = audio.currentTime + fade;
    }
  }
  return {
    noteOn, noteOff, panic,
    scheduleNote(note: number, time: number, duration: number, velocity = 1) {
      const voice = voices.find(candidate => !candidate.token && candidate.until <= time);
      if (!voice) return;
      voice.note = note;
      voice.starts = time;
      tune(voice, time, true, time);
      voice.gate.start(time, velocity);
      voice.until = voice.gate.release(time + duration);
    },
    update(next: VoiceSettings) {
      const changedMode = next.mono !== settings.mono;
      settings = next;
      if (changedMode) {
        const notes = [...held].slice(next.mono ? -1 : -voiceCount);
        const now = audio.currentTime;
        for (const voice of voices) {
          voice.gate.silence(now);
          voice.token = undefined;
          voice.until = now + fade;
        }
        for (const [token, note] of notes) start(token, note);
      }
      for (const voice of voices)
        tune(voice, Math.max(audio.currentTime, voice.starts), audio.currentTime < voice.starts);
    },
    dispose() {
      for (const { banks, mix, gate } of voices) {
        gate.dispose();
        mix.disconnect();
        for (const { waves, level, pitch } of banks) {
          pitch.stop();
          pitch.disconnect();
          level.disconnect();
          for (const { oscillator, gain } of waves) {
            oscillator.stop();
            oscillator.disconnect();
            gain.disconnect();
          }
        }
      }
    },
  };
}
