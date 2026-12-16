import { test } from "node:test";
import assert from "node:assert/strict";
import { grains, wav } from "../dist/grains.js";
import { fixture } from "../dist/source.js";
const settings = {
  duration: 100,
  density: 30,
  scatter: 20,
  pitch: 12,
  position: 0,
  seed: 42,
  reverse: false,
  freeze: false,
  triangle: false,
};
test("repeatable scatter and bounded overlap", () => {
  const x = fixture(false, 8000);
  const a = grains(x, 8000, settings);
  assert.deepEqual(a, grains(x, 8000, settings));
  assert.notDeepEqual(
    a.starts,
    grains(x, 8000, { ...settings, seed: 43 }).starts,
  );
  assert.equal(a.starts.length, 90);
  assert.ok(a.output.every((v) => Math.abs(v) <= 1));
  assert.equal(a.span, 1600);
});
test("freeze and reversed octave wrap inside selection", () => {
  const { starts, output } = grains(
    Float32Array.of(0, 0.1, 0.2, 0.3, 0.4),
    1000,
    {
      ...settings,
      freeze: true,
      scatter: 0,
      reverse: true,
      triangle: true,
      duration: 11,
    },
  );
  assert.ok(starts.every((x) => x === 0));
  assert.ok(Math.abs(output[1] - 0.3 * 0.2) < 1e-6);
  assert.equal(output[0], 0);
});
test("mono PCM header and safe level", () => {
  const v = new DataView(wav(Float32Array.of(-1, 0, 1), 48000));
  assert.equal(v.getUint32(24, true), 48000);
  assert.equal(v.getUint32(40, true), 6);
  assert.equal(v.getInt16(44, true), -3932);
});
