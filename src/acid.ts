import { fade, noteFrequency } from "./synth-voice.js";

export interface AcidStep { note: number | null; accent: boolean; slide: boolean }
export interface AcidPatch {
  wave: "sawtooth" | "square";
  cutoff: number;
  resonance: number;
  depth: number;
  decay: number;
  gate: number;
  glide: number;
  drive: number;
  filter: boolean;
  accents: boolean;
  slides: boolean;
}

export const sixteenth = (bpm: number) => 15 / Math.min(180, Math.max(60, bpm));
export const acidPatch: AcidPatch = {
  wave: "sawtooth", cutoff: 310, resonance: 14, depth: 2900, decay: 0.115,
  gate: 0.62, glide: 0.067, drive: 2.9, filter: true, accents: true, slides: true,
};
export const acidPattern = "39! 39~ 51 . 46 39! . 42~ 44 39 . 51! 46~ 39 42 .";

export function parseAcidPattern(text: string): AcidStep[] {
  const tokens = text.trim().split(/\s+/);
  if (tokens.length !== 16) throw new Error("Enter 16 steps.");
  return tokens.map(parseAcidStep);
}

export function parseAcidStep(token: string): AcidStep {
  if (token === ".") return { note: null, accent: false, slide: false };
  const match = /^(\d{2})(!?)(~?)$/.exec(token);
  if (!match || Number(match[1]) < 24 || Number(match[1]) > 84)
    throw new Error("Use MIDI notes 24–84, optional ! then ~, or a dot.");
  return { note: Number(match[1]), accent: match[2] === "!", slide: match[3] === "~" };
}

export function articulation(steps: readonly AcidStep[], index: number, patch: AcidPatch) {
  const step = steps[index];
  const previous = steps[index - 1];
  const next = steps[index + 1];
  return {
    legato: patch.slides && step.note !== null && previous?.note != null && previous.slide,
    tie: patch.slides && step.slide && step.note !== null && next?.note != null,
    accent: patch.accents && step.accent,
  };
}

export const acidDecayTime = (decay: number, accent: boolean) => decay * (accent ? 0.27 : 0.4);

export function driveCurve(amount: number, ceiling = 0.62, bias = 0) {
  // Subtract the static offset so a silent input still maps to zero.
  // Normalizing by the larger excursion keeps both peaks within the ceiling.
  const offset = Math.tanh(bias);
  return Float32Array.from({ length: 1025 }, (_, i) => {
    const input = i / 512 - 1;
    return (Math.tanh(input * amount + bias) - offset) * ceiling / (1 + Math.abs(offset));
  });
}

export function createAcid(audio: BaseAudioContext, destination: AudioNode, initial: AcidPatch, start: number) {
  const saw = audio.createOscillator();
  const square = audio.createOscillator();
  saw.type = "sawtooth";
  square.type = "square";
  const sawLevel = audio.createGain();
  const squareLevel = audio.createGain();
  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  const dry = audio.createGain();
  const wet = audio.createGain();
  const gate = audio.createGain();
  gate.gain.value = 0;
  const envelope = audio.createConstantSource();
  envelope.offset.value = 0;
  const depth = audio.createGain();
  envelope.connect(depth).connect(filter.detune);
  const oscillatorBus = audio.createGain();
  saw.connect(sawLevel).connect(oscillatorBus);
  square.connect(squareLevel).connect(oscillatorBus);
  oscillatorBus.connect(dry).connect(gate);
  oscillatorBus.connect(filter).connect(wet).connect(gate);
  const drive = audio.createWaveShaper();
  drive.curve = driveCurve(1, 0.75);
  drive.oversample = "2x";
  const pre = audio.createGain();
  const shaped = audio.createGain();
  const clean = audio.createGain();
  const output = audio.createGain();
  output.gain.value = 0.22;
  gate.connect(clean).connect(output);
  gate.connect(pre).connect(drive).connect(shaped).connect(output);
  const analyser = audio.createAnalyser();
  analyser.fftSize = 2048;
  const ceiling = audio.createWaveShaper();
  ceiling.curve = Float32Array.from({ length: 1025 }, (_, i) =>
    Math.max(-0.24, Math.min(0.24, i / 512 - 1)));
  output.connect(ceiling).connect(analyser).connect(destination);
  let pitch = noteFrequency(39);
  const smooth = (param: AudioParam, value: number, immediate: boolean) => {
    if (immediate) param.value = value;
    else param.setTargetAtTime(value, audio.currentTime, fade);
  };
  function update(patch: AcidPatch, immediate = false) {
    smooth(sawLevel.gain, Number(patch.wave === "sawtooth"), immediate);
    smooth(squareLevel.gain, Number(patch.wave === "square"), immediate);
    smooth(filter.frequency, Math.max(90, Math.min(5000, patch.cutoff)), immediate);
    smooth(filter.Q, Math.max(0, Math.min(18, patch.resonance)), immediate);
    smooth(depth.gain, Math.max(0, Math.min(3600, patch.depth)), immediate);
    smooth(dry.gain, Number(!patch.filter), immediate);
    smooth(wet.gain, Number(patch.filter), immediate);
    smooth(pre.gain, Math.max(1, Math.min(6, patch.drive)), immediate);
    smooth(clean.gain, Number(patch.drive <= 1), immediate);
    smooth(shaped.gain, Number(patch.drive > 1), immediate);
  }
  update(initial, true);
  for (const source of [saw, square, envelope]) source.start(start);
  function note(note: number, patch: AcidPatch, time: number, duration: number,
    hold: number | undefined, legato: boolean, accent: boolean, level = accent ? 0.68 : 0.38) {
    const target = noteFrequency(note);
    for (const oscillator of [saw, square]) {
      oscillator.frequency.setValueAtTime(legato ? pitch : target, time);
      if (legato) oscillator.frequency.exponentialRampToValueAtTime(
        target, time + Math.min(patch.glide, duration * 0.85),
      );
    }
    pitch = target;
    gate.gain.setTargetAtTime(level, time, 0.003);
    if (!legato || accent) {
      envelope.offset.setTargetAtTime(accent ? 1.33 : 1, time, 0.002);
      envelope.offset.setTargetAtTime(0, time + 0.006, acidDecayTime(patch.decay, accent));
    }
    if (hold !== undefined) gate.gain.setTargetAtTime(0, time + hold, 0.004);
  }
  return {
    analyser, update, automation: { cutoff: [filter.frequency], resonance: [filter.Q], depth: [depth.gain] },
    schedule(steps: readonly AcidStep[], index: number, patch: AcidPatch, time: number, duration: number) {
      const step = steps[index];
      if (step.note === null) {
        gate.gain.setTargetAtTime(0, time, 0.003);
        return;
      }
      const { legato, tie, accent } = articulation(steps, index, patch);
      const hold = legato ? Math.max(0.85, patch.gate) : patch.gate;
      note(step.note, patch, time, duration, tie ? undefined : duration * hold, legato, accent);
    },
    scheduleNote(pitch: number, patch: AcidPatch, time: number, duration: number, velocity: number, accent: boolean, glide: boolean) {
      // A newer onset owns this monophonic gate, including its release.
      gate.gain.cancelScheduledValues(time);
      for (const osc of [saw, square]) osc.frequency.cancelScheduledValues(time);
      const accented = patch.accents && accent;
      note(pitch, patch, time, duration, duration, patch.slides && glide, accented, (accented ? .68 : .38) * velocity);
    },
    dispose(time: number) {
      output.gain.setTargetAtTime(0, time, 0.004);
      for (const source of [saw, square, envelope]) source.stop(time + 0.025);
      saw.onended = () => {
        for (const node of [saw, square, sawLevel, squareLevel, oscillatorBus, filter,
          envelope, depth, dry, wet, gate, drive, pre, shaped, clean, output, ceiling, analyser])
          node.disconnect();
      };
    },
  };
}
