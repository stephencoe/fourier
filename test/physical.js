import assert from "node:assert/strict";
import { physicalDefault, physicalPartials, physicalPresets, physicalTuning, renderPhysical } from "../dist/physical.js";
import { readPatch } from "../dist/patch-library.js";
import { trackFromPatch } from "../dist/rack-session.js";

const rms = (data, rate, from, to) => {
  const part = data.subarray(from * rate, to * rate);
  return Math.sqrt(part.reduce((sum, x) => sum + x * x, 0) / part.length);
};

for (const rate of [8000, 24000, 44100, 48000, 96000]) {
  const { left } = renderPhysical(physicalDefault, 69, .75, rate);
  const crossings = [];
  for (let i = rate * .2; i < rate * .7; i++) {
    if (left[i - 1] < 0 && left[i] >= 0)
      crossings.push(i - 1 - left[i - 1] / (left[i] - left[i - 1]));
  }
  const pitch = rate * (crossings.length - 1) / (crossings.at(-1) - crossings[0]);
  assert.ok(Math.abs(1200 * Math.log2(pitch / 440)) < 1, `Pitch ${pitch} at ${rate}`);
  assert.ok(rms(left, rate, 2, 2.1) < .35 * rms(left, rate, .1, .2));
}

const wire = physicalPresets[1].settings;
assert.deepEqual(renderPhysical(wire, 60, .8).left, renderPhysical(wire, 60, .8).left);
assert.notDeepEqual(renderPhysical(wire, 60, .8).left, renderPhysical({ ...wire, position: .36 }, 60, .8).left);
const pipe = physicalPresets[2].settings;
assert.deepEqual(physicalPartials(pipe, 69, .75).slice(0, 4).map(x => Math.round(x.hz / physicalTuning(pipe, 69).frequency)), [1, 2, 3, 4]);
const closed = { ...pipe, boundary: "closed" };
assert.deepEqual(physicalPartials(closed, 69, .75).slice(0, 4).map(x => Math.round(x.hz / physicalTuning(closed, 69).frequency)), [1, 3, 5, 7]);

for (const { name, settings } of physicalPresets) {
  const patch = { version: 2, id: "physical-preset", name, instrument: "physical", settings };
  assert.deepEqual(readPatch(patch), patch);
  const track = trackFromPatch(patch, 1);
  assert.notEqual(track.native.settings, patch.settings);
  for (const rate of [8000, 24000, 96000]) {
    const { left, right } = renderPhysical(settings, 96, 1, rate, .2);
    assert.ok(left.every(x => Number.isFinite(x) && Math.abs(x) <= .54));
    assert.ok(right.every(x => Number.isFinite(x) && Math.abs(x) <= .54));
  }
}
const piano = physicalPresets[7].settings;
const quiet = renderPhysical(piano, 60, .25);
const loud = renderPhysical(piano, 60, 1);
assert.ok(rms(quiet.left, 24000, 0, .1) < .4 * rms(loud.left, 24000, 0, .1));
assert.notDeepEqual(loud.left, loud.right);
assert.ok(renderPhysical({ ...piano, strings: [false, false, false] }, 60, 1).left.every(x => x === 0));
