import { test } from "node:test";
import assert from "node:assert/strict";
import { soundAsset, handoff, workspace, forgetSound } from "../dist/workspace.js";

test("handoff retains the original and records the processing history", t => {
  Object.defineProperty(globalThis, "location", { value: {}, configurable: true });
  t.after(() => { delete globalThis.location; forgetSound(); });
  const original = soundAsset("Clip", Float32Array.of(1, 0.5), 24000, "microphone");
  handoff(original, "Granular");
  const derived = soundAsset("Texture", Float32Array.of(0.5, 1), 24000, "experiment", original, "Grains");
  handoff(derived, "Factory");
  assert.equal(location.hash, "Factory");
  assert.deepEqual(workspace(), { sound: derived, original, target: "Factory" });
  assert.deepEqual(derived.history, ["Grains"]);
  assert.equal(derived.originId, original.id);
  assert.deepEqual(original.data, Float32Array.of(1, 0.5));
  forgetSound();
  assert.equal(workspace(), undefined);
});

test("workspace rejects clips outside the sample budget", () => {
  assert.throws(() => soundAsset("Empty", new Float32Array(), 24000, "file"), RangeError);
  assert.throws(() => soundAsset("Long", new Float32Array(24000 * 30 + 1), 24000, "file"), RangeError);
});
