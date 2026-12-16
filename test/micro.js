import { test } from "node:test";
import assert from "node:assert/strict";
import { fixture, bounds } from "../dist/source.js";
import { spectrum } from "../dist/dsp.js";
test("Hann scaling and chirp direction", () => {
  const x = fixture(true);
  function peak(y) {
    const bins = spectrum(y);
    return (bins.indexOf(Math.max(...bins)) * 48000) / 4096;
  }
  assert.ok(Math.abs(peak(x) - 138) < 7);
  assert.ok(Math.abs(peak(x.subarray(48000)) - 798) < 7);
  assert.equal(spectrum(new Float32Array(4096).fill(0.5))[0], 0.5);
  assert.ok(spectrum(new Float32Array(4)).every((v) => v === 0));
});
test("selection endpoints", () => {
  assert.deepEqual(bounds(10000, 100, 900), [1000, 9000]);
  assert.deepEqual(bounds(1, 999, 1000), [0, 1]);
});
