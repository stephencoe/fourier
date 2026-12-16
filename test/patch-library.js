import { test } from "node:test";
import assert from "node:assert/strict";
import { packPatch, readPatch, samplePatch, sampleSpeed } from "../dist/patch-library.js";
import { soundAsset } from "../dist/workspace.js";

test("a portable patch restores source PCM, root pitch and processing history", () => {
  const original = soundAsset("Voice", Float32Array.of(0.25, 0.5), 24000, "microphone");
  const result = soundAsset("Reverse", Float32Array.of(0.5, 0.25), 24000, "experiment", original, "Reverse");
  const patch = samplePatch("Reverse voice", result, original, 60);
  const packed = JSON.parse(JSON.stringify(packPatch(patch)));
  assert.deepEqual(readPatch(packed), patch);
  assert.throws(() => readPatch({ ...packed, original: null }), /original/);
  assert.throws(() => readPatch({ ...packed, sound: { ...packed.sound, data: [2] } }), /audio/);
  assert.equal(sampleSpeed(72, patch.root), 2);
  assert.equal(sampleSpeed(48, patch.root), 0.5);
});
