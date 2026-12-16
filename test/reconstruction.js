import assert from "node:assert/strict";
import test from "node:test";
import { parseAcidPattern } from "../dist/acid.js";
import { acidBass, comparison, comparisons } from "../dist/reconstruction.js";

test("reconstruction comparisons keep the original phrase and add stages", () => {
  const stages = comparisons.map((_, index) => comparison(acidBass, index));
  assert.equal(parseAcidPattern(acidBass.sequence).length, 16);
  assert.ok(stages.every(stage => stage.sequence === acidBass.sequence && stage.bpm === acidBass.bpm));
  assert.deepEqual(stages.map(stage => stage.patch.filter), [false, true, true, true, true]);
  assert.deepEqual(stages.map(stage => stage.patch.accents), [false, false, false, true, true]);
  assert.deepEqual(stages.map(stage => stage.patch.slides), [false, false, false, true, true]);
  assert.deepEqual(stages.map(stage => stage.patch.drive), [1, 1, 1, 1, acidBass.patch.drive]);
  assert.equal(stages[1].patch.depth, 0);
  assert.equal(stages[2].patch.depth, acidBass.patch.depth);
  assert.deepEqual(stages[4], acidBass);
  assert.equal(acidBass.patch.filter, true);
  assert.equal(acidBass.mixer.drumsMute, true);
});
