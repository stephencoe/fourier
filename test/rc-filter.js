import assert from "node:assert/strict";
import test from "node:test";
import { discreteResponse, filterRC, idealResponse, rcCharging, rcCoefficient, rcCutoff, rcLimits, rcTime } from "../dist/rc-filter.js";

function close(actual, expected, tolerance = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${actual} near ${expected}`);
}

test("ideal cutoff, magnitude, phase and charging use SI units", () => {
  const values = { ohms: 10_000, nanofarads: 10 };
  const tau = rcTime(values);
  const cutoff = rcCutoff(values);
  close(tau, .0001);
  close(cutoff, 1591.5494309189535);
  const response = idealResponse(cutoff, tau);
  close(response.gain, Math.SQRT1_2);
  close(response.phase, -Math.PI / 4);
  close(rcCharging(tau, tau), 1 - 1 / Math.E);
  assert.equal(rcCharging(0, tau), 0);
  assert.equal(idealResponse(0, tau).gain, 1);
});

test("parameter limits guarantee finite bounded output at extreme cutoff frequencies", () => {
  for (const ohms of rcLimits.ohms) for (const nanofarads of rcLimits.nanofarads) {
    const tau = rcTime({ ohms, nanofarads });
    const coeff = rcCoefficient(48000, tau);
    assert.ok(coeff > 0 && coeff <= 1);
    const response = discreteResponse(23999, 48000, coeff);
    assert.ok(Number.isFinite(response.phase) && response.gain > 0 && response.gain <= 1);
    const signal = Float32Array.from({ length: 4096 }, (_, i) => Math.sin(i));
    assert.ok(filterRC(signal, 48000, tau).every(x => Number.isFinite(x) && Math.abs(x) <= 1));
  }
  for (const ohms of [0, Infinity, NaN, 99, 1_000_001])
    assert.throws(() => rcTime({ ohms, nanofarads: 10 }), RangeError);
  for (const nanofarads of [0, Infinity, NaN, .09, 10_001])
    assert.throws(() => rcTime({ ohms: 100, nanofarads }), RangeError);
});

test("the audible one-pole implementation matches its discrete magnitude and phase", () => {
  const rate = 48000;
  const tau = rcTime({ ohms: 10_000, nanofarads: 10 });
  const coefficient = rcCoefficient(rate, tau);
  for (const hz of [100, 1600, 12000]) {
    const theta = 2 * Math.PI * hz / rate;
    const input = Float32Array.from({ length: rate }, (_, i) => Math.sin(theta * i));
    const output = filterRC(input, rate, tau);
    let inPhase = 0, quadrature = 0;
    for (let i = rate / 2; i < rate; i++) {
      inPhase += output[i] * Math.sin(theta * i) / (rate / 4);
      quadrature += output[i] * Math.cos(theta * i) / (rate / 4);
    }
    const predicted = discreteResponse(hz, rate, coefficient);
    close(Math.hypot(inPhase, quadrature), predicted.gain, 1e-6);
    close(Math.atan2(quadrature, inPhase), predicted.phase, 1e-6);
  }
  const step = filterRC(new Float32Array(48).fill(1), rate, tau);
  close(step[47], rcCharging(48 / rate, tau), 1e-6);
});
