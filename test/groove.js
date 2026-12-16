import test from "node:test";
import assert from "node:assert/strict";
import { preset, groove, pattern, timing, names } from "../dist/groove.js";
import { rate } from "../dist/score.js";
test("five distinct four-bar grooves with bounded samples and complete rows", () => {
  const grids = new Set();
  for (let i = 0; i < names.length; i++) {
    const p = preset(i),
      x = groove(p);
    assert.equal(x.length, Math.round((rate * 960) / p.bpm));
    assert.ok(x.every((v) => Math.abs(v) <= 1));
    assert.ok(x.some((v) => Math.abs(v) > 0.1));
    for (const row of pattern(p)) assert.equal(row.length, 16);
    grids.add(JSON.stringify(pattern(p)));
  }
  assert.equal(grids.size, 5);
});
test("garage swings sixteenths, jazz swings eighths, beat boundaries stay fixed", () => {
  const garage = preset(1),
    jazz = preset(3);
  assert.ok(Math.abs(timing(1, garage) / timing(2, garage) - 0.61) < 1e-10);
  assert.ok(Math.abs(timing(2, jazz) / timing(4, jazz) - 0.66) < 1e-10);
  for (const p of [garage, jazz]) assert.equal(timing(64, p), 960 / p.bpm);
});
test("independent hybrid rhythms and repeatable audio", () => {
  const p = { ...preset(0), bass: 2, harmony: 3 };
  const grid = pattern(p);
  assert.deepEqual(grid.slice(0, 3), pattern(preset(0)).slice(0, 3));
  assert.deepEqual(grid[3], pattern(preset(2))[3]);
  assert.deepEqual(grid.slice(4), pattern(preset(3)).slice(4));
  assert.deepEqual(groove(p), groove(p));
  assert.notDeepEqual(groove(p), groove({ ...p, extension: 0 }));
});
test("A/B snare shift moves only the backbeat", () => {
  const a = preset(0),
    b = { ...a, snareShift: 1 };
  const expected = pattern(a);
  expected[1] = [...".....1.......1.."];
  assert.deepEqual(pattern(b), expected);
  assert.notDeepEqual(groove(a), groove(b));
});
