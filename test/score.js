import test from "node:test";
import assert from "node:assert/strict";
import {
  score,
  frequency,
  render,
  bar,
  mix,
  parts,
  synth,
} from "../dist/score.js";
test("arrangement grows, breaks and resolves", () => {
  const grid = score();
  assert.deepEqual(
    grid[0].map((_, b) => grid.filter((row) => row[b].some(Boolean)).length),
    [1, 3, 4, 5, 6, 7, 3, 7],
  );
  grid[0][0][0] = 0;
  assert.equal(grid[0][1][0], 1);
  assert.equal(score()[0][0][0], 1);
});
test("tuning, sustain and seeded humanisation", () => {
  assert.equal(frequency(4, 5), 440);
  const x = synth(4, 1, 100);
  assert.ok(Math.abs(x[1212]) > Math.abs(synth(4, 1, 0)[1212]));
  const bass = score()[3];
  const groove = render(3, bass, 100, 100);
  assert.deepEqual(groove, render(3, bass, 100, 100));
  assert.notDeepEqual(groove, render(3, bass, 0, 100));
});
test("seven audible parts, quiet mix, independent solo and mute", () => {
  const grid = score();
  const tracks = parts.map((_, r) => render(r, grid[r], 0, 100));
  for (const t of tracks) assert.ok(t.some((v) => Math.abs(v) > 0.05));
  const song = mix(tracks, [], -1);
  assert.equal(song.length, 8 * bar);
  assert.ok(song.every((v) => Math.abs(v) <= 1));
  assert.ok(
    mix(tracks, [true], -1)
      .subarray(0, bar)
      .every((v) => v === 0),
  );
  assert.deepEqual(mix(tracks, [], 3), mix([tracks[3]], [], -1));
});
