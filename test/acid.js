import assert from "node:assert/strict";
import test from "node:test";
import { acidPatch, articulation, driveCurve, parseAcidPattern, sixteenth } from "../dist/acid.js";

test("rests and the loop boundary break ties, and accents remain independent", () => {
  const steps = parseAcidPattern("39!~ 51! 51~ . 37 . . . . . . . . . . 39~");
  assert.deepEqual(articulation(steps, 0, acidPatch), { legato: false, tie: true, accent: true });
  assert.deepEqual(articulation(steps, 1, acidPatch), { legato: true, tie: false, accent: true });
  assert.equal(articulation(steps, 2, acidPatch).tie, false);
  assert.equal(articulation(steps, 15, acidPatch).tie, false);
  assert.deepEqual(articulation(steps, 1, { ...acidPatch, slides: false, accents: false }),
    { legato: false, tie: false, accent: false });
  assert.throws(() => parseAcidPattern(". ."));
  assert.throws(() => parseAcidPattern("20 ".repeat(16)));
});

test("clock range and soft clipping are bounded", () => {
  assert.equal(sixteenth(120) * 16, 2);
  assert.equal(sixteenth(1000), 15 / 180);
  assert.equal(sixteenth(-80), 15 / 60);
  const curve = driveCurve(6);
  assert.equal(curve[512], 0);
  assert.ok(curve.every(value => Math.abs(value) <= 0.62));
});
