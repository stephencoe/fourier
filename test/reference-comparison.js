import { test } from "node:test";
import assert from "node:assert/strict";
import { audioLevel, comparisonLevels, pitchEstimate, referenceAnalysis } from "../dist/reference-analysis.js";

const rate = 8000;
const tone = (hz, length, amp = .3) =>
  Float32Array.from({ length }, (_, i) => amp * Math.sin(2 * Math.PI * hz * i / rate));

test("recorded-source comparison measures level and bounds matched playback", () => {
  const loud = audioLevel(tone(220, rate, .5));
  const quiet = audioLevel(tone(220, rate, .015));
  const { gains, matched } = comparisonLevels([loud, quiet], true);
  assert.equal(matched, true);
  assert.ok(Math.abs(gains[0] * loud.rms - gains[1] * quiet.rms) < 1e-10);
  assert.ok(gains[0] * loud.peak <= .2 && gains[1] <= 4);
  assert.equal(comparisonLevels([loud, audioLevel(new Float32Array(rate))], true).matched, false);
});

test("periodicity estimates distinguish a pitched frame from silence and noise", () => {
  const estimate = pitchEstimate(tone(220, 600), rate);
  assert.ok(Math.abs(estimate.hz - 220) < 1);
  assert.ok(estimate.confidence > .95);
  assert.deepEqual(pitchEstimate(new Float32Array(600), rate), { hz: 0, confidence: 0 });
  let seed = 41;
  const noise = Float32Array.from({ length: 600 }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32 - .5;
  });
  assert.equal(pitchEstimate(noise, rate).hz, 0);
});

test("comparison traces share physical time and cover only available frequency bins", () => {
  const frequency = 440;
  const result = referenceAnalysis(tone(frequency, rate), rate);
  const peak = result.spectrum.reduce((index, v, i, all) => v > all[index] ? i : index, 0);
  assert.ok(Math.abs((peak + .5) * 25 - frequency) < 25);
  assert.ok(Number.isNaN(result.spectrum.at(-1)));
  assert.ok(result.envelope.every(point => point.rms > 0 && point.time <= 1));
  assert.ok(result.pitch.every(point => Math.abs(point.hz - frequency) < 1));
  assert.equal(referenceAnalysis(tone(frequency, 100), rate).pitch.length, 0);
});
