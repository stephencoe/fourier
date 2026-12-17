import { filterRC, rcTime, type RCValues } from "./rc-filter.js";

export type Circuit =
  | { kind: "lowpass"; rc: RCValues }
  | { kind: "highpass"; rc: RCValues }
  | { kind: "diode"; forward: number; series: number; dynamic: number }
  | { kind: "amplifier"; input: number; feedback: number; headroom: number }
  | { kind: "envelope"; attack: number; decay: number; capacitance: number }
  | { kind: "timer"; a: number; b: number; capacitance: number; supply: number };

export const circuitLimit = (x: number) => Number.isFinite(x) ? Math.min(1, Math.max(-1, x)) : 0;
const bounded = (x: number, min: number, max: number) => {
  if (!Number.isFinite(x) || x < min || x > max) throw RangeError("Component value is outside the experiment range.");
  return x;
};
const resistance = (x: number) => bounded(x, 100, 1_000_000);
const capacitor = (x: number) => bounded(x, .1, 10000) * 1e-9;

export function timerTiming(c: Extract<Circuit, { kind: "timer" }>) {
  const high = Math.LN2 * (resistance(c.a) + resistance(c.b)) * capacitor(c.capacitance);
  const low = Math.LN2 * resistance(c.b) * capacitor(c.capacitance);
  const period = high + low;
  return { high, low, period, hz: 1 / period, duty: high / period };
}

export function circuitTransfer(c: Extract<Circuit, { kind: "diode" | "amplifier" }>) {
  if (c.kind === "diode") {
    const forward = bounded(c.forward, .12, .95);
    const slope = resistance(c.dynamic) / (resistance(c.dynamic) + resistance(c.series));
    return (volts: number) => Math.abs(volts) < forward ? volts
      : Math.sign(volts) * (forward + (Math.abs(volts) - forward) * slope);
  }
  const gain = 1 + resistance(c.feedback) / resistance(c.input);
  const rail = bounded(c.headroom, .15, 1);
  return (volts: number) => Math.max(-rail, Math.min(rail, gain * volts));
}

export function envelopeTimes(c: Extract<Circuit, { kind: "envelope" }>) {
  const capacitance = capacitor(c.capacitance);
  return { attack: resistance(c.attack) * capacitance, decay: resistance(c.decay) * capacitance };
}

export function envelopeVoltages(c: Extract<Circuit, { kind: "envelope" }>, frames: number, rate: number) {
  const { attack, decay } = envelopeTimes(c);
  const charge = -Math.expm1(-1 / (attack * rate));
  const discharge = -Math.expm1(-1 / (decay * rate));
  let voltage = 0;
  return Float32Array.from({ length: frames }, (_, index) => {
    const gate = index / rate % .8 < .32;
    voltage += gate ? (1 - voltage) * charge : -voltage * discharge;
    return voltage;
  });
}

// PolyBLEP rounds the square edges over one sample on either side.
function edge(phase: number, step: number) {
  if (phase < step) {
    const x = phase / step;
    return 2 * x - x * x - 1;
  }
  if (phase > 1 - step) return ((phase - 1) / step + 1) ** 2;
  return 0;
}

export function timerVoltage(c: Extract<Circuit, { kind: "timer" }>, seconds: number) {
  const { high, low, period } = timerTiming(c);
  const supply = bounded(c.supply, 3, 12);
  return capacitorVoltage(seconds % period, high, low, supply);
}

function capacitorVoltage(t: number, high: number, low: number, supply: number) {
  return t < high ? supply * (1 - 2 / 3 * 2 ** (-t / high))
    : supply * 2 / 3 * 2 ** (-(t - high) / low);
}

export function timerAudio(c: Extract<Circuit, { kind: "timer" }>, rate: number, frames: number, capacitorOutput = false) {
  checkBudget(rate, frames);
  const { high, low, period, hz, duty } = timerTiming(c);
  const supply = bounded(c.supply, 3, 12);
  const step = Math.min(duty, 1 - duty, hz / rate);
  if (hz >= .4 * rate) return new Float32Array(frames);
  return Float32Array.from({ length: frames }, (_, i) => {
    const phase = i * hz / rate % 1;
    if (capacitorOutput) return (capacitorVoltage(phase * period, high, low, supply) / supply - .5) * 3;
    const pulse = (phase < duty ? 1 : -1) + edge(phase, step) - edge((phase + 1 - duty) % 1, step);
    return circuitLimit(pulse) * .75;
  });
}

function checkBudget(rate: number, frames: number) {
  if (!Number.isFinite(rate) || rate < 8000 || rate > 48000 || !Number.isInteger(frames) || frames < 1 || frames > rate * 30)
    throw RangeError("Circuit input exceeds the audio budget.");
}

// One mono Float32 sample is one virtual volt, bounded to ±1 V on every audio connection.
export function processCircuit(c: Exclude<Circuit, { kind: "timer" }>, source: Float32Array, rate: number) {
  checkBudget(rate, source.length);
  const input = source.map(circuitLimit);
  switch (c.kind) {
    case "lowpass": return filterRC(input, rate, rcTime(c.rc));
    case "highpass": {
      const low = filterRC(input, rate, rcTime(c.rc));
      return input.map((x, i) => circuitLimit(x - low[i]));
    }
    case "amplifier":
    case "diode": return input.map(circuitTransfer(c));
    case "envelope": {
      const control = envelopeVoltages(c, source.length, rate);
      return input.map((x, i) => x * control[i]);
    }
  }
}

export type CircuitStage = { circuit: Exclude<Circuit, { kind: "timer" | "envelope" }>; bypass: boolean };
export function circuitChain(input: Float32Array, rate: number, stages: readonly CircuitStage[], through = stages.length) {
  checkBudget(rate, input.length);
  if (stages.length > 3 || !Number.isInteger(through) || through < 0 || through > stages.length)
    throw RangeError("Use up to three serial circuit stages.");
  return stages.slice(0, through).reduce((samples, stage) =>
    stage.bypass ? samples : processCircuit(stage.circuit, samples, rate), input.map(circuitLimit));
}
