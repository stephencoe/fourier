import assert from "node:assert/strict";
import { driveCurve } from "../dist/acid.js";
import { breatheCandidates, breatheRack, matchBreathe } from "../dist/breathe.js";
import { scorePhrase } from "../dist/music-score.js";
import { packPatch, readPatch } from "../dist/patch-library.js";
import { packRack, readRack } from "../dist/rack-session.js";
import { generateStringSample } from "../dist/riff.js";

const patches = breatheCandidates();
assert.deepEqual(patches.map(patch => patch.settings.source), ["string", "sample", "fm"]);
const phrases = [];
for (const patch of patches) {
  assert.deepEqual(readPatch(packPatch(patch)), patch);
  const wet = breatheRack(patch, true);
  const dry = breatheRack(patch, false);
  assert.equal(wet.echo, false);
  assert.equal(wet.tracks.length, 1);
  assert.equal(wet.tracks[0].insert, "Off");
  assert.equal(dry.tracks[0].native.settings.processed, false);
  dry.tracks[0].native.settings.effects.drive = 1;
  assert.equal(wet.tracks[0].native.settings.effects.drive, patch.settings.effects.drive);
  const restored = readRack(JSON.stringify(packRack(wet)));
  assert.deepEqual(restored.tracks[0].native, patch);
  const score = restored.tracks[0].score;
  phrases.push(scorePhrase(score.document, score.phrase));
  const invalid = structuredClone(patch);
  invalid.settings.effects.bias = Infinity;
  assert.throws(() => readPatch(invalid), /out of range/);
}
assert.deepEqual(phrases[0], phrases[1]);
assert.deepEqual(phrases[0], phrases[2]);
assert.deepEqual(phrases[0].notes.slice(0, 3).map(note => note.pitch), [57, 57, 57]);

const shot = generateStringSample(.85, .21);
assert.deepEqual(shot, generateStringSample(.85, .21));
assert.notDeepEqual(shot, generateStringSample(0, .21));
assert.ok(shot.every(sample => Number.isFinite(sample) && Math.abs(sample) < 1));
assert.ok(shot[0] === 0);
assert.ok(Math.abs(shot.at(-1)) === 0);

const symmetric = driveCurve(12, .36);
const asymmetric = driveCurve(12, .36, .5);
assert.equal(asymmetric[512], 0);
assert.equal(symmetric[480], -symmetric[544]);
assert.notEqual(asymmetric[480], -asymmetric[544]);
assert.ok(asymmetric.every(sample => Math.abs(sample) < .361));

const takes = [.016, .003, .072].map(rms => ({ data: Float32Array.of(rms, -rms), rms, peak: rms }));
for (const { data } of matchBreathe(takes)) assert.ok(Math.abs(data[0] - .009) < 1e-8);
