export const drumNames = ["Kick", "Snare", "Closed hat", "Open hat", "Clap", "Tom", "Rimshot", "Cowbell"] as const;
export const drumWaves = ["sine", "triangle", "metal"] as const;
export const drumFilters = ["lowpass", "highpass"] as const;
export interface DrumVoice {
  wave: typeof drumWaves[number];
  filter: typeof drumFilters[number];
  tuning: number;
  decay: number;
  brightness: number;
  sweep: number;
  noise: number;
  drive: number;
  bursts: boolean;
}
export interface DrumKit { voices: DrumVoice[]; swing: number }

export const drumRanges = [
  ["tuning", "Tuning (Hz)", 30, 1600, 1],
  ["decay", "Decay (s)", .03, 1, .001],
  ["brightness", "Filter cutoff (Hz)", 100, 12000, 1],
  ["sweep", "Pitch sweep (Hz)", 0, 2400, 1],
  ["noise", "Noise balance", 0, 1, .01],
  ["drive", "Drive", 1, 5, .01],
] as const;

export const defaultDrumKit: DrumKit = {
  swing: 0,
  voices: [
    { wave: "sine", filter: "lowpass", tuning: 49, decay: .45, brightness: 950, sweep: 130, noise: .015, drive: 1.7, bursts: false },
    { wave: "triangle", filter: "highpass", tuning: 174, decay: .23, brightness: 480, sweep: 60, noise: .71, drive: 1.5, bursts: false },
    { wave: "metal", filter: "highpass", tuning: 540, decay: .072, brightness: 6100, sweep: 0, noise: .59, drive: 1.7, bursts: false },
    { wave: "metal", filter: "highpass", tuning: 540, decay: .4, brightness: 5800, sweep: 0, noise: .69, drive: 1.5, bursts: false },
    { wave: "sine", filter: "highpass", tuning: 200, decay: .27, brightness: 1100, sweep: 0, noise: 1, drive: 2.6, bursts: true },
    { wave: "sine", filter: "lowpass", tuning: 118, decay: .36, brightness: 1800, sweep: 100, noise: .035, drive: 1.4, bursts: false },
    { wave: "triangle", filter: "highpass", tuning: 790, decay: .085, brightness: 1100, sweep: 840, noise: .12, drive: 2.8, bursts: false },
    { wave: "metal", filter: "lowpass", tuning: 560, decay: .24, brightness: 4500, sweep: 0, noise: 0, drive: 2.1, bursts: false },
  ],
};

export const drumPatterns = [
  { name: "Disco", bpm: 116, swing: 0, text: "05! 00 08 00 13 00 04 00 05 00 08 00 13 04 00 80" },
  { name: "Garage", bpm: 132, swing: .28, text: "05 00 00 08 12! 04 00 01 04 00 81 00 12 04 40 00" },
  { name: "Techno", bpm: 144, swing: .08, text: "05! 04 08 04 11 04 08 00 05 24 08 04 11 04 08 48" },
] as const;

export const drumRate = 48000;
const sweepTime = .032;
export const drumFrequency = (voice: DrumVoice, t: number) => voice.tuning + voice.sweep * Math.exp(-t / sweepTime);

export function drumAmplitude(voice: DrumVoice, t: number) {
  if (t < 0 || t >= voice.decay) return 0;
  const transient = voice.bursts && t < .036 ? Math.exp(-(t % .012) / .004) : 1;
  return Math.min(t / .001, 1, (voice.decay - t) / .009) * Math.exp(-5 * t / voice.decay) * transient;
}

export function renderDrum(voice: DrumVoice, seed: number, rate = drumRate) {
  const samples = new Float32Array(Math.ceil(voice.decay * rate) + 1);
  const alpha = 1 - Math.exp(-2 * Math.PI * Math.min(rate * .45, voice.brightness) / rate);
  let low = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    const phase = 2 * Math.PI * (voice.tuning * t + voice.sweep * sweepTime * -Math.expm1(-t / sweepTime));
    const sine = Math.sin(phase);
    const tone = voice.wave === "sine" ? sine : voice.wave === "triangle" ? 2 / Math.PI * Math.asin(sine)
      : (sine + Math.sin(phase * 1.49) + Math.sin(phase * 2.13) + Math.sin(phase * 2.73)) / 4;
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const noise = seed / 2 ** 31 - 1;
    const input = tone * (1 - voice.noise) + noise * voice.noise;
    low += alpha * (input - low);
    const filtered = voice.filter === "lowpass" ? low : input - low;
    samples[i] = Math.tanh(filtered * voice.drive) * drumAmplitude(voice, t) * .32;
  }
  return samples;
}

export function createDrums(audio: BaseAudioContext, destination: AudioNode) {
  const cache = new Map<number, { voice: DrumVoice; buffer: AudioBuffer }>();
  const active = new Set<AudioBufferSourceNode>();
  const bus = audio.createGain();
  // All eight hits can coincide and long decays can overlap adjacent steps.
  const ceiling = audio.createWaveShaper();
  ceiling.curve = Float32Array.from({ length: 1025 }, (_, i) => .32 * Math.tanh((i - 512) / 200));
  bus.connect(ceiling).connect(destination);
  return {
    trigger(kit: DrumKit, mask: number, step: number, time: number, duration: number, accent = false) {
      const onset = time + (step % 2 ? duration * kit.swing : 0);
      for (const [index, voice] of kit.voices.entries()) {
        if (!(mask & 1 << index) || active.size >= 96) continue;
        let entry = cache.get(index);
        if (!entry || entry.voice !== voice) {
          const data = renderDrum(voice, index + 1);
          const buffer = audio.createBuffer(1, data.length, drumRate);
          buffer.getChannelData(0).set(data);
          entry = { voice, buffer };
          cache.set(index, entry);
        }
        const source = audio.createBufferSource();
        const level = audio.createGain();
        level.gain.value = accent ? .75 : .5;
        source.buffer = entry.buffer;
        source.connect(level).connect(bus);
        active.add(source);
        source.onended = () => { active.delete(source); source.disconnect(); level.disconnect(); };
        source.start(onset);
      }
    },
    dispose(time: number) {
      bus.disconnect();
      ceiling.disconnect();
      for (const source of active) source.stop(time);
      active.clear();
      cache.clear();
    },
  };
}
