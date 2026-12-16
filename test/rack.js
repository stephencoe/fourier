import assert from "node:assert/strict";
import test from "node:test";
import { rackSettings, renderRackDrums } from "../dist/rack.js";
import { libraryRate } from "../dist/library.js";

test("rack percussion repeats deterministically at Loop Machine bar length", () => {
  const drums = renderRackDrums(137, rackSettings.drums);
  assert.equal(drums.length, Math.round(240 * libraryRate / 137));
  assert.deepEqual(drums, renderRackDrums(137, rackSettings.drums));
  assert.ok(drums.some(sample => Math.abs(sample) > 0.1));
  assert.ok(drums.every(sample => Math.abs(sample) <= 1));
});
