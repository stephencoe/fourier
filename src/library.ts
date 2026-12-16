export const libraryRate = 24000;
const tau = 2 * Math.PI;
type Signal = (t: number, i: number) => number;
const sine = (frequency: number, t: number) => Math.sin(tau * frequency * t);
function noise(i: number) {
  let bits = Math.imul(i + 1, 0x9e3779b1);
  bits = Math.imul(bits ^ (bits >>> 16), 0x85ebca6b);
  return (bits >>> 0) / 2 ** 31 - 1;
}
function render(seconds: number, signal: Signal) {
  const length = Math.round(seconds * libraryRate);
  return Float32Array.from({ length }, (_, i) => {
    const fade = Math.min(1, i / 48, (length - 1 - i) / 96);
    return 0.65 * fade * Math.tanh(signal(i / libraryRate, i));
  });
}
function burst(t: number, decay: number) {
  return t < 0 ? 0 : Math.exp(-t * decay);
}

export const library = [
  {
    id: "banana", name: "Robot banana", seconds: 0.95,
    description: "A synthetic banana-like voice. Compare the vowel bands and the gaps between syllables.",
    signal(t: number, i: number) {
      const syllable = Math.min(2, Math.floor(t * 3.2));
      const local = t * 3.2 - syllable;
      const pitch = 137 + 13 * syllable;
      const formants = syllable === 1 ? [750, 1450] : [510, 1190];
      let voice = 0;
      for (let harmonic = 1; harmonic <= 18; harmonic++) {
        const frequency = harmonic * pitch;
        const resonance = formants.reduce((sum, centre) => sum + Math.exp(-(((frequency - centre) / 155) ** 2)), 0);
        voice += sine(frequency, t) * (0.32 / harmonic + resonance * 0.25);
      }
      return Math.max(0, Math.sin(Math.PI * local)) * voice + noise(i) * burst(local, 38) * 0.15;
    },
  },
  {
    id: "clap", name: "Hand clap", seconds: 0.35,
    description: "Several close noise bursts show how a transient changes as hands meet.",
    signal: (t, i) => noise(i) * (burst(t, 90) + burst(t - 0.011, 70) + burst(t - 0.025, 44)),
  },
  {
    id: "glass", name: "Spoon on glass", seconds: 1.4,
    description: "Unevenly spaced resonances ring out at different rates.",
    signal: (t, i) => sine(1245, t) * burst(t, 4) + 0.5 * sine(2930, t) * burst(t, 8) + 0.35 * noise(i) * burst(t, 220),
  },
  {
    id: "band", name: "Rubber band", seconds: 0.8,
    description: "Listen for the falling pitch and harmonics after a pluck.",
    signal: (t) => burst(t, 8) * (sine(167, t) + 0.35 * sine(339, t)) + 0.5 * sine(230, t) * burst(t, 35),
  },
  {
    id: "break", name: "Pocket drum break", seconds: 2,
    description: "Compare the repeating kick with the higher snare and offbeat hats.",
    signal(t, i) {
      const step = Math.floor(t * 8), age = t % 0.125;
      const kickAge = t % 1;
      return (step % 8 < 3 ? sine(49, kickAge) * burst(kickAge, 22) : 0)
        + noise(i) * burst(age, step % 8 === 4 ? 34 : 100) * (step % 8 === 4 ? 0.74 : 0.26);
    },
  },
  {
    id: "bird", name: "Bird call", seconds: 1.2,
    description: "Short upward sweeps stand out in a time–frequency plot.",
    signal(t) {
      const age = t % 0.3;
      return Math.max(0, Math.sin(Math.PI * age / 0.14)) * (age < 0.14 ? sine(1570 + 5300 * age, age) : 0);
    },
  },
  {
    id: "drop", name: "Water droplet", seconds: 0.55,
    description: "A sliding resonance follows a very short impact.",
    signal: (t, i) => sine(640 + 1800 * t, t) * burst(t, 29) + 0.4 * noise(i) * burst(t, 180),
  },
  {
    id: "buzz", name: "Raspberry buzz", seconds: 0.65,
    description: "A wobbly buzz shows the difference between modulation and noise.",
    signal: (t, i) => burst(t, 3.5) * (0.8 * Math.tanh(4 * sine(72 + 25 * sine(3, t), t)) + noise(i) * 0.14),
  },
  {
    id: "tone", name: "Held synth note", seconds: 1.6,
    description: "A steady fundamental and two harmonics make a clear spectrum comparison.",
    signal: (t) => (sine(220, t) + 0.36 * sine(440, t) + 0.18 * sine(660, t)) * Math.min(1, t * 8, (1.6 - t) * 5),
  },
  {
    id: "hum", name: "Fan hum", seconds: 1.4,
    description: "A low rotating pulse sits below a bed of broadband noise.",
    signal: (t, i) => 0.29 * sine(60, t) + 0.15 * sine(120, t) + noise(i) * (0.2 + 0.08 * sine(9, t)),
  },
] satisfies Array<{ id: string; name: string; seconds: number; description: string; signal: Signal }>;

export function librarySound(index: number) {
  const item = library[index];
  return {
    id: item.id, name: item.name, description: item.description,
    rate: libraryRate, channels: 1, duration: item.seconds,
    provenance: "Original procedural synthesis", license: "CC0-1.0",
    data: render(item.seconds, item.signal),
  };
}
