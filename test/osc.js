import { test } from "node:test";
import assert from "node:assert/strict";
import { oscillator, spectrum } from "../dist/dsp.js";
test("quarter cycles and bounded additive weights", () => {
  for (const [shape, points] of Object.entries({
    Sine: [0, 1, 0, -1],
    Triangle: [-1, 0, 1, 0],
    Saw: [-1, -0.5, 0, 0.5],
    Square: [1, 1, -1, -1],
  })) {
    assert.deepEqual(
      [...oscillator(shape, 1, [], 4).slice(0, 4)].map((x) => +x.toFixed(4)),
      points,
    );
  }
  assert.ok(
    oscillator("Additive", 220, [1, 1, 1]).every((x) => Math.abs(x) <= 1),
  );
});
test("second harmonic alone doubles frequency", () => {
  const bins = spectrum(oscillator("Additive", 128, [0, 1], 4096));
  assert.equal(bins.indexOf(Math.max(...bins)), 256);
});
