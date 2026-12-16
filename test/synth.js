import assert from "node:assert/strict";
import { test } from "node:test";
import { envelopeValue, startingPatch } from "../dist/synth.js";

test("ADSR interpolates from the held value into release", () => {
  const on = [[0, 0], [0.125, 1], [0.375, 0.5]];
  assert.equal(envelopeValue(on, 0.0625), 0.5);
  assert.equal(envelopeValue(on, 0.25), 0.75);
  assert.equal(envelopeValue(on, 1), 0.5);
  const off = [[0.25, envelopeValue(on, 0.25)], [0.75, 0]];
  assert.equal(envelopeValue(off, 0.5), 0.375);
  assert.equal(envelopeValue(off, 1), 0);
});

test("starting patch is a single dry oscillator with independent defaults", () => {
  const patch = startingPatch();
  assert.equal(patch.oscillators[1].level, 0);
  assert.equal(patch.filter.bypass, true);
  assert.equal(patch.lfo.pitch + patch.lfo.filter + patch.lfo.amplitude, 0);
  patch.oscillators[0].wave = "square";
  assert.equal(startingPatch().oscillators[0].wave, "sine");
});
