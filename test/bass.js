import assert from "node:assert/strict";
import { basses,bassRack,beating } from "../dist/bass.js";
import { packRack,readRack } from "../dist/rack-session.js";
import { noteFrequency } from "../dist/synth-voice.js";
assert.equal(noteFrequency(33),55);
assert.equal(beating(33,0),0);
assert.ok(Math.abs(beating(33,32)-2.052)<.001);
for (const preset of basses) {
  const rack=bassRack(preset);
  const tracks=readRack(JSON.stringify(packRack(rack))).tracks;
  assert.deepEqual(tracks.map(t=>t.native),rack.tracks.map(t=>t.native));
  assert.equal(tracks[1].effect.drive,preset.drive);
}
